// Tests the parts of `node tools/build.ts stage` and `switch` that run without the sim or
// VS Code: which files of our package differ from the copy in Community, when a switch
// refuses, how it swaps the release folders, and how it swaps the MCP programs. Each case
// lays out folders of its own in a temporary folder, so the developer's running setup is never
// touched, and copies of Windows' PING.EXE under names of their own stand in for the dev app,
// the sim, and the MCP programs, as in tools/install.test.ts.
//
//   node --test tools/dev-build.test.ts

import assert from "node:assert/strict"
import { type ChildProcess, spawn } from "node:child_process"
import { once } from "node:events"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test, type TestContext } from "node:test"
import { setTimeout as sleep } from "node:timers/promises"

import { packageDifferences, packageLine, processesIn, readyToSwitch, swapFolders, swapMcpPrograms, type Switch } from "./lib/dev-build.ts"
import { PACKAGE_NAME } from "./lib/package.ts"
import { Failed } from "./lib/run.ts"

/** The programs each case started, which stop before its folders go, since Windows can't delete a running program. */
const started = new Map<TestContext, ChildProcess[]>()

/** A temporary folder that goes when the case ends, after the programs the case started stop. */
function temp(t: TestContext): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dualinput-dev-build-"))
  t.after(async () => {
    for (const program of started.get(t) ?? []) {
      if (program.exitCode === null && program.signalCode === null) {
        const exited = once(program, "exit")
        program.kill()
        await exited
      }
    }
    fs.rmSync(dir, { recursive: true, force: true })
  })
  return dir
}

/** Writes each of `files`, by its path from `dir`, with its text. */
function write(dir: string, files: Record<string, string>): void {
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    fs.writeFileSync(path.join(dir, file), text)
  }
}

const PACKAGE = {
  "manifest.json": '{ "package_version": "1.2.3" }',
  "layout.json": '{ "content": [{ "date": 1 }] }',
  "modules/dualinput.wasm": "module",
  "html_ui/DualInput/bridge.js": "bridge",
}

/**
 * Starts a copy of PING.EXE at `exe`, inside a folder from `temp`, and waits until Windows lists
 * it from its folder. The case stops it when it ends, if it's still running.
 */
async function startFake(t: TestContext, exe: string): Promise<ChildProcess> {
  const systemRoot = process.env.SystemRoot
  assert.ok(systemRoot, "Windows should set SystemRoot")
  fs.mkdirSync(path.dirname(exe), { recursive: true })
  fs.copyFileSync(path.join(systemRoot, "System32", "PING.EXE"), exe)
  const program = spawn(exe, ["-n", "30", "127.0.0.1"], { stdio: "ignore" })
  started.set(t, [...(started.get(t) ?? []), program])
  for (let tries = 0; !processesIn(path.dirname(exe)).some((r) => r.pid === program.pid); tries++) {
    assert.ok(tries < 50, `${exe} should be listed within 5s of its start`)
    await sleep(100)
  }
  return program
}

test("the package differs by each changed, added, and gone file, and not by layout.json's dates", (t) => {
  const dir = temp(t)
  const fresh = path.join(dir, "fresh")
  const installed = path.join(dir, "installed")
  write(fresh, PACKAGE)
  write(installed, { ...PACKAGE, "layout.json": '{ "content": [{ "date": 2 }] }' })
  assert.deepEqual(packageDifferences(fresh, installed), [])

  // The same size with other bytes, so a size check alone wouldn't catch it.
  write(fresh, { "modules/dualinput.wasm": "MODULE", "html_ui/DualInput/new.js": "new" })
  write(installed, { "html_ui/DualInput/gone.js": "gone" })
  assert.deepEqual(packageDifferences(fresh, installed), ["html_ui/DualInput/gone.js", "html_ui/DualInput/new.js", "modules/dualinput.wasm"])
  assert.deepEqual(packageDifferences(fresh, path.join(dir, "none")), ["html_ui/DualInput/bridge.js", "html_ui/DualInput/new.js", "manifest.json", "modules/dualinput.wasm"])
})

