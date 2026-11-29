/*
 * Runs the instrument inspector module's own walk, bundled from src/ with esbuild, inside a
 * cockpit panel every 250ms for a minute, as the module does, but with no bridge and no send, and
 * writes each second's walks, their slowest time, and the list's size to a file as they come.
 * The sim crashed when the module ran on the PMS50 GTN 750 for about nine seconds, while one walk
 * (p13) and large sends (p14) each ran clean, so a crash here puts the cause in the walk's
 * repetition, and none puts it in sending through the bridge. Reads only.
 *
 *   node experiments/areas/profiles/p16-walk-repeat.mjs <page id or title> <instrument key> [seconds] [parts off]
 *
 * With `parts off`, such as `format,class,chain`, it runs p17-walk-parts-entry.ts's copy of the
 * walk with those parts switched off, in place of the module's own.
 */

import { appendFileSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { Inspector, listPages, selectPage } from "../../tools/inspector.mjs"
import { repoRelative, resultFile, slug } from "../../tools/results.mjs"

const require = createRequire(import.meta.url)
const esbuild = require("esbuild")

const [target, key] = process.argv.slice(2)
const SECONDS = Number(process.argv[4] ?? 60)
const OFF = process.argv[5] === undefined ? null : process.argv[5].split(",").filter(Boolean)
if (!target || !key) {
  console.error("give the panel's page and the instrument's key, such as 32 GTN750_INT")
  process.exit(1)
}

// `es5` among the parts runs the module's own walk, with esbuild lowering its arrow functions,
// template strings, and default parameters, and every `let` and `const` made `var` as text, which
// this code allows since no closure keeps a loop's variable past its iteration: the same walk with
// no ES2015 syntax, to tell its logic from the code esbuild writes for ES2017.
const ES5 = OFF !== null && OFF.indexOf("es5") >= 0
const built = await esbuild.build({
  entryPoints: [join(dirname(fileURLToPath(import.meta.url)), OFF && !ES5 ? "p17-walk-parts-entry.ts" : "p16-walk-repeat-entry.ts")],
  bundle: true,
  format: "iife",
  target: "es2017",
  supported: ES5 ? { arrow: false, "template-literal": false, "default-argument": false } : {},
  write: false,
})
const WALK = ES5 ? built.outputFiles[0].text.replace(/\b(const|let) /g, "var ") : built.outputFiles[0].text
const BASE_LIST = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "p16-base-names.json"), "utf8"))

// Written for Coherent GT, so ES5. The timer is the module's 250ms, and stop() clears it.
const START = `(function () {
  var api = window.DUALINPUT_P16_WALK, s = window.DUALINPUT_P16 = { walks: 0, slowest: 0, size: 0, cut: false, error: null, last: null, longTexts: 0, longest: 0 }
  var el = null, all = document.querySelectorAll("*")
  for (var i = 0; i < all.length; i++) if (all[i].instrumentIdentifier === ${JSON.stringify(key)}) el = all[i]
  if (!el) return "no instrument"
  // \`nobase\` among the parts off passes no base names, so baseNames() never runs; \`listbase\`
  // passes the 71 names p16-base-names.json lists, read from the base classes' source on disk, so
  // baseNames() never runs either; \`nowalk\` keeps the timer and walks nothing.
  var off = window.DUALINPUT_P17_OFF || []
  var base = off.indexOf("nobase") >= 0 ? [] : off.indexOf("listbase") >= 0 ? ${JSON.stringify(BASE_LIST)} : api.baseNames()
  s.timer = setInterval(function () {
    var t0 = Date.now()
    if (off.indexOf("nowalk") >= 0) { s.walks++; return }
    try {
      var listed = api.list(el, { opened: [], closed: [], common: false }, base)
      var text = JSON.stringify(listed)
      if (text !== s.last) s.last = text
      s.size = text.length
      s.cut = listed.cut
      // A text the walk shows by its length alone, as "Text of N characters".
      s.longTexts = 0
      for (var j = 0; j < listed.items.length; j++) {
        var m = listed.items[j].t === "field" && /^Text of (\\d+) characters$/.exec(listed.items[j].value.text)
        if (m) { s.longTexts++; if (Number(m[1]) > s.longest) s.longest = Number(m[1]) }
      }
    } catch (e) {
      s.error = String(e)
    }
    s.walks++
    var ms = Date.now() - t0
    if (ms > s.slowest) s.slowest = ms
  }, 250)
  s.stop = function () { clearInterval(s.timer) }
  return "walking"
})()`

const page = selectPage(await listPages(), target)
const file = resultFile("profiles", `p16-walk-repeat-${slug(page.title)}`)
const note = (line) => appendFileSync(file, `${new Date().toISOString().slice(11, 23)} ${line}\n`)
note(`page ${page.id} ${page.title}, walking ${key} every 250ms for ${SECONDS}s${OFF ? `, with ${OFF.join(", ") || "no part"} off` : ""}`)
console.log(`writing to ${repoRelative(file)}`)

const insp = new Inspector(page.id)
insp.on("Console.messageAdded", ({ message }) => note(`console ${message.level}: ${String(message.text).slice(0, 300)}`))
await insp.open()
await insp.send("Console.enable", {})
await insp.evaluate(WALK)
// A run before this one in the same panel leaves its settings on window, so each run sets its own.
await insp.evaluate(`window.DUALINPUT_P17_OFF = ${JSON.stringify(OFF || [])}; delete window.DUALINPUT_P17_DEPTH; "set"`)
if (OFF) {
  // `depth=N` among the parts holds the walk to N levels below the instrument.
  const depth = OFF.map((part) => /^depth=(\d+)$/.exec(part)).find(Boolean)
  if (depth) await insp.evaluate(`window.DUALINPUT_P17_DEPTH = ${Number(depth[1])}; "set"`)
}
note(`started: ${await insp.evaluate(START)}`)

const STATS = `JSON.stringify({ walks: DUALINPUT_P16.walks, slowest: DUALINPUT_P16.slowest, size: DUALINPUT_P16.size, cut: DUALINPUT_P16.cut, longTexts: DUALINPUT_P16.longTexts, longest: DUALINPUT_P16.longest, error: DUALINPUT_P16.error })`
const until = Date.now() + SECONDS * 1000
let alive = true
while (alive && Date.now() < until) {
  try {
    note(await insp.evaluate(STATS))
  } catch (e) {
    note(`the panel stopped answering: ${e.message}`)
    alive = false
  }
  await new Promise((r) => setTimeout(r, 1000))
}
if (alive) {
  try {
    await insp.evaluate("DUALINPUT_P16.stop(); delete window.DUALINPUT_P16; delete window.DUALINPUT_P16_WALK; 'stopped'")
  } catch (e) {
    // A panel that went down has nothing to stop.
  }
}
note(alive ? "ended: time up, the panel still answering" : "ended: the panel stopped answering")
console.log(alive ? "ended: time up, the panel still answering" : "ended: the panel stopped answering")
insp.close()
