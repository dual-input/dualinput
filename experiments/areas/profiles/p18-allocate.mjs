/*
 * Allocates inside a cockpit panel what one instrument inspector walk allocates, every 250ms for
 * a minute, and reads nothing of the panel's gauge, writing each second's count to a file as it
 * comes. The module's walk crashed MSFS 2024 on the PMS50 GTN 750 when repeated (p16), though
 * every operation it makes ran clean there one step at a time (p12), so a crash here puts the cause
 * in the allocating, as a collection the engine runs more often, and none puts it in what the
 * walk reads. Reads nothing of the gauge.
 *
 *   node experiments/areas/profiles/p18-allocate.mjs <page id or title> [seconds]
 */

import { appendFileSync } from "node:fs"

import { Inspector, listPages, selectPage } from "../../tools/inspector.mjs"
import { repoRelative, resultFile, slug } from "../../tools/results.mjs"

const target = process.argv[2]
const SECONDS = Number(process.argv[3] ?? 60)
if (!target) {
  console.error("give the panel's page id or a part of its title")
  process.exit(1)
}

// Written for Coherent GT, so ES5. Each tick makes about what a walk of the PMS50 GTN 750 makes:
// 2,750 names, 2,000 small results, 214 sets of seen objects, and a 40 KB list as JSON.
const START = `(function () {
  var s = window.DUALINPUT_P18 = { ticks: 0, slowest: 0, size: 0 }
  s.timer = setInterval(function () {
    var t0 = Date.now(), names = [], items = [], seen = new Set()
    for (var i = 0; i < 2750; i++) names.push("field" + i + "_" + s.ticks)
    for (var j = 0; j < 2000; j++) items.push({ t: "field", path: "a.b." + names[j % names.length], name: names[j % names.length], depth: j % 6, value: { kind: "number", text: String(j * 1.5) }, base: false })
    for (var k = 0; k < 214; k++) { var inside = new Set(); inside.add(items[k]); seen.add(items[k]) }
    var text = JSON.stringify({ items: items.slice(0, 450), base: 63, cut: true })
    s.size = text.length
    s.ticks++
    var ms = Date.now() - t0
    if (ms > s.slowest) s.slowest = ms
  }, 250)
  s.stop = function () { clearInterval(s.timer) }
  return "allocating"
})()`

const page = selectPage(await listPages(), target)
const file = resultFile("profiles", `p18-allocate-${slug(page.title)}`)
const note = (line) => appendFileSync(file, `${new Date().toISOString().slice(11, 23)} ${line}\n`)
note(`page ${page.id} ${page.title}, allocating every 250ms for ${SECONDS}s`)
console.log(`writing to ${repoRelative(file)}`)

const insp = new Inspector(page.id)
await insp.open()
note(`started: ${await insp.evaluate(START)}`)
const until = Date.now() + SECONDS * 1000
let alive = true
while (alive && Date.now() < until) {
  try {
    note(await insp.evaluate("JSON.stringify({ ticks: DUALINPUT_P18.ticks, slowest: DUALINPUT_P18.slowest, size: DUALINPUT_P18.size })"))
  } catch (e) {
    note(`the panel stopped answering: ${e.message}`)
    alive = false
  }
  await new Promise((r) => setTimeout(r, 1000))
}
if (alive) {
  try {
    await insp.evaluate("DUALINPUT_P18.stop(); delete window.DUALINPUT_P18; 'stopped'")
  } catch (e) {
    // A panel that went down has nothing to stop.
  }
}
note(alive ? "ended: time up, the panel still answering" : "ended: the panel stopped answering")
console.log(alive ? "ended: time up, the panel still answering" : "ended: the panel stopped answering")
insp.close()