test("stage's last line says whether switch needs the sim closed", () => {
  assert.match(packageLine([{ copy: "a", differences: [] }]), /^our package is unchanged in Community, so the sim can keep running/)
  assert.equal(
    packageLine([{ copy: "a", differences: ["modules/dualinput.wasm"] }, { copy: "b", differences: [] }]),
    "our package changed in Community (modules/dualinput.wasm), so close the sim before node tools/build.ts switch",
  )
  assert.match(packageLine([{ copy: "a", differences: ["b.js", "a.js"] }, { copy: "b", differences: ["a.js"] }]), /\(2 files, such as a\.js\)/)
  assert.match(packageLine([]), /^no UserCfg\.opt names a packages folder/)
})

/** A staged build beside the running one, and a UserCfg.opt naming a Community folder that holds a copy of the staged package. */
function staged(t: TestContext): Switch & { community: string } {
  const dir = temp(t)
  const s = {
    current: path.join(dir, "release-folder"),
    next: path.join(dir, "release-folder-next"),
    old: path.join(dir, "release-folder-old"),
    vsix: path.join(dir, "profile-extension", "dualinput-profiles-1.2.3.vsix"),
    cfgs: [path.join(dir, "UserCfg.opt")],
    simProcess: "dualinput-test-no-such-sim.exe",
    community: path.join(dir, "packages", "Community"),
  }
  write(s.current, { "dualinput-desktop.exe": "running build" })
  write(s.next, { "dualinput-desktop.exe": "staged build" })
  write(path.join(s.next, PACKAGE_NAME), PACKAGE)
  write(path.join(s.community, PACKAGE_NAME), PACKAGE)
  write(path.dirname(s.vsix), { [path.basename(s.vsix)]: "vsix" })
  fs.writeFileSync(s.cfgs[0]!, `InstalledPackagesPath "${path.dirname(s.community)}"\r\n`)
  return s
}

test("a switch with nothing staged says so", (t) => {
  const s = staged(t)
  fs.rmSync(s.next, { recursive: true })
  assert.throws(() => readyToSwitch(s), (e: unknown) => e instanceof Failed && /nothing is staged in .*release-folder-next; run node tools\/build\.ts stage first/.test(e.message))
})

test("a program shows in a folder whose name has a letter outside ASCII", async (t) => {
  const folder = path.join(temp(t), "café")
  const program = await startFake(t, path.join(folder, "dualinput-desktop.exe"))
  assert.deepEqual(processesIn(folder), [{ pid: program.pid, name: "dualinput-desktop.exe" }])
})

test("a switch refuses while a program runs from the release folder, and names it", async (t) => {
  const s = staged(t)
  const app = await startFake(t, path.join(s.current, "dualinput-core.exe"))
  assert.throws(
    () => readyToSwitch(s),
    (e: unknown) => e instanceof Failed && e.message.includes(`dualinput-core.exe (pid ${app.pid}) runs from`) && e.message.includes("stop the dev app"),
  )
})

test("a switch refuses while the sim runs only when the package changed", async (t) => {
  const s = staged(t)
  const sim = `dualinput-test-sim-${process.pid}.exe`
  await startFake(t, path.join(path.dirname(s.current), "sim", sim))
  const running = { ...s, simProcess: sim }
  assert.deepEqual(readyToSwitch(running), [{ copy: path.join(s.community, PACKAGE_NAME), differences: [] }])

  write(path.join(s.next, PACKAGE_NAME), { "modules/dualinput.wasm": "changed" })
  assert.throws(() => readyToSwitch(running), (e: unknown) => e instanceof Failed && e.message.includes(`our package changed, and ${sim} is running`))
  assert.deepEqual(readyToSwitch(s), [{ copy: path.join(s.community, PACKAGE_NAME), differences: ["modules/dualinput.wasm"] }])
})

test("a switch renames the staged folder in, and keeps the one before in place of an older one", (t) => {
  const s = staged(t)
  write(s.old, { "dualinput-desktop.exe": "older build" })
  swapFolders(s.current, s.next, s.old)
  assert.equal(fs.readFileSync(path.join(s.current, "dualinput-desktop.exe"), "utf8"), "staged build")
  assert.equal(fs.readFileSync(path.join(s.old, "dualinput-desktop.exe"), "utf8"), "running build")
  assert.equal(fs.existsSync(s.next), false)

  // A second rename that fails puts the running folder back.
  assert.throws(() => swapFolders(s.current, s.next, s.old), (e: unknown) => e instanceof Failed && e.message.startsWith("couldn't switch the release folders: "))
  assert.equal(fs.readFileSync(path.join(s.current, "dualinput-desktop.exe"), "utf8"), "staged build")
})

