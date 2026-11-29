import assert from "node:assert/strict"
import { type TestContext, test } from "node:test"

import type { FieldItem } from "../../../../engines/messages/ts/authoring/FieldItem.ts"
import type { FieldList } from "../../../../engines/messages/ts/authoring/FieldList.ts"
import type { FromInspector } from "../../../../engines/messages/ts/authoring/FromInspector.ts"
import type { Walks } from "../../../../engines/messages/ts/authoring/Walks.ts"
import type { Bridge } from "../../../../platform/panel-bridge/src/bridge.ts"
import { asElement, type FakeElement, FakeNode } from "../../../../platform/panel-bridge/test/fake-document.ts"
import { type FakePanel, started } from "../../../../platform/panel-bridge/test/fake-panel.ts"
import { COMMON_FIELDS, inspector, list, NAME } from "../src/inspector.ts"

const globals = globalThis as unknown as Record<string, unknown>

/**
 * The fields a fake instrument element holds of its own, which stand in for those Asobo's base
 * classes assign, as the module's common fields.
 */
const FAKE_COMMON = ["attributes", "children", "doc", "heard", "instrumentIdentifier", "listeners", "nodeType", "parentNode", "rect", "style", "tagName", "text"]

/** The DOM's `Node`, which the fake document's nodes stand in for. */
function asobo(t: TestContext): void {
  globals.Node = FakeNode
  t.after(() => {
    delete globals.Node
  })
}

/** A panel with the module started on the KR87, whose element holds `fields`. */
function panel(t: TestContext, fields: object): { panel: FakePanel; bridge: Bridge; kr87: FakeElement } {
  asobo(t)
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 0 })
  const { panel, bridge } = started()
  const kr87 = panel.doc.instrument("KR87", { left: 0, top: 0, width: 400, height: 200 })
  Object.assign(kr87, fields)
  bridge.add(asElement(kr87))
  panel.join()
  panel.say({ t: "load", modules: [{ name: NAME, instruments: ["KR87"] }] })
  bridge.define(NAME, inspector(FAKE_COMMON))
  return { panel, bridge, kr87 }
}

function say(p: FakePanel, body: Walks): void {
  p.say({ t: "unit", unit: NAME, body })
}

function heard(p: FakePanel): FromInspector[] {
  return p
    .sent("unit")
    .filter((m) => m.unit === NAME)
    .map((m) => m.body as FromInspector)
}

/** The lists the module sent, oldest first. */
function walked(p: FakePanel): FieldList[] {
  return heard(p).flatMap((m) => (m.t === "walked" ? [m.list] : []))
}

/** The KR87's list as the module sends it, with its common fields hidden unless `common`. */
function sent(t: TestContext, fields: object, common: boolean): FieldList {
  const { panel: p } = panel(t, fields)
  say(p, { walks: [{ number: 1, instrument: "KR87", opened: [], closed: [], common }] })
  const lists = walked(p)
  assert.equal(lists.length, 1, "one list")
  return lists[0]!
}

/** An object's rows, with no common fields, and with the objects `opened` and `closed` so. */
function rows(of: object, opened: string[] = [], closed: string[] = []): FieldItem[] {
  return list(of, { opened, closed, common: false }, []).items
}

type Kind = "number" | "boolean" | "text" | "empty" | "object"
/** A field's row, named by its path's last step. */
const field = (path: string, depth: number, kind: Kind, text: string, common = false): FieldItem => ({ t: "field", path, name: path.split(".").pop()!, depth, value: { kind, text }, common })
const object = (path: string, name: string, depth: number, open = true, big = false): FieldItem => ({ t: "object", path, name, depth, open, big })

/** An object of `n` number fields, `f0` to `f<n-1>`. */
function numbers(n: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (let i = 0; i < n; i++) out[`f${i}`] = i
  return out
}

test("the common fields are the 71 Asobo's classes assign and the two of gauges' events, and the module leaves them out by default", () => {
  assert.equal(COMMON_FIELDS.length, 73)
  assert.equal(new Set(COMMON_FIELDS).size, 73, "no name twice")
  for (const name of ["isSelectableThisFrame", "created", "urlConfig", "_frameCount", "electricity", "instrumentXmlConfig", "eventBus", "eventMappings"]) assert.ok(COMMON_FIELDS.includes(name), name)
  const items = list({ _frameCount: 67691, electricity: null, eventBus: {}, AntMode: 1 }, { opened: [], closed: [], common: false }, COMMON_FIELDS).items
  assert.deepEqual(items, [field("AntMode", 0, "number", "1")])
})

test("the common fields leave the gauge's own fields, with a count of the common fields it holds", (t) => {
  const listed = sent(t, { AntMode: 1, BfoMode: false, chronoStarted: true }, false)
  assert.deepEqual(listed.items, [field("AntMode", 0, "number", "1"), field("BfoMode", 0, "boolean", "false"), field("chronoStarted", 0, "boolean", "true")])
  // The element's parent and its document are screen elements, which never show, so of its 12
  // common fields 10 count.
  assert.deepEqual([listed.common, listed.cut], [10, false])
})

