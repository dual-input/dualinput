// Go to's cases in the sim, in one session with someone at the sim (record/areas/session/02-units.md,
// "Go to"; record/areas/interface/log.md, "The world map's search takes coordinates"): Join now from
// Free flight's world map with the pilot flying parked cold and dark, then with their engines
// running, then in the air. Each time, the world map starts the joiner at the pilot flying's
// coordinates, in the start their engines and the ground call for, and flight-model sync puts the
// aircraft at the pilot flying's at once, heading and altitude included, during the Ready to fly
// cutscene. A bench core plays the pilot flying, James, in a Baron 58P on a stand-in sim on KSFO's
// apron, and the real core, built from this tree, joins James's session as Adam. It writes the
// report to report.txt in the run's folder.
//
//   node tools/build.ts install                   with the sim closed, so our package holds this
//                                                  tree's menu script and WASM module
//   node tools/bench.ts go-to                     once, so target/bench holds this tree's bench core
//   node tools/sim/go-to.ts --core <program>     the real core, built from this tree
//
// Then start the sim; the script says each step aloud, beeps high for a pass and low for a fail,
// and Page Up skips the step it waits on. Keys in the terminal:
//   q   stops both cores, replays the real core's recording, and ends

import { spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"

import type { GoToSlice } from "../../src/engines/messages/ts/go-to/GoToSlice.ts"
import { BenchRun, type Core } from "../bench/cores.ts"
import { BARON, load } from "../bench/flights.ts"
import { BenchNetwork, host } from "../bench/network.ts"
import { ROOT } from "../lib/repo.ts"
import { Failed, main } from "../lib/run.ts"
import { desktop, type Desktop } from "./desktop.ts"
import { Guide } from "./guide.ts"
import { evaluate, listPages } from "./inspector.ts"

const BENCH = path.join(ROOT, "target", "bench", "release-with-checks")
process.env.DUALINPUT_BENCH_CORE = path.join(BENCH, "dualinput-core.exe")
process.env.DUALINPUT_BENCH_STAND_IN_HELPER = path.join(BENCH, "stand-in-core-helper.exe")
process.env.DUALINPUT_BENCH_RELAY = path.join(BENCH, "bench-relay.exe")
process.env.DUALINPUT_BENCH_BUILDER = path.join(BENCH, "dualinput-profile-builder.exe")
process.env.DUALINPUT_BENCH_PROFILES = path.join(ROOT, "target", "bench", "profiles")

/**
 * James's spot, on KSFO's apron, where the world map started a C172 0.21m from these coordinates
 * (measured on MSFS 2024, 2026-12-06, record/areas/interface/log.md, "The world map's search takes
 * coordinates").
 */
const SPOT = { lat: 37.620144, lon: -122.396131 }
/**
 * James's altitude parked, in feet: the ground about 13ft up, from p42's airborne start nearby,
 * which read 1,529.3ft against 1,516.3ft above the ground, and the Baron's 3.29ft above the ground
 * parked (measured on MSFS 2024, 2026-10-03). The ground at the spot itself is unmeasured, so the
 * report gives Adam's height above it.
 */
const PARKED_FT = 16.3
/** James's heading, true, in degrees: not the 111° the world map gave the C172 there, so placing the aircraft turns it. */
const HEADING = 300
const AIRBORNE_FT = 3_000

/** The Baron 58P's `A:TITLE`, as p10 read it, and the livery that title names. */
const BARON_TITLE = "Black Square Baron 58P Professional N515MR"
const BARON_LIVERY = "N515MR"

/** Adam's aircraft as a cockpit panel reads it. */
type Read = { lat: number; lon: number; altFt: number; aglFt: number; onGround: number; headingTrue: number; combustion: number[]; camera: number }

const READ = `(function () {
  var v = function (n, u) { return SimVar.GetSimVarValue(n, u); };
  return { lat: v("PLANE LATITUDE", "degrees"), lon: v("PLANE LONGITUDE", "degrees"), altFt: v("PLANE ALTITUDE", "feet"),
    aglFt: v("PLANE ALT ABOVE GROUND", "feet"), onGround: v("SIM ON GROUND", "bool"), headingTrue: v("PLANE HEADING DEGREES TRUE", "degrees"),
    combustion: [v("GENERAL ENG COMBUSTION:1", "bool"), v("GENERAL ENG COMBUSTION:2", "bool")], camera: v("CAMERA STATE", "number") };
})()`

main(() => {
  const args = process.argv.slice(2)
  if (args.length !== 2 || args[0] !== "--core") throw new Failed("usage: node tools/sim/go-to.ts --core <program>")
  const program = path.resolve(args[1]!)
  if (!fs.existsSync(program)) throw new Failed(`there's no core at ${program}`)
  run(program).catch((error: Error) => {
    console.error(`\n${error.message}`)
    process.exit(1)
  })
})

type Session = { guide: Guide; data: string; adam: Desktop; james: Core; say: (line: string, aloud?: boolean) => void; result: (ok: boolean, line: string) => void }

async function run(program: string): Promise<void> {
  const started = new Date().toISOString().slice(0, 19).replace("T", "_").replaceAll(":", "-")
  const folder = path.join(ROOT, "target", "sim", "runs", `${started}-go-to`)
  const data = path.join(folder, "core")
  fs.mkdirSync(data, { recursive: true })
  const report = path.join(folder, "report.txt")
  const guide = await Guide.start()
  const say = (line: string, aloud = false) => {
    console.log(line)
    fs.appendFileSync(report, `${line}\n`)
    if (aloud) guide.say(line)
  }
  const result = (ok: boolean, line: string) => {
    say(`${ok ? "PASSED" : "FAILED"}: ${line}`)
    if (ok) guide.pass()
    else guide.fail()
  }

  // James, the pilot flying, on a bench core, parked cold and dark at the spot.
  const network = await BenchNetwork.start(1)
  const { settings } = network.core()
  const bench = new BenchRun("sim-go-to")
  const james = await bench.core("james", { settings })
  const stub = spawn("ping", ["-n", "86400", "127.0.0.1"], { stdio: "ignore" })
  james.act({ act: "watch", process: stub.pid! })
  await james.hear("stage Starting aircraft none")
  james.act({ act: "set", numbers: [["A:PLANE LATITUDE", SPOT.lat], ["A:PLANE LONGITUDE", SPOT.lon], ["A:PLANE ALTITUDE", PARKED_FT], ["A:PLANE HEADING DEGREES TRUE", HEADING]], texts: [] })
  await load(james, BARON, { title: BARON_TITLE, livery: BARON_LIVERY })
  const code = await host(james, "James")

  // Adam, the real core, with setup done, so the EFB app opens on home.
  fs.writeFileSync(path.join(data, "settings.json"), JSON.stringify({ ...settings, "session.name": "Adam", "app.setup-done": true, "app.guide-done": true }, null, 2))
  const out = fs.openSync(`${data}-output.txt`, "w")
  const child = spawn(program, ["--data", data], { stdio: ["ignore", out, out] })
  watchKeys(say, async () => {
    child.kill()
    await james.kill()
    stub.kill()
    await network.stop()
    guide.close()
  }, program, data)
  await until(() => (fs.existsSync(path.join(data, "port.json")) ? true : undefined), 30_000, guide)
  const adam = await desktop(data, ["session", "go-to"])
  await adam.command("session.join", { code })
  say(`James hosts ${code} in the Baron 58P parked on KSFO's apron, and Adam's core joins it, in ${path.relative(ROOT, folder)}`)
  const c: Session = { guide, data, adam, james, say, result }

  say("Start the sim, in the Baron 58P. Open Free flight's world map, then open the EFB on Dual Input.", true)
  await until(() => (log(data).includes("master=WorldMap") ? true : undefined), 60 * 60_000, guide)

  // James parked, cold and dark: Adam starts on the ground shut down, on foot beside the aircraft.
  await joinNow(c, "James is parked with his engines off.")
  const parked = await aircraft()
  placed(c, parked, PARKED_FT)
  result(parked.onGround === 1 && !parked.combustion.some(Boolean), `Adam's Baron is on the ground with its engines off: ${JSON.stringify(parked.combustion)}`)
  await question(c, "Did you start on foot beside the aircraft?", "Adam started on foot beside the aircraft")
  await question(c, "Did your aircraft appear where James is at once, with no slide?", "the aircraft appeared at James's spot with no slide")

  // James's engines running: Adam starts on the ground ready for takeoff.
  await backToTheWorldMap(c)
  james.act({ act: "set", numbers: [["A:NUMBER OF ENGINES", 2], ["A:GENERAL ENG COMBUSTION:1", 1], ["A:GENERAL ENG COMBUSTION:2", 1]], texts: [] })
  await until(() => (adam.slice<GoToSlice>("go-to")?.spot?.engines ? true : undefined), 30_000, guide)
  await joinNow(c, "James's engines run.")
  await sleep(5_000)
  const running = await aircraft()
  placed(c, running, PARKED_FT)
  result(running.onGround === 1 && running.combustion.some(Boolean), `Adam's Baron is on the ground with its engines running: ${JSON.stringify(running.combustion)}`)

  // James in the air: Adam starts airborne, and is placed at James's altitude.
  await backToTheWorldMap(c)
  james.act({ act: "set", numbers: [["A:SIM ON GROUND", 0], ["A:PLANE ALTITUDE", AIRBORNE_FT]], texts: [] })
  await until(() => (adam.slice<GoToSlice>("go-to")?.spot?.on_ground === false ? true : undefined), 30_000, guide)
  await joinNow(c, `James is in the air at ${AIRBORNE_FT} feet.`)
  const flying = await aircraft()
  placed(c, flying, AIRBORNE_FT)
  result(flying.onGround === 0 && Math.abs(flying.altFt - AIRBORNE_FT) < 5, `Adam's Baron is in the air at ${flying.altFt.toFixed(1)}ft, against James's ${AIRBORNE_FT}ft`)
  await question(c, "Did your aircraft appear in the air where James is at once, with no slide?", "the aircraft appeared in the air at James's spot with no slide")
  say("Done. Press q in the terminal to stop the cores and replay Adam's recording.", true)
}

/** Asks for Join now, then waits for the flight it starts, and reports Go to's budget: from the press to the spot selected. */
async function joinNow(c: Session, before: string): Promise<void> {
  await until(() => (c.adam.slice<GoToSlice>("go-to")?.join.as === "ready" ? true : undefined), 60_000, c.guide)
  const joins = (text: string) => text.split("Join started").length
  const flights = (text: string) => text.split("the sim's stage changed stage=Flying").length
  const [joinsBefore, flightsBefore] = [joins(log(c.data)), flights(log(c.data))]
  c.say(`${before} Press Join on James's row, then Join now. In the Ready to fly cutscene, watch whether your aircraft slides or appears at once.`, true)
  const pressed = await until(() => (joins(log(c.data)) > joinsBefore ? performance.now() : undefined), 10 * 60_000, c.guide)
  const spot = await until(() => (/a step of Join answered step=Spot/.test(log(c.data).split("Join started").at(-1) ?? "") ? performance.now() : undefined), 60_000, c.guide)
  c.say(`budget: Go to's spot selected ${(spot - pressed).toFixed(0)}ms after the press reached the core, read by polling the log every 250ms, against 5s`)
  const asked = /a step of Join answered step=Spot outcome=(\S+)/.exec(log(c.data).split("Join started").at(-1) ?? "")
  c.result(asked?.[1] === "Done", `the world map took the spot: ${asked?.[1]}`)
  await until(() => (flights(log(c.data)) > flightsBefore ? true : undefined), 5 * 60_000, c.guide)
  await sleep(3_000)
}

/** Where Adam's aircraft stands against James's spot, and how high. */
function placed(c: Session, read: Read, jamesFt: number): void {
  const north = (read.lat - SPOT.lat) * 111_320
  const east = (read.lon - SPOT.lon) * 111_320 * Math.cos((SPOT.lat * Math.PI) / 180)
  const off = Math.hypot(north, east)
  const turned = Math.abs(((read.headingTrue - HEADING + 540) % 360) - 180)
  c.say(`Adam's aircraft: ${JSON.stringify(read)}`)
  c.result(off < 1 && turned < 1, `Adam's aircraft is ${off.toFixed(2)}m from James's spot, turned ${turned.toFixed(2)}° from James's heading, at ${read.altFt.toFixed(1)}ft against James's ${jamesFt}ft, ${read.aglFt.toFixed(1)}ft above the ground`)
}

async function backToTheWorldMap(c: Session): Promise<void> {
  const menus = (text: string) => text.split("master=WorldMap").length
  const before = menus(log(c.data))
  c.say("End the flight, and go back to Free flight's world map with the EFB on Dual Input.", true)
  await until(() => (menus(log(c.data)) > before ? true : undefined), 15 * 60_000, c.guide)
}

/** Asks a yes or no question aloud, and records the answer as a pass or a fail. */
async function question(c: Session, words: string, what: string): Promise<void> {
  c.say(`${words} Press Page Up for yes, or Page Down for no.`, true)
  c.guide.skipped()
  c.guide.declined()
  for (const started = Date.now(); Date.now() - started < 5 * 60_000; await sleep(100)) {
    if (c.guide.skipped()) return c.result(true, what)
    if (c.guide.declined()) return c.result(false, `the pilot answered no: ${what}`)
  }
  c.result(false, `no answer in 5 minutes: ${what}`)
}

/** Adam's aircraft, from the first cockpit panel that answers. */
async function aircraft(): Promise<Read> {
  for (const page of (await listPages()).filter((p) => /^VCockpit/i.test(p.title))) {
    try {
      return await evaluate<Read>(page, READ)
    } catch {
      // A panel without the sim's SimVar, such as one still loading.
    }
  }
  throw new Failed("no cockpit panel answered")
}

function log(data: string): string {
  const recordings = path.join(data, "recordings")
  if (!fs.existsSync(recordings)) return ""
  const run = fs.readdirSync(recordings).sort().at(-1)
  const file = run && path.join(recordings, run, "log.txt")
  return file && fs.existsSync(file) ? fs.readFileSync(file, "utf8") : ""
}

/** Waits for `get` to give a value, for `ms` at most, or until Page Up skips the step. */
async function until<T>(get: () => T | undefined | Promise<T | undefined>, ms: number, guide: Guide): Promise<T> {
  const started = Date.now()
  for (;;) {
    const value = await get()
    if (value !== undefined) return value
    if (guide.skipped()) throw new Failed("skipped with Page Up")
    if (Date.now() - started > ms) throw new Failed(`gave up after ${ms / 1000}s`)
    await sleep(250)
  }
}

function watchKeys(say: (line: string) => void, stop: () => Promise<void>, program: string, data: string): void {
  process.stdin.setRawMode(true)
  process.stdin.resume()
  process.stdin.on("data", async (key: Buffer) => {
    if (key.toString("utf8") !== "q" && key.toString("utf8") !== "\u0003") return
    await stop()
    await sleep(1_000)
    const recordings = path.join(data, "recordings")
    const last = fs.existsSync(recordings) ? fs.readdirSync(recordings).sort().at(-1) : undefined
    const recording = last && path.join(recordings, last, "inputs.zst")
    if (recording && fs.existsSync(recording)) {
      const replayed = spawnSync(program, ["replay", recording], { encoding: "utf8" })
      say(`Adam's core's replay: ${(replayed.stdout + replayed.stderr).trim()}`)
    }
    process.exit(0)
  })
}
