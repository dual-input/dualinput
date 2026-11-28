/*
 * Repeats, on one instrument's own fields every 250ms, the operations the instrument inspector's
 * walk makes, adding one more each phase, and writes the phase and each second's count to a file
 * as they come. The walk held to the PMS50 GTN 750's own fields crashed MSFS 2024 within a second,
 * while baseNames() with an idle timer ran a minute clean (p16), so the phase the sim goes down in
 * names the operation. Reads only.
 *
 *   node experiments/areas/profiles/p19-root-ops.mjs <page id or title> <instrument key> [seconds a phase]
 *
 * The phases: 1, list the names; 2, and read each one's descriptor; 3, and test each value with
 * `instanceof Node`; 4, and ask `Object.prototype.toString` of each object value; 5, and make the
 * list as JSON.
 */

import { appendFileSync } from "node:fs"

import { Inspector, listPages, selectPage } from "../../tools/inspector.mjs"
import { repoRelative, resultFile, slug } from "../../tools/results.mjs"

const [target, key] = process.argv.slice(2)
const PHASE_S = Number(process.argv[4] ?? 15)
const PHASES = 5
if (!target || !key) {
  console.error("give the panel's page and the instrument's key, such as 32 GTN750_INT")
  process.exit(1)
}

// Written for Coherent GT, so ES5.
const START = `(function () {
  var s = window.DUALINPUT_P19 = { phase: 1, ticks: 0, slowest: 0, names: 0 }
  var el = null, all = document.querySelectorAll("*")
  for (var i = 0; i < all.length; i++) if (all[i].instrumentIdentifier === ${JSON.stringify(key)}) el = all[i]
  if (!el) return "no instrument"
  s.timer = setInterval(function () {
    var t0 = Date.now(), p = s.phase, rows = []
    var names = Object.getOwnPropertyNames(el)
    s.names = names.length
    if (p >= 2) {
      for (var j = 0; j < names.length; j++) {
        var d = Object.getOwnPropertyDescriptor(el, names[j])
        if (!d || !("value" in d)) continue
        var v = d.value, kind = typeof v
        if (p >= 3 && v !== null && kind === "object" && typeof Node === "function" && v instanceof Node) kind = "node"
        if (p >= 4 && v !== null && kind === "object") kind = Object.prototype.toString.call(v)
        rows.push({ name: names[j], kind: kind })
      }
    }
    if (p >= 5) JSON.stringify(rows)
    s.ticks++
    var ms = Date.now() - t0
    if (ms > s.slowest) s.slowest = ms
  }, 250)
  s.stop = function () { clearInterval(s.timer) }
  return "running phase 1"
})()`

const page = selectPage(await listPages(), target)
const file = resultFile("profiles", `p19-root-ops-${slug(page.title)}`)
const note = (line) => appendFileSync(file, `${new Date().toISOString().slice(11, 23)} ${line}\n`)
note(`page ${page.id} ${page.title}, ${key}'s own fields every 250ms, ${PHASE_S}s a phase`)
console.log(`writing to ${repoRelative(file)}`)

const insp = new Inspector(page.id)
await insp.open()
note(`started: ${await insp.evaluate(START)}`)
let alive = true
for (let phase = 1; phase <= PHASES && alive; phase++) {
  try {
    await insp.evaluate(`DUALINPUT_P19.phase = ${phase}; "phase ${phase}"`)
    note(`phase ${phase}`)
  } catch (e) {
    note(`the panel stopped answering: ${e.message}`)
    alive = false
    break
  }
  const until = Date.now() + PHASE_S * 1000
  while (alive && Date.now() < until) {
    try {
      note(await insp.evaluate("JSON.stringify({ phase: DUALINPUT_P19.phase, ticks: DUALINPUT_P19.ticks, slowest: DUALINPUT_P19.slowest, names: DUALINPUT_P19.names })"))
    } catch (e) {
      note(`the panel stopped answering: ${e.message}`)
      alive = false
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
}
if (alive) {
  try {
    await insp.evaluate("DUALINPUT_P19.stop(); delete window.DUALINPUT_P19; 'stopped'")
  } catch (e) {
    // A panel that went down has nothing to stop.
  }
}
note(alive ? "ended: every phase ran, the panel still answering" : "ended: the panel stopped answering")
console.log(alive ? "ended: every phase ran" : "ended: the panel stopped answering")
insp.close()
