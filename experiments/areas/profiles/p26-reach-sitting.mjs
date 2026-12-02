/*
 * p26: how far does p25's finding reach in the C172 Classic? p25 wrote the
 * clock's `_ButtonAnimVar` through a SimConnect data definition of
 * `O:<component path>:<name>`, and the button played its press and click. This
 * tries two more cases there:
 *
 *   - A button inside an attachment with an alias, the GNS 530's (alias GNS530 in
 *     the preset's attached_objects.cfg): which form of its path reaches it, by
 *     p24's 0.01 test, and whether a write of 1 plays its press and click.
 *   - A variable that holds a control's state rather than an animation timer: an
 *     input event's `O:<IE>_Position`, which Asobo's input-event templates keep
 *     the control's position in (read in the sim's fs-base-aircraft-common,
 *     ModelBehaviorDefs\Asobo\Inputs\Generic.xml). Whether it reads the control's
 *     state, follows a change through the input event, and moves the control
 *     when written.
 *   - When p27's module is loaded, whether the WASM Vars API's
 *     fsVarsRegisterOVar and fsVarsOVarSet reach the same variables: the clock's
 *     OAT button inside its attachment, the GNS 530's button, and the state
 *     variable.
 *   - Whether a path's check holds, on real paths and wrong ones: a marker in
 *     the variable wrong paths share (lib/path-check.mjs), and the module's
 *     fsVarsGetOVarId.
 *
 *   node experiments/areas/profiles/p26-reach-sitting.mjs check|sit|watch <target> \
 *     --press=<path> [--press-var=_ButtonAnimVar] \
 *     --state=<path> --state-var=<name> --event=<input event name> [--event-to=<value>]
 *
 * Paths come from Dev Mode's behaviors debugger, without the variable's name.
 * `check` is silent but for the state test's change through the input event,
 * which it puts back. `sit` is the run a listener watches, about 25s; the PC beeps
 * N times 1.5s before attempt N, 4s apart:
 *   1 beep   SimConnect writes 1 to the button's press variable
 *   2 beeps  SimConnect writes a new value to the state variable
 *   3 beeps  SimConnect writes the state variable's first value back
 *   4 beeps  the module writes 1 to the clock's OAT button's press variable,
 *            when the module is loaded
 * It then puts the control back through its input event.
 *
 * It needs the C172 Classic in a flight, and for the module's cases, p27's
 * module, which p27-module/build.mjs --install puts in the Community folder.
 */

import { spawn } from "node:child_process"

import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"
import { pathCheck } from "./lib/path-check.mjs"
import { moduleChannel, showAnswer } from "./p27-module/channel.mjs"

// The clock's OAT button, which p25 reached (the user's screenshot of Dev Mode's
// behaviors debugger, 2026-12-02).
const CLOCK = "CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON"

const mode = process.argv[2]
const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback
const press = arg("press")
const pressVar = arg("press-var", "_ButtonAnimVar")
const state = arg("state")
const stateVar = arg("state-var")
const eventName = arg("event")
// The value the state test sets the input event to, in the input event's own
// units: HANDLING_FLAPS takes the handle in position 16k, so 8192 is half flaps.
const eventTo = arg("event-to")
if (!["check", "sit", "watch"].includes(mode) || !press || !state || !stateVar || !eventName) {
  throw new Error("give check or sit, --press=<path>, --state=<path>, --state-var=<name>, and --event=<input event name>")
}

const bare = (path) => path.replace(/@[^:]*$/, "")
const pressForms = [...new Set([press, bare(press), `${bare(press)}@GNS530`, `${bare(press)}@Interior_Classic`])]
const stateForms = [...new Set([state, bare(state), `${bare(state)}@Interior_Classic`, "DUALINPUT_P26_NO_SUCH"])]
const o = (path, name) => `O:${path}:${name}`

