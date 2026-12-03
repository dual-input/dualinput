// Staging a development build while the dev app and the sim run, then switching it in within
// seconds. `node tools/build.ts release` lays out target/release-folder, which the dev app runs
// from, and `install` refuses while the sim runs, so a rebuild meant stopping the app, and often
// closing the sim, for a build of about 7 minutes (user, 2026-12-03). So `stage` builds into
// target/release-folder-next, and `switch` renames it in and installs our package only when it
// differs from the copy in Community (record/areas/build/01-the-build.md, "Our package").

import fs from "node:fs"
import path from "node:path"

import { packagesFolders, simRunning } from "./install.ts"
import { PACKAGE_NAME } from "./package.ts"
import { RELEASE_FOLDER } from "./release.ts"
import { fromRoot } from "./repo.ts"
import { Failed, output } from "./run.ts"

/** Where `stage` lays out the release folder, which `switch` renames to RELEASE_FOLDER. */
export const NEXT_RELEASE_FOLDER = `${RELEASE_FOLDER}-next`
/** Where `switch` keeps the release folder it replaced, until the next switch. */
export const OLD_RELEASE_FOLDER = `${RELEASE_FOLDER}-old`

/**
 * The files, by path from the package's folder with `/` between folders, that differ between the
 * package in `fresh` and the copy in `installed`: changed, added, or gone, all of them when
 * nothing is installed. It passes over layout.json, which gives each file's last write, since
 * every build writes the pages afresh. When every other file matches, the installed layout.json
 * already names the same paths and sizes, true to the files beside it.
 */
export function packageDifferences(fresh: string, installed: string): string[] {
  const ours = filesIn(fresh)
  const theirs = fs.existsSync(installed) ? filesIn(installed) : []
  const differ = (file: string) => {
    if (!theirs.includes(file)) return true
    const a = path.join(fresh, file)
    const b = path.join(installed, file)
    return fs.statSync(a).size !== fs.statSync(b).size || !fs.readFileSync(a).equals(fs.readFileSync(b))
  }
  const changed = ours.filter(differ)
  const gone = theirs.filter((file) => !ours.includes(file))
  return [...changed, ...gone].sort()
}

/** Every file under `dir` but layout.json, by its path from `dir` with `/` between folders. */
function filesIn(dir: string): string[] {
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join("/"))
    .filter((file) => file !== "layout.json")
}

export type InstalledCopy = { copy: string; differences: string[] }

/** Each copy of our package in a Community folder that `cfgs` name, with the files where it differs from `pkg`. */
export function installedCopies(pkg: string, cfgs: string[]): InstalledCopy[] {
  return packagesFolders(cfgs).map((folder) => {
    const copy = path.join(folder, "Community", PACKAGE_NAME)
    return { copy, differences: packageDifferences(pkg, copy) }
  })
}

/** Whether `switch` installs the package: when it differs from any copy in Community. */
export function packageChanged(copies: InstalledCopy[]): boolean {
  return copies.some((c) => c.differences.length > 0)
}

/** The line `stage` ends with, which says whether `switch` needs the sim closed. */
export function packageLine(copies: InstalledCopy[]): string {
  if (!copies.length) return "no UserCfg.opt names a packages folder, so node tools/build.ts switch installs no package"
  const files = [...new Set(copies.flatMap((c) => c.differences))].sort()
  if (!files.length) return "our package is unchanged in Community, so the sim can keep running through node tools/build.ts switch"
  const count = files.length === 1 ? files[0] : `${files.length} files, such as ${files[0]}`
  return `our package changed in Community (${count}), so close the sim before node tools/build.ts switch`
}

/** A running process, by its ID and its program's file name as it started. */
export type Running = { pid: number; name: string }

/** Each process whose program is in `folder` or a folder inside it. */
export function processesIn(folder: string): Running[] {
  // tasklist gives no program's path, and Get-CimInstance does. A program renamed while it runs
  // shows its new path, so the name comes from `Name`, which keeps the one it started with.
  const listed = output("powershell", [
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    "Get-CimInstance Win32_Process | ForEach-Object { '{0}|{1}|{2}' -f $_.ProcessId, $_.Name, $_.ExecutablePath }",
  ])
  const inside = `${fs.realpathSync.native(folder).toLowerCase()}${path.sep}`
  return listed.split(/\r?\n/).flatMap((line) => {
    const [pid, name, program] = line.split("|")
    return name && program?.toLowerCase().startsWith(inside) ? [{ pid: Number(pid), name }] : []
  })
}

/** `running` as a person reads it, such as `dualinput-desktop.exe (pid 4120)`. */
function named(running: Running[]): string {
  return running.map((r) => `${r.name} (pid ${r.pid})`).join(", ")
}

