/*
 * p52: which routes of a K: event reach the pilot's aircraft while the pilot
 * is on foot, on MSFS 2024.
 *
 * With the pilot on foot, an event sent through SimConnect to object 0 reaches
 * the pilot (p50 and p51, 2026-12-17). State sync sends a profile's K: events
 * as calculator code from our module, and other units send theirs through
 * SimConnect to object 0, so a crew member outside may miss what the pilot
 * flying sets. This sends three events the sim itself carries out, each to a
 * value it doesn't hold, by each route a client outside the sim can take.
 *
 * On foot, in a flight, with no core running. It needs nobody:
 *
 *   node experiments/areas/avatars/p52-keys-on-foot.mjs
 *
 * Output: a line per case on the console, and the report in
 * experiments/areas/avatars/results/p52-keys-on-foot-<time>.txt.
 */

import { EventFlag } from "node-simconnect"

import { evaluate, listPages } from "../../../tools/sim/inspector.ts"
import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"

const CASES = [
  { key: "HEADING_BUG_SET", read: ["AUTOPILOT HEADING LOCK DIR", "degrees"], values: [40, 220] },
  { key: "KOHLSMAN_SET", read: ["KOHLSMAN SETTING MB", "millibars"], values: [16_000, 16_320], as: (v) => v / 16 },
  { key: "AP_ALT_VAR_SET_ENGLISH", read: ["AUTOPILOT ALTITUDE LOCK VAR", "feet"], values: [4_000, 7_000] },
]

const rec = new Recorder("p52-keys-on-foot", { area: "avatars" })
const sim = await Sim.connect(rec, { name: "DUALINPUT_P52 keys-on-foot" })
rec.open()
const lines = []
const line = (text) => { lines.push(text); rec.log("result", text) }

const [own] = await sim.byType(0, 0, { timeoutMs: 2000 })
line(`the aircraft's own ID: ${own}; on foot: ${await sim.readOne("IS AVATAR", "bool")}`)
const page = (await listPages()).find((p) => p.title === "Electronic Flight Bag")
const cockpit = (await listPages()).find((p) => /VCockpit/i.test(p.title + p.url))
const inPage = (where) => (key, value) => evaluate(where, `(function(){SimVar.SetSimVarValue('K:${key}','number',${value});return 1})()`)
const send = (object) => async (key, value) => sim.handle.transmitClientEvent(object, sim.event(key), value >>> 0, 1, EventFlag.EVENT_FLAG_GROUPID_IS_PRIORITY)

const ROUTES = [
  ["SimConnect, object 0", send(0)],
  ["SimConnect, its own ID", send(own)],
  ...(page ? [["the EFB's page", inPage(page)]] : []),
  ...(cockpit ? [["a cockpit panel's page", inPage(cockpit)]] : []),
]
for (const { key, read, values, as = (v) => v } of CASES) {
  for (const [route, fire] of ROUTES) {
    const before = await sim.readOne(...read)
    const value = values.find((v) => Math.abs(as(v) - before) > 1)
    await fire(key, value)
    await sleep(700)
    const after = await sim.readOne(...read)
    line(`K:${key} by ${route}: ${Math.abs(after - as(value)) < 1 ? "REACHED" : "missed"}, ${before.toFixed(0)} -> ${after.toFixed(0)}, sent ${as(value)}`)
  }
}
const text = [`p52-keys-on-foot, ${sim.version}`, ...lines].join("\n")
rec.writeReport(text)
console.log(`\n${text}\n\nreport: ${rec.files.txt}`)
sim.close()
await rec.close()
process.exit(0)
