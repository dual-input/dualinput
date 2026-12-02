/*
 * p23: does calculator code reach an input event whose name holds a literal
 * `[UID]`, as the C172 Classic's KR87 names `AS87_FREQUENCY_MHZ_[UID]`?
 *
 * Our module calls a B() write as `value (>B:NAME)`, and refuses any name that
 * holds `[` or `]`. The aircraft's own code reads `(B:AS87_ADF_[uid], Bool)`,
 * in lowercase, while SimConnect lists the names in uppercase (p18, 2026-11-29).
 * This runs, through fsc-editor's link module, the code our module would run if
 * it took the brackets, in both cases, and reads what changed:
 * `A:ADF STANDBY FREQUENCY:1`, the input event through SimConnect, and whether
 * the knob's `_Set` sent `K:ADF_STBY_SET`. It also runs a preset no aircraft
 * has, to see whether the calculator reports a name it doesn't know.
 *
 *   node experiments/areas/profiles/p23-uid-input-events.mjs
 *
 * It needs fsc-editor-link in Community and the C172 Classic loaded. It moves
 * the ADF's standby frequency by 10 kHz and 20 kHz, and puts it back at the end.
 */

import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Link } from "../aircraft/lib/link.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"

const KNOB = "AS87_FREQUENCY_MHZ_[UID]"
const STANDBY = [
  ["ADF STANDBY FREQUENCY:1", "Hz"],
  ["ADF ACTIVE FREQUENCY:1", "Hz"],
  ["ELECTRICAL MAIN BUS VOLTAGE", "volts"],
]

const rec = new Recorder("p23-uid-input-events", { area: "profiles" })
const sim = await Sim.connect(rec, { name: "DUALINPUT P23 uid-input-events" })
rec.open()
const link = new Link(sim)
const heard = []
sim.subscribeKeys(["K:ADF_STBY_SET"], { onEvent: (e) => heard.push(e) })

const title = (await sim.readStrings(["TITLE"])).get("TITLE")
const inputs = await sim.inputEvents()
const knob = inputs.find((e) => e.name === KNOB)

const fmtExec = (r) => `${r.ok ? "ok" : "err"} ${r.value}`

async function state() {
  const v = await sim.read(STANDBY)
  const input = knob ? await sim.getInputEvent(knob.hash) : "absent"
  const upper = await link.exec(`(B:${KNOB}, Number)`)
  const lower = await link.exec(`(B:${KNOB.replace("[UID]", "[uid]")}, Number)`)
  return {
    standby: v.get(STANDBY[0][0]),
    text: `standby ${v.get(STANDBY[0][0])} Hz, active ${v.get(STANDBY[1][0])} Hz, main bus ${v.get(STANDBY[2][0])} V; ` +
      `${KNOB} through SimConnect ${input}; (B:…[UID]) ${fmtExec(upper)}; (B:…[uid]) ${fmtExec(lower)}`,
  }
}

const lines = []
async function step(label, code) {
  heard.length = 0
  const r = await link.exec(code)
  await sleep(800)
  const after = await state()
  const keys = heard.map((e) => `[${e.data.join(" ")}]`).join(", ") || "nothing"
  // The first run read the input event one write behind 800ms after each write, so it's read again later.
  await sleep(4_000)
  const input = knob ? await sim.getInputEvent(knob.hash) : "absent"
  const line = `${label}: \`${code}\` → ${fmtExec(r)}; then ${after.text}; K:ADF_STBY_SET heard ${keys}; 4.8s after the write, ${KNOB} through SimConnect ${input}`
  rec.log("step", line)
  lines.push(line)
  return after
}

const start = await state()
rec.log("start", `${title}; ${knob ? `${KNOB} hash ${knob.hash}` : `${KNOB} not listed`}; ${start.text}`)
const hz = Number(start.standby)

if (Number.isFinite(hz)) {
  await step("A  uppercase, as SimConnect lists it", `${hz + 10_000} (>B:${KNOB}_Set)`)
  await step("B  lowercase, as the aircraft's code writes it", `${hz + 20_000} (>B:${KNOB.replace("[UID]", "[uid]")}_Set)`)
}
await step("C  a read of an input event no aircraft has", "(B:DUALINPUT_P23_NO_SUCH_EVENT, Number)")
await step("D  a preset no aircraft has", "1 (>B:DUALINPUT_P23_NO_SUCH_EVENT_Set)")

let restored = "the start read no frequency, so nothing moved"
if (Number.isFinite(hz)) {
  await link.exec(`${hz} (>B:${KNOB}_Set)`)
  await sleep(800)
  let end = await state()
  if (Number(end.standby) !== hz) {
    await link.exec(`${hz} (>K:ADF_STBY_SET)`)
    await sleep(800)
    end = await state()
  }
  restored = end.text
}

const exceptions = rec.timeline.filter((e) => e.kind === "exception").map((e) => `${e.name} on ${e.sent}`)
const report = [
  "p23 · Calculator code and input events named with a literal [UID], MSFS 2024",
  `${new Date(rec.started).toISOString()}, ${sim.version}`,
  `Aircraft: ${title}`,
  `${KNOB}: ${knob ? `listed, hash ${knob.hash}` : "not listed"}`,
  `At the start: ${start.text}`,
  ...lines,
  `At the end, after putting the standby frequency back: ${restored}`,
  `Exceptions: ${exceptions.join("; ") || "none"}`,
].join("\n")
console.log("\n" + report)
rec.writeReport(report)
link.stop()
// The SimConnect connection keeps Node running, as the first run's did after its report.
process.exit(0)
