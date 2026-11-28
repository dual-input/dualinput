import assert from "node:assert/strict"
import { type TestContext, test } from "node:test"

import type { FieldItem } from "../../../../engines/messages/ts/authoring/FieldItem.ts"
import type { FromInspector } from "../../../../engines/messages/ts/authoring/FromInspector.ts"
import type { Walks } from "../../../../engines/messages/ts/authoring/Walks.ts"
import type { Bridge } from "../../../../platform/panel-bridge/src/bridge.ts"
import { asElement, type FakeElement, FakeNode } from "../../../../platform/panel-bridge/test/fake-document.ts"
import { type FakePanel, started } from "../../../../platform/panel-bridge/test/fake-panel.ts"
import { baseNames, inspector, list, NAME } from "../src/inspector.ts"

const globals = globalThis as unknown as Record<string, unknown>

/**
 * Asobo's three base classes as the sim defines them, top-level classes whose source assigns the
 * fields every instrument carries, here those a fake instrument element holds of its own, and the
 * DOM's `Node`, which the fake document's nodes stand in for.
 */
function asobo(t: TestContext): void {
  const made = (source: string): unknown => new Function(`return ${source}`)()
  globals.UIElement = made("class UIElement { constructor() { this.tagName = ''; this.nodeType = 1; this.parentNode = null } }")
  globals.TemplateElement = made("class TemplateElement { constructor() { this.children = []; this.heard = []; this.listeners = null; if (this.doc == null) this.doc = null } }")
  globals.BaseInstrument = made("class BaseInstrument { constructor() { this.attributes = null; this.style = null; this.instrumentIdentifier = ''; this.rect = null; this.text = '' } }")
  globals.Node = FakeNode
  t.after(() => {
    for (const name of ["UIElement", "TemplateElement", "BaseInstrument", "Node"]) delete globals[name]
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
  bridge.define(NAME, inspector())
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
function walked(p: FakePanel): FieldItem[][] {
  return heard(p).flatMap((m) => (m.t === "walked" ? [m.items] : []))
}

/** The KR87's list as the module sends it, with its base fields hidden unless `base`. */
function sent(t: TestContext, fields: object, base: boolean): FieldItem[] {
  const { panel: p } = panel(t, fields)
  say(p, { walks: [{ number: 1, instrument: "KR87", opened: [], base }] })
  const lists = walked(p)
  assert.equal(lists.length, 1, "one list")
  return lists[0]!
}

/** An object's list, with no base fields and the objects `opened` opened. */
function listed(of: object, opened: string[] = []): FieldItem[] {
  return list(of, { opened, base: false }, [])
}

const field = (path: string, kind: "number" | "boolean" | "text" | "empty" | "object", text: string, base = false): FieldItem => ({ t: "field", path, value: { kind, text }, base })
const heading = (path: string, opened = false): FieldItem => ({ t: "heading", path, opened })

/** An object of `n` number fields, `f0` to `f<n-1>`. */
function rows(n: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (let i = 0; i < n; i++) out[`f${i}`] = i
  return out
}

test("the base classes' names come from their own source, and leave the gauge's own fields first, under no heading", (t) => {
  asobo(t)
  assert.deepEqual(baseNames().sort(), ["attributes", "children", "doc", "heard", "instrumentIdentifier", "listeners", "nodeType", "parentNode", "rect", "style", "tagName", "text"])
  assert.deepEqual(sent(t, { AntMode: 1, BfoMode: false, chronoStarted: true }, false), [field("AntMode", "number", "1"), field("BfoMode", "boolean", "false"), field("chronoStarted", "boolean", "true")])
})

test("with base fields shown, the instrument's own are marked, and a screen element among them never shows", (t) => {
  const items = sent(t, { AntMode: 1 }, true)
  const top = items.filter((i) => i.t === "field" && !i.path.includes("."))
  assert.deepEqual(
    top.filter((i) => i.t === "field" && !i.base),
    [field("AntMode", "number", "1")],
  )
  assert.ok(top.some((i) => i.t === "field" && i.path === "instrumentIdentifier" && i.base && i.value.text === "KR87"))
  assert.ok(!items.some((i) => i.t !== "cut" && (i.path === "parentNode" || i.path === "doc")), "the element's parent and its document are screen elements")
})

test("a function, a DOM node, and a getter never show, and the getter never runs; null and undefined show empty, and a Map shows as an object", (t) => {
  asobo(t)
  let ran = 0
  const fields = { onPress: () => 1, screen: new FakeNode("DIV", 1), memo: null, debugFps: undefined, topics: new Map([["a", 1]]), empty: {} }
  Object.defineProperty(fields, "shown", { enumerable: true, get: () => ++ran })
  assert.deepEqual(listed(fields), [field("memo", "empty", "null"), field("debugFps", "empty", "undefined"), field("topics", "object", "Map"), field("empty", "object", "Object")])
  assert.equal(ran, 0)
})

test("an object is a heading over its fields, a chain of single objects is one heading, and a heading over only headings is left out", () => {
  assert.deepEqual(
    listed({
      mode: 2,
      mainScreen: { _instance: { cdiSource: 1, gnsCdiMode: { value: 1 } } },
      navComInstrument: { navRadios: [{ freq: 110.5 }, { freq: 113.9 }] },
      code: [7, 0],
    }),
    [
      field("mode", "number", "2"),
      heading("mainScreen._instance"),
      field("mainScreen._instance.cdiSource", "number", "1"),
      heading("mainScreen._instance.gnsCdiMode"),
      field("mainScreen._instance.gnsCdiMode.value", "number", "1"),
      heading("navComInstrument.navRadios.0"),
      field("navComInstrument.navRadios.0.freq", "number", "110.5"),
      heading("navComInstrument.navRadios.1"),
      field("navComInstrument.navRadios.1.freq", "number", "113.9"),
      heading("code"),
      field("code.0", "number", "7"),
      field("code.1", "number", "0"),
    ],
  )
})

test("an object met again shows once, and long text is cut", () => {
  const shared = { value: 1 }
  const items = listed({ a: shared, b: shared, ident: "x".repeat(500) })
  assert.deepEqual(
    items.filter((i) => i.t === "heading"),
    [heading("a")],
  )
  const ident = items.find((i) => i.t === "field" && i.path === "ident")
  assert.equal(ident?.t === "field" && ident.value.text, `${"x".repeat(120)}…`)
})

test("an object of 51 rows shows closed, by its chain's whole path, one of 50 shows open, and an opened one is walked", () => {
  const fields = { mainScreen: { _instance: rows(51) }, small: rows(50) }
  const shut = listed(fields)
  assert.deepEqual(shut.slice(0, 2), [{ t: "closed", path: "mainScreen._instance" }, heading("small")])
  assert.equal(shut.length, 2 + 50)
  const open = listed(fields, ["mainScreen._instance"])
  assert.deepEqual(open.slice(0, 2), [heading("mainScreen._instance", true), field("mainScreen._instance.f0", "number", "0")])
  assert.deepEqual(open[1 + 51], heading("small"))
  assert.equal(open.length, 1 + 51 + 1 + 50)
})

test("a walk stops at its ceiling and says its list is cut short, and a huge array is sized by 51 of its entries", () => {
  const many: Record<string, object> = {}
  for (let i = 0; i < 30; i++) many[`group${i}`] = rows(50)
  const cut = listed(many)
  assert.deepEqual(cut.at(-1), { t: "cut" })
  const fields = cut.filter((i) => i.t === "field").length
  assert.ok(fields > 0 && fields < 2_000, `${fields} fields`)
  const started = performance.now()
  assert.deepEqual(listed({ huge: new Array(1_000_000).fill(1) }), [{ t: "closed", path: "huge" }])
  assert.ok(performance.now() - started < 100, "sizing a huge array reads only its first entries")
})

test("a value that changes is sent once, and a walk the panel has no instrument for, or none at all, sends nothing", (t) => {
  const { panel: p, kr87 } = panel(t, { chronoValue: 0 })
  assert.deepEqual(heard(p), [{ t: "started" }])
  say(p, {
    walks: [
      { number: 1, instrument: "KR87", opened: [], base: false },
      { number: 2, instrument: "KT76C", opened: [], base: false },
    ],
  })
  t.mock.timers.tick(1_000)
  assert.equal(walked(p).length, 1, "the first walk, and none while nothing changed")
  Object.assign(kr87, { chronoValue: 12 })
  t.mock.timers.tick(1_000)
  assert.deepEqual(walked(p), [[field("chronoValue", "number", "0")], [field("chronoValue", "number", "12")]])
  const last = heard(p).at(-1)
  assert.equal(last?.t === "walked" && `${last.number} ${last.instrument}`, "1 KR87")
  say(p, { walks: [] })
  Object.assign(kr87, { chronoValue: 13 })
  t.mock.timers.tick(1_000)
  assert.equal(walked(p).length, 2, "no walk, no list")
})

test("stopping the module ends its walks, as the bridge's unlock does", (t) => {
  const { panel: p, bridge, kr87 } = panel(t, { chronoValue: 0 })
  say(p, { walks: [{ number: 1, instrument: "KR87", opened: [], base: false }] })
  bridge.unlock()
  Object.assign(kr87, { chronoValue: 12 })
  t.mock.timers.tick(1_000)
  assert.equal(walked(p).length, 1)
})
