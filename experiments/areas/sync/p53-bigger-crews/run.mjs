// p53: does a session of 3 to 25 pilots work? Each pilot is a bench core with a stand-in sim, all on
// one PC, through the bench's own relay, so it shows what Dual Input does, and nothing of five real
// sims or five home networks.
//
//   node tools/bench.ts build target/bench-programs     once, for the programs
//   node tools/bench.ts --programs target/bench-programs killed-core     once, for the test profiles
//   node experiments/areas/sync/p53-bigger-crews/run.mjs <part> [crew] [pattern]
//
// The parts: session (join, changes, control to each, leaving, a late joiner), clash (one control
// changed by all at once, on the real state sync), leaving (a pilot leaves at a bad moment), crashes
// (Dual Input crashes on one PC or two), and flight (aircraft in formation, then the busiest traffic
// through the relay, which has to run with nothing else on the PC). `crew` is 5 unless given, and
// counts in session and flight. `pattern` picks tests by name.
//
// Each part runs on a bench scenario's own helpers, the text above its first test, so it follows
// the bench as that changes.

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

const ROOT = path.join(import.meta.dirname, "..", "..", "..", "..")
const HELPERS = { session: "cockpit", leaving: "cockpit", crashes: "cockpit", clash: "state-sync", flight: "flight-model" }

const [part, crew = "5", pattern] = process.argv.slice(2)
const scenario = HELPERS[part]
if (!scenario) throw new Error(`name a part: ${Object.keys(HELPERS).join(", ")}`)

const helpers = fs.readFileSync(path.join(ROOT, "tools", "bench", "scenarios", `${scenario}.ts`), "utf8").split(/\r?\ntest\(/)[0]
const text = `${helpers.replace('import { test } from "node:test"', 'import { test, type TestContext } from "node:test"')}\n${fs.readFileSync(path.join(import.meta.dirname, `${part}.ts`), "utf8")}`
// The joined file sits three folders down, in target/tmp/p53, as a scenario sits in tools/bench/scenarios.
const folder = path.join(ROOT, "target", "tmp", "p53")
fs.mkdirSync(folder, { recursive: true })
const file = path.join(folder, `${part}.ts`)
fs.writeFileSync(file, text.replaceAll('"../', '"../../../tools/bench/').replaceAll('"../../../tools/bench/../../src/', '"../../../src/'))

const programs = path.join(ROOT, "target", "bench-programs")
const env = {
  ...process.env,
  CREW: crew,
  DUALINPUT_BENCH_CORE: path.join(programs, "dualinput-core.exe"),
  DUALINPUT_BENCH_STAND_IN_HELPER: path.join(programs, "stand-in-core-helper.exe"),
  DUALINPUT_BENCH_RELAY: path.join(programs, "bench-relay.exe"),
  DUALINPUT_BENCH_BUILDER: path.join(programs, "dualinput-profile-builder.exe"),
  DUALINPUT_BENCH_PROFILES: path.join(ROOT, "target", "bench", "profiles"),
}
const names = pattern ? [`--test-name-pattern=${pattern}`] : []
process.exitCode = spawnSync(process.execPath, ["--test", "--test-concurrency=1", "--test-force-exit", "--test-reporter=spec", ...names, file], { cwd: ROOT, env, stdio: "inherit" }).status ?? 1
