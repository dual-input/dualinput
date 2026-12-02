/*
 * p24: how does SimConnect resolve an `O:` variable's component path?
 *
 * A button's press animation is `100 * O:_ButtonAnimVar` in Asobo's
 * ASOBO_GT_Push_Button, and a click sets that variable to 1 (read in the sim's
 * fs-base-aircraft-common, ModelBehaviorDefs\Asobo\Generic\Complex\PushButton.xml).
 * The SDK's page on SimConnect_AddToDataDefinition names an `O:` variable as
 * `O:Path:To:Component@alias:NAME`. So writing 1 there from outside could play
 * a press, and the click its animation triggers, for a control with no input
 * event. This finds what SimConnect does with the path, in the C172 Classic,
 * without moving anything in the cockpit:
 *
 *   1. Read-back: a write to a made-up path, and whether it reads back.
 *   2. Aliases: which `@alias` forms hold a write, among made-up names, the
 *      attachment aliases in the preset's attached_objects.cfg, and model names.
 *   3. One name: a write at one path and alias, read at others.
 *   4. Decay: 0.01 written to _ButtonAnimVar at each guessed path for the
 *      clock's OAT button. The button's own update, ten times a second, takes
 *      0.2 off it down to 0, so only a write that reached the button falls to
 *      0. At 0.01 the press moves 1% of its travel and never reaches the click
 *      at 10%, so this is silent.
 *   5. The OAT button's real path, from Dev Mode's behaviors debugger, the same
 *      way, with and without an alias.
 *
 * The variables it writes are its own, named DUALINPUT_P24_*, or the buttons'
 * own press variables at 0.01, which their update clears.
 *
 *   node experiments/areas/profiles/p24-component-paths.mjs
 *
 * It needs the C172 Classic Passengers loaded in a flight.
 */

import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"

// The path Dev Mode's behaviors debugger showed for the M803 clock's OAT
// button (the user's screenshot, 2026-12-02).
const REAL = "CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON"
const LEAF = "Instrument_Clock_OAT_Button"
// Asobo's behavior categories, as the files in ModelBehaviorDefs\Asobo\Common
// and \Misc name them, and other common grouping names.
const PARENTS = [
  "AIRCRAFT", "AUTOPILOT", "DEICE", "ELECTRICAL", "ENGINE", "FUEL", "HANDLING", "INSTRUMENT", "INSTRUMENTS",
  "LANDINGGEAR", "LIGHTING", "LIGHTS", "PASSENGER", "PILOT", "PRESSURIZATION", "SAFETY", "MISC", "NAVCOM",
  "RADIO", "AVIONICS", "GPS", "TRANSPONDER", "CLOCK", "Clock", "INSTRUMENT_Clock", "GAUGES", "COCKPIT", "CABIN",
  "INTERIOR", "PANEL", "MAIN_PANEL", "INSTRUMENT_PANEL", "SWITCHES", "BUTTONS", "KNOBS",
]
// The attachment aliases of c172sp_classic_passengers\config\attached_objects.cfg
// and its interior attachment's, read in the C172 Classic's minimal.fsarchive.
const ALIASES = ["Interior_Classic", "Exterior", "Interior_Passengers", "Interior_Door_Copilot", "GNS530", "GNS430"]

const rec = new Recorder("p24-component-paths", { area: "profiles" })
const sim = await Sim.connect(rec, { name: "DUALINPUT P24 component-paths" })
rec.open()
const title = (await sim.readStrings(["TITLE"])).get("TITLE")
const lines = []
const say = (line) => { rec.log("step", line); lines.push(line) }
const tag = String(Date.now() % 100000)

// Writes value at each name, then returns each name's read 400ms later.
async function writeRead(names, value) {
  const got = new Map()
  for (let i = 0; i < names.length; i += 80) {
    const chunk = names.slice(i, i + 80)
    sim.set(chunk, chunk.map(() => value), { quiet: true })
    await sleep(400)
    const r = await sim.read(chunk.map((n) => [n, "number"]))
    for (const n of chunk) got.set(n, r.get(n))
  }
  return got
}