const rec = new Recorder(`p26-reach-${mode}`, { area: "profiles" })
const sim = await Sim.connect(rec, { name: "DUALINPUT P26 reach" })
rec.open()
const title = (await sim.readStrings(["TITLE"])).get("TITLE")
const lines = []
const say = (line) => { rec.log("step", line); lines.push(line) }
const fmt = (v) => (typeof v === "number" ? String(Math.round(v * 10000) / 10000) : String(v))

// The input event's hash, which the sim reassigns on each load.
const events = await sim.inputEvents()
const event = events.find((e) => e.name.toLowerCase() === eventName.toLowerCase())
if (!event) throw new Error(`no input event ${eventName} in this aircraft; ${events.length} listed`)
const readEvent = () => sim.getInputEvent(event.hash)
// The sim variables the state's control could drive: every light potentiometer,
// and the flaps' handle and surfaces.
const POTS = [
  ...Array.from({ length: 30 }, (_, i) => [`LIGHT POTENTIOMETER:${i + 1}`, "percent"]),
  ["FLAPS HANDLE PERCENT", "percent"], ["FLAPS HANDLE INDEX", "number"], ["TRAILING EDGE FLAPS LEFT PERCENT", "percent"],
]
const readPots = async () => sim.read(POTS)
const potsChanged = (a, b) => POTS.map(([n]) => n).filter((n) => a.get(n) !== b.get(n)).map((n) => `${n} ${fmt(a.get(n))} → ${fmt(b.get(n))}`).join(", ") || "none"
const readState = async () => {
  const got = await sim.read(stateForms.map((p) => [o(p, stateVar), "number"]))
  return stateForms.map((p) => `${fmt(got.get(o(p, stateVar)))} at ${o(p, stateVar)}`).join("; ")
}

// Zeroes each name, then reads every frame for 400ms around write(), which
// writes 0.01. A press variable's update takes 0.2 off ten times a second, so
// only a write that reached the button falls to 0.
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
  return names.map((name, i) => {
    const seq = samples.map((s) => s[i])
    const fell = seq.includes(0.01) && seq.slice(seq.indexOf(0.01)).includes(0)
    return { name, fell, seq: seq.filter((v, k) => k === 0 || v !== seq[k - 1]).map(fmt).join(" → ") }
  })
}

