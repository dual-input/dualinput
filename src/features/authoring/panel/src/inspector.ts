// Authoring's panel module that lists one instrument's fields for the profile extension's
// instrument inspector, so an author sees what an `instrument()` path can name
// (record/areas/profiles/log.md, "2026-11-28: The instrument inspector shows an instrument's
// fields as a tree, and names the instrument as the display picker does").
//
// It only reads, each read in a try, and installs no listener or wrapper, so nothing of it sits in
// the pilot's input path, and a gauge whose read throws keeps running; `window.DUALINPUT_BRIDGE_UNLOCK()`
// stops it with every module. It runs in Coherent GT, so it keeps to ES2017, and esbuild compiles
// it to es2017.
//
// Working Title's WT530 holds 149,333 rows, and MSFS 2024 went down twice while our probes read
// its panels, once within a second of a walk of all of them, which nothing proves caused it. So
// the module never walks a whole instrument: it walks only the objects that show open, sizes each
// object it meets by counting at most 51 of its rows, and stops at a ceiling, marking the list
// cut short (measured on MSFS 2024, 2026-11-28, record/areas/profiles/log.md).

import type { FieldItem } from "../../../../engines/messages/ts/authoring/FieldItem.ts"
import type { FieldList } from "../../../../engines/messages/ts/authoring/FieldList.ts"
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

/**
 * How often the module walks each list again for its values, as `EVERY_MS` in
 * src/platform/sim-variables/panel/src/instrument-reads.ts reads its paths, so a list's values
 * keep pace with what a profile reads.
 */
const EVERY_MS = 250

/** An object of more than this many rows starts closed, a starting value. */
const BIG_OVER = 50

/**
 * The most own properties one walk reads, sizing included, past which it stops and marks the list
 * cut short. All 149,333 rows of the WT530 took 311ms in its panel, about 2µs a row, so a walk at
 * the ceiling takes about 4ms of every 250ms (measured on MSFS 2024, 2026-11-28,
 * record/areas/profiles/log.md).
 */
const MOST_READS = 2000

/**
 * About the most a list's rows take as JSON, half a message's 64 KiB budget, since the slice
 * `authoring` carries the list beside the open files' names.
 */
const MOST_BYTES = 32 * 1024

/** The most of a text value the list shows, cut with an ellipsis. */
const MOST_TEXT = 120

/**
 * The longest text an `instrument()` reads. `MOST_TEXT` in
 * src/platform/sim-variables/panel/src/instrument-reads.ts is the same cap, so change both together.
 */
const READ_TEXT = 4 * 1024

/**
 * The common fields, which many instruments hold and no profile reads, so hiding them leaves each
 * gauge's own state. The inspector hides them until the author asks for them.
 *
 * Most are the fields Asobo's base classes, `UIElement`, `TemplateElement`, and `BaseInstrument`,
 * assign, as `this.electricity =` (read in the sim's html_UI/JS/common.js and
 * html_UI/Pages/VCockpit/Instruments/Shared/BaseInstrument.js, MSFS 2024, 2026-11-28), of which
 * each of the C172's six instruments held 63 or 64 (measured on MSFS 2024, 2026-11-28,
 * record/areas/profiles/log.md). The last two, `eventBus` and `eventMappings`, are where gauges keep the plumbing of
 * their events.
 *
 * The base classes' fields are written here rather than read from the classes' source as the panel
 * runs. Taking that source with `Function.prototype.toString` and then walking the PMS50 GTN 750
 * crashed MSFS 2024 within seconds every time, where either alone ran clean (measured on MSFS 2024,
 * 2026-11-28, record/areas/profiles/log.md). When a sim update adds a field to those classes, add
 * it here, since until then it shows as the gauge's own.
 */
export const COMMON_FIELDS: readonly string[] = [
  "isSelectableThisFrame",
  "isNonSelectableThisFrame",
  "m_cachedClientRect",
  "m_cachedTime",
  "resetBoundingClient",
  "m_DummyUIElement",
  "m_canEnterKeysMode",
  "onDefaultKeyDown",
  "onDefaultKeyUp",
  "m_localGrid",
  "m_visible",
  "m_noXBox",
  "m_noPS5",
  "m_disabled",
  "m_locked",
  "m_parentLocked",
  "requestPadFilterRectInfo",
  "sendSizeUpdate",
  "previousButton",
  "m_pageSuffixName",
  "tabIndex",
  "m_globalGridColumn",
  "m_globalGridColumnEnd",
  "m_globalGridRow",
  "m_globalGridRowEnd",
  "parentLocked",
  "locked",
  "disabled",
  "created",
  "onCSSApplied",
  "onResourceLoaded",
  "instantciatePopupToolbar",
  "callbackCreated",
  "m_cssAppliedCheckImg",
  "urlConfig",
  "_frameCount",
  "electricalLogic",
  "electricityAvailable",
  "initDuration",
  "hasBeenOff",
  "isStarted",
  "needValidationAfterInit",
  "initAcknowledged",
  "screenState",
  "reversionaryMode",
  "highlightList",
  "backgroundList",
  "_lastTime",
  "_deltaTime",
  "_frameLastTime",
  "_frameDeltaTime",
  "_isConnected",
  "_isInitialized",
  "_quality",
  "_gameState",
  "_alwaysUpdate",
  "_alwaysUpdateList",
  "_pendingCalls",
  "_pendingCallUId",
  "debugFps",
  "displayDebugFpsObserver",
  "circuitAvionicsOnRegId",
  "_facilityLoader",
  "electricity",
  "highlightSvg",
  "startTime",
  "_instrumentId",
  "_xmlConfigFile",
  "_mainLoopFuncInstance",
  "xmlConfig",
  "instrumentXmlConfig",
  "eventBus",
  "eventMappings",
]