// 1. Read-back.
{
  const names = ["DUALINPUT_P24_NO_SUCH", "DUALINPUT:P24:NO:SUCH", "INSTRUMENTS:DUALINPUT_P24_NO_SUCH"].map((p) => `O:${p}:DUALINPUT_P24_${tag}_A`)
  const got = await writeRead(names, 1)
  say(`1. Read-back: wrote 1 at ${names.length} made-up paths with no alias, and ${names.filter((n) => got.get(n) === 1).length} read it back`)
}

// 2. Aliases.
{
  const forms = [
    ...["DUALINPUT_P24_NO_SUCH", "Asobo_Clock_AS803", "AS803", "CLOCK_DIGITAL_01", "ATTACH_Clock"].map((a) => [`@${a}`, "made up, or the clock attachment's folder, model, root component, or node"]),
    ...ALIASES.map((a) => [`@${a}`, "an attachment alias"]),
    ...["interior", "INTERIOR", "ENGINE"].map((a) => [`@${a}`, "a model name"]),
    ["foo@ENGINE", "a made-up path before a model name"],
    ["ENGINE@foo", "a model name before a made-up alias"],
  ]
  const names = forms.map(([f]) => `O:${f}:DUALINPUT_P24_${tag}_B`)
  const got = await writeRead(names, 1)
  say(`2. Aliases that held a written 1: ${forms.filter((_, i) => got.get(names[i]) === 1).map(([f]) => f).join(", ") || "none"}; that read 0: ${forms.filter((_, i) => got.get(names[i]) !== 1).map(([f]) => f).join(", ") || "none"}`)
}

// 3. One name.
{
  const v = `DUALINPUT_P24_${tag}_C`
  sim.set([`O:foo@Interior_Classic:${v}`, `O:foo:bar:${v}`], [7, 9], { quiet: true })
  await sleep(400)
  const others = [`O:bar@Interior_Classic:${v}`, `O:x@Exterior:${v}`, `O:somewhere:else:${v}`, `O:${REAL}:${v}`]
  const got = await sim.read(others.map((n) => [n, "number"]))
  say(`3. One name: wrote 7 at O:foo@Interior_Classic:${v}, then 9 at O:foo:bar:${v}; read ${others.map((n) => `${got.get(n)} at ${n}`).join(", ")}`)
}

// 4 and 5. Decay.
const SMALL = 0.01
async function decay(paths) {
  const names = paths.map((p) => `O:${p}:_ButtonAnimVar`)
  const got = await writeRead(names, SMALL)
  return paths.filter((_, i) => got.has(names[i]) && got.get(names[i]) !== SMALL)
}
const guesses = [LEAF, ...PARENTS.map((p) => `${p}:${LEAF}`), ...PARENTS.flatMap((a) => PARENTS.map((b) => `${a}:${b}:${LEAF}`))]
const withAlias = guesses.slice(0, 1 + PARENTS.length).flatMap((g) => [`${g}@Interior_Classic`, `${g}@interior`])
const fell = await decay([...guesses, ...withAlias])
say(`4. Decay: of ${guesses.length + withAlias.length} guessed paths for the OAT button, to depth 3 with no alias and to depth 2 with @Interior_Classic or @interior, ${fell.length ? `these fell to 0: ${fell.join(", ")}` : "none fell to 0"}`)
const real = [REAL, `${REAL}@interior`, `${REAL}@Interior_Classic`, REAL.toLowerCase(), REAL.replace("SELECT", "").replace("OAT_BUTTON", "SELECT_BUTTON")]
const realFell = await decay(real)
say(`5. The real path: ${real.map((p) => `O:${p}:_ButtonAnimVar ${realFell.includes(p) ? "fell to 0" : "kept 0.01"}`).join("; ")}`)

const exceptions = rec.timeline.filter((e) => e.kind === "exception").map((e) => `${e.name} on ${e.sent}`)
const report = [
  "p24 · How SimConnect resolves an O: variable's component path, MSFS 2024",
  `${new Date(rec.started).toISOString()}, ${sim.version}`,
  `Aircraft: ${title}`,
  ...lines,
  `SimConnect exceptions: ${exceptions.length ? `${exceptions.length}, the first: ${exceptions.slice(0, 5).join("; ")}` : "none"}`,
].join("\n")
console.log("\n" + report)
rec.writeReport(report)
process.exit(0)