// `watch <target>` runs only one target's writes, each one beep 1.5s ahead,
// 4s apart, with nothing moving before the first beep, for a watcher told
// beforehand where to look:
//   press   SimConnect writes --press-to, by default 1, to the button's press
//           variable, with no alias, then with @GNS530; Asobo's
//           ASOBO_GT_Push_Button_Timed animates `(O:_ButtonAnimVar)` with no
//           `100 *`, so a press there is 100
//   state   SimConnect writes --state-to, by default 8192.5, to the state
//           variable, then its first value back
//   module  the module writes 1 to the clock's OAT button's press variable, twice
if (mode === "watch") {
  const target = process.argv[3]
  const pressTo = Number(arg("press-to", "1"))
  const stateName = o(state, stateVar)
  const before = await sim.readOne(stateName)
  const channel = moduleChannel(sim)
  const attempts = {
    press: [
      { what: `SimConnect writes ${pressTo} to ${o(bare(press), pressVar)}`, name: o(bare(press), pressVar), run: () => sim.set([o(bare(press), pressVar)], [pressTo]) },
      { what: `SimConnect writes ${pressTo} to ${o(`${bare(press)}@GNS530`, pressVar)}`, name: o(bare(press), pressVar), run: () => sim.set([o(`${bare(press)}@GNS530`, pressVar)], [pressTo]) },
    ],
    state: [
      { what: `SimConnect writes ${arg("state-to", "8192.5")} to ${stateName}, which read ${fmt(before)}`, name: stateName, run: () => sim.set([stateName], [Number(arg("state-to", "8192.5"))]) },
      { what: `SimConnect writes ${fmt(before)} back to ${stateName}`, name: stateName, run: () => sim.set([stateName], [before]) },
    ],
    module: [1, 2].map(() => ({ what: `the module writes 1 to ${o(CLOCK, "_ButtonAnimVar")}`, name: o(CLOCK, "_ButtonAnimVar"), run: () => channel.call("set", CLOCK, "_ButtonAnimVar", 1) })),
  }[target]
  if (!attempts) throw new Error("watch takes press, state, or module")
  const frames = []
  const watched = [...new Set(attempts.map((a) => a.name))].map((n) => [n, "number"])
  const w = sim.watch(watched, { period: "frame", changed: true, onChange: (name, v, _b, t) => frames.push({ t, name, v }) })
  const T0 = Date.now() + 3000
  attempts.forEach((a, i) => { a.at = T0 + i * 4000 })
  const cues = attempts.map((a) => `$w = ${a.at - 1500} - [DateTimeOffset]::Now.ToUnixTimeMilliseconds(); if ($w -gt 0) { Start-Sleep -Milliseconds $w }; [console]::Beep(1000, 150)`).join("; ")
  spawn("powershell", ["-NoProfile", "-NonInteractive", "-Command", cues], { stdio: "ignore" })
  const e0 = await readEvent()
  const p0 = await readPots()
  for (const [i, a] of attempts.entries()) {
    await sleep(Math.max(0, a.at - Date.now()))
    a.run()
    a.t = Date.now()
    say(`Beep ${i + 1}: ${a.what}`)
  }
  await sleep(2500)
  w.stop()
  for (const [i, a] of attempts.entries()) {
    const trace = frames.filter((f) => f.name === a.name && f.t >= a.t - 50 && f.t < a.t + 3500).map((f) => fmt(f.v)).join(" → ") || "no change"
    say(`After beep ${i + 1}: ${a.name} ${trace}`)
  }
  say(`Input event ${event.name} ${fmt(e0)} → ${fmt(await readEvent())}; sim variables changed: ${potsChanged(p0, await readPots())}`)
  const report = [`p26 · watch ${target}, MSFS 2024`, `${new Date(rec.started).toISOString()}, ${sim.version}`, `Aircraft: ${title}`, ...lines].join("\n")
  console.log("\n" + report)
  rec.writeReport(report)
  process.exit(0)
}

// 1. The button, at each form of its path.
const names = pressForms.map((p) => o(p, pressVar))
const pressed = await decays(names, () => sim.set(names, names.map(() => 0.01), { quiet: true }))
const fell = pressForms.filter((_, i) => pressed[i].fell)
for (const r of pressed) say(`1. ${r.name} after a write of 0.01: ${r.seq}; ${r.fell ? "fell to 0, so the write reached the button" : "never fell to 0"}`)

// 2. The state variable: its reads at each form beside the input event's value,
// then again after a change through the input event.
const first = await readEvent()
const pots0 = await readPots()
say(`2. Before: input event ${event.name} reads ${fmt(first)}; ${await readState()}`)
const changed = eventTo !== undefined ? Number(eventTo) : first === 0 ? 50 : first > 50 ? first / 2 : Math.min(100, first * 2)
sim.setInputEvent(event.hash, changed, { name: event.name })
await sleep(800)
const pots1 = await readPots()
const stateAtChanged = await sim.readOne(o(state, stateVar))
say(`2. After setting the input event to ${fmt(changed)}: it reads ${fmt(await readEvent())}; ${await readState()}; sim variables changed: ${potsChanged(pots0, pots1)}`)
sim.setInputEvent(event.hash, first, { name: event.name })
await sleep(800)
say(`2. Input event put back to ${fmt(first)}: it reads ${fmt(await readEvent())}; ${await readState()}`)

