/*
 * p27: does a button only `H:` reaches play its press from its `_ButtonAnimVar`,
 * and does the WASM Vars API reach a component's `O:` variable as SimConnect
 * does? In the Black Square Baron Pro, whose weather radar's range buttons run
 * only `(>H:bksq_wradar1_radarRangeInc)` and `(>H:bksq_wradar1_radarRangeDec)`
 * on a click, through Asobo's ASOBO_GT_Push_Button, which writes 1 to
 * `O:_ButtonAnimVar` and plays the clicks on its animation (read in
 * bksq-aircraft-baronpro, SimObjects\Airplanes\bksq-aircraft-baronpro\model.base\
 * BaronProfessional_Base_INT.xml, and the sim's fs-base-aircraft-common,
 * ModelBehaviorDefs\Asobo\Generic\Complex\PushButton.xml).
 *
 * The buttons' paths follow the interior XML's nesting of <Component> elements,
 * AVIONICS, then WeatherRadar, then the button, since the interior is a model of
 * its own, not an attachment; the 0.01 test says whether that's the path. It
 * also runs p26's checks that a path names a real component, on these paths and
 * wrong ones.
 *
 *   node experiments/areas/profiles/p27-module-sitting.mjs check|sit
 *
 * `check` is silent. `sit` is the run a listener hears, about 12s; the PC beeps N
 * times 1.5s before attempt N, 4s apart:
 *   1 beep   SimConnect writes 1 to Range Up's `_ButtonAnimVar`
 *   2 beeps  the module writes 1 to Range Down's, through fsVarsRegisterOVar
 *            and fsVarsOVarSet
 *
 * It needs the Baron Pro in a flight, and p27's module, which
 * p27-module/build.mjs --install puts in the Community folder.
 */

import { spawn } from "node:child_process"

import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"
import { pathCheck } from "./lib/path-check.mjs"
import { moduleChannel, showAnswer } from "./p27-module/channel.mjs"

const mode = process.argv[2]
if (!["check", "sit"].includes(mode)) throw new Error("give check or sit")

const UP = "AVIONICS:WeatherRadar:RadarRangeUp"
const DOWN = "AVIONICS:WeatherRadar:RadarRangeDown"
const VAR = "_ButtonAnimVar"
const o = (path, name = VAR) => `O:${path}:${name}`

const rec = new Recorder(`p27-module-${mode}`, { area: "profiles" })
const sim = await Sim.connect(rec, { name: "DUALINPUT P27 module" })
rec.open()
const title = (await sim.readStrings(["TITLE"])).get("TITLE")
const lines = []
const say = (line) => { rec.log("step", line); lines.push(line) }
const fmt = (v) => (typeof v === "number" ? String(Math.round(v * 10000) / 10000) : String(v))

const channel = moduleChannel(sim)
const module = (op, path, name = VAR, value = 0) => channel.call(op, path, name, value)
const show = (a) => showAnswer(a, fmt)

// 0. The module is loaded and answering.
const alive = await channel.status()
say(`0. Module: ${alive.answers ? "answers" : "doesn't answer"}; frames ${fmt(alive.frames)}, exceptions ${fmt(alive.exceptions)}`)

// 1. Which paths the module's two lookups give an id for.
const paths = [UP, `${UP}@interior`, UP.toLowerCase(), "AVIONICS:WeatherRadar:DUALINPUT_P27_NO_SUCH", "DUALINPUT_P27_NO_SUCH"]
for (const p of paths) say(`1. ${VAR} at ${p}: fsVarsGetOVarId ${show(await module("getId", p))}; fsVarsRegisterOVar ${show(await module("register", p))}`)
say(`1. DUALINPUT_P27_NO_SUCH_VAR at ${UP}: fsVarsGetOVarId ${show(await module("getId", UP, "DUALINPUT_P27_NO_SUCH_VAR"))}`)

// 2. SimConnect's 0.01 test at both buttons, with and without an alias.
async function decays(names, write) {
  const vars = names.map((n) => [n, "number"])
  sim.define(vars)
  sim.set(names, names.map(() => 0), { quiet: true })
  await sleep(300)
  const samples = []
  const w = sim.watch(vars, { period: "frame", changed: false, onData: (got) => samples.push(names.map((n) => got.get(n))) })
  await sleep(100)
  await write()
  await sleep(400)
  w.stop()
  return names.map((n, i) => {
    const seq = samples.map((s) => s[i])
    const fell = seq.includes(0.01) && seq.slice(seq.indexOf(0.01)).includes(0)
    return `${n}: ${seq.filter((v, k) => k === 0 || v !== seq[k - 1]).map(fmt).join(" → ")}${fell ? ", fell to 0" : ""}`
  })
}
const forms = [o(UP), o(`${UP}@interior`), o(DOWN)]
for (const line of await decays(forms, () => sim.set(forms, forms.map(() => 0.01), { quiet: true }))) say(`2. SimConnect wrote 0.01: ${line}`)

