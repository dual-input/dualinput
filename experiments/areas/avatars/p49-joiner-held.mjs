/*
 * p49: what holds a joiner on foot still while Follow draws their aircraft, on
 * MSFS 2024.
 *
 * p48 found that flight-model sync's first place stands the joiner by their
 * door, clear of the wing, and that the avatar then doesn't move while the
 * pilot tries to walk (2026-12-17). Follow asks for the freeze, which a pilot
 * walked under in preflight on 2026-12-06, and sends the pilot flying's axes
 * through fsEventsTriggerKeyEvent each frame, which takes no object. So this
 * takes the core away, then puts each back by itself, while the pilot keeps
 * trying to walk.
 *
 * Start tools/sim/go-to.ts, then this at the world map, and take the first
 * join. A voice says when to walk and when it's done:
 *
 *   node experiments/areas/avatars/p49-joiner-held.mjs <go-to's run folder>
 *
 * Each phase runs 7s, and counts how far the avatar walked:
 *
 *   follow     as the join leaves it
 *   no core    with the joiner's core killed, so no routine runs
 *   moved      only if still held: SimConnect writes the avatar 1.5m on
 *   axes       K:AXIS_* events from the EFB's page, 30 times a second
 *   freeze     the three freezes, through SimConnect, on the user aircraft
 *   alone      nothing of ours again
 *
 * Output: a line per phase on the console, every sample in
 * experiments/areas/avatars/results/p49-joiner-held-<time>.ndjson, and the
 * report in the .txt beside it.
 */

import fs from "node:fs"
import path from "node:path"

import { evaluate, listPages } from "../../../tools/sim/inspector.ts"
import { startSpeaker } from "../../tools/guide.mjs"
import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"
import { offset, toBody, turn } from "./lib/pose.mjs"

// MSFS 2024 SDK, SimConnect.h: SIMCONNECT_OBJECT_ID_MAX + 1, which p01
// measured following the avatar.
const USER_AVATAR = 0xffffffff - 128 + 1

const PLACE = [["PLANE LATITUDE", "degrees"], ["PLANE LONGITUDE", "degrees"], ["PLANE ALTITUDE", "feet"], ["PLANE HEADING DEGREES TRUE", "degrees"]]
const PHASE_MS = 7_000
const SETTLE_MS = 1_000
const FREEZES = ["FREEZE_LATITUDE_LONGITUDE_SET", "FREEZE_ALTITUDE_SET", "FREEZE_ATTITUDE_SET"]

const run = process.argv[2]
const { process: core } = JSON.parse(fs.readFileSync(path.join(run, "core", "port.json"), "utf8"))

const rec = new Recorder("p49-joiner-held", { area: "avatars" })
const sim = await Sim.connect(rec, { name: "DUALINPUT_P49 joiner-held" })
rec.open()
const say = startSpeaker()

const place = (v) => {
  const [lat, lon, alt, hdg] = PLACE.map(([n]) => v.get(n))
  return Number.isFinite(lat) ? { lat, lon, alt, hdg } : null
}
const apart = (a, b) => {
  const d = toBody({ ...a, hdg: 0 }, b)
  return Math.hypot(d.forward, d.right)
}

let aircraft = null
let avatar = null
let walked = 0
let turned = 0
sim.watch(PLACE, { period: "frame", changed: false, label: "aircraft", onData: (v) => { aircraft = place(v) ?? aircraft } })
sim.watch(PLACE, {
  period: "frame",
  changed: false,
  label: "avatar",
  object: USER_AVATAR,
  onData: (v) => {
    const is = place(v)
    if (!is) return
    if (avatar) {
      walked += apart(avatar, is)
      turned += Math.abs(turn(avatar.hdg, is.hdg))
    }
    avatar = is
    rec.data("sample", "avatar", { avatar, aircraft })
  },
})

const lines = []
const line = (text) => { lines.push(text); rec.log("result", text) }

/** Counts how far the avatar goes over a phase, past its first second. */
async function phase(name) {
  await sleep(SETTLE_MS)
  walked = 0
  turned = 0
  await sleep(PHASE_MS)
  const body = toBody(aircraft, avatar)
  line(`${name}: walked ${walked.toFixed(2)}m, turned ${turned.toFixed(0)}°, standing ${body.forward.toFixed(2)}m forward and ${body.right.toFixed(2)}m right of the aircraft`)
  return walked > 0.3
}

const flag = async () => {
  const r = await sim.read([["IS LATITUDE LONGITUDE FREEZE ON", "bool"], ["IS ALTITUDE FREEZE ON", "bool"], ["IS ATTITUDE FREEZE ON", "bool"]])
  return [...r.values()].join("")
}

// The join: the aircraft loads near 111° and the place turns it to 300°.
console.log("waiting for the join")
for (;;) {
  if (aircraft && avatar && Math.abs(turn(aircraft.hdg, 300)) < 1 && apart(aircraft, avatar) < 20 && apart(aircraft, avatar) > 2) break
  await sleep(200)
}
await sleep(6_000)
say("Walk now, and keep trying, in every direction, until I say done.")
await sleep(4_000)

line(`the aircraft's freezes with the core up: ${await flag()}`)
await phase("follow")

process.kill(core)
let free = await phase("no core")
line(`the aircraft's freezes with no core: ${await flag()}`)

if (!free) {
  const body = toBody(aircraft, avatar)
  const r = Math.hypot(body.forward, body.right)
  const target = offset(aircraft, body.forward * (1 + 1.5 / r), body.right * (1 + 1.5 / r))
  sim.set(PLACE.slice(0, 2), [target.lat, target.lon], { object: USER_AVATAR, label: "avatar latitude and longitude" })
  free = await phase("moved")
}

if (free) {
  const page = (await listPages()).find((p) => p.title === "Electronic Flight Bag")
  await evaluate(page, `(function(){window.DUALINPUT_P49=setInterval(function(){['AILERONS','ELEVATOR','RUDDER'].forEach(function(a){SimVar.SetSimVarValue('K:AXIS_'+a+'_SET','number',0)});SimVar.SetSimVarValue('K:AXIS_LEFT_BRAKE_SET','number',-16384);SimVar.SetSimVarValue('K:AXIS_RIGHT_BRAKE_SET','number',-16384)},33);setTimeout(function(){clearInterval(window.DUALINPUT_P49)},20000);return 1})()`)
  await phase("axes")
  await evaluate(page, "(function(){clearInterval(window.DUALINPUT_P49);return 1})()")
  for (const name of FREEZES) sim.transmit(name, [1])
  await phase("freeze")
  line(`the aircraft's freezes: ${await flag()}`)
  for (const name of FREEZES) sim.transmit(name, [0])
  await phase("alone")
}
say("Done. You can stop walking.")
await sleep(3_000)
const text = [`p49-joiner-held, ${sim.version}`, ...lines].join("\n")
rec.writeReport(text)
console.log(`\n${text}\n\nreport: ${rec.files.txt}`)
sim.close()
await rec.close()
process.exit(0)