test("the MCP programs swap where their bytes differ, and the running server stops", async (t) => {
  const dir = temp(t)
  const bin = path.join(dir, "extension", "bin")
  const mcp = path.join(dir, "mcp")
  write(bin, { "dualinput-mcp-launcher.exe": "launcher", "dualinput-mcp-server.exe": "new server", "dualinput-profile-builder.exe": "new builder" })
  write(mcp, { "dualinput-mcp-launcher.exe": "launcher", "1.2.3/dualinput-mcp-server.exe.old": "from a switch before" })
  // The server before runs, as an AI session's launcher would have started it, and so does one
  // of another release, which a launcher downloaded for an installed core.
  const server = await startFake(t, path.join(mcp, "1.2.3", "dualinput-mcp-server.exe"))
  const exited = once(server, "exit")
  const another = await startFake(t, path.join(mcp, "1.1.0", "dualinput-mcp-server.exe"))

  const swap = swapMcpPrograms(bin, mcp, "1.2.3")
  assert.deepEqual(swap.same, [path.join(mcp, "dualinput-mcp-launcher.exe")])
  assert.deepEqual(swap.swapped, [path.join(mcp, "1.2.3", "dualinput-mcp-server.exe"), path.join(mcp, "1.2.3", "dualinput-profile-builder.exe")])
  assert.deepEqual(swap.stopped, [{ pid: server.pid, name: "dualinput-mcp-server.exe" }])
  await exited
  assert.equal(another.exitCode, null, "the other release's server keeps running")
  assert.equal(fs.readFileSync(path.join(mcp, "1.2.3", "dualinput-mcp-server.exe"), "utf8"), "new server")
  assert.equal(fs.readFileSync(path.join(mcp, "1.2.3", "dualinput-profile-builder.exe"), "utf8"), "new builder")
  // PING.EXE's bytes, which ran as the server before.
  assert.equal(fs.readFileSync(path.join(mcp, "1.2.3", "dualinput-mcp-server.exe.old")).subarray(0, 2).toString(), "MZ")
})

test("a launcher goes aside under a stamped name while the one a switch before left still runs", async (t) => {
  const dir = temp(t)
  const bin = path.join(dir, "extension", "bin")
  const mcp = path.join(dir, "mcp")
  write(bin, { "dualinput-mcp-launcher.exe": "new launcher", "dualinput-mcp-server.exe": "server", "dualinput-profile-builder.exe": "builder" })
  write(mcp, { "dualinput-mcp-launcher.exe": "launcher", "1.2.3/dualinput-mcp-server.exe": "server", "1.2.3/dualinput-profile-builder.exe": "builder" })
  // A launcher a switch before put aside, which its AI session still runs.
  const launcher = path.join(mcp, "dualinput-mcp-launcher.exe")
  const running = await startFake(t, path.join(dir, "start", "dualinput-mcp-launcher.exe"))
  fs.renameSync(path.join(dir, "start", "dualinput-mcp-launcher.exe"), `${launcher}.old`)
  // Windows shows a program whose file moved while it runs at the path it started from.
  assert.deepEqual(processesIn(path.join(dir, "start")), [{ pid: running.pid, name: "dualinput-mcp-launcher.exe" }])
  assert.deepEqual(processesIn(mcp), [])

  const swap = swapMcpPrograms(bin, mcp, "1.2.3", "20261203210000")
  assert.deepEqual(swap.swapped, [launcher])
  assert.deepEqual(swap.stopped, [], "a launcher alone stops no server")
  assert.equal(fs.readFileSync(launcher, "utf8"), "new launcher")
  assert.equal(fs.readFileSync(`${launcher}.20261203210000.old`, "utf8"), "launcher")
  assert.equal(running.exitCode, null, "the old launcher keeps running")
})
