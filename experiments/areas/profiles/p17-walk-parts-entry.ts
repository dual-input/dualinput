// The instrument inspector module's walk as src/features/authoring/panel/src/inspector.ts has it at
// 63a50903, with switches for the three parts p13's walk left out, for p16-walk-repeat.mjs to run
// with some of them off: `format` turns each value into text, `class` names an object it doesn't
// enter by its prototype's constructor, and `chain` joins a chain of single objects into one row;
// and `tag`, the walk's own test of whether to enter an object, by `Object.prototype.toString`.
// `window.DUALINPUT_P17_OFF` lists the parts off, read at each walk.

declare const UIElement: unknown
declare const TemplateElement: unknown
declare const BaseInstrument: unknown

/**
 * The module's base names as it read them at 63a50903, from the base classes' source through
 * `Function.prototype.toString`, which with a walk after it crashed MSFS 2024 on the PMS50 GTN 750;
 * kept here so p16 can still run that path.
 */
function baseNames(): string[] {
  const classes = [typeof UIElement !== "undefined" ? UIElement : null, typeof TemplateElement !== "undefined" ? TemplateElement : null, typeof BaseInstrument !== "undefined" ? BaseInstrument : null]
  const names: string[] = []
  for (let i = 0; i < classes.length; i++) {
    const c = classes[i]
    if (typeof c !== "function") continue
    let source = ""
    try {
      source = Function.prototype.toString.call(c)
    } catch (e) {
      continue
    }
    const assigned = /this\.([A-Za-z_$][\w$]*)\s*=(?!=)/g
    for (let m = assigned.exec(source); m; m = assigned.exec(source)) {
      if (names.indexOf(m[1]!) < 0) names.push(m[1]!)
    }
  }
  return names
}

type Item = { t: string; path: string; name: string; value?: { kind: string; text: string } }
type Walking = { reads: number; bytes: number; cut: boolean; full: boolean; seen: Set<unknown>; items: Item[]; off: string[] }

const MOST_READS = 2000
const MOST_BYTES = 32 * 1024
const BIG_OVER = 50
const LEFT_OUT = {}

const isObject = (v: unknown): v is object => v !== null && typeof v === "object"
const isNode = (v: unknown): boolean => typeof Node === "function" && v instanceof Node

function walkable(v: object): boolean {
  // With `tag` off, the test asks no `Object.prototype.toString`, and keeps out only the kinds p12
  // found in the PMS50 GTN 750 that aren't plain: maps, sets, and typed arrays.
  const off = ((window as unknown as Record<string, unknown>).DUALINPUT_P17_OFF as string[] | undefined) || []
  if (off.indexOf("tag") >= 0) return !(v instanceof Map || v instanceof Set || ArrayBuffer.isView(v))
  let tag = ""
  try {
    tag = Object.prototype.toString.call(v)
  } catch (e) {
    return false
  }
  return tag === "[object Object]" || tag === "[object Array]"
}

function names(w: Walking, obj: object): string[] {
  const left = MOST_READS - w.reads + 1
  try {
    if (Array.isArray(obj)) {
      const out: string[] = []
      for (let i = 0; i < obj.length && i < left; i++) out.push(String(i))
      return out
    }
    const all = Object.getOwnPropertyNames(obj)
    if (all.length <= left) return all
    w.cut = true
    return all.slice(0, left)
  } catch (e) {
    return []
  }
}

function read(w: Walking, obj: object, name: string): unknown {
  w.reads++
  if (w.reads > MOST_READS) {
    w.cut = true
    return LEFT_OUT
  }
  try {
    const found = Object.getOwnPropertyDescriptor(obj, name)
    if (!found || !("value" in found)) return LEFT_OUT
    const v: unknown = found.value
    if (typeof v === "function" || typeof v === "symbol" || typeof v === "bigint" || isNode(v)) return LEFT_OUT
    return v
  } catch (e) {
    return LEFT_OUT
  }
}

/**
 * How many levels below the instrument the walk may read, from `window.DUALINPUT_P17_DEPTH`, or
 * without a limit: 0 reads the instrument's own fields and enters none of them.
 */
function deepest(): number {
  const d = (window as unknown as Record<string, unknown>).DUALINPUT_P17_DEPTH
  return typeof d === "number" ? d : Infinity
}

