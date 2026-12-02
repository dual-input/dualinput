/*
 * p25: does writing a button's `O:_ButtonAnimVar` through SimConnect play its
 * press, and the click its animation triggers, with no input event?
 *
 * p24 found that SimConnect takes `O:Path:To:Component@alias:NAME`, and that
 * every path that doesn't resolve shares one variable per name. This takes the
 * C172 Classic clock's OAT button's real path, from Dev Mode's behaviors
 * debugger, and first checks it silently: it writes 0.01, which the button's
 * own update takes to 0 within 100ms only if the write reached the button.
 *
 *   node experiments/areas/profiles/p25-press-sitting.mjs check "<path>"
 *   node experiments/areas/profiles/p25-press-sitting.mjs sit "<path>"
 *
 * <path> runs down to the OAT button, without the variable's name, such as
 * `A:B:Instrument_Clock_OAT_Button@Interior_Classic` (hypothetical). `check`
 * tries it as given, with `@Interior_Classic`, and without an alias.
 *
 * `sit` is the run a listener hears, about 20s. The PC beeps N times 1.5s
 * before attempt N, 4s apart:
 *   1 beep   the OAT button's input event, `1 (>B:INSTRUMENT_Clock_OAT_Push)`,
 *            which presses it, clicks, and cycles the clock's top display
 *   2 beeps  SimConnect writes 1 to the OAT button's `_ButtonAnimVar`
 *   3 beeps  calculator code writes 1 there, through fsc-editor's Link module
 *   4 beeps  SimConnect writes 1 to the Select button's `_ButtonAnimVar`, a
 *            button the run hasn't pressed through its input event
 * It reads both buttons' `_ButtonAnimVar` every frame, and the M803's display
 * modes before and after, and then puts the modes back through the M803's own
 * `H:` events, which play nothing.
 *
 * It needs the C172 Classic in a flight, and fsc-editor-link in Community.
 */

import { spawn } from "node:child_process"

import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Link } from "../aircraft/lib/link.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"
import { Inspector, listPages, selectPage } from "../../tools/inspector.mjs"

const [mode, given] = process.argv.slice(2)
if (!["check", "sit"].includes(mode) || !given) throw new Error('give check or sit, and the OAT button\'s path, such as "A:B:Instrument_Clock_OAT_Button@Interior_Classic"')
const bare = given.replace(/@[^:]*$/, "")
const alias = /@([^:]*)$/.exec(given)?.[1]
const forms = [...new Set([given, `${bare}@Interior_Classic`, bare])]
const anim = (path) => `O:${path}:_ButtonAnimVar`
// The Select button is the OAT button's sibling, in the case the path is given in.
const toSelect = (path) => path.replace(/oat_button/i, (m) => (m === m.toUpperCase() ? "SELECT_BUTTON" : "Select_Button"))

const rec = new Recorder(`p25-press-${mode}`, { area: "profiles" })
const sim = await Sim.connect(rec, { name: "DUALINPUT P25 press" })
rec.open()
const title = (await sim.readStrings(["TITLE"])).get("TITLE")
const lines = []
const say = (line) => { rec.log("step", line); lines.push(line) }

// Writes 0.01 at each form and reads every frame for 400ms: a press variable
// the button's update owns falls to 0 at its next tick.
async function decays(paths) {
  const names = paths.map(anim)
  const vars = names.map((n) => [n, "number"])
  sim.define(vars)
  sim.set(names, names.map(() => 0), { quiet: true })
  await sleep(300)
  const samples = []
  const w = sim.watch(vars, { period: "frame", changed: false, onData: (got) => samples.push(names.map((n) => got.get(n))) })
  await sleep(100)
  sim.set(names, names.map(() => 0.01), { quiet: true })
  await sleep(400)
  w.stop()
  return names.map((n, i) => {
    const seq = samples.map((s) => s[i])
    const after = seq.slice(seq.findIndex((v) => v === 0.01))
    const fell = seq.includes(0.01) && after.includes(0)
    return { path: paths[i], fell, seq: seq.filter((v, k) => k === 0 || v !== seq[k - 1]).join(" → ") }
  })
}

async function m803() {
  const page = selectPage(await listPages(), "M803")
  const insp = await new Inspector(page.id).open()
  const modes = await insp.evaluate("(() => { const i = document.querySelector('m803-element'); return { top: i.topSelectorMode, bottom: i.bottomSelectorMode } })()")
  insp.close()
  return modes
}

