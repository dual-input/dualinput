/*
 * Runs authoring's `inspector` module's walk once, as src/features/authoring/panel/src/inspector.ts
 * has it at c28fcefe, on the instrument DUALINPUT_P13_KEY names, and reports how deep its
 * sizing recursion goes, with its reads, names, and time. The p12 probe read 3,000 of the PMS
 * GTN 750's objects one step at a time without the sim going down, so this measures what p12
 * didn't share with the module: one walk, recursing inside the panel. The recursion stops at
 * 400 levels, so the measurement itself can't run away. Reads only.
 *
 *   node experiments/tools/run.mjs eval <page> "window.DUALINPUT_P13_KEY = 'GTN750_INT'"
 *   node experiments/tools/run.mjs probe <page> experiments/areas/profiles/p13-walk-depth.js
 */
(function () {
  var KEY = window.DUALINPUT_P13_KEY
  var MOST_READS = 2000, BIG_OVER = 50, STOP_AT = 400
  var LEFT_OUT = {}
  var stats = { reads: 0, names: 0, deepest: 0, stopped: false, objects: 0, longestNames: 0, deepestPath: "" }

  function root() {
    var all = document.querySelectorAll("*")
    for (var i = 0; i < all.length; i++) if (all[i].instrumentIdentifier === KEY) return all[i]
    return null
  }
  function isObject(v) { return v !== null && typeof v === "object" }
  function isNode(v) { return typeof Node === "function" && v instanceof Node }
  function walkable(v) {
    var tag = ""
    try { tag = Object.prototype.toString.call(v) } catch (e) { return false }
    return tag === "[object Object]" || tag === "[object Array]"
  }
  function names(w, obj) {
    var left = MOST_READS - w.reads + 1
    try {
      if (Array.isArray(obj)) {
        var out = []
        for (var i = 0; i < obj.length && i < left; i++) out.push(String(i))
        stats.names += out.length
        return out
      }
      var all = Object.getOwnPropertyNames(obj)
      stats.names += all.length
      if (all.length > stats.longestNames) stats.longestNames = all.length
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
  function size(w, obj, budget, inside, depth, path) {
    if (depth > stats.deepest) { stats.deepest = depth; stats.deepestPath = path }
    if (depth >= STOP_AT) { stats.stopped = true; return budget }
    var rows = 0, list = names(w, obj)
    for (var i = 0; i < list.length; i++) {
      if (rows >= budget || w.cut) break
      var v = read(w, obj, list[i])
      if (v === LEFT_OUT) continue
      if (!isObject(v) || !walkable(v)) { rows++; continue }
      if (w.seen.has(v) || inside.has(v)) continue
      inside.add(v)
      stats.objects++
      var held = size(w, v, budget - rows, inside, depth + 1, path.length < 300 ? path + "." + list[i] : path)
      rows += held === 0 ? 1 : held
    }
    return rows
  }
  function rowsOf(w, obj, path, keys, depth) {
    for (var i = 0; i < keys.length; i++) {
      if (w.cut) return
      var v = read(w, obj, keys[i])
      if (v === LEFT_OUT || !isObject(v) || !walkable(v) || w.seen.has(v)) continue
      w.seen.add(v)
      var at = path ? path + "." + keys[i] : keys[i]
      var held = size(w, v, BIG_OVER + 1, new Set(), 1, at)
      if (w.cut) return
      if (held > 0 && held <= BIG_OVER) rowsOf(w, v, at, names(w, v), depth + 1)
    }
  }

  var el = root()
  if (!el) { console.log("no instrument " + KEY); return }
  var w = { reads: 0, cut: false, seen: new Set([el]) }
  var t0 = Date.now()
  try {
    rowsOf(w, el, "", names(w, el), 0)
  } catch (e) {
    console.log("the walk threw: " + e)
  }
  stats.reads = w.reads
  console.log(JSON.stringify({ key: KEY, ms: Date.now() - t0, cut: w.cut, stats: stats }, null, 1))
})()
