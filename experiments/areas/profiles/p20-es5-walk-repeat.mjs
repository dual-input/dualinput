/*
 * Runs p13's hand-written ES5 copy of the instrument inspector's walk inside a cockpit panel every
 * 250ms for a minute, and writes each second's count to a file as it comes. The module's walk,
 * compiled by esbuild to ES2017, crashed MSFS 2024 on the PMS50 GTN 750 within a second even held
 * to the instrument's own fields (p16), while p13's copy ran once and p19's ES5 loops ran repeated
 * without a crash, so this tells the walk's logic from the shape of the code that runs it. Reads only.
 *
 *   node experiments/areas/profiles/p20-es5-walk-repeat.mjs <page id or title> <instrument key> [seconds]
 */

import { appendFileSync } from "node:fs"

import { Inspector, listPages, selectPage } from "../../tools/inspector.mjs"
import { repoRelative, resultFile, slug } from "../../tools/results.mjs"

const [target, key] = process.argv.slice(2)
const SECONDS = Number(process.argv[4] ?? 60)
if (!target || !key) {
  console.error("give the panel's page and the instrument's key, such as 32 GTN750_INT")
  process.exit(1)
}

// p13's walk, ES5, with the walk's 2,000-read ceiling and 51-row sizing.
const START = `(function () {
  var MOST_READS = 2000, BIG_OVER = 50, LEFT_OUT = {}
  var s = window.DUALINPUT_P20 = { walks: 0, slowest: 0, reads: 0, objects: 0 }
  var el = null, all = document.querySelectorAll("*")
  for (var i = 0; i < all.length; i++) if (all[i].instrumentIdentifier === ${JSON.stringify(key)}) el = all[i]
  if (!el) return "no instrument"
  function isObject(v) { return v !== null && typeof v === "object" }
  function isNode(v) { return typeof Node === "function" && v instanceof Node }
  function walkable(v) { var tag = ""; try { tag = Object.prototype.toString.call(v) } catch (e) { return false } return tag === "[object Object]" || tag === "[object Array]" }
  function names(w, obj) {
    var left = MOST_READS - w.reads + 1
    try {
      if (Array.isArray(obj)) { var out = []; for (var i = 0; i < obj.length && i < left; i++) out.push(String(i)); return out }
      var all = Object.getOwnPropertyNames(obj)
      if (all.length <= left) return all
      w.cut = true
      return all.slice(0, left)
    } catch (e) { return [] }
  }
  function read(w, obj, name) {
    w.reads++
    if (w.reads > MOST_READS) { w.cut = true; return LEFT_OUT }
    try {
      var found = Object.getOwnPropertyDescriptor(obj, name)
      if (!found || !("value" in found)) return LEFT_OUT
      var v = found.value
      if (typeof v === "function" || typeof v === "symbol" || isNode(v)) return LEFT_OUT
      return v
    } catch (e) { return LEFT_OUT }
  }
  function size(w, obj, budget, inside) {
    var rows = 0, list = names(w, obj)
    for (var i = 0; i < list.length; i++) {
      if (rows >= budget || w.cut) break
      var v = read(w, obj, list[i])
      if (v === LEFT_OUT) continue
      if (!isObject(v) || !walkable(v)) { rows++; continue }
      if (w.seen.indexOf(v) >= 0 || inside.indexOf(v) >= 0) continue
      inside.push(v)
      w.objects++
      var held = size(w, v, budget - rows, inside)
      rows += held === 0 ? 1 : held
    }
    return rows
  }
  function rowsOf(w, obj, path, keys) {
    for (var i = 0; i < keys.length; i++) {
      if (w.cut) return
      var v = read(w, obj, keys[i])
      if (v === LEFT_OUT) continue
      var at = path ? path + "." + keys[i] : keys[i]
      if (!isObject(v) || !walkable(v)) { w.items.push({ path: at, text: typeof v === "string" ? v.slice(0, 120) : String(v) }); continue }
      if (w.seen.indexOf(v) >= 0) continue
      w.seen.push(v)
      var held = size(w, v, BIG_OVER + 1, [])
      if (w.cut) return
      w.items.push({ path: at, text: "object" })
      if (held > 0 && held <= BIG_OVER) rowsOf(w, v, at, names(w, v))
    }
  }
  s.timer = setInterval(function () {
    var t0 = Date.now()
    var w = { reads: 0, cut: false, seen: [el], items: [], objects: 0 }
    try { rowsOf(w, el, "", names(w, el)) } catch (e) { s.error = String(e) }
    JSON.stringify(w.items)
    s.walks++
    s.reads = w.reads
    s.objects = w.objects
    var ms = Date.now() - t0
    if (ms > s.slowest) s.slowest = ms
  }, 250)
  s.stop = function () { clearInterval(s.timer) }
  return "walking"
})()`

const page = selectPage(await listPages(), target)
const file = resultFile("profiles", `p20-es5-walk-repeat-${slug(page.title)}`)
const note = (line) => appendFileSync(file, `${new Date().toISOString().slice(11, 23)} ${line}\n`)
note(`page ${page.id} ${page.title}, p13's ES5 walk of ${key} every 250ms for ${SECONDS}s`)
console.log(`writing to ${repoRelative(file)}`)

const insp = new Inspector(page.id)
await insp.open()
note(`started: ${await insp.evaluate(START)}`)
const until = Date.now() + SECONDS * 1000
let alive = true
while (alive && Date.now() < until) {
  try {
    note(await insp.evaluate("JSON.stringify({ walks: DUALINPUT_P20.walks, slowest: DUALINPUT_P20.slowest, reads: DUALINPUT_P20.reads, objects: DUALINPUT_P20.objects, error: DUALINPUT_P20.error || null })"))
  } catch (e) {
    note(`the panel stopped answering: ${e.message}`)
    alive = false
  }
  await new Promise((r) => setTimeout(r, 1000))
}
if (alive) {
  try {
    await insp.evaluate("DUALINPUT_P20.stop(); delete window.DUALINPUT_P20; 'stopped'")
  } catch (e) {
    // A panel that went down has nothing to stop.
  }
}
note(alive ? "ended: time up, the panel still answering" : "ended: the panel stopped answering")
console.log(alive ? "ended: time up, the panel still answering" : "ended: the panel stopped answering")
insp.close()