// 3. The module's 0.01 at Range Down, read every frame through SimConnect, and
// the module's own read before and after.
say(`3. Module read before: ${show(await module("get", DOWN))}`)
for (const line of await decays([o(DOWN)], () => module("set", DOWN, VAR, 0.01))) say(`3. The module wrote 0.01 through fsVarsOVarSet: ${line}`)
say(`3. Module read after: ${show(await module("get", DOWN))}`)

// 4. Whether the module and SimConnect share the variable a path that names no
// component falls into.
const stray = "DUALINPUT_P27_NO_SUCH"
await module("set", stray, "DUALINPUT_P27_SHARED", 7)
await sleep(200)
say(`4. The module wrote 7 at O:${stray}:DUALINPUT_P27_SHARED; SimConnect reads ${fmt(await sim.readOne(o(stray, "DUALINPUT_P27_SHARED")))} there, and ${fmt(await sim.readOne(o("somewhere:else", "DUALINPUT_P27_SHARED")))} at O:somewhere:else:DUALINPUT_P27_SHARED`)

// 5. Checks that a path names a real component, as p26's section 4 runs them.
const checks = [
  [UP, VAR], [UP.toLowerCase(), VAR], [`${UP}@interior`, VAR], [`${UP}@DUALINPUT_P27_NO_SUCH`, VAR],
  ["RadarRangeUp", VAR], ["WeatherRadar:RadarRangeUp", VAR], ["AVIONICS:WeatherRadar", VAR],
  [UP, "DUALINPUT_P27_NO_SUCH_VAR"], [UP, "_ButtonAnimVr"],
]
for (const [p, n] of checks) {
  const r = await pathCheck(sim, p, n)
  say(`5. ${n} at ${p}: ${r.verdict}, read ${fmt(r.value)}; fsVarsGetOVarId ${show(await module("getId", p, n))}`)
}

if (mode === "sit") {
  const frames = []
  const w = sim.watch([[o(UP), "number"], [o(DOWN), "number"]], { period: "frame", changed: true, onChange: (name, v, _b, t) => frames.push({ t, name, v }) })
  const T0 = Date.now() + 6000
  // The module's write, only when its lookup finds Range Down; otherwise
  // SimConnect presses it too, so both beeps show a press.
  const moduleFinds = (await module("getId", DOWN)).id >= 0
  const attempts = [
    { beeps: 1, what: `SimConnect writes 1 to ${o(UP)}`, run: () => sim.set([o(UP)], [1]) },
    moduleFinds
      ? { beeps: 2, what: `the module writes 1 to ${o(DOWN)}`, run: () => module("set", DOWN, VAR, 1) }
      : { beeps: 2, what: `SimConnect writes 1 to ${o(DOWN)}, since the module's lookup doesn't find it`, run: () => sim.set([o(DOWN)], [1]) },
  ].map((a, i) => ({ ...a, at: T0 + i * 4000 }))

  // One PowerShell for every cue, timed on the wall clock this script uses.
  const cues = attempts.map((a) => `$w = ${a.at - 1500} - [DateTimeOffset]::Now.ToUnixTimeMilliseconds(); if ($w -gt 0) { Start-Sleep -Milliseconds $w }; ${Array.from({ length: a.beeps }, () => "[console]::Beep(1000, 150); Start-Sleep -Milliseconds 150").join("; ")}`).join("; ")
  spawn("powershell", ["-NoProfile", "-NonInteractive", "-Command", cues], { stdio: "ignore" })
  console.log(`\nThe run starts at ${new Date(T0 - 1500).toLocaleTimeString()} and ends about 8s later.\n`)

  for (const a of attempts) {
    await sleep(Math.max(0, a.at - Date.now()))
    const r = await a.run()
    a.t = Date.now()
    say(`${a.beeps} beep${a.beeps > 1 ? "s" : ""}: ${a.what}${r && typeof r === "object" && "id" in r ? ` → ${show(r)}` : ""}`)
  }
  await sleep(2500)
  w.stop()
  for (const a of attempts) {
    const seen = frames.filter((f) => f.t >= a.t - 50 && f.t < a.t + 3000)
    const trace = (n) => seen.filter((f) => f.name === n).map((f) => fmt(f.v)).join(" → ") || "no change"
    say(`After ${a.beeps} beep${a.beeps > 1 ? "s" : ""}: Range Up ${trace(o(UP))}; Range Down ${trace(o(DOWN))}`)
  }
}

channel.stop()
const exceptions = rec.timeline.filter((e) => e.kind === "exception").map((e) => `${e.name} on ${e.sent}`)
const report = [
  `p27 · An H:-only button's press, and O: variables from a WASM module, ${mode}, MSFS 2024`,
  `${new Date(rec.started).toISOString()}, ${sim.version}`,
  `Aircraft: ${title}`,
  ...lines,
  `SimConnect exceptions: ${exceptions.join("; ") || "none"}`,
].join("\n")
console.log("\n" + report)
rec.writeReport(report)
process.exit(0)