/** The folders and files a switch works on, which a test points at folders of its own. */
export type Switch = { current: string; next: string; old: string; vsix: string; cfgs: string[]; simProcess: string }

/**
 * Throws `Failed` when the switch can't go through, before it changes anything: with nothing
 * staged, while a program runs from `current`, or while the sim runs and the staged package
 * differs from a copy in Community. It returns those copies.
 */
export function readyToSwitch(s: Switch): InstalledCopy[] {
  if (!fs.existsSync(s.next)) throw new Failed(`nothing is staged in ${fromRoot(s.next)}; run node tools/build.ts stage first`)
  if (!fs.existsSync(s.vsix)) throw new Failed(`the staged extension, ${fromRoot(s.vsix)}, is missing; run node tools/build.ts stage again`)
  // Windows can't rename a folder a running program was started from.
  const running = fs.existsSync(s.current) ? processesIn(s.current) : []
  if (running.length) throw new Failed(`not switched: ${named(running)} runs from ${fromRoot(s.current)}; stop the dev app and switch again`)
  const copies = installedCopies(path.join(s.next, PACKAGE_NAME), s.cfgs)
  if (packageChanged(copies) && simRunning(s.simProcess)) {
    throw new Failed(`not switched: our package changed, and ${s.simProcess} is running, and the sim reads packages only as it starts; close it and switch again`)
  }
  return copies
}

/**
 * Renames `current` to `old`, deleting an older `old` first, then `next` to `current`. When the
 * second rename fails, it puts `current` back, so the dev app still has a folder to start from.
 */
export function swapFolders(current: string, next: string, old: string): void {
  let moved = false
  try {
    fs.rmSync(old, { recursive: true, force: true })
    if (fs.existsSync(current)) {
      fs.renameSync(current, old)
      moved = true
    }
    fs.renameSync(next, current)
  } catch (error) {
    if (moved && !fs.existsSync(current)) fs.renameSync(old, current)
    // A terminal whose current folder is inside one holds it as a running program does.
    throw new Failed(`not switched: ${(error as Error).message}; stop what holds the folder, such as a terminal open inside it, and switch again`)
  }
}

/** The launcher, which goes at the MCP folder's root. */
const LAUNCHER = "dualinput-mcp-launcher.exe"
/** The programs that go in the MCP folder's `<version>` folder, which the launcher starts. */
const VERSIONED = ["dualinput-mcp-server.exe", "dualinput-profile-builder.exe"]

export type McpSwap = { swapped: string[]; same: string[]; stopped: Running[] }

/**
 * Copies each MCP program from `bin`, the installed extension's, into `mcp`, the MCP folder: the
 * launcher at its root, and the server and the builder in its `version` folder. A rebuild keeps
 * the version, and the extension copies them in only while its version has no folder there, so
 * an AI session would keep running the build before (record/areas/profiles/08-the-mcp-server.md,
 * "Setting it up"). A program whose bytes differ is renamed aside to `<name>.old`, since Windows
 * lets a running program be renamed but not deleted, and the new one copied in. Then the server
 * and the builder running from `mcp` stop, and each launcher starts the new server at its
 * client's next request.
 */
export function swapMcpPrograms(bin: string, mcp: string, version: string, stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14)): McpSwap {
  const swap: McpSwap = { swapped: [], same: [], stopped: [] }
  for (const name of [LAUNCHER, ...VERSIONED]) {
    const from = path.join(bin, name)
    const to = name === LAUNCHER ? path.join(mcp, name) : path.join(mcp, version, name)
    if (!fs.existsSync(from)) throw new Failed(`the installed extension has no ${from}`)
    if (fs.existsSync(to) && fs.readFileSync(from).equals(fs.readFileSync(to))) {
      swap.same.push(to)
      continue
    }
    if (fs.existsSync(to)) fs.renameSync(to, aside(to, stamp))
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.copyFileSync(from, to)
    swap.swapped.push(to)
  }
  if (swap.swapped.some((file) => VERSIONED.includes(path.basename(file)))) {
    for (const running of processesIn(mcp).filter((r) => VERSIONED.includes(r.name))) {
      try {
        process.kill(running.pid)
        swap.stopped.push(running)
      } catch {
        // It ended between the listing and the stop.
      }
    }
  }
  return swap
}

/**
 * Where `file` goes aside: `<file>.old`, replacing the one a switch before left, or
 * `<file>.<stamp>.old` while that one still runs, as a launcher does until its client exits.
 */
function aside(file: string, stamp: string): string {
  const old = `${file}.old`
  try {
    fs.rmSync(old, { force: true })
    return old
  } catch {
    return `${file}.${stamp}.old`
  }
}
