// Builds every program and package the tree holds: the programs `cargo build` builds, then
// our WASM module, which only cargo-msfs builds, our code in the sim, which esbuild builds
// and the Coherent GT check checks, and our package for the sim's Community folder, in
// target/sim-package/dualinput. It first checks that the installed MSFS SDK is the version
// msfs-sdk.txt names, so no build uses another, and that the sim's stock files our copies
// start from are the ones in src/sim-package/stock/. When you add a program or package that
// `cargo build` doesn't build, add its build here
// (record/areas/architecture/02-code-map.md, "Building every target").
//
//   node tools/build.ts
//   node tools/build.ts install
//   node tools/build.ts release
//   node tools/build.ts extension
//   node tools/build.ts stage
//   node tools/build.ts switch
//
// `install` then copies the package into each of the sim's Community folders, and refuses
// while the sim runs. Only an installed desktop app writes our package there otherwise, and
// it doesn't copy a rebuild in, since a rebuild keeps the version
// (record/areas/build/01-the-build.md, "Our package").
//
// `release` then builds the programs a release ships with Cargo's release profile, and lays out
// the folder Setup.exe installs as `current\` in target/release-folder, which
// `node tools/release.ts pack` packs (record/areas/build/01-the-build.md, "What a release
// holds"), and packs the profile extension as `extension` does.
//
// `extension` builds only the profile extension, the VS Code extension for writing profiles: the
// profile builder with Cargo's release profile, since the extension's language server is its
// `serve`, then the extension's own code and its Dual Input panel's webview, packed as
// target/profile-extension/dualinput-profiles-<version>.vsix
// (record/areas/profiles/03-the-extension.md, "Packing and publishing"). Neither needs the SDK,
// so a profile's author or a developer working on the format can build it from a tree that
// lacks one.
//
// `stage` and `switch` rebuild a developer's running setup: the dev app, run from
// target/release-folder, our package in Community, and the extension with its MCP programs.
// `stage` builds what `release` builds, into target/release-folder-next, and touches nothing
// that runs, so the app and the sim keep running through it. It ends by saying whether our
// package differs from the copy in Community. `switch` then takes a few seconds: it installs the
// package only when it changed, installs the extension in VS Code, swaps the MCP programs in
// %APPDATA%\DualInput\mcp\, and renames the staged folder in. It refuses while the dev app runs,
// and while the sim runs when the package changed (tools/lib/dev-build.ts).

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

import { extensionIcon, languageIcons } from "./icons.ts"
import { buildPrograms, MCP_SERVER } from "./lib/cargo.ts"
import { buildDesktopPages, DESKTOP } from "./lib/desktop-pages.ts"
import { installedCopies, NEXT_RELEASE_FOLDER, OLD_RELEASE_FOLDER, packageChanged, packageLine, readyToSwitch, swapFolders, swapMcpPrograms } from "./lib/dev-build.ts"
import { install, refuseWhileSimRuns, SIM_PROCESS, userCfgs } from "./lib/install.ts"
import { writeMessageTypes } from "./lib/messages.ts"
import { buildModule } from "./lib/module.ts"
import { layOutPackage, PACKAGE, PACKAGE_NAME, workspaceVersion } from "./lib/package.ts"
import { buildPages, checkPages } from "./lib/pages.ts"
import { panelCompileProblem } from "./lib/panel.ts"
import { EXTENSION_PACKAGE, extensionId, extensionVsix, packProfileExtension } from "./lib/profile-extension.ts"
import { layOutRelease, RELEASE_FOLDER } from "./lib/release.ts"
import { fromRoot } from "./lib/repo.ts"
import { Failed, main, output, run } from "./lib/run.ts"
import { requireSdk } from "./lib/sdk.ts"
import { checkStock } from "./lib/stock.ts"

const STEPS = ["install", "release", "extension", "stage", "switch"]

main(async () => {
  const args = process.argv.slice(2)
  const step = args.length === 1 && STEPS.includes(args[0]!) ? args[0] : undefined
  if (args.length && !step) throw new Failed(`unknown arguments: ${args.join(" ")}; run node tools/build.ts [${STEPS.join("|")}]`)
  if (step === "extension") return buildExtension()
  if (step === "switch") return switchIn()
  // A stage that fails partway leaves nothing staged, so `switch` can't put an older build in.
  if (step === "stage") fs.rmSync(NEXT_RELEASE_FOLDER, { recursive: true, force: true })

  requireSdk()
  checkStock()
  // A definition edited with no compile after it would fly the old panel with no word.
  const panel = panelCompileProblem()
  if (panel) throw new Failed(panel)
  // An install refuses before it builds, so a developer with the sim open doesn't wait out a
  // build for nothing, and again before it copies, since the sim may start during the build.
  if (step === "install") refuseWhileSimRuns()
  writeMessageTypes()
  await buildDesktopPages()
  run("cargo", ["build"])
  run("cargo", ["build"], { cwd: DESKTOP })
  run("cargo", ["build"], { cwd: MCP_SERVER })
  const pages = await buildPages()
  checkPages(pages)
  layOutPackage(buildModule(), pages)
  console.log(`laid out our package in ${PACKAGE}`)

  if (step === "install") {
    for (const copy of install(PACKAGE, userCfgs())) console.log(`installed our package in ${copy}`)
  }
  if (step === "release") {
    buildRelease(RELEASE_FOLDER)
    console.log(`laid out the release in ${RELEASE_FOLDER}; pack it with node tools/release.ts pack`)
    await buildExtension()
  }
  if (step === "stage") {
    buildRelease(NEXT_RELEASE_FOLDER)
    console.log(`staged the release in ${NEXT_RELEASE_FOLDER}`)
    await buildExtension()
    console.log(packageLine(installedCopies(PACKAGE, userCfgs())))
  }
})