test("with common fields shown, they're marked and come after the instrument's own, and a screen element among them never shows", (t) => {
  const { items } = sent(t, { AntMode: 1, chronoValue: 0 }, true)
  const top = items.filter((i) => i.depth === 0)
  assert.deepEqual(top.slice(0, 2), [field("AntMode", 0, "number", "1"), field("chronoValue", 0, "number", "0")])
  assert.ok(
    top.slice(2).every((i) => i.t === "object" || i.common),
    "every row after the instrument's own is a common field",
  )
  assert.ok(top.some((i) => i.t === "field" && i.path === "instrumentIdentifier" && i.common && i.value.text === "KR87"))
  assert.ok(!items.some((i) => i.path === "parentNode" || i.path === "doc"))
})

test("a function, a DOM node, and a getter never show, and the getter never runs; null and undefined show empty, and a Map shows as an object", (t) => {
  asobo(t)
  let ran = 0
  const fields = { onPress: () => 1, screen: new FakeNode("DIV", 1), memo: null, debugFps: undefined, topics: new Map([["a", 1]]), empty: [] }
  Object.defineProperty(fields, "shown", { enumerable: true, get: () => ++ran })
  assert.deepEqual(rows(fields), [field("memo", 0, "empty", "null"), field("debugFps", 0, "empty", "undefined"), field("topics", 0, "object", "Map"), field("empty", 0, "object", "Array")])
  assert.equal(ran, 0)
})

test("an open object's rows follow it a level deeper, in the instrument's field order, and a chain of single objects is one row", () => {
  assert.deepEqual(
    rows({
      mode: 2,
      mainScreen: { _instance: { cdiSource: 1, gnsCdiMode: { value: 1 } } },
      navRadios: [{ freq: 110.5 }, { freq: 113.9 }],
      code: 7,
    }),
    [
      field("mode", 0, "number", "2"),
      object("mainScreen._instance", "mainScreen._instance", 0),
      field("mainScreen._instance.cdiSource", 1, "number", "1"),
      object("mainScreen._instance.gnsCdiMode", "gnsCdiMode", 1),
      field("mainScreen._instance.gnsCdiMode.value", 2, "number", "1"),
      object("navRadios", "navRadios", 0),
      object("navRadios.0", "0", 1),
      field("navRadios.0.freq", 2, "number", "110.5"),
      object("navRadios.1", "1", 1),
      field("navRadios.1.freq", 2, "number", "113.9"),
      field("code", 0, "number", "7"),
    ],
  )
})

test("an object met again shows once, and long text is cut", () => {
  const shared = { value: 1 }
  const items = rows({ a: shared, b: shared, ident: "x".repeat(500) })
  assert.deepEqual(
    items.map((i) => i.path),
    ["a", "a.value", "ident"],
  )
  const ident = items.find((i) => i.path === "ident")
  assert.equal(ident?.t === "field" && ident.value.text, `${"x".repeat(120)}…`)
})

test("an object of 51 rows starts closed, one of 50 open, and the author's choices open or close either", () => {
  const fields = { mainScreen: { _instance: numbers(51) }, small: numbers(50) }
  const shut = rows(fields)
  assert.deepEqual(shut.slice(0, 2), [object("mainScreen._instance", "mainScreen._instance", 0, false, true), object("small", "small", 0)])
  assert.equal(shut.length, 2 + 50)
  const flipped = rows(fields, ["mainScreen._instance"], ["small"])
  assert.deepEqual(flipped.slice(0, 2), [object("mainScreen._instance", "mainScreen._instance", 0, true, true), field("mainScreen._instance.f0", 1, "number", "0")])
  assert.deepEqual(flipped.at(-1), object("small", "small", 0, false))
  assert.equal(flipped.length, 1 + 51 + 1)
})

test("a walk stops at its ceiling and says its list is cut short, and a huge array is sized by 51 of its entries", () => {
  const many: Record<string, object> = {}
  for (let i = 0; i < 30; i++) many[`group${i}`] = numbers(50)
  const cut = list(many, { opened: [], closed: [], common: false }, [])
  assert.equal(cut.cut, true)
  assert.ok(cut.items.length > 0 && cut.items.length < 2_000, `${cut.items.length} rows`)
  const started = performance.now()
  assert.deepEqual(rows({ huge: new Array(1_000_000).fill(1) }), [object("huge", "huge", 0, false, true)])
  assert.ok(performance.now() - started < 100, "sizing a huge array reads only its first entries")
})

