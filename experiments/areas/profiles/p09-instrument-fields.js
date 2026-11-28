/*
 * Prints each instrument's own data fields in a panel, as a tree, to see what an
 * instrument() path can reach: each step an own data property, no accessor, no call
 * (record/areas/plugins/01-plugins.md, "What a path reaches").
 * Reads only. Leaves are marked readable when instrument() would take them.
 *
 *   node experiments/tools/run.mjs probe <page> experiments/areas/profiles/p09-instrument-fields.js
 *
 * Set window.DUALINPUT_P09_OPTIONS = { depth: 3, children: 40 } with an eval first to change the limits.
 */
(function () {
  var opts = window.DUALINPUT_P09_OPTIONS || {}
  var DEPTH = opts.depth || 3
  var CHILDREN = opts.children || 40
  var lines = []
  var seen = []

  function kind(v) {
    if (v === null) return "null"
    if (Array.isArray(v)) return "array[" + v.length + "]"
    if (typeof v === "object" || typeof v === "function") {
      var name = v.constructor && v.constructor.name
      if (typeof Node !== "undefined" && v instanceof Node) return "<" + (v.tagName || v.nodeName || "node").toLowerCase() + ">"
      return typeof v === "function" ? "function" : (name || "object")
    }
    return typeof v
  }

  function leaf(v) {
    if (typeof v === "number") return String(v) + (isFinite(v) ? "  [reads]" : "")
    if (typeof v === "boolean") return String(v) + "  [reads as " + (v ? 1 : 0) + "]"
    if (typeof v === "string") return JSON.stringify(v.length > 60 ? v.slice(0, 60) + "..." : v) + "  [reads, 'string']"
    return null
  }

  function walk(obj, prefix, depth) {
    var names
    try { names = Object.getOwnPropertyNames(obj) } catch (e) { lines.push(prefix + "  (can't list: " + e + ")"); return }
    if (Array.isArray(obj)) names = names.filter(function (n) { return n !== "length" })
    var shown = 0
    for (var i = 0; i < names.length; i++) {
      var n = names[i]
      var d
      try { d = Object.getOwnPropertyDescriptor(obj, n) } catch (e) { continue }
      if (!d) continue
      var path = prefix ? prefix + "." + n : n
      if (shown++ >= CHILDREN) { lines.push(path.replace(/[^.]*$/, "") + "... " + (names.length - CHILDREN) + " more"); break }
      if (!("value" in d)) { lines.push(path + ": (getter, unreachable)"); continue }
      var v = d.value
      var l = leaf(v)
      if (l !== null) { lines.push(path + " = " + l); continue }
      var k = kind(v)
      if (v === null || v === undefined || typeof v === "function" || (typeof Node !== "undefined" && v instanceof Node)) { lines.push(path + ": " + k); continue }
      if (seen.indexOf(v) !== -1) { lines.push(path + ": " + k + " (seen above)"); continue }
      seen.push(v)
      var count = 0
      try { count = Object.getOwnPropertyNames(v).length } catch (e) {}
      if (depth >= DEPTH) { lines.push(path + ": " + k + " {" + count + " fields}"); continue }
      lines.push(path + ": " + k + " {" + count + " fields}")
      walk(v, path, depth + 1)
    }
  }

  var all = document.querySelectorAll("*")
  for (var i = 0; i < all.length; i++) {
    var el = all[i]
    if (!el.instrumentIdentifier) continue
    var chain = []
    var p = Object.getPrototypeOf(el)
    while (p && chain.length < 8) { chain.push((p.constructor && p.constructor.name) || "?"); p = Object.getPrototypeOf(p) }
    var url = el.getAttribute("url") || ""
    lines.push("=== " + el.instrumentIdentifier + (url.indexOf("?") >= 0 ? "|" + url.slice(url.indexOf("?") + 1) : ""))
    lines.push("class chain: " + chain.join(" > "))
    lines.push("own fields: " + Object.getOwnPropertyNames(el).length)
    lines.push("")
    seen = [el]
    walk(el, "", 1)
    lines.push("")
  }
  console.log(lines.join("\n"))
})()
