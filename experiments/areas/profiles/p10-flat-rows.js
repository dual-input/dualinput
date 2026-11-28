/*
 * Counts the rows a flat list of an instrument's fields would have, and tests a
 * rule for hiding the base fields: the names Asobo's base classes assign, read
 * from those classes' own source at run time. Reads only.
 *
 *   node experiments/tools/run.mjs probe <page> experiments/areas/profiles/p10-flat-rows.js --settle 500
 *
 * A row is a reachable own data field that isn't a function or a DOM node, each
 * object counted once, at the first path that reaches it. The walk stops at CAP rows.
 */
(function () {
  // Set window.DUALINPUT_P10_OPTIONS with an eval first: cap, show (rows to print), group (path
  // segments to tally rows by), arrayLimit (array entries to walk before skipping the rest),
  // and depth (levels to walk).
  var opts = window.DUALINPUT_P10_OPTIONS || {}
  var CAP = opts.cap || 20000
  var SHOW = opts.show || 0
  var GROUP = opts.group || 0
  var ARRAY_LIMIT = opts.arrayLimit || 0
  var DEPTH = opts.depth || 0
  var lines = []

  function assigned(cls) {
    var src = ""
    try { src = Function.prototype.toString.call(cls) } catch (e) { return { names: [], note: "toString threw: " + e } }
    var names = []
    var re = /this\.([A-Za-z_$][\w$]*)\s*=(?!=)/g
    var m
    while ((m = re.exec(src))) if (names.indexOf(m[1]) === -1) names.push(m[1])
    return { names: names, note: src.length + " chars of source, starts " + JSON.stringify(src.slice(0, 40)) }
  }

  var base = []
  // A top-level class declaration is a global binding but not a property of window.
  var classes = [
    ["UIElement", typeof UIElement !== "undefined" ? UIElement : null],
    ["TemplateElement", typeof TemplateElement !== "undefined" ? TemplateElement : null],
    ["BaseInstrument", typeof BaseInstrument !== "undefined" ? BaseInstrument : null]
  ]
  for (var c = 0; c < classes.length; c++) {
    var r = classes[c][1] ? assigned(classes[c][1]) : { names: [], note: "not defined" }
    lines.push(classes[c][0] + ": " + r.names.length + " names, " + r.note)
    for (var k = 0; k < r.names.length; k++) if (base.indexOf(r.names[k]) === -1) base.push(r.names[k])
  }
  lines.push("base names in all: " + base.length)
  lines.push("")

  function isNode(v) { return typeof Node !== "undefined" && v instanceof Node }

  var all = document.querySelectorAll("*")
  for (var i = 0; i < all.length; i++) {
    var el = all[i]
    if (!el.instrumentIdentifier) continue
    var own = Object.getOwnPropertyNames(el)
    var leftOver = own.filter(function (n) { return base.indexOf(n) === -1 })
    var t0 = Date.now()
    var rows = 0, indexed = 0, deepest = 0, capped = false
    var byDepth = {}
    var tally = {}
    var skippedArrays = 0, skippedEntries = 0, cutAtDepth = 0
    var shown = []
    var seen = new Set([el])
    var queue = []
    var head = 0
    for (var q = 0; q < leftOver.length; q++) queue.push({ obj: el, name: leftOver[q], path: leftOver[q], depth: 1 })
    // Breadth first, so a shared object is counted at its shortest path.
    while (head < queue.length) {
      var item = queue[head++]
      var d
      try { d = Object.getOwnPropertyDescriptor(item.obj, item.name) } catch (e) { continue }
      if (!d || !("value" in d)) continue
      var v = d.value
      if (typeof v === "function" || isNode(v)) continue
      if (v !== null && typeof v === "object") {
        if (seen.has(v)) continue
        seen.add(v)
        var names
        try { names = Object.getOwnPropertyNames(v) } catch (e) { names = [] }
        if (Array.isArray(v)) names = names.filter(function (n) { return n !== "length" })
        if (ARRAY_LIMIT && Array.isArray(v) && names.length > ARRAY_LIMIT) { skippedArrays++; skippedEntries += names.length; names = [] }
        if (DEPTH && item.depth >= DEPTH) { if (names.length) cutAtDepth++; names = [] }
        var kids = 0
        for (var j = 0; j < names.length; j++) {
          queue.push({ obj: v, name: names[j], path: item.path + "." + names[j], depth: item.depth + 1 })
          kids++
        }
        // An object with nothing reachable inside, such as a Map, is a row of its own.
        if (kids > 0) continue
      }
      rows++
      if (GROUP) { var prefix = item.path.split(".").slice(0, GROUP).join("."); tally[prefix] = (tally[prefix] || 0) + 1 }
      byDepth[item.depth] = (byDepth[item.depth] || 0) + 1
      if (item.depth > deepest) deepest = item.depth
      if (/\.\d+(\.|$)/.test(item.path)) indexed++
      if (shown.length < SHOW) {
        var text = v === null ? "null" : v === undefined ? "undefined" : typeof v === "object" ? "(" + ((v.constructor && v.constructor.name) || "object") + ", nothing inside)" : JSON.stringify(typeof v === "string" && v.length > 40 ? v.slice(0, 40) + "..." : v)
        shown.push("  " + item.path + " = " + text)
      }
      if (rows >= CAP) { capped = true; break }
    }
    var depths = []
    for (var key in byDepth) depths.push(key + ":" + byDepth[key])
    lines.push("=== " + el.instrumentIdentifier)
    lines.push("own fields " + own.length + ", base " + (own.length - leftOver.length) + ", left " + leftOver.length + ": " + leftOver.join(", ").slice(0, 400))
    lines.push("flat rows " + rows + (capped ? " (stopped at the cap)" : "") + ", with an array index " + indexed + ", deepest " + deepest + ", objects walked " + seen.size + ", queued " + queue.length + ", " + (Date.now() - t0) + "ms")
    lines.push("rows by depth " + depths.join(" "))
    if (ARRAY_LIMIT) lines.push("arrays left closed (over " + ARRAY_LIMIT + " entries) " + skippedArrays + ", holding " + skippedEntries + " entries")
    if (DEPTH) lines.push("objects left closed at depth " + DEPTH + ": " + cutAtDepth)
    if (GROUP) {
      var groups = []
      for (var g in tally) groups.push([g, tally[g]])
      groups.sort(function (a, b) { return b[1] - a[1] })
      lines.push("rows by first " + GROUP + " steps, largest first:")
      for (var gi = 0; gi < Math.min(groups.length, 25); gi++) lines.push("  " + String(groups[gi][1]).padStart(6) + "  " + groups[gi][0])
      if (groups.length > 25) lines.push("  ... " + (groups.length - 25) + " more groups")
    }
    if (shown.length) lines.push(shown.join("\n"))
    lines.push("")
  }
  console.log(lines.join("\n"))
})()
