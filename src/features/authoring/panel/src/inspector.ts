// Authoring's panel module that lists one instrument's fields for the profile extension's
// instrument inspector, so an author sees what an `instrument()` path can name
// (record/areas/profiles/log.md, "2026-11-28: An instrument's own fields are those its base
// classes don't assign, and the instrument inspector lists them flat with big groups closed").
//
// It only reads, each read in a try, and installs no listener or wrapper, so nothing of it sits in
// the pilot's input path, and a gauge whose read throws keeps running; `window.DUALINPUT_BRIDGE_UNLOCK()`
// stops it with every module. It runs in Coherent GT, so it keeps to ES2017, and esbuild compiles
// it to es2017.
//
// MSFS 2024 went down twice while a probe walked all of Working Title's WT530, about 150,000
// values in 44,000 objects, so the module never walks a whole instrument: it walks only what the
// list shows, sizes each object it meets by counting at most 51 of its rows, and stops at a
// ceiling, marking the list cut short.

import type { FieldItem } from "../../../../engines/messages/ts/authoring/FieldItem.ts"
import type { FieldValue } from "../../../../engines/messages/ts/authoring/FieldValue.ts"
import type { FromInspector } from "../../../../engines/messages/ts/authoring/FromInspector.ts"
import type { Walk } from "../../../../engines/messages/ts/authoring/Walk.ts"
import type { Walks } from "../../../../engines/messages/ts/authoring/Walks.ts"
import { keyFor, type PanelCtx, type PanelModuleDef } from "../../../../platform/panel-bridge/src/bridge.ts"

/**
 * The module's name, and the name its messages go under. `INSPECTOR` in
 * src/engines/messages/src/authoring.rs names it too, and so does this module's file,
 * src/features/authoring/panel/inspector.ts, so change all three together.
 */
export const NAME = "inspector"

/** How often the module walks each list again for its values, as `instrument-reads` reads its paths. */
const EVERY_MS = 250

/** An object of more than this many rows shows as one closed item until the author opens it, a starting value. */
const CLOSED_OVER = 50

/**
 * The most own properties one walk reads, sizing included, past which it stops and marks the list
 * cut short. All 149,333 rows of the WT530 took 311ms in its panel, about 2µs a row, so a walk at
 * the ceiling takes about 4ms of every 250ms (measured on MSFS 2024, 2026-11-28,
 * record/areas/profiles/log.md).
 */
const MOST_READS = 2000

/**
 * About the most a list's items take as JSON, half a message's 64 KiB budget, since the slice
 * `authoring` carries the list beside the open files' names.
 */
const MOST_BYTES = 32 * 1024

/** The most of a text value the list shows, cut with an ellipsis. */
const MOST_TEXT = 120

// Asobo's base classes are top-level class declarations, global bindings but not properties of
// `window`, so the module names them directly, guarded by `typeof`.
declare const UIElement: unknown
declare const TemplateElement: unknown
declare const BaseInstrument: unknown

/**
 * The fields Asobo's base classes assign, from their own source, as `this.electricity =`. The
 * three assign 71 names in MSFS 2024, and every instrument carries 63 or 64 of them, which leaves
 * each gauge's own state (measured on MSFS 2024, 2026-11-28, record/areas/profiles/log.md).
 */
export function baseNames(): string[] {
  const classes = [
    typeof UIElement !== "undefined" ? UIElement : null,
    typeof TemplateElement !== "undefined" ? TemplateElement : null,
    typeof BaseInstrument !== "undefined" ? BaseInstrument : null,
  ]
  const names: string[] = []
  for (const c of classes) {
    if (typeof c !== "function") continue
    let source = ""
    try {
      source = Function.prototype.toString.call(c)
    } catch (e) {
      continue
    }
    // `(?!=)` leaves out a comparison, as `this.x == y`.
    const assigned = /this\.([A-Za-z_$][\w$]*)\s*=(?!=)/g
    for (let m = assigned.exec(source); m; m = assigned.exec(source)) {
      if (names.indexOf(m[1]!) < 0) names.push(m[1]!)
    }
  }
  return names
}

