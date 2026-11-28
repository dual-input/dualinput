/*
 * Walks one instrument's fields with the operations authoring's `inspector` panel module uses,
 * one small step at a time over the sim's inspector, and writes each step to a file before it
 * runs. MSFS 2024 crashed in WebKit's WTF.dll twice when the inspector opened the Baron 58P's
 * GTN750_INT, so when the sim goes down, the file's last line names the object and the
 * operation that took it. Reads only.
 *
 *   node experiments/areas/profiles/p12-walk-breadcrumbs.mjs <instrument key> [most objects]
 *
 * The key is the instrument's as its panel names it, such as GTN750_INT. The walk goes
 * breadth first through plain objects and arrays, as the module enters only those, and stops
 * after `most objects`, 3,000 by default.
 */

import { appendFileSync } from "node:fs"

import { Inspector, listPages } from "../../tools/inspector.mjs"
import { repoRelative, resultFile, slug } from "../../tools/results.mjs"

const key = process.argv[2]
const MOST = Number(process.argv[3] ?? 3000)
/** How many names one step reads, so a crash's step names at most this many. */
const BATCH = 20
/** The most names the module reads of one object, past which its list is cut short. */
const NAMES = 2001

if (!key) {
  console.error("give the instrument's key, such as GTN750_INT")
  process.exit(1)
}

// Written for Coherent GT, so ES5. Each helper resolves its object again from the instrument by
// own data properties, as an instrument() path does, so no handle outlives a step.
const HELPERS = `(function () {
  var p = window.DUALINPUT_P12 = { seen: new Set() }
  p.root = function (key) {
    var all = document.querySelectorAll("*")
    for (var i = 0; i < all.length; i++) {
      var e = all[i], id = e.instrumentIdentifier
      if (!id) continue
      var url = e.getAttribute("url") || "", q = url.indexOf("?")
      if ((q >= 0 ? id + "|" + url.slice(q + 1) : id) === key || id === key) return e
    }
    return null
  }
  p.at = function (key, steps) {
    var o = p.root(key)
    for (var i = 0; i < steps.length; i++) {
      if (o === null || typeof o !== "object") return undefined
      var d = Object.getOwnPropertyDescriptor(o, steps[i])
      if (!d || !("value" in d)) return undefined
      o = d.value
    }
    return o
  }
  p.names = function (key, steps) {
    var o = p.at(key, steps)
    if (o === undefined) return { gone: true }
    if (steps.length && p.seen.has(o)) return { seen: true }
    p.seen.add(o)
    if (Array.isArray(o)) return { length: o.length }
    var n = Object.getOwnPropertyNames(o)
    return { count: n.length, names: n.slice(0, ${NAMES}) }
  }
  p.kinds = function (key, steps, names) {
    var o = p.at(key, steps), out = []
    for (var i = 0; i < names.length; i++) {
      var d = Object.getOwnPropertyDescriptor(o, names[i])
      if (!d) { out.push("none"); continue }
      if (!("value" in d)) { out.push("accessor"); continue }
      var v = d.value, t = v === null ? "null" : typeof v
      if (t === "object" && typeof Node === "function" && v instanceof Node) t = "node"
      out.push(t)
    }
    return out
  }
  p.tags = function (key, steps, names) {
    var o = p.at(key, steps), out = []
    for (var i = 0; i < names.length; i++) out.push(Object.prototype.toString.call(Object.getOwnPropertyDescriptor(o, names[i]).value))
    return out
  }
  p.classes = function (key, steps, names) {
    var o = p.at(key, steps), out = []
    for (var i = 0; i < names.length; i++) {
      var v = Object.getOwnPropertyDescriptor(o, names[i]).value, name = "Object"
      var proto = Object.getPrototypeOf(v)
      var made = proto !== null && typeof proto === "object" ? Object.getOwnPropertyDescriptor(proto, "constructor") : undefined
      var c = made && "value" in made ? made.value : null
      var n = typeof c === "function" ? Object.getOwnPropertyDescriptor(c, "name") : undefined
      if (n && typeof n.value === "string" && n.value) name = n.value
      out.push(name)
    }
    return out
  }
  return "ok"
})()`

const pages = await listPages()
const page = pages.find((p) => String(p.title || "").endsWith(` - ${key.split("|")[0]}`))
if (!page) {
  console.error(`no panel holds ${key}`)
  process.exit(1)
}
const file = resultFile("profiles", `p12-walk-breadcrumbs-${slug(key)}`)
const crumb = (line) => appendFileSync(file, `${new Date().toISOString().slice(11, 23)} ${line}\n`)
crumb(`page ${page.id} ${page.title}, walking ${key}, at most ${MOST} objects`)
console.log(`writing each step to ${repoRelative(file)} before it runs`)

const insp = new Inspector(page.id)
await insp.open()
const run = async (what, expression) => {
  crumb(what)
  return insp.evaluate(expression)
}
await run("installs the helpers", HELPERS)

const queue = [[]]
let objects = 0
let enumerated = 0
try {
  while (queue.length && objects < MOST) {
    const steps = queue.shift()
    const at = steps.join(".") || "(the instrument)"
    const args = `${JSON.stringify(key)}, ${JSON.stringify(steps)}`
    const listed = await run(`names of ${at}`, `DUALINPUT_P12.names(${args})`)
    if (listed.gone || listed.seen) continue
    objects++
    let names = listed.names
    if (listed.length !== undefined) names = Array.from({ length: Math.min(listed.length, NAMES) }, (_, i) => String(i))
    if (listed.count > NAMES) crumb(`  ${at} holds ${listed.count} names, past the module's ${NAMES}`)
    enumerated += names.length
    for (let from = 0; from < names.length; from += BATCH) {
      const some = names.slice(from, from + BATCH)
      const list = JSON.stringify(some)
      const kinds = await run(`descriptors of ${at}: ${some.join(", ")}`, `DUALINPUT_P12.kinds(${args}, ${list})`)
      const objectNames = some.filter((_, i) => kinds[i] === "object")
      if (!objectNames.length) continue
      const tags = await run(`tags of ${at}: ${objectNames.join(", ")}`, `DUALINPUT_P12.tags(${args}, ${JSON.stringify(objectNames)})`)
      const other = objectNames.filter((_, i) => tags[i] !== "[object Object]" && tags[i] !== "[object Array]")
      if (other.length) {
        const classes = await run(`classes of ${at}: ${other.join(", ")}`, `DUALINPUT_P12.classes(${args}, ${JSON.stringify(other)})`)
        crumb(`  not entered: ${other.map((n, i) => `${n} ${tags[objectNames.indexOf(n)]} ${classes[i]}`).join("; ")}`)
      }
      objectNames.forEach((name, i) => {
        if (tags[i] === "[object Object]" || tags[i] === "[object Array]") queue.push([...steps, name])
      })
    }
  }
  crumb(`done: ${objects} objects, ${enumerated} names, ${queue.length} objects left in the queue`)
  console.log(`done: ${objects} objects, ${enumerated} names; the sim is still up`)
} catch (e) {
  crumb(`stopped: ${e.message}`)
  console.log(`stopped: ${e.message}\nthe last step before it is in ${repoRelative(file)}`)
} finally {
  insp.close()
}
