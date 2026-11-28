/*
 * Prints an instrument's fields as the instrument inspector lists them, one JSON item a
 * line: its own fields first, then each object as a heading over its fields, a chain of
 * single objects as one heading, and an object of more than 50 rows closed unless named
 * in `open`. Reads only.
 *
 *   node experiments/tools/run.mjs probe <page> experiments/areas/profiles/p11-flat-list.js --settle 500
 *
 * Set window.DUALINPUT_P11_OPTIONS = { open: ["mainScreen._instance"], base: false } with an
 * eval first to open closed objects or show the base fields.
 */
(function () {
  var opts = window.DUALINPUT_P11_OPTIONS || {}
  var OPEN = opts.open || []
  var SHOW_BASE = !!opts.base
  var LIMIT = 50
  var out = []

  // A top-level class declaration is a global binding but not a property of window.
  var base = new Set()
  var classes = [
    typeof UIElement !== "undefined" ? UIElement : null,
    typeof TemplateElement !== "undefined" ? TemplateElement : null,
    typeof BaseInstrument !== "undefined" ? BaseInstrument : null
  ]
  classes.forEach(function (cls) {
    if (!cls) return
    var re = /this\.([A-Za-z_$][\w$]*)\s*=(?!=)/g
    var src = Function.prototype.toString.call(cls)
    var m
    while ((m = re.exec(src))) base.add(m[1])
  })

  function isNode(v) { return typeof Node !== "undefined" && v instanceof Node }
  function isObject(v) { return v !== null && typeof v === "object" && !isNode(v) }

  // An object's fields a path reaches, in order: each own data property that isn't a
  // function or a DOM node.
  function fields(obj, top) {
    var names
    try { names = Object.getOwnPropertyNames(obj) } catch (e) { return [] }
    if (Array.isArray(obj)) names = names.filter(function (n) { return n !== "length" })
    var list = []
    for (var i = 0; i < names.length; i++) {
      var d
      try { d = Object.getOwnPropertyDescriptor(obj, names[i]) } catch (e) { continue }
      if (!d || !("value" in d)) continue
      var v = d.value
      if (typeof v === "function" || isNode(v)) continue
      if (top && !SHOW_BASE && base.has(names[i])) continue
      list.push({ name: names[i], value: v, base: top && base.has(names[i]) })
    }
    return list
  }

  var el = [].filter.call(document.querySelectorAll("*"), function (e) { return e.instrumentIdentifier })[0]
  if (!el) { console.log("no instrument"); return }

  // Each object's owner path, the shortest that reaches it, breadth first.
  var owner = new Map()
  owner.set(el, "")
  var queue = [{ obj: el, path: "" }]
  for (var head = 0; head < queue.length && head < 400000; head++) {
    var item = queue[head]
    var list = fields(item.obj, item.obj === el)
    for (var j = 0; j < list.length; j++) {
      var v = list[j].value
      if (!isObject(v) || owner.has(v)) continue
      var p = item.path ? item.path + "." + list[j].name : list[j].name
      owner.set(v, p)
      queue.push({ obj: v, path: p })
    }
  }

  // The fields an object owns: its leaves, and the objects whose owner path runs through it.
  function owned(obj, path) {
    return fields(obj, obj === el).filter(function (f) {
      return !isObject(f.value) || owner.get(f.value) === (path ? path + "." + f.name : f.name)
    })
  }
  function hasContent(v) { return isObject(v) && owned(v, owner.get(v)).length > 0 }

  // Rows under an object, counted up to LIMIT + 1.
  function rows(obj, path, budget) {
    var n = 0
    var list = owned(obj, path)
    for (var i = 0; i < list.length && n <= budget; i++) {
      var f = list[i]
      var p = path ? path + "." + f.name : f.name
      if (hasContent(f.value)) n += rows(f.value, p, budget - n)
      else n++
    }
    return n
  }

  function text(v) {
    if (v === null) return { kind: "empty", text: "null" }
    if (v === undefined) return { kind: "empty", text: "undefined" }
    if (typeof v === "number") return { kind: "number", text: String(v) }
    if (typeof v === "boolean") return { kind: "boolean", text: String(v) }
    if (typeof v === "string") return { kind: "text", text: v.length > 120 ? v.slice(0, 120) + "…" : v }
    return { kind: "object", text: (v.constructor && v.constructor.name) || "Object" }
  }

  // A chain of objects that each own only the next joins into one heading.
  function join(obj, path) {
    for (;;) {
      var list = owned(obj, path)
      if (list.length !== 1 || !hasContent(list[0].value)) return { obj: obj, path: path }
      path = path + "." + list[0].name
      obj = list[0].value
    }
  }

  function emit(obj, path, opened) {
    var later = []
    var list = owned(obj, path)
    for (var i = 0; i < list.length; i++) {
      var f = list[i]
      var p = path ? path + "." + f.name : f.name
      if (!hasContent(f.value)) { out.push({ kind: "field", path: p, value: text(f.value), base: f.base }); continue }
      var j = join(f.value, p)
      var open = OPEN.indexOf(j.path) !== -1
      if (!open && rows(j.obj, j.path, LIMIT) > LIMIT) out.push({ kind: "closed", path: j.path })
      else later.push({ obj: j.obj, path: j.path, opened: open })
    }
    for (var k = 0; k < later.length; k++) {
      out.push({ kind: "heading", path: later[k].path, opened: later[k].opened })
      emit(later[k].obj, later[k].path, later[k].opened)
    }
  }

  var t0 = Date.now()
  emit(el, "", false)
  console.log("// " + el.instrumentIdentifier + ", " + out.length + " items, " + (Date.now() - t0) + "ms, open " + JSON.stringify(OPEN) + ", base " + SHOW_BASE)
  console.log(out.map(function (o) { return JSON.stringify(o) }).join("\n"))
})()