/** What a property read gives when no path reaches a value there: an accessor, a function, or a screen element. */
const LEFT_OUT = {}

type Walking = {
  reads: number
  bytes: number
  /** Whether the walk has read all it may, after which it lists only what it already found. */
  cut: boolean
  /** Whether the list has reached its size, after which it takes no more rows. */
  full: boolean
  /** Each object the walk has listed, which it skips when it meets one again. */
  seen: unknown[]
  walk: Pick<Walk, "opened" | "closed">
  items: FieldItem[]
}

function isNode(v: unknown): boolean {
  return typeof Node === "function" && v instanceof Node
}

function isObject(v: unknown): v is object {
  return v !== null && typeof v === "object"
}

/**
 * Whether the walk may go inside `v`: a plain object or an array, which is how a gauge keeps its
 * own data. A browser object, such as a window, a style, or a typed array, keeps its state in the
 * browser's native code, and asking it for a property's descriptor can run that code, which in a
 * panel being torn down may touch what the sim has freed. MSFS 2024 crashed in WebKit's WTF.dll
 * with the inspector open on the Baron 58P (measured on MSFS 2024, 2026-11-28,
 * record/areas/profiles/log.md), so such an object is one row, by its class, and never entered.
 */
function walkable(v: object): boolean {
  let tag = ""
  try {
    tag = Object.prototype.toString.call(v)
  } catch (e) {
    return false
  }
  return tag === "[object Object]" || tag === "[object Array]"
}

/**
 * An object's own property names that a path can name, an array's indexes, no more than the walk
 * can still read. A path is names separated by dots, so a name that's empty or holds a dot can't be
 * one of its steps, and its row would write a pick the profile refuses. `instrument_path` in
 * src/engines/profile-engine/src/names.rs and `walk` in
 * src/platform/sim-variables/panel/src/instrument-reads.ts read paths the same way, so change all
 * three together.
 *
 * An object used as a dictionary can hold tens of thousands of names, of which the walk takes no
 * more than it can still read, and `read` cuts the list short when the reads run out. Sizing such
 * an object reads only its first rows, so one the author never opened starts closed, and the rows
 * after it still show.
 */
