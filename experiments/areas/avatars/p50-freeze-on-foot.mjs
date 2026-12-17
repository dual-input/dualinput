/*
 * p50: which object ID freezes the pilot's aircraft while the pilot is on
 * foot, on MSFS 2024.
 *
 * p49 found that K:FREEZE_* events sent to object 0, which SimConnect.h calls
 * both SIMCONNECT_OBJECT_ID_USER and SIMCONNECT_OBJECT_ID_USER_AIRCRAFT, hold
 * the avatar still with the pilot on foot and leave the aircraft's flags off
 * (2026-12-17). The aircraft has an object ID of its own, which a request by
 * type gives. Does the freeze sent there freeze the aircraft and leave the
 * pilot free to walk? And which of the two lifts it with the pilot on foot?
 *
 * On foot, in a flight, with no core running. A voice says when to walk and
 * when it's done, about 50s:
 *
 *   node experiments/areas/avatars/p50-freeze-on-foot.mjs
 *
 * Output: a line per phase on the console, and the report in
 * experiments/areas/avatars/results/p50-freeze-on-foot-<time>.txt.
 */

import { startSpeaker } from "../../tools/guide.mjs"
import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"
import { toBody, turn } from "./lib/pose.mjs"

// MSFS 2024 SDK, SimConnect.h: SIMCONNECT_OBJECT_ID_MAX + 1, which p01
// measured following the avatar.
const USER_AVATAR = 0xffffffff - 128 + 1
const PLACE = [["PLANE LATITUDE", "degrees"], ["PLANE LONGITUDE", "degrees"], ["PLANE ALTITUDE", "feet"], ["PLANE HEADING DEGREES TRUE", "degrees"]]
const FREEZES = ["FREEZE_LATITUDE_LONGITUDE_SET", "FREEZE_ALTITUDE_SET", "FREEZE_ATTITUDE_SET"]
// SIMCONNECT_SIMOBJECT_TYPE, as p01 names them.
const TYPES = { user: 0, all: 1, aircraft: 2 }

const rec = new Recorder("p50-freeze-on-foot", { area: "avatars" })
const sim = await Sim.connect(rec, { name: "DUALINPUT_P50 freeze-on-foot" })
rec.open()
const say = startSpeaker()
const lines = []
const line = (text) => { lines.push(text); rec.log("result", text) }
const exceptions = []
rec.onRecord((x) => { if (x.kind === "exception") exceptions.push(x.text) })

const place = (v) => {
  const [lat, lon, alt, hdg] = PLACE.map(([n]) => v.get(n))
  return Number.isFinite(lat) ? { lat, lon, alt, hdg } : null
}
const apart = (a, b) => {
  const d = toBody({ ...a, hdg: 0 }, b)
  return Math.hypot(d.forward, d.right)
}

let avatar = null
let walked = 0
let turned = 0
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
  },
})

const flags = async (object) => {
  const r = await sim.read([["IS LATITUDE LONGITUDE FREEZE ON", "bool"], ["IS ALTITUDE FREEZE ON", "bool"], ["IS ATTITUDE FREEZE ON", "bool"]], { object })
  return [...r.values()].join("")
}

const aircraft = place(await sim.read(PLACE))
const found = new Map()
for (const [name, type] of Object.entries(TYPES)) {
  const ids = await sim.byType(type, name === "user" ? 0 : 100, { timeoutMs: 2000 }).catch((e) => Object.assign([], { error: String(e) }))
  line(`by type ${name}: ${ids.length ? ids.join(", ") : "none"}${ids.error ? `, ${ids.error}` : ""}`)
  for (const id of ids) found.set(id, name)
}
let own = null
for (const id of found.keys()) {
  const at = await sim.read([...PLACE], { object: id, timeoutMs: 1500 }).then(place, () => null)
  const title = await sim.readStrings(["TITLE"], { object: id, timeoutMs: 1500 }).then((r) => [...r.values()][0], () => "?")
  const off = at && apart(aircraft, at)
  line(`object ${id}: ${title}, ${off?.toFixed(2)}m from the user aircraft's place`)
  if (off !== null && off < 0.05 && !/avatar|human|pilot/i.test(title)) own = id
}
line(`the aircraft's own ID: ${own}`)

const send = (on, object) => { for (const name of FREEZES) sim.transmit(name, [on], { object }) }
async function phase(name) {
  await sleep(800)
  walked = 0
  turned = 0
  const before = exceptions.length
  await sleep(4_500)
  line(`${name}: walked ${walked.toFixed(2)}m, turned ${turned.toFixed(0)}°, the aircraft's flags ${await flags(0)}, the avatar's ${await flags(USER_AVATAR).catch(() => "?")}${exceptions.length > before ? `, ${exceptions.slice(before).join("; ")}` : ""}`)
}

say("Walk now, and keep walking until I say done.")
await sleep(4_000)
await phase("nothing sent")
send(1, 0)
await phase("freeze on, to object 0")
send(0, 0)
await phase("freeze off, to object 0")
if (own !== null) {
  send(1, own)
  await phase("freeze on, to the aircraft's own ID")
  send(0, 0)
  await phase("then off, to object 0")
  send(1, own)
  await sleep(300)
  send(0, own)
  await phase("on, then off, both to its own ID")
}
send(0, 0)
if (own !== null) send(0, own)
say("Done. You can stop walking.")
await sleep(2_500)
const text = [`p50-freeze-on-foot, ${sim.version}`, ...lines].join("\n")
rec.writeReport(text)
console.log(`\n${text}\n\nreport: ${rec.files.txt}`)
sim.close()
await rec.close()
process.exit(0)
