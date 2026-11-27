/*
 * p07: does K:COVER_SET move a cover when SimConnect sends it with two values,
 * the way the core sends a profile's K('COVER_SET', 2, value)?
 *
 * The Cessna 172's pitot cover runs `(A:COVER ON:2, Bool) ! 2 (>K:2:COVER_SET)`
 * as calculator code, so the event takes the cover's index as parameter [0] and
 * the new state as [1]. Our profile entry K('COVER_SET', 2, value) sends the same
 * through SimConnect_TransmitClientEvent_EX1, as dwData0 = 2 and dwData1 = the
 * state, and Runs of it left the cover where it was. This sends the event both
 * ways, reads COVER ON:0 to 3 after each, and listens on K:COVER_SET to see what
 * the sim passed on.
 *
 *   node experiments/areas/profiles/p07-cover-set.mjs
 *
 * It needs fsc-editor-link in Community, for the calculator code, and the
 * C172 loaded. It moves covers 2 and 3, and puts them back at the end.
 */

import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Link } from "../aircraft/lib/link.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"

const COVERS = [0, 1, 2, 3].map((i) => [`COVER ON:${i}`, "Bool"])
const rec = new Recorder("p07-cover-set", { area: "profiles" })
const sim = await Sim.connect(rec, { name: "DUALINPUT P07 cover-set" })
rec.open()
const link = new Link(sim)
const heard = []
sim.subscribeKeys(["K:COVER_SET"], { onEvent: (e) => heard.push(e) })

const inputs = await sim.inputEvents()
const pitot = inputs.find((e) => e.name === "UNKNOWN_COVER_PITOT")

async function covers() {
  const v = await sim.read(COVERS)
  return COVERS.map(([n]) => (v.has(n) ? v.get(n) : "?")).join(" ")
}

async function pitotInput() {
  return pitot ? await sim.getInputEvent(pitot.hash) : "absent"
}

const title = (await sim.readStrings(["TITLE"])).get("TITLE")
const start = await covers()
rec.log("start", `${title}; COVER ON:0..3 read ${start}`)
const before = Number(start.split(" ")[2])

const lines = []
async function step(label, send) {
  heard.length = 0
  const was = await covers()
  const wasInput = await pitotInput()
  await send()
  await sleep(800)
  const now = await covers()
  const nowInput = await pitotInput()
  const keys = heard.map((e) => `[${e.data.join(" ")}]${e.ex1 ? "" : " (legacy)"}`).join(", ") || "nothing"
  const line = `${label}: covers ${was} → ${now}; UNKNOWN_COVER_PITOT ${wasInput} → ${nowInput}; K:COVER_SET heard ${keys}`
  rec.log("step", line)
  lines.push(line)
}

// What the core sends for a Run with value 1, then 0: _EX1, dwData0 = 2,
// dwData1 = the value, and 0 in the rest, as tag: false leaves them.
await step("A  _EX1 [2 1 0 0 0]", () => sim.transmit("K:COVER_SET", [2, 1], { tag: false }))
await step("B  _EX1 [2 0 0 0 0]", () => sim.transmit("K:COVER_SET", [2, 0], { tag: false }))
// What the aircraft's click runs, through fsc-editor's link module.
await step("C  1 2 (>K:2:COVER_SET)", () => link.exec("1 2 (>K:2:COVER_SET)"))
await step("D  0 2 (>K:2:COVER_SET)", () => link.exec("0 2 (>K:2:COVER_SET)"))
// The legacy call, with one value, as a one-value K() would go.
await step("E  legacy 2", () => sim.transmit("K:COVER_SET", [2], { tag: false }))
// The C172's input event for the pitot cover, called as our module calls a B()
// write: `(>B:NAME)` with no value, `value (>B:NAME)` with one.
await step("F  (>B:UNKNOWN_COVER_PITOT_Toggle)", () => link.exec("(>B:UNKNOWN_COVER_PITOT_Toggle)"))
await step("G  (>B:UNKNOWN_COVER_PITOT_Toggle)", () => link.exec("(>B:UNKNOWN_COVER_PITOT_Toggle)"))
await step("H  0 (>B:UNKNOWN_COVER_PITOT_Set)", () => link.exec("0 (>B:UNKNOWN_COVER_PITOT_Set)"))
await step("I  1 (>B:UNKNOWN_COVER_PITOT_Set)", () => link.exec("1 (>B:UNKNOWN_COVER_PITOT_Set)"))
await step("J  0 (>B:UNKNOWN_COVER_PITOT_Set)", () => link.exec("0 (>B:UNKNOWN_COVER_PITOT_Set)"))
// With no value, as a toggle map fires its name.
await step("K  (>B:UNKNOWN_COVER_PITOT_Set)", () => link.exec("(>B:UNKNOWN_COVER_PITOT_Set)"))
await step("L  (>B:UNKNOWN_COVER_PITOT_Set)", () => link.exec("(>B:UNKNOWN_COVER_PITOT_Set)"))
// The static port's cover, index 3, the same two ways.
const static3 = Number((await covers()).split(" ")[3])
await step("M  _EX1 [3 x 0 0 0], x the other state", () => sim.transmit("K:COVER_SET", [3, static3 ? 0 : 1], { tag: false }))
await step("N  1 (>B:UNKNOWN_COVER_STATIC_PORT_Set)", () => link.exec("1 (>B:UNKNOWN_COVER_STATIC_PORT_Set)"))
await step("O  1 (>B:UNKNOWN_COVER_STATIC_PORT_Set)", () => link.exec("1 (>B:UNKNOWN_COVER_STATIC_PORT_Set)"))

const end = await covers()
if (Number.isFinite(before) && Number(end.split(" ")[2]) !== before) {
  await link.exec(`${before} 2 (>K:2:COVER_SET)`)
  await sleep(500)
}
if (Number.isFinite(static3) && Number(end.split(" ")[3]) !== static3) {
  await link.exec(`${static3} 3 (>K:2:COVER_SET)`)
  await sleep(500)
}
const restored = await covers()
const exceptions = rec.timeline.filter((e) => e.kind === "exception").map((e) => `${e.name} on ${e.sent}`)
const report = [
  "p07 · K:COVER_SET through SimConnect _EX1 and through calculator code, MSFS 2024",
  `${new Date(rec.started).toISOString()}, ${sim.version}`,
  `Aircraft: ${title}`,
  `COVER ON:0..3 at the start: ${start}`,
  ...lines,
  `COVER ON:0..3 at the end, after putting cover 2 back: ${restored}`,
  `Exceptions: ${exceptions.join("; ") || "none"}`,
].join("\n")
console.log("\n" + report)
rec.writeReport(report)
link.stop()
sim.close()
await rec.close()
process.exit(0)