/** Builds the programs a release ships with Cargo's release profile, and lays them out with our package in `folder`. */
function buildRelease(folder: string): void {
  const { "dualinput-core": core, "dualinput-core-helper": helper } = buildPrograms(
    ["--release", "-p", "dualinput-core", "-p", "dualinput-core-helper"],
    ["dualinput-core", "dualinput-core-helper"],
  )
  const { "dualinput-desktop": desktop } = buildPrograms(["--release"], ["dualinput-desktop"], DESKTOP)
  // The sim edge's build script copies the SDK's SimConnect.dll beside the core it builds.
  layOutRelease({ desktop, core, helper, simConnect: path.join(path.dirname(core), "SimConnect.dll") }, PACKAGE, folder)
}

async function buildExtension(): Promise<void> {
  const built = buildPrograms(
    ["--release", "-p", "dualinput-profile-builder", "-p", "dualinput-mcp-launcher"],
    ["dualinput-profile-builder", "dualinput-mcp-launcher"],
  )
  const { "dualinput-mcp-server": server } = buildPrograms(["--release"], ["dualinput-mcp-server"], MCP_SERVER)
  const programs = { builder: built["dualinput-profile-builder"], server, launcher: built["dualinput-mcp-launcher"] }
  const vsix = await packProfileExtension(programs, await extensionIcon(), languageIcons())
  console.log(`packed the profile extension in ${fromRoot(vsix)}`)
}

/**
 * Puts what `stage` built in place of the running setup's, as the header above describes. Each
 * step leaves what's already in place as it is, and the release folder renames in last, so
 * running it again after a step failed finishes the switch from the same staged build.
 */
function switchIn(): void {
  const vsix = extensionVsix(EXTENSION_PACKAGE)
  const cfgs = userCfgs()
  const copies = readyToSwitch({ current: RELEASE_FOLDER, next: NEXT_RELEASE_FOLDER, old: OLD_RELEASE_FOLDER, vsix, cfgs, simProcess: SIM_PROCESS })

  if (packageChanged(copies)) {
    for (const copy of install(path.join(NEXT_RELEASE_FOLDER, PACKAGE_NAME), cfgs)) console.log(`installed our package in ${copy}`)
  } else if (copies.length) {
    console.log("left our package in Community as it was, since the staged one is the same")
  }

  // VS Code's `code` is a .cmd file, which Node starts only through a shell.
  const code = (args: string[]) => ["/c", "code", ...args]
  // `root` in tools/profile-builder/src/serve/mcp.rs names the same folder, in the core's data
  // folder, so change both together.
  const mcp = path.join(process.env.APPDATA ?? "", "DualInput", "mcp")
  if (spawnSync("cmd", ["/c", "where", "code"], { stdio: "ignore" }).status !== 0) {
    console.log("installed no extension and swapped no MCP program, since VS Code's code isn't on the PATH")
  } else {
    run("cmd", code(["--install-extension", vsix, "--force"]))
    if (!fs.existsSync(mcp)) {
      console.log(`swapped no MCP program, since ${mcp} doesn't exist; the Dual Input panel's setup makes it`)
    } else {
      // `--locate-extension` isn't in `code --help`, but VS Code 1.148 prints the installed folder.
      const installed = output("cmd", code(["--locate-extension", extensionId()])).trim()
      const swap = swapMcpPrograms(path.join(installed, "bin"), mcp, workspaceVersion())
      for (const file of swap.swapped) console.log(`swapped ${file}`)
      for (const file of swap.same) console.log(`kept ${file}, which is the same`)
      for (const r of swap.stopped) console.log(`stopped ${r.name} (pid ${r.pid}); its launcher starts the new one at the next request`)
    }
  }

  swapFolders(RELEASE_FOLDER, NEXT_RELEASE_FOLDER, OLD_RELEASE_FOLDER)
  console.log(`switched ${fromRoot(RELEASE_FOLDER)} to the staged build, and kept the one before in ${fromRoot(OLD_RELEASE_FOLDER)}`)
  console.log("start the dev app, and run Developer: Reload Window in VS Code, so the extension and its language server run the new build")
}