function size(w: Walking, obj: object, budget: number, inside: Set<unknown>, depth = 1): number {
  if (depth > deepest()) return 1
  let rows = 0
  for (const name of names(w, obj)) {
    if (rows >= budget || w.cut) break
    const v = read(w, obj, name)
    if (v === LEFT_OUT) continue
    if (!isObject(v) || !walkable(v)) {
      rows++
      continue
    }
    if (w.seen.has(v) || inside.has(v)) continue
    inside.add(v)
    const held = size(w, v, budget - rows, inside, depth + 1)
    rows += held === 0 ? 1 : held
  }
  return rows
}

function single(w: Walking, obj: object): { name: string; value: object } | null {
  let found: { name: string; value: object } | null = null
  for (const name of names(w, obj)) {
    const v = read(w, obj, name)
    if (v === LEFT_OUT) continue
    if (found || !isObject(v) || !walkable(v) || w.seen.has(v)) return null
    found = { name, value: v }
  }
  return found
}

function className(w: Walking, v: object): string {
  if (w.off.indexOf("class") >= 0) return "Object"
  try {
    const proto: unknown = Object.getPrototypeOf(v)
    const made = isObject(proto) ? Object.getOwnPropertyDescriptor(proto, "constructor") : undefined
    const c: unknown = made && "value" in made ? made.value : null
    const name = typeof c === "function" ? Object.getOwnPropertyDescriptor(c, "name") : undefined
    if (name && typeof name.value === "string" && name.value) return name.value
  } catch (e) {
    // A proxy or an odd prototype names nothing.
  }
  return "Object"
}

function valueOf(w: Walking, v: unknown): { kind: string; text: string } {
  if (w.off.indexOf("format") >= 0) return { kind: "number", text: "" }
  if (v === null || v === undefined) return { kind: "empty", text: String(v) }
  if (typeof v === "number") return { kind: "number", text: String(v) }
  if (typeof v === "boolean") return { kind: "boolean", text: String(v) }
  if (typeof v === "string") {
    if (v.length > 4096) return { kind: "object", text: `Text of ${v.length} characters` }
    return { kind: "text", text: v.length > 120 ? `${v.substring(0, 120)}…` : v }
  }
  return { kind: "object", text: isObject(v) ? className(w, v) : typeof v }
}

function add(w: Walking, item: Item): void {
  if (w.full) return
  const bytes = item.path.length + item.name.length + (item.value ? item.value.text.length : 0) + 64
  if (w.bytes + bytes > MOST_BYTES) {
    w.full = true
    return
  }
  w.bytes += bytes
  w.items.push(item)
}

function rows(w: Walking, obj: object, path: string, keys: string[], depth = 0): void {
  for (const name of keys) {
    if (w.cut || w.full) return
    const at = path ? `${path}.${name}` : name
    const v = read(w, obj, name)
    if (v === LEFT_OUT) continue
    if (!isObject(v) || !walkable(v) || depth >= deepest()) {
      add(w, { t: "field", path: at, name, value: valueOf(w, v) })
      continue
    }
    if (w.seen.has(v)) continue
    w.seen.add(v)
    const held = size(w, v, BIG_OVER + 1, new Set(), depth + 1)
    if (w.cut) return
    if (held === 0) {
      add(w, { t: "field", path: at, name, value: valueOf(w, v) })
      continue
    }
    let end = { obj: v, path: at, name }
    if (w.off.indexOf("chain") < 0) {
      for (let next = single(w, end.obj); next; next = single(w, end.obj)) {
        w.seen.add(next.value)
        end = { obj: next.value, path: `${end.path}.${next.name}`, name: `${end.name}.${next.name}` }
      }
    }
    add(w, { t: "object", path: end.path, name: end.name })
    if (held <= BIG_OVER) rows(w, end.obj, end.path, names(w, end.obj), depth + 1)
  }
}

function list(instrument: object, _walk: unknown, base: string[]): { items: Item[]; base: number; cut: boolean } {
  const off = ((window as unknown as Record<string, unknown>).DUALINPUT_P17_OFF as string[] | undefined) || []
  const w: Walking = { reads: 0, bytes: 0, cut: false, full: false, seen: new Set([instrument]), items: [], off }
  const all = names(w, instrument)
  const own = all.filter((n) => base.indexOf(n) < 0)
  let held = 0
  for (const name of all.filter((n) => base.indexOf(n) >= 0)) {
    if (read(w, instrument, name) !== LEFT_OUT) held++
  }
  rows(w, instrument, "", own)
  return { items: w.items, base: held, cut: w.cut || w.full }
}

const g = window as unknown as Record<string, unknown>
g.DUALINPUT_P16_WALK = { baseNames, list }