// 3. The module, when it's loaded: which paths its lookups give an id for, its
// 0.01 at the clock's button, read every frame through SimConnect, and its read
// of the state variable beside SimConnect's.
const channel = moduleChannel(sim)
const status = await channel.status()
const hasModule = status.answers
say(`3. Module: ${status.answers ? "answers" : "doesn't answer, so its cases are skipped"}; frames ${fmt(status.frames)}, exceptions ${fmt(status.exceptions)}`)
if (hasModule) {
  const show = (a) => showAnswer(a, fmt)
  const lookups = [[CLOCK, pressVar], [`${CLOCK}@Interior_Classic`, pressVar], [CLOCK, "DUALINPUT_P26_NO_SUCH_VAR"], ["DUALINPUT_P26_NO_SUCH", pressVar], ...pressForms.map((p) => [p, pressVar]), [state, stateVar]]
  for (const [p, n] of lookups) say(`3. ${n} at ${p}: fsVarsGetOVarId ${show(await channel.call("getId", p, n))}; fsVarsRegisterOVar ${show(await channel.call("register", p, n))}`)
  const [clock] = await decays([o(CLOCK, "_ButtonAnimVar")], () => channel.call("set", CLOCK, "_ButtonAnimVar", 0.01))
  say(`3. The module wrote 0.01 to the clock's button through fsVarsOVarSet; SimConnect read ${clock.seq}; ${clock.fell ? "fell to 0, so the write reached the button" : "never fell to 0"}`)
  say(`3. The state variable: the module reads ${show(await channel.call("get", state, stateVar))}; SimConnect reads ${fmt(await sim.readOne(o(state, stateVar)))}`)
  // Names nothing has touched in this run of the sim: whether fsVarsGetOVarId
  // refuses a variable a real component doesn't have, and whether a SimConnect
  // data definition of it creates it.
  const tag = String(Date.now() % 100000)
  for (const [p, n] of [[CLOCK, `DUALINPUT_P26_FRESH_${tag}`], [CLOCK, `_ButtonAnimVar${tag}`], [state, `${stateVar}${tag}`], [`DUALINPUT_P26_FRESH_PATH_${tag}`, pressVar]]) {
    const first = show(await channel.call("getId", p, n))
    const read = fmt(await sim.readOne(o(p, n)))
    say(`3. Fresh ${n} at ${p}: fsVarsGetOVarId ${first}; then SimConnect reads ${read}; then fsVarsGetOVarId ${show(await channel.call("getId", p, n))}`)
  }
}

// 4. Checks that a path names a real component, on real paths and wrong ones:
// lib/path-check.mjs's marker, and the module's fsVarsGetOVarId, which would
// write nothing. The leaf alone, the parent alone, a made-up variable at a real
// component, a misspelled one, an alias the clock's path misses, and one that
// names nothing.
const checks = [
  [CLOCK, "_ButtonAnimVar"],
  [CLOCK.toLowerCase(), "_ButtonAnimVar"],
  [`${CLOCK}@interior`, "_ButtonAnimVar"],
  [`${CLOCK}@DUALINPUT_P26_NO_SUCH`, "_ButtonAnimVar"],
  ["INSTRUMENT_CLOCK_OAT_BUTTON", "_ButtonAnimVar"],
  ["CLOCK_DIGITAL_01", "_ButtonAnimVar"],
  [CLOCK, "DUALINPUT_P26_NO_SUCH_VAR"],
  [CLOCK, "_ButtonAnimVr"],
  ...pressForms.map((p) => [p, pressVar]),
  [state, stateVar],
  [bare(state), stateVar],
  [state, `${stateVar}X`],
]
for (const [p, n] of checks) {
  const r = await pathCheck(sim, p, n)
  const id = hasModule ? `; fsVarsGetOVarId ${showAnswer(await channel.call("getId", p, n), fmt)}` : ""
  say(`4. ${n} at ${p}: ${r.verdict}, read ${fmt(r.value)}${id}`)
}