/** What a property read gives when no path reaches a value there: an accessor, a function, or a screen element. */
const LEFT_OUT = {}

type Walking = {
  reads: number
  bytes: number
  /** Whether the walk has read all it may, after which it lists only what it already found. */
  cut: boolean
  /** Whether the list has reached its size, after which it takes no more items. */
  full: boolean
  /** Each object the walk has listed or met in a list, which it skips when it meets one again. */
  seen: Set<unknown>
  opened: string[]
  items: FieldItem[]
}

function isNode(v: unknown): boolean {
  return typeof Node === "function" && v instanceof Node
}

function isObject(v: unknown): v is object {
  return v !== null && typeof v === "object"
}

/** An object's own property names, its indexes for an array or a typed array, no more than the walk can still read. */
function names(w: Walking, obj: object): string[] {
  const left = MOST_READS - w.reads + 1
  try {
    if (Array.isArray(obj) || ArrayBuffer.isView(obj)) {
      const length = (obj as ArrayLike<unknown>).length
      const out: string[] = []
      for (let i = 0; i < length && i < left; i++) out.push(String(i))
      return out
    }
    return Object.getOwnPropertyNames(obj)
  } catch (e) {
    return []
  }
}

/**
 * The value of `obj`'s own data property `name`, or `LEFT_OUT`. A step of an `instrument()` path
 * must be an own data property, so a row is one only when a path reads it, and no accessor runs
 * (record/areas/plugins/01-plugins.md, "What a path reaches"); `walk` in
 * src/platform/sim-variables/panel/src/instrument-reads.ts makes the same test, so change both together.
 */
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

/** How many rows `obj` holds, counting no further than `budget`, so sizing a big object costs at most that many rows. */
function size(w: Walking, obj: object, budget: number, inside: Set<unknown>): number {
  let rows = 0
  for (const name of names(w, obj)) {
    if (rows >= budget || w.cut) break
    const v = read(w, obj, name)
    if (v === LEFT_OUT) continue
    if (!isObject(v)) {
      rows++
      continue
    }
    if (w.seen.has(v) || inside.has(v)) continue
    inside.add(v)
    const held = size(w, v, budget - rows, inside)
    // An object with nothing a path reaches is a row of its own.
    rows += held === 0 ? 1 : held
  }
  return rows
}

/** The one value `obj` holds, when it holds only one and that's an object the walk hasn't met, with its name. */
function single(w: Walking, obj: object): { name: string; value: object } | null {
  let found: { name: string; value: object } | null = null
  for (const name of names(w, obj)) {
    const v = read(w, obj, name)
    if (v === LEFT_OUT) continue
    if (found || !isObject(v) || w.seen.has(v)) return null
    found = { name, value: v }
  }
  return found
}

