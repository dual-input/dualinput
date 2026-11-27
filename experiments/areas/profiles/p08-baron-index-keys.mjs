/*
 * p08: does the Baron 58P act on the K: events of our profile that carry an
 * index, when SimConnect sends them as the core does, and when they run as
 * calculator code?
 *
 * The core sends a K() with one value or none by the legacy transmit call, and
 * one with more by _EX1. The C172's covers ignored K:COVER_SET by _EX1 and took
 * it as calculator code (p07). Our Baron profile writes seven breakers with
 * two-value events, which go by _EX1, and seven circuit switches with one-value
 * events, which go by the legacy call. For each entry this reads the variable the
 * entry watches, sends the entry's write the core's way twice, then as calculator
 * code twice, and reads after each, so a route that acts flips the value and puts
 * it back. It also listens on each event to see what the sim passed on.
 *
 *   node experiments/areas/profiles/p08-baron-index-keys.mjs
 *
 * It needs fsc-editor-link in Community, for the calculator code, and the Baron
 * 58P loaded. Each entry ends where it started; if a route leaves one flipped,
 * the probe flips it back as calculator code.
 */

import { EventFlag, SimConnectConstants } from "node-simconnect"

import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Link } from "../aircraft/lib/link.mjs"
import { PRIORITY, Sim } from "../aircraft/lib/sim.mjs"

const USER = SimConnectConstants.OBJECT_ID_USER
const BUS = "ELECTRICAL_BUS_TO_BUS_CONNECTION_TOGGLE"
const CIRCUIT = "ELECTRICAL_BUS_TO_CIRCUIT_CONNECTION_TOGGLE"

// Each entry of profiles/aircraft/bksq-baronpro.yaml that writes a K: event with
// an index, with the variable it watches, and the sends its write makes.
const ENTRIES = [
  { key: "breaker_gear_relay", watch: "L:var_Breaker_LandingGearRelay_readonly", sends: [[BUS, 2, 6]] },
  { key: "breaker_gear_motor", watch: "L:var_Breaker_LandingGearMonitor_readonly", sends: [[CIRCUIT, 6, 6]] },
  { key: "breaker_flap_relay", watch: "L:var_Breaker_FlapRelay_readonly", sends: [[BUS, 2, 4]] },
  { key: "breaker_flap_motor", watch: "L:var_Breaker_FlapMotor_readonly", sends: [[CIRCUIT, 4, 3]] },
  { key: "breaker_avionics_relay", watch: "L:var_Breaker_AvionicsPowerRelay_readonly", sends: [[BUS, 3, 5]] },
  // FS Copilot's profile writes this breaker as `5 3 (>K:2:ELECTRICAL_BUS_TO_CIRCUIT_CONNECTION_TOGGLE)`.
  { key: "breaker_avionics_relay, FS Copilot's event", watch: "L:var_Breaker_AvionicsPowerRelay_readonly", sends: [[CIRCUIT, 3, 5]] },
  { key: "breaker_volt_meter", watch: "L:var_Breaker_VoltMeter_readonly", sends: [[CIRCUIT, 2, 17]] },
  { key: "breaker_starter", watch: "L:var_Breaker_Starter_readonly", sends: [[CIRCUIT, 1, 1], [CIRCUIT, 1, 32]] },
  { key: "pitot_heat_1", watch: "A:CIRCUIT SWITCH ON:29", sends: [["PITOT_HEAT_TOGGLE", 1]] },
  { key: "pitot_heat_2", watch: "A:CIRCUIT SWITCH ON:37", sends: [["PITOT_HEAT_TOGGLE", 2]] },
  { key: "door_seal_pump_power", watch: "A:CIRCUIT SWITCH ON:34", sends: [["ELECTRICAL_CIRCUIT_TOGGLE", 34]] },
  { key: "com1_power", watch: "A:CIRCUIT SWITCH ON:63", sends: [["ELECTRICAL_CIRCUIT_TOGGLE", 63]] },
  { key: "com2_power", watch: "A:CIRCUIT SWITCH ON:64", sends: [["ELECTRICAL_CIRCUIT_TOGGLE", 64]] },
  { key: "adf_power", watch: "A:CIRCUIT SWITCH ON:74", sends: [["ELECTRICAL_CIRCUIT_TOGGLE", 74]] },
  { key: "rnav_power", watch: "A:CIRCUIT SWITCH ON:69", sends: [["ELECTRICAL_CIRCUIT_TOGGLE", 69]] },
]