if (mode === "sit") {
  const pressPath = fell[0] ?? press
  if (!fell.length) say(`No form fell to 0, so the run writes at ${pressPath} as given`)
  const stateName = o(state, stateVar)
  const before = (await sim.read([[stateName, "number"]])).get(stateName)
  // The value the state variable took when the input event moved the control,
  // when it followed, so the write asks for a position the control has.
  const target = stateAtChanged !== before ? stateAtChanged : before === 0 ? 50 : before > 50 ? before / 2 : Math.min(100, before * 2)
  const clockName = o(CLOCK, "_ButtonAnimVar")
  const watched = [[o(pressPath, pressVar), "number"], [stateName, "number"], [clockName, "number"]]
  const frames = []
  const w = sim.watch(watched, { period: "frame", changed: true, onChange: (name, v, _b, t) => frames.push({ t, name, v }) })
  const pots = []

  const T0 = Date.now() + 6000
  const attempts = [
    { beeps: 1, what: `SimConnect writes 1 to ${o(pressPath, pressVar)}`, run: () => sim.set([o(pressPath, pressVar)], [1]) },
    { beeps: 2, what: `SimConnect writes ${fmt(target)} to ${stateName}, which read ${fmt(before)}`, run: () => sim.set([stateName], [target]) },
    { beeps: 3, what: `SimConnect writes ${fmt(before)} back to ${stateName}`, run: () => sim.set([stateName], [before]) },
    ...(hasModule ? [{ beeps: 4, what: `the module writes 1 to ${clockName}`, run: () => channel.call("set", CLOCK, "_ButtonAnimVar", 1) }] : []),
  ].map((a, i) => ({ ...a, at: T0 + i * 4000 }))

  // One PowerShell for every cue, timed on the wall clock this script uses.
  const cues = attempts.map((a) => `$w = ${a.at - 1500} - [DateTimeOffset]::Now.ToUnixTimeMilliseconds(); if ($w -gt 0) { Start-Sleep -Milliseconds $w }; ${Array.from({ length: a.beeps }, () => "[console]::Beep(1000, 150); Start-Sleep -Milliseconds 150").join("; ")}`).join("; ")
  spawn("powershell", ["-NoProfile", "-NonInteractive", "-Command", cues], { stdio: "ignore" })
  console.log(`\nThe run starts at ${new Date(T0 - 1500).toLocaleTimeString()} and ends about ${attempts.length * 4}s later.\n`)

  for (const a of attempts) {
    await sleep(Math.max(0, a.at - Date.now()))
    const p0 = await readPots()
    const e0 = await readEvent()
    a.run()
    a.t = Date.now()
    await sleep(1500)
    pots.push({ a, e0, e1: await readEvent(), changed: potsChanged(p0, await readPots()) })
    say(`${a.beeps} beep${a.beeps > 1 ? "s" : ""}: ${a.what}`)
  }
  await sleep(2500)
  w.stop()
  for (const { a, e0, e1, changed } of pots) {
    const seen = frames.filter((f) => f.t >= a.t - 50 && f.t < a.t + 3500)
    const show = (n) => seen.filter((f) => f.name === n).map((f) => fmt(f.v)).join(" → ") || "no change"
    say(`After ${a.beeps} beep${a.beeps > 1 ? "s" : ""}: press ${show(o(pressPath, pressVar))}; state ${show(stateName)}; clock ${show(clockName)}; input event ${fmt(e0)} → ${fmt(e1)}; sim variables changed: ${changed}`)
  }
  sim.setInputEvent(event.hash, first, { name: event.name })
  await sleep(800)
  say(`Put back through the input event: it reads ${fmt(await readEvent())}; ${await readState()}`)
}

const exceptions = rec.timeline.filter((e) => e.kind === "exception").map((e) => `${e.name} on ${e.sent}`)
const report = [
  `p26 · How far a SimConnect O: write reaches in the C172 Classic, ${mode}, MSFS 2024`,
  `${new Date(rec.started).toISOString()}, ${sim.version}`,
  `Aircraft: ${title}`,
  `Button: ${press}, ${pressVar}. State: ${state}, ${stateVar}, input event ${event.name}`,
  ...lines,
  `SimConnect exceptions: ${exceptions.join("; ") || "none"}`,
].join("\n")
console.log("\n" + report)
rec.writeReport(report)
process.exit(0)