const results = await decays([...forms, toSelect(bare)])
for (const r of results) say(`${anim(r.path)} after a write of 0.01: ${r.seq}; ${r.fell ? "fell to 0, so the write reached the button" : "never fell to 0"}`)
const live = results.find((r) => r.fell && forms.includes(r.path))?.path

if (mode === "sit") {
  const path = live ?? given
  const select = toSelect(path)
  if (!live) say(`No form fell to 0, so the run uses ${path} as given`)
  const link = new Link(sim)
  const before = await m803()
  say(`M803 before: top ${before.top}, bottom ${before.bottom}`)

  const watched = [anim(path), anim(select)]
  const frames = []
  const w = sim.watch(watched.map((n) => [n, "number"]), { period: "frame", changed: true, onChange: (name, v, _b, t) => frames.push({ t, name, v }) })

  const T0 = Date.now() + 6000
  const attempts = [
    { beeps: 1, what: "B:INSTRUMENT_Clock_OAT_Push through calculator code", run: () => link.exec("1 (>B:INSTRUMENT_Clock_OAT_Push)") },
    { beeps: 2, what: `SimConnect writes 1 to ${anim(path)}`, run: () => sim.set([anim(path)], [1]) },
    { beeps: 3, what: `calculator code writes 1 to ${anim(path)}`, run: () => link.exec(`1 (>${anim(path)}, number)`) },
    { beeps: 4, what: `SimConnect writes 1 to ${anim(select)}`, run: () => sim.set([anim(select)], [1]) },
  ].map((a, i) => ({ ...a, at: T0 + i * 4000 }))

  // One PowerShell for every cue, timed on the wall clock this script uses.
  const cues = attempts.map((a) => `$w = ${a.at - 1500} - [DateTimeOffset]::Now.ToUnixTimeMilliseconds(); if ($w -gt 0) { Start-Sleep -Milliseconds $w }; ${Array.from({ length: a.beeps }, () => "[console]::Beep(1000, 150); Start-Sleep -Milliseconds 150").join("; ")}`).join("; ")
  spawn("powershell", ["-NoProfile", "-NonInteractive", "-Command", cues], { stdio: "ignore" })
  console.log(`\nThe run starts at ${new Date(T0 - 1500).toLocaleTimeString()} and ends about 14s later.\n`)

  for (const a of attempts) {
    await sleep(Math.max(0, a.at - Date.now()))
    const r = await a.run()
    a.t = Date.now()
    say(`${a.beeps} beep${a.beeps > 1 ? "s" : ""}: ${a.what}${r && typeof r === "object" && "ok" in r ? ` → ${r.error ?? (r.ok ? "ok" : "err")}` : ""}`)
  }
  await sleep(2500)
  w.stop()
  for (const a of attempts) {
    const seen = frames.filter((f) => f.t >= a.t - 50 && f.t < a.t + 3500)
    const show = (n) => seen.filter((f) => f.name === n).map((f) => f.v).join(" → ") || "no change"
    say(`After ${a.beeps} beep${a.beeps > 1 ? "s" : ""}, OAT ${show(anim(path))}; Select ${show(anim(select))}`)
  }

  const after = await m803()
  say(`M803 after: top ${after.top}, bottom ${after.bottom}`)
  for (const [key, event] of [["top", "oclock_oat"], ["bottom", "oclock_select"]]) {
    for (let i = 0; i < 4 && (await m803())[key] !== before[key]; i++) {
      await link.fire(event)
      await sleep(300)
    }
  }
  const restored = await m803()
  say(`M803 put back through H:oclock_oat and H:oclock_select: top ${restored.top}, bottom ${restored.bottom}`)
  link.stop()
}

const exceptions = rec.timeline.filter((e) => e.kind === "exception").map((e) => `${e.name} on ${e.sent}`)
const report = [
  `p25 · A button's press through its O:_ButtonAnimVar, ${mode}, MSFS 2024`,
  `${new Date(rec.started).toISOString()}, ${sim.version}`,
  `Aircraft: ${title}`,
  `Path given: ${given}${alias ? `, alias ${alias}` : ", no alias"}`,
  ...lines,
  `SimConnect exceptions: ${exceptions.join("; ") || "none"}`,
].join("\n")
console.log("\n" + report)
rec.writeReport(report)
process.exit(0)