/** A class's name, read through data properties alone, so no getter runs. */
function className(v: object): string {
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

function valueOf(v: unknown): FieldValue {
  if (v === null || v === undefined) return { kind: "empty", text: String(v) }
  if (typeof v === "number") return { kind: "number", text: String(v) }
  if (typeof v === "boolean") return { kind: "boolean", text: String(v) }
  if (typeof v === "string") return { kind: "text", text: v.length > MOST_TEXT ? `${v.substring(0, MOST_TEXT)}…` : v }
  return { kind: "object", text: isObject(v) ? className(v) : typeof v }
}

/** Adds an item, unless the list has reached its size, which cuts it short there. */
function add(w: Walking, item: FieldItem): void {
  if (w.full) return
  const value = item.t === "field" ? item.value.text.length : 0
  const bytes = (item.t === "cut" ? 0 : item.path.length) + value + 64
  if (w.bytes + bytes > MOST_BYTES) {
    w.full = true
    return
  }
  w.bytes += bytes
  w.items.push(item)
}

/**
 * Lists one object at `path`: its heading, its fields and the closed objects in it, then each
 * object it holds that shows open, each under a heading of its own. `base` names the fields to
 * mark for the instrument itself, and `hidden` those to leave out, or none below it.
 */
function group(w: Walking, obj: object, path: string, opened: boolean, base: string[], hidden: string[]): void {
  const own: FieldItem[] = []
  const inner: { obj: object; path: string; opened: boolean }[] = []
  for (const name of names(w, obj)) {
    if (hidden.indexOf(name) >= 0) continue
    const at = path ? `${path}.${name}` : name
    const v = read(w, obj, name)
    if (w.cut) break
    if (v === LEFT_OUT) continue
    if (!isObject(v)) {
      own.push({ t: "field", path: at, value: valueOf(v), base: base.indexOf(name) >= 0 })
      continue
    }
    if (w.seen.has(v)) continue
    w.seen.add(v)
    const rows = size(w, v, CLOSED_OVER + 1, new Set())
    // An object sized only in part can't be told big from small.
    if (w.cut) break
    if (rows === 0) {
      own.push({ t: "field", path: at, value: valueOf(v), base: base.indexOf(name) >= 0 })
    } else if (rows <= CLOSED_OVER) {
      inner.push({ obj: v, path: at, opened: false })
    } else {
      // A chain of objects that each hold only the next is one item, by the chain's whole path,
      // as `mainScreen._instance`.
      let end = { obj: v, path: at }
      for (let next = single(w, end.obj); next; next = single(w, end.obj)) {
        w.seen.add(next.value)
        end = { obj: next.value, path: `${end.path}.${next.name}` }
      }
      if (w.opened.indexOf(end.path) >= 0) inner.push({ obj: end.obj, path: end.path, opened: true })
      else own.push({ t: "closed", path: end.path })
    }
  }
  // A heading over no fields of its own would only repeat the start of the headings below it,
  // which carry their whole paths; one the author opened stays, so it can close again.
  if (path && (own.length > 0 || opened)) add(w, { t: "heading", path, opened })
  for (const item of own) add(w, item)
  for (const child of inner) {
    if (w.cut || w.full) return
    group(w, child.obj, child.path, child.opened, [], [])
  }
}

/** One instrument's list, as the inspector shows it, with `base` the fields Asobo's base classes assign. */
export function list(instrument: object, walk: Pick<Walk, "opened" | "base">, base: string[]): FieldItem[] {
  const w: Walking = { reads: 0, bytes: 0, cut: false, full: false, seen: new Set([instrument]), opened: walk.opened, items: [] }
  group(w, instrument, "", false, walk.base ? base : [], walk.base ? [] : base)
  if (w.cut || w.full) w.items.push({ t: "cut" })
  return w.items
}

type Running = { walk: Walk; element: Element; last: string | null }

export function inspector(): PanelModuleDef {
  let timer: ReturnType<typeof setInterval> | null = null
  const stop = (): void => {
    if (timer !== null) clearInterval(timer)
    timer = null
  }
  return {
    start(ctx: PanelCtx) {
      let base: string[] | null = null
      let running: Running[] = []
      const walkAll = (): void => {
        if (base === null) base = baseNames()
        for (const r of running) {
          let items: FieldItem[]
          try {
            items = list(r.element, r.walk, base)
          } catch (e) {
            continue
          }
          const text = JSON.stringify(items)
          if (text === r.last) continue
          r.last = text
          ctx.send({ t: "walked", number: r.walk.number, instrument: r.walk.instrument, items } satisfies FromInspector)
        }
      }
      ctx.on((body) => {
        const message = body as unknown as Walks
        running = []
        for (const walk of message.walks) {
          const element = ctx.instruments.filter((e) => keyFor(e) === walk.instrument)[0]
          if (element) running.push({ walk, element, last: null })
        }
        // With nothing to walk, the module keeps no timer.
        if (running.length === 0) return stop()
        if (timer === null) timer = setInterval(walkAll, EVERY_MS)
        walkAll()
      })
      ctx.send({ t: "started" } satisfies FromInspector)
    },
    stop,
  }
}