test("a browser object, such as a typed array or a style, is one row by its class, and the walk never asks it for a descriptor", () => {
  let asked = 0
  class CSSStyleDeclaration {
    color = "red"
    get [Symbol.toStringTag]() {
      return "CSSStyleDeclaration"
    }
  }
  const style = new Proxy(new CSSStyleDeclaration(), {
    getOwnPropertyDescriptor(target, name) {
      asked++
      return Reflect.getOwnPropertyDescriptor(target, name)
    },
  })
  assert.deepEqual(rows({ samples: new Float32Array(4), style, mode: 1 }), [
    field("samples", 0, "object", "Float32Array"),
    field("style", 0, "object", "CSSStyleDeclaration"),
    field("mode", 0, "number", "1"),
  ])
  assert.equal(asked, 0)
})

test("a text longer than an instrument() reads shows its length alone, and one it reads is cut", () => {
  const items = rows({ log: "x".repeat(5_000), ident: "y".repeat(500), short: "ADF" })
  assert.deepEqual(items, [field("log", 0, "object", "Text of 5000 characters"), field("ident", 0, "text", `${"y".repeat(120)}…`), field("short", 0, "text", "ADF")])
})

test("an object with more names than a walk can still read starts closed, with the rows after it, and opened, it cuts the list short", () => {
  const fields = { mode: 1, facilities: numbers(100_000), code: 7 }
  const started = performance.now()
  const shut = list(fields, { opened: [], closed: [], common: false }, [])
  assert.deepEqual(shut, { items: [field("mode", 0, "number", "1"), object("facilities", "facilities", 0, false, true), field("code", 0, "number", "7")], common: 0, cut: false })
  const opened = list(fields, { opened: ["facilities"], closed: [], common: false }, [])
  assert.equal(opened.cut, true)
  assert.deepEqual(opened.items.slice(0, 3), [field("mode", 0, "number", "1"), object("facilities", "facilities", 0, true, true), field("facilities.f0", 1, "number", "0")])
  assert.ok(!opened.items.some((i) => i.path === "code"), "the list ends inside the dictionary")
  assert.ok(performance.now() - started < 500, "listing a dictionary's names reads none of its values past the ceiling")
})

test("a field no path can name, its name empty or holding a dot, never shows", () => {
  assert.deepEqual(rows({ "nav-1": 1, "VOR 1": 2, "118.50": 3, "": 4, radios: { "com.1": 5, "com 2": 6 } }), [
    field("nav-1", 0, "number", "1"),
    field("VOR 1", 0, "number", "2"),
    object("radios", "radios", 0),
    field("radios.com 2", 1, "number", "6"),
  ])
})

test("a chain of single objects ends before an empty one, which shows as a row of its own", () => {
  assert.deepEqual(rows({ radios: { list: [] }, mode: 1 }), [object("radios", "radios", 0), field("radios.list", 1, "object", "Array"), field("mode", 0, "number", "1")])
})

test("an instrument the panel took out of its page is no longer walked", (t) => {
  const { panel: p, kr87 } = panel(t, { chronoValue: 0 })
  say(p, { walks: [{ number: 1, instrument: "KR87", opened: [], closed: [], common: false }] })
  assert.equal(walked(p).length, 1)
  const doc = p.doc as unknown as { contains?: (node: unknown) => boolean }
  doc.contains = (node) => node !== kr87
  Object.assign(kr87, { chronoValue: 12 })
  t.mock.timers.tick(1_000)
  assert.equal(walked(p).length, 1, "nothing more once the instrument left the page")
})

test("a value that changes is sent once, and a walk the panel has no instrument for, or none at all, sends nothing", (t) => {
  const { panel: p, kr87 } = panel(t, { chronoValue: 0 })
  assert.deepEqual(heard(p), [{ t: "started" }])
  const walk = (number: number, instrument: string) => ({ number, instrument, opened: [], closed: [], common: false })
  say(p, { walks: [walk(1, "KR87"), walk(2, "KT76C")] })
  t.mock.timers.tick(1_000)
  assert.equal(walked(p).length, 1, "the first walk, and none while nothing changed")
  Object.assign(kr87, { chronoValue: 12 })
  t.mock.timers.tick(1_000)
  assert.deepEqual(
    walked(p).map((l) => l.items),
    [[field("chronoValue", 0, "number", "0")], [field("chronoValue", 0, "number", "12")]],
  )
  const last = heard(p).at(-1)
  assert.equal(last?.t === "walked" && `${last.number} ${last.instrument}`, "1 KR87")
  say(p, { walks: [] })
  Object.assign(kr87, { chronoValue: 13 })
  t.mock.timers.tick(1_000)
  assert.equal(walked(p).length, 2, "no walk, no list")
})

test("stopping the module ends its walks, as the bridge's unlock does", (t) => {
  const { panel: p, bridge, kr87 } = panel(t, { chronoValue: 0 })
  say(p, { walks: [{ number: 1, instrument: "KR87", opened: [], closed: [], common: false }] })
  bridge.unlock()
  Object.assign(kr87, { chronoValue: 12 })
  t.mock.timers.tick(1_000)
  assert.equal(walked(p).length, 1)
})
