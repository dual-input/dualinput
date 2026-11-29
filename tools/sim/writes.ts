// Writes in the sim, for one session with someone at the sim: a `K:` event's values as
// calculator code, a function's `expect()`, and a `Z:` variable, each run through Run and read
// back. The real core hosts a session alone, first in the Cessna 172 Classic, then in the Black
// Square Baron 58P, and the script plays the profile extension's language server, `serve`,
// through the bench's fake (tools/bench/serve.ts), with the tree's profile for each aircraft open.
// It runs each case's entry to a value and back, reads what landed in the live value of the
// entry's `read:` name, and writes report.txt in the run's folder.
//
//   node tools/build.ts install                     with the sim closed
//   node tools/bench.ts authoring                   once, so target/bench holds this tree
//   cargo build --release -p dualinput-core
//   node tools/sim/writes.ts --core target/release/dualinput-core.exe
//
// Then start the sim and load the C172 Classic cold and dark at a stand; the script says each step
// aloud, and asks for the Baron once the C172's cases are done. Keys:
//   Page Up     skips a step the script waits on
//   q           stops the core, replays its recording, and ends

import { spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"

import type { AuthoringSlice } from "../../src/engines/messages/ts/authoring/AuthoringSlice.ts"
import type { OpenBundle } from "../../src/engines/messages/ts/authoring/OpenBundle.ts"
import type { SessionSlice } from "../../src/engines/messages/ts/session/SessionSlice.ts"
import type { SimSlice } from "../../src/engines/messages/ts/sim/SimSlice.ts"
import { BenchNetwork } from "../bench/network.ts"
import { builtHashes, runBuilder } from "../bench/profiles.ts"
import { FakeServe, number, openNames } from "../bench/serve.ts"
import { ROOT } from "../lib/repo.ts"
import { Failed, main } from "../lib/run.ts"
import { desktop, type Desktop } from "./desktop.ts"
import { Guide } from "./guide.ts"

const OUT = path.join(ROOT, "target", "bench", "release-with-checks")

/** How long a Run's value has to show in its entry's live value. */
const LANDS_WITHIN_MS = 3_000

/** One aircraft's part: its profile, how its loaded path reads, and its cases. */
type Part = { aircraft: string; words: string; profile: string; path: RegExp; cases: Case[] }

/**
 * One case: an entry run to each of `to` in turn, from whatever it reads, then back to its first
 * reading, each landing when the live value of `read`, the entry's `read:` name, is what `lands`
 * gives for the value run.
 */
type Case = { what: string; entry: string; read: string; to: (first: number) => number[]; lands?: (v: number) => number }

/** The other end of a switch that reads 0 or 1. */
const flipped = (first: number) => [first > 0.5 ? 0 : 1]

/**
 * Where the 58P's heading-bug preset puts a value: the nearest 1/16,384th of a turn, as its
 * entry's `expect()` says in profiles/aircraft/bksq-baronpro.yaml, so change both together.
 */
const bugStep = (v: number) => {
  const turn = 16384
  return ((Math.round((((v % 360) + 360) % 360) * turn / 360) % turn) * 360) / turn
}

const PARTS: Part[] = [
  {
    aircraft: "the C172",
    words: "load a flight in the Cessna 172 Classic, the one with steam gauges, on the ground at a stand, cold and dark, and press Ready to fly.",
    profile: path.join(ROOT, "profiles", "aircraft", "asobo-c172sp.yaml"),
    path: /asobo_c172sp(?!_g1000)/i,
    cases: [
      // A K: event with two values, sent as calculator code from our module, which the C172's
      // covers take where they ignore one sent through SimConnect.
      { what: "the pitot cover, written K('COVER_SET', 2, value)", entry: "pitot_cover", read: "A('COVER ON:2', 'Bool')", to: flipped },
      // The altimeter's values in the SDK's order, the setting then the index, and its function's
      // expect() in sixteenths of a millibar, which the entry in
      // profiles/aircraft/asobo-c172sp.yaml rounds to, so change both together.
      {
        what: "the altimeter, written K('KOHLSMAN_SET', sixteenths, 0) with expect()",
        entry: "altimeter",
        read: "A('KOHLSMAN SETTING MB:0', 'Millibars')",
        to: () => [1020.5, 1013.2],
        lands: (v) => Math.round(v * 16) / 16,
      },
      // A Z: variable, read and written.
      { what: "the cargo door, read and written Z('Anim_CARGO_LEFT_Position')", entry: "cargo_door", read: "Z('Anim_CARGO_LEFT_Position')", to: (first) => [first > 50 ? 0 : 100] },
    ],
  },
  {
    aircraft: "the Baron",
    words: "load a flight in the Black Square Baron 58P on the ground at a stand, cold and dark, and press Ready to fly.",
    profile: path.join(ROOT, "profiles", "aircraft", "bksq-baronpro.yaml"),
    path: /baronpro/i,
    cases: [
      // A breaker through a two-value event and a circuit switch through a one-value event, each
      // as calculator code.
      { what: "the landing gear relay breaker, through K('ELECTRICAL_BUS_TO_BUS_CONNECTION_TOGGLE', 2, 6)", entry: "breaker_gear_relay", read: "L('var_Breaker_LandingGearRelay_readonly')", to: flipped },
      { what: "COM 1 power, through K('ELECTRICAL_CIRCUIT_TOGGLE', 63)", entry: "com1_power", read: "A('CIRCUIT SWITCH ON:63', 'Bool')", to: flipped },
      // A negative value as calculator code, in the trim's 1/16,383rds that the entry in
      // profiles/aircraft/bksq-baronpro.yaml turns a percent into, so change both together.
      { what: "the elevator trim to a negative value", entry: "elevator_trim", read: "A('ELEVATOR TRIM PCT', 'Percent')", to: () => [-20], lands: (v) => Math.round(v * 163.83) / 163.83 },
      // A function whose expect() says what the bug will read once the preset rounds it.
      { what: "the heading bug, with expect()", entry: "heading_bug", read: "A('AUTOPILOT HEADING LOCK DIR:1', 'Degrees')", to: () => [100, 253], lands: bugStep },
    ],
  },
]

type Session = { serve: FakeServe; real: Desktop; guide: Guide; say: (line: string, aloud?: boolean) => void; result: (ok: boolean, line: string) => void; skip: (what: string) => void }

main(() => {
  const args = process.argv.slice(2)
  if (args.length !== 2 || args[0] !== "--core") throw new Failed("usage: node tools/sim/writes.ts --core <program>")
  const core = path.resolve(args[1]!)
  if (!fs.existsSync(core)) throw new Failed(`there's no core at ${core}`)
  run(core).catch((error: Error) => {
    console.error(`\n${error.message}`)
    process.exit(1)
  })
})

async function run(program: string): Promise<void> {
  process.env.DUALINPUT_BENCH_BUILDER = path.join(OUT, "dualinput-profile-builder.exe")
  process.env.DUALINPUT_BENCH_PROFILES = path.join(ROOT, "target", "bench", "profiles")
  const started = new Date().toISOString().slice(0, 19).replace("T", "_").replaceAll(":", "-")
  const folder = path.join(ROOT, "target", "sim", "runs", `${started}-writes`)
  fs.mkdirSync(folder, { recursive: true })
  const report = path.join(folder, "report.txt")
  const guide = await Guide.start()
  const failures: string[] = []
  const skipped: string[] = []
  let passed = 0
  const say = (line: string, aloud = false) => {
    console.log(line)
    fs.appendFileSync(report, `${line}\n`)
    if (aloud) guide.say(line)
  }
  const result = (ok: boolean, line: string) => {
    say(`${ok ? "PASSED" : "FAILED"}: ${line}`)
    if (ok) {
      passed++
      guide.pass()
    } else {
      failures.push(line)
      guide.fail()
    }
  }
  const skip = (what: string) => {
    say(`SKIPPED: ${what}`)
    skipped.push(what)
  }
  say(`A write's value, its expressions, and expect() in the sim, from ${started}, with the core ${program}`)

  const net = await BenchNetwork.start(1)
  const data = path.join(folder, "core")
  fs.mkdirSync(data, { recursive: true })
  fs.writeFileSync(path.join(data, "settings.json"), JSON.stringify({ ...net.core().settings, "session.name": "Pilot" }, null, 2))
  const out = fs.openSync(`${data}-output.txt`, "w")
  const child = spawn(program, ["--data", data], { stdio: ["ignore", out, out] })
  await until(() => (fs.existsSync(path.join(data, "port.json")) ? true : undefined), 30_000)
  const real = await desktop(data, ["session", "sim"])
  const serve = new FakeServe(data)
  watchKeys(say, child, program, data, async () => {
    serve.close()
    await net.stop().catch(() => {})
    guide.close()
  })
  await serve.ready()
  const c: Session = { serve, real, guide, say, result, skip }

  for (const [i, part] of PARTS.entries()) {
    say(`\n=== ${part.aircraft}`)
    // The profile's own bundle, which the tree's builder makes, as the extension's does from the open text.
    const built = path.join(folder, `bundle-${i}`)
    const hash = [...builtHashes(runBuilder(["build", part.profile, "--out", built])).values()][0]
    if (!hash) throw new Failed(`${path.relative(ROOT, part.profile)} didn't build`)
    const bundle: OpenBundle = { t: "built", text: fs.readFileSync(path.join(built, path.basename(part.profile)), "utf8") }
    if (!(await flying(c, part))) continue
    const refused = await serve.open(openNames(part.profile), bundle)
    if (refused !== null) throw new Failed(`the core refused authoring.open: ${refused}`)
    const { status } = await serve.state((s) => s.status.bundle.t !== "none" && s.status.profile !== null, "the open text's bundle taken or refused", 20_000)
    result(status.bundle.t === "loaded", `authoring loaded ${path.basename(part.profile)}'s bundle ${hash.slice(0, 12)}: ${JSON.stringify(status.bundle)}`)
    for (const one of part.cases) await runCase(c, one).catch((error: Error) => result(false, `${one.what} stopped: ${error.message}`))
    if (i + 1 < PARTS.length) await real.command("session.leave", null)
  }

  say("\n=== Results")
  say(`${passed} passed, ${failures.length} failed, ${skipped.length} skipped`)
  for (const line of failures) say(`  FAILED: ${line}`)
  for (const line of skipped) say(`  SKIPPED: ${line}`)
  say(`the report is ${path.relative(ROOT, report)}`)
  say("That's every case. Whoever runs the script stops it with q in its terminal, which replays the core's recording.", true)
}

/**
 * Waits for the pilot's flight in the part's aircraft, hosts a session alone, and presses Ready
 * through preflight's end, as a Run needs a session's flight. Returns false where the pilot
 * skipped the part with Page Up.
 */
async function flying(c: Session, part: Part): Promise<boolean> {
  const sim = () => c.real.slice<SimSlice>("sim")
  const there = () => sim()?.stage === "flying" && part.path.test(sim()?.aircraft?.path ?? "")
  if (!there()) c.say(`Start the sim if it isn't running, ${part.words} Page Up skips ${part.aircraft}.`, true)
  c.guide.skipped()
  // An aircraft can go back to loading in its first seconds, so the flight counts as loaded once
  // it has flown for 15s straight (measured on MSFS 2024, 2026-11-09, record/areas/sync/log.md,
  // "Stage 14's session in the sim passed in four aircraft, and no aircraft took an H: event our
  // module fired").
  for (let since = Date.now(); !there() || Date.now() - since < 15_000; await sleep(250)) {
    if (c.guide.skipped()) {
      c.skip(`${part.aircraft}, with Page Up`)
      return false
    }
    if (!there()) since = Date.now()
  }
  c.say(`the sim is flying ${sim()!.aircraft!.path}; hosting a session alone`)
  const session = () => c.real.slice<SessionSlice>("session")
  // The slice can still show the session the last part left, until the core takes the leave.
  await until(() => (session()?.held === false ? true : undefined), 15_000)
  await c.real.command("session.host", null)
  await until(() => (session()?.held && typeof session()?.code === "string" ? true : undefined), 30_000)
  const mine = () => session()?.members.find((m) => m.pilot === session()?.me)
  await until(() => (mine()?.in_flight === true && session()?.ready?.length === 0 ? true : undefined), 90_000)
  await c.real.command("session.ready", { on: true })
  await until(() => (session()?.preflight.phase === "ended" ? true : undefined), 15_000)
  c.say("preflight ended; the cases run now, with no one at the controls", true)
  return true
}

/** Runs one case's entry to each value and back to where it began, each landing in its `read:` name's live value. */
async function runCase(c: Session, one: Case): Promise<void> {
  const lands = one.lands ?? ((v: number) => v)
  const first = await c.serve
    .state((s) => numberIn(s, one.read) !== undefined, `${one.read}'s first reading`, 10_000)
    .then((s) => numberIn(s, one.read)!)
  const values = [...one.to(first), lands(first)]
  for (const v of values) {
    const answer = await c.serve.run(one.entry, number(v))
    if (answer !== null) {
      c.result(false, `${one.what}, to ${fmt(v)}: the core refused the Run: ${answer}`)
      return
    }
    const want = lands(v)
    const from = c.serve.slices.length
    const landed = await c.serve
      .state((s) => near(numberIn(s, one.read), want), `${one.read} at ${fmt(want)}`, LANDS_WITHIN_MS)
      .then(() => true)
      .catch(() => false)
    const seen = [...new Set(c.serve.slices.slice(from).map((s) => numberIn(s.value, one.read)).filter((x) => x !== undefined).map((x) => fmt(x!)))]
    const outcome = c.serve.slice()?.last?.outcome
    c.result(
      landed,
      `${one.what}, from ${fmt(first)} to ${fmt(v)}: ${landed ? `read ${fmt(want)}` : `read ${fmt(numberIn(c.serve.slice(), one.read) ?? null)}, not ${fmt(want)}, within ${LANDS_WITHIN_MS / 1000}s`}; the readings on the way were ${seen.join(", ") || "none"}, and Run said ${JSON.stringify(outcome)}`,
    )
  }
}

/** Within float32's precision, as the engine compares a reading with a write. */
function near(got: number | undefined, want: number): boolean {
  return got !== undefined && Math.abs(got - want) <= Math.max(1e-4, Math.abs(want) * 1e-6)
}

function numberIn(s: AuthoringSlice | undefined, name: string): number | undefined {
  const got = s?.names.find((n) => n.name === name)?.got
  return got?.t === "value" && got.value.as === "number" ? got.value.value : undefined
}

function fmt(v: number | null): string {
  return v === null ? "nothing" : String(Number(v.toFixed(6)))
}

async function until<T>(get: () => T | undefined, ms: number): Promise<T> {
  const started = Date.now()
  for (;;) {
    const value = get()
    if (value !== undefined) return value
    if (Date.now() - started > ms) throw new Failed(`gave up after ${ms / 1000}s`)
    await sleep(100)
  }
}

function watchKeys(say: (line: string) => void, child: ReturnType<typeof spawn>, program: string, data: string, end: () => Promise<void>): void {
  process.stdin.setRawMode(true)
  process.stdin.resume()
  process.stdin.on("data", async (key: Buffer) => {
    if (key.toString("utf8") !== "q" && key.toString("utf8") !== "\u0003") return
    await end()
    child.kill()
    await sleep(1_000)
    const recordings = path.join(data, "recordings")
    const run = fs.existsSync(recordings) ? fs.readdirSync(recordings).sort().at(-1) : undefined
    const recording = run && path.join(recordings, run, "inputs.zst")
    if (recording && fs.existsSync(recording)) {
      const replayed = spawnSync(program, ["replay", recording], { encoding: "utf8" })
      say(`the core's replay: ${(replayed.stdout + replayed.stderr).trim()}`)
    }
    process.exit(0)
  })
}
