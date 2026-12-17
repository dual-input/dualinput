/*
 * p51: whether the flight controls reach the pilot's aircraft while the pilot
 * is on foot, past our own mask, on MSFS 2024.
 *
 * Follow sends the pilot flying's axes through fsEventsTriggerKeyEvent, which
 * names no object, and with the pilot on foot an event with no object, or to
 * object 0, reaches the pilot (p50, 2026-12-17). So a crew member outside sees
 * no control move in a control check. The core masks the same five events
 * while another pilot flies, in a maskable group at 10,000,000, to hold back
 * the pilot's own hardware. Do the axes move the aircraft's controls when they
 * go to the aircraft's own ID, and at which priority do they pass the mask?
 *
 * On foot, in a flight, hands off the hardware, with no core running. It needs
 * nobody, and takes about 25s:
 *
 *   node experiments/areas/avatars/p51-controls-on-foot.mjs
 *
 * Output: a line per case on the console, and the report in
 * experiments/areas/avatars/results/p51-controls-on-foot-<time>.txt.
 */

import { EventFlag } from "node-simconnect"

import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"

const AXES = ["AXIS_AILERONS_SET", "AXIS_ELEVATOR_SET", "AXIS_RUDDER_SET", "AXIS_LEFT_BRAKE_SET", "AXIS_RIGHT_BRAKE_SET"]
const READ = [["AILERON POSITION", "position"], ["ELEVATOR POSITION", "position"], ["RUDDER POSITION", "position"], ["BRAKE LEFT POSITION EX1", "position"], ["AILERON LEFT DEFLECTION", "degrees"], ["YOKE X POSITION", "position"]]
// SIMCONNECT_GROUP_PRIORITY_HIGHEST_MASKABLE, where the core's masking group
// sits, the highest priority, and SIMCONNECT_GROUP_PRIORITY_STANDARD.
const MASK_AT = 10_000_000
const PRIORITIES = { highest: 1, standard: 1_900_000_000 }

const rec = new Recorder("p51-controls-on-foot", { area: "avatars" })
const sim = await Sim.connect(rec, { name: "DUALINPUT_P51 controls-on-foot" })
rec.open()
const lines = []
const line = (text) => { lines.push(text); rec.log("result", text) }

const [own] = await sim.byType(0, 0, { timeoutMs: 2000 })
line(`the aircraft's own ID: ${own}`)

const read = async () => [...(await sim.read(READ)).values()].map((v) => v.toFixed(2)).join(" ")

/** Sends every axis at `value` for `ms`, 30 times a second, with the legacy call, as our module would. */
async function hold(object, priority, value, ms) {
  const brake = value ? 8_000 : -16_384
  for (const start = Date.now(); Date.now() - start < ms; await sleep(33)) {
    for (const name of AXES) sim.handle.transmitClientEvent(object, sim.event(name), (name.includes("BRAKE") ? brake : value) >>> 0, priority, EventFlag.EVENT_FLAG_GROUPID_IS_PRIORITY)
  }
}

let mask = null
for (const masked of [false, true]) {
  if (masked) {
    mask = await Sim.connect(rec, { name: "DUALINPUT_P51 mask" })
    mask.subscribeKeys(AXES, { priority: MASK_AT, maskable: true, quiet: true })
    await sleep(500)
  }
  for (const [who, object] of [["object 0", 0], ["its own ID", own]]) {
    for (const [at, priority] of Object.entries(PRIORITIES)) {
      const before = await read()
      await hold(object, priority, -10_000, 900)
      const held = await read()
      await hold(object, priority, 0, 500)
      line(`${masked ? "masked" : "no mask"}, to ${who}, at ${at}: ${before === held ? "nothing moved" : "MOVED"}, ${before} -> ${held}`)
    }
  }
}
line(`columns: ${READ.map(([n]) => n).join(", ")}`)
mask?.close()
const text = [`p51-controls-on-foot, ${sim.version}`, ...lines].join("\n")
rec.writeReport(text)
console.log(`\n${text}\n\nreport: ${rec.files.txt}`)
sim.close()
await rec.close()
process.exit(0)