const rec = new Recorder("p08-baron-index-keys", { area: "profiles" })
const sim = await Sim.connect(rec, { name: "DUALINPUT P08 baron-index-keys" })
rec.open()
const link = new Link(sim)
const heard = []
const events = [...new Set(ENTRIES.flatMap((e) => e.sends.map(([name]) => `K:${name}`)))]
sim.subscribeKeys(events, { onEvent: (e) => heard.push(e) })

// The variable as SimConnect names it: `A:` dropped, `L:` kept.
const simName = (watch) => watch.replace(/^A:/, "")

async function read(watch) {
  const name = simName(watch)
  const v = await sim.read([[name, "Bool"]])
  return v.has(name) ? Number(v.get(name)) : NaN
}

// The core's way: the legacy call for one value, _EX1 with no tag for more, both
// at the highest priority (src/engines/sim-client/src/client.rs, `key_values`).
function sendAsCore([name, ...values]) {
  if (values.length <= 1) {
    const id = sim.event(name)
    sim.send(`K:${name} ${values.join(" ")} by the legacy call`, () =>
      sim.handle.transmitClientEvent(USER, id, values[0] ?? 0, PRIORITY.highest, EventFlag.EVENT_FLAG_GROUPID_IS_PRIORITY))
  } else {
    sim.transmit(`K:${name}`, values, { tag: false })
  }
}

// Calculator code takes the values in reverse, [0] pushed last, and their count
// before the name when there's more than one.
function calc([name, ...values]) {
  const count = values.length > 1 ? `${values.length}:` : ""
  return `${[...values].reverse().join(" ")} (>K:${count}${name})`
}

async function sendAsCalc(sends) {
  const r = await link.exec(sends.map(calc).join(" "))
  if (!r.ok) rec.log("error", `calculator code failed: ${r.error}`)
}

const heardNow = () => heard.splice(0).map((e) => `[${e.data.join(" ")}]`).join(", ") || "nothing"

async function step(entry, route, send) {
  heard.length = 0
  const was = await read(entry.watch)
  await send()
  await sleep(800)
  const now = await read(entry.watch)
  return { was, now, heard: heardNow(), route }
}

const title = (await sim.readStrings(["TITLE"])).get("TITLE")
rec.log("start", title)
const lines = []
const summary = []

for (const entry of ENTRIES) {
  const start = await read(entry.watch)
  const steps = []
  steps.push(await step(entry, "core", () => entry.sends.forEach(sendAsCore)))
  steps.push(await step(entry, "core", () => entry.sends.forEach(sendAsCore)))
  steps.push(await step(entry, "calc", () => sendAsCalc(entry.sends)))
  steps.push(await step(entry, "calc", () => sendAsCalc(entry.sends)))
  let end = await read(entry.watch)
  if (end !== start) {
    await sendAsCalc(entry.sends)
    await sleep(800)
    end = await read(entry.watch)
  }
  const acted = (route) => steps.filter((s) => s.route === route && s.was !== s.now).length
  const how = entry.sends.map((s) => (s.length > 2 ? `_EX1 [${s.slice(1).join(" ")}]` : `legacy ${s[1]}`)).join(" + ")
  lines.push(`${entry.key}, ${entry.watch}, starts ${start}:`)
  for (const s of steps) lines.push(`  ${s.route === "core" ? how : entry.sends.map(calc).join(" ")}: ${s.was} → ${s.now}; heard ${s.heard}`)
  lines.push(`  ends ${end}`)
  summary.push(`${entry.key.padEnd(44)} core ${acted("core")}/2  calc ${acted("calc")}/2`)
}

const exceptions = rec.timeline.filter((e) => e.kind === "exception").map((e) => `${e.name} on ${e.sent}`)
const report = [
  "p08 · the Baron's index K: events, the core's way and as calculator code, MSFS 2024",
  `${new Date(rec.started).toISOString()}, ${sim.version}`,
  `Aircraft: ${title}`,
  "",
  "Sends that flipped the watched value, of 2 each:",
  ...summary,
  "",
  ...lines,
  `Exceptions: ${exceptions.join("; ") || "none"}`,
].join("\n")
console.log("\n" + report)
rec.writeReport(report)
link.stop()
sim.close()
await rec.close()
process.exit(0)
