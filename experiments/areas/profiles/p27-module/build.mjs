/*
 * Builds p27's module with cargo-msfs, as tools/lib/module.ts builds ours, and
 * packages it as dualinput-p27, with p03's manifest.json and layout.json.
 *
 *   node experiments/areas/profiles/p27-module/build.mjs [--install | --uninstall]
 *
 * --install copies the package into the Community folder, and --uninstall deletes
 * that copy. Both refuse while the sim is running, because the sim reads packages
 * only at boot.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

import { REPO } from "../../../tools/results.mjs"

const HERE = path.join(REPO, "experiments", "areas", "profiles", "p27-module")
const BUILD = path.join(HERE, "build")
const PKG = "dualinput-p27"

function community() {
  const running = execFileSync("tasklist", ["/FI", "IMAGENAME eq FlightSimulator2024.exe", "/NH"], { encoding: "utf8" }).includes("FlightSimulator2024.exe")
  if (running) { console.log("refused: the sim is running, and reads packages only at boot"); process.exit(1) }
  const cfg = fs.readFileSync(path.join(process.env.APPDATA, "Microsoft Flight Simulator 2024", "UserCfg.opt"), "utf8")
  const root = /InstalledPackagesPath\s+"([^"]+)"/.exec(cfg)?.[1]
  if (!root) { console.log("refused: no InstalledPackagesPath in UserCfg.opt"); process.exit(1) }
  return path.join(root, "Community", PKG)
}

if (process.argv.includes("--uninstall")) {
  const dest = community()
  fs.rmSync(dest, { recursive: true, force: true })
  console.log(`deleted ${dest}`)
  process.exit(0)
}

fs.rmSync(BUILD, { recursive: true, force: true })
const dir = path.join(BUILD, PKG)
fs.mkdirSync(path.join(dir, "modules"), { recursive: true })
const wasm = path.join(BUILD, `${PKG}.wasm`)
execFileSync("cargo-msfs", ["build", "msfs2024", "-i", HERE, "-o", wasm], { stdio: "inherit" })
const exports = WebAssembly.Module.exports(new WebAssembly.Module(fs.readFileSync(wasm))).map((e) => e.name)
const missing = ["module_init", "module_deinit", "Update_StandAlone"].filter((e) => !exports.includes(e))
if (missing.length) { console.log(`missing exports: ${missing.join(", ")}`); process.exit(1) }

const rel = `modules/${PKG}.wasm`
const size = fs.statSync(wasm).size
fs.copyFileSync(wasm, path.join(dir, rel))
fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({
  dependencies: [],
  content_type: "MISC",
  title: "Dual Input p27 O: variable probe",
  manufacturer: "",
  creator: "Dual Input",
  package_version: "0.1.0",
  minimum_game_version: "1.8.14",
  export_type: "Community",
  builder: "Microsoft Flight Simulator 2024",
  package_order_hint: "",
  release_notes: { neutral: { LastUpdate: "", OlderHistory: "" } },
  total_package_size: String(size),
}, null, 2) + "\n")
// The date is a Windows FILETIME, past Number.MAX_SAFE_INTEGER, so it's written
// from a BigInt as a bare number (fsc-editor, link/tools/layout.mjs).
const filetime = ((BigInt(Date.now()) + 11644473600000n) * 10000n).toString()
fs.writeFileSync(path.join(dir, "layout.json"), `{\n  "content": [\n    {\n      "path": "${rel}",\n      "size": ${size},\n      "date": ${filetime}\n    }\n  ]\n}\n`)
console.log(`packaged ${PKG}, ${size} bytes, in ${path.relative(REPO, dir)}`)

if (process.argv.includes("--install")) {
  const dest = community()
  fs.rmSync(dest, { recursive: true, force: true })
  fs.cpSync(dir, dest, { recursive: true })
  console.log(`installed ${dest}`)
}