function names(w: Walking, obj: object): string[] {
  const left = MOST_READS - w.reads + 1
  try {
    if (Array.isArray(obj)) {
      const out: string[] = []
      for (let i = 0; i < obj.length && i < left; i++) out.push(String(i))
      return out
    }
    const all = Object.getOwnPropertyNames(obj)
    const out: string[] = []
    for (let i = 0; i < all.length && out.length < left; i++) {
      const name = all[i]!
      if (name !== "" && name.indexOf(".") < 0) out.push(name)
    }
    return out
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
function size(w: Walking, obj: object, budget: number, inside: unknown[]): number {
  let rows = 0
  const keys = names(w, obj)
  for (let i = 0; i < keys.length; i++) {
    if (rows >= budget || w.cut) break
    const v = read(w, obj, keys[i]!)
    if (v === LEFT_OUT) continue
    if (!isObject(v) || !walkable(v)) {
      rows++
      continue
    }
    if (w.seen.indexOf(v) >= 0 || inside.indexOf(v) >= 0) continue
    inside.push(v)
    const held = size(w, v, budget - rows, inside)
    // An object with nothing a path reaches is a row of its own.
    rows += held === 0 ? 1 : held
  }
  return rows
}

/**
 * The one value `obj` holds, when it holds only one and that's an object the walk hasn't listed
 * and that holds something, with its name. An empty one ends the chain, so it shows as a row of its
 * own, as `Array`, rather than as an open object with nothing in it.
 */
function single(w: Walking, obj: object): { name: string; value: object } | null {
  let found: { name: string; value: object } | null = null
  const keys = names(w, obj)
  for (let i = 0; i < keys.length; i++) {
    const v = read(w, obj, keys[i]!)
    if (v === LEFT_OUT) continue
    if (found || !isObject(v) || !walkable(v) || w.seen.indexOf(v) >= 0) return null
    found = { name: keys[i]!, value: v }
  }
  return found && size(w, found.value, 1, []) > 0 ? found : null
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
  if (typeof v === "string") {
    // A text longer than an `instrument()` reads is no field a profile can read, so it shows by
    // its length alone, as an object row no one picks, and the walk never reads its characters.
    if (v.length > READ_TEXT) return { kind: "object", text: `Text of ${v.length} characters` }
    return { kind: "text", text: v.length > MOST_TEXT ? `${v.substring(0, MOST_TEXT)}…` : v }
  }
  return { kind: "object", text: isObject(v) ? className(v) : typeof v }
}

/** Adds a row, unless the list has reached its size, which cuts it short there. */
function add(w: Walking, item: FieldItem): void {
  if (w.full) return
  const bytes = item.path.length + item.name.length + (item.t === "field" ? item.value.text.length : 0) + 64
  if (w.bytes + bytes > MOST_BYTES) {
    w.full = true
    return
  }
  w.bytes += bytes
  w.items.push(item)
}

/**
 * Adds the rows of `obj`'s fields `keys`, at `path`, `depth` levels in, each object followed by its
 * own rows while it shows open. `common` marks them as common fields.
 */
function rows(w: Walking, obj: object, path: string, depth: number, keys: string[], common: boolean): void {
  for (let i = 0; i < keys.length; i++) {
    const name = keys[i]!
    if (w.cut || w.full) return
    const at = path ? `${path}.${name}` : name
    const v = read(w, obj, name)
    if (v === LEFT_OUT) continue
    const field = (value: FieldValue): FieldItem => ({ t: "field", path: at, name, depth, value, common })
    if (!isObject(v) || !walkable(v)) {
      add(w, field(valueOf(v)))
      continue
    }
    if (w.seen.indexOf(v) >= 0) continue
    w.seen.push(v)
    const held = size(w, v, BIG_OVER + 1, [])
    // An object sized only in part can't be told big from small.
    if (w.cut) return
    if (held === 0) {
      add(w, field(valueOf(v)))
      continue
    }
    // A chain of objects that each hold only the next is one row, by the chain's steps, as
    // `mainScreen._instance`.
    let end = { obj: v, path: at, name }
    for (let next = single(w, end.obj); next; next = single(w, end.obj)) {
      w.seen.push(next.value)
      end = { obj: next.value, path: `${end.path}.${next.name}`, name: `${end.name}.${next.name}` }
    }
    const big = held > BIG_OVER
    const open = w.walk.closed.indexOf(end.path) >= 0 ? false : w.walk.opened.indexOf(end.path) >= 0 || !big
    add(w, { t: "object", path: end.path, name: end.name, depth, open, big })
    if (open) rows(w, end.obj, end.path, depth + 1, names(w, end.obj), false)
  }
}

/**
 * One instrument's tree, as the inspector shows it, with `common` the common fields' names. Its
 * own fields come first and the common fields after them, each in the instrument's order, so
 * showing the common fields moves none of the rows an author was watching.
 */
export function list(instrument: object, walk: Pick<Walk, "opened" | "closed" | "common">, common: readonly string[]): FieldList {
  const w: Walking = { reads: 0, bytes: 0, cut: false, full: false, seen: [instrument], walk, items: [] }
  const all = names(w, instrument)
  const own: string[] = []
  const shared: string[] = []
  for (let i = 0; i < all.length; i++) (common.indexOf(all[i]!) < 0 ? own : shared).push(all[i]!)
  // The common fields the instrument holds, which the inspector counts while it hides them.
  let held = 0
  for (let i = 0; i < shared.length; i++) {
    if (read(w, instrument, shared[i]!) !== LEFT_OUT) held++
  }
  rows(w, instrument, "", 0, own, false)
  if (walk.common) rows(w, instrument, "", 0, shared, true)
  return { items: w.items, common: held, cut: w.cut || w.full }
}

type Running = { walk: Walk; element: Element; last: string | null }

/** Whether `element` is still in the panel's page, or can't be told otherwise. */
function inPage(document: unknown, element: Element): boolean {
  const doc = document as { contains?: (node: unknown) => boolean } | null
  try {
    return !doc || typeof doc.contains !== "function" || doc.contains(element)
  } catch (e) {
    return false
  }
}

/** The module, with `common` the names of the fields it counts and hides as common, which a test gives its stand-in's. */
export function inspector(common: readonly string[] = COMMON_FIELDS): PanelModuleDef {
  let timer: ReturnType<typeof setInterval> | null = null
  const stop = (): void => {
    if (timer !== null) clearInterval(timer)
    timer = null
  }
  return {
    start(ctx: PanelCtx) {
      let running: Running[] = []
      const walkAll = (): void => {
        for (let i = 0; i < running.length; i++) {
          const r = running[i]!
          // The module skips an instrument the panel has taken out of its page, as a reload does,
          // since its gauge may already have let go of what its fields point to.
          if (!inPage(ctx.document, r.element)) continue
          let listed: FieldList
          try {
            listed = list(r.element, r.walk, common)
          } catch (e) {
            continue
          }
          const text = JSON.stringify(listed)
          if (text === r.last) continue
          r.last = text
          ctx.send({ t: "walked", number: r.walk.number, instrument: r.walk.instrument, list: listed } satisfies FromInspector)
        }
      }
      ctx.on((body) => {
        const message = body as unknown as Walks
        running = []
        for (let i = 0; i < message.walks.length; i++) {
          const walk = message.walks[i]!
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
