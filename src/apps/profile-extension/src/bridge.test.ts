// Tests the bridge between the Dual Input panel's webview and the language server: the server's `dualInput/panel` reaches
// the webview with the extension's palette and the author's changes, and each of the panel's calls becomes the server's
// command, but a reveal, opening the Problems panel, a copy, and the calls on the author's changes, which stay in the
// extension (record/areas/profiles/04-the-extension-in-the-sim.md, "The connection").
//
//   node --test src/apps/profile-extension/src/bridge.test.ts

import assert from "node:assert/strict"
import { test } from "node:test"

import type { FromPanel, ToPanel } from "../panel/src/messages.ts"
import type { ChangesView } from "../panel/src/view.ts"
import { type ChangesCall, type Command, commandFor, NOT_RUNNING, PanelBridge, placeOf, type ServerView } from "./bridge.ts"
import type { Palette } from "./palette.ts"
import type { Syntax } from "./syntax.ts"

const FLYING: ServerView = { status: { kind: "in-flight", aircraft: "Black Square Baron 58P Professional", runs: true, crew: false }, unpinned: false, body: { kind: "nothing" }, recorder: { kind: "empty" }, build: null, mcp: { kind: "not-set-up" } }

/** Each palette's token colors, told apart by a variant ID's color. */
const SYNTAX: Record<Palette, Syntax> = {
  dark: { variant: { color: "#6ecdcc", bold: false, italic: false } },
  light: { variant: { color: "#006666", bold: false, italic: false } },
}

/**
 * A bridge in the dark palette with a webview attached, and what it posted, sent, revealed, copied, and passed on of the
 * calls on the author's changes, and how often it opened the Problems panel.
 */
function bridged() {
  const posted: ToPanel[] = []
  const sent: Command[] = []
  const revealed: string[] = []
  let problems = 0
  const copied: string[] = []
  const changes: ChangesCall[] = []
  const bridge = new PanelBridge(
    "dark",
    { execute: (command) => sent.push(command), reveal: (where) => revealed.push(where), problems: () => problems++, copy: (text) => copied.push(text), changes: (call) => changes.push(call) },
    SYNTAX,
  )
  const detach = bridge.attach((message) => posted.push(message))
  return { bridge, detach, posted, sent, revealed, copied, changes, problems: () => problems }
}

test("until the server sends a view, the panel shows that Dual Input isn't running", () => {
  const { bridge, posted } = bridged()
  bridge.heard({ kind: "ready" })
  assert.deepEqual(posted, [{ kind: "view", view: { ...NOT_RUNNING, palette: "dark", syntax: SYNTAX.dark, changes: null } }])
  assert.deepEqual(NOT_RUNNING.status, { kind: "not-running" })
})

test("the server's view reaches the webview whole, with the extension's palette in place of any it carries", () => {
  const { bridge, posted } = bridged()
  bridge.show(FLYING)
  bridge.show({ ...FLYING, palette: "light" } as ServerView)
  assert.deepEqual(posted, [
    { kind: "view", view: { ...FLYING, palette: "dark", syntax: SYNTAX.dark, changes: null } },
    { kind: "view", view: { ...FLYING, palette: "dark", syntax: SYNTAX.dark, changes: null } },
  ])
})

test("a webview that loads again after the server's view asks for it and gets it", () => {
  const { bridge, detach, posted } = bridged()
  detach()
  bridge.show(FLYING)
  assert.deepEqual(posted, [])
  const again: ToPanel[] = []
  bridge.attach((message) => again.push(message))
  bridge.heard({ kind: "ready" })
  assert.deepEqual(again, [{ kind: "view", view: { ...FLYING, palette: "dark", syntax: SYNTAX.dark, changes: null } }])
})

test("detaching an older webview leaves the newer one attached", () => {
  const { bridge, detach } = bridged()
  const newer: ToPanel[] = []
  bridge.attach((message) => newer.push(message))
  detach()
  bridge.show(FLYING)
  assert.equal(newer.length, 1)
})

test("another palette posts the view again in it, and the same palette posts nothing", () => {
  const { bridge, posted } = bridged()
  bridge.show(FLYING)
  bridge.repaint("dark")
  bridge.repaint("light")
  assert.deepEqual(posted, [
    { kind: "view", view: { ...FLYING, palette: "dark", syntax: SYNTAX.dark, changes: null } },
    { kind: "view", view: { ...FLYING, palette: "light", syntax: SYNTAX.light, changes: null } },
  ])
})

test("a stopped server puts the panel back to Dual Input not running", () => {
  const { bridge, posted } = bridged()
  bridge.show(FLYING)
  bridge.reset()
  assert.deepEqual(posted.at(-1), { kind: "view", view: { ...NOT_RUNNING, palette: "dark", syntax: SYNTAX.dark, changes: null } })
})

test("the bridge knows whether the panel shows Run, which the cursor moves only while it does", () => {
  const { bridge } = bridged()
  const run: ServerView["body"] = {
    kind: "run",
    run: { name: "Battery", key: "battery", takes: "value", live: [], field: "", seen: [], preview: { kind: "waiting" }, refused: null, revert: null },
  }
  assert.equal(bridge.showsRun(), false)
  bridge.show({ ...FLYING, body: run })
  assert.equal(bridge.showsRun(), true)
  bridge.show({ ...FLYING, body: { kind: "picker", picker: { groups: [], active: "" } } })
  assert.equal(bridge.showsRun(), false)
  bridge.show({ ...FLYING, body: run })
  bridge.reset()
  assert.equal(bridge.showsRun(), false)
})

test("each of the panel's calls goes to the server as its command, with its value", () => {
  const { bridge, sent, posted, revealed } = bridged()
  const calls: [FromPanel, Command][] = [
    [{ kind: "typed", text: "0.5" }, { command: "dualInput.panel.typed", arguments: ["0.5"] }],
    [{ kind: "run", text: "" }, { command: "dualInput.panel.run", arguments: [""] }],
    [{ kind: "move", row: "KX155B|Index=1" }, { command: "dualInput.panel.move", arguments: ["KX155B|Index=1"] }],
    [{ kind: "tick", row: "KX155B" }, { command: "dualInput.panel.tick", arguments: ["KX155B"] }],
    [{ kind: "inspect", key: "KAS297B_1|Index=1" }, { command: "dualInput.panel.inspect", arguments: ["KAS297B_1|Index=1"] }],
    [{ kind: "instruments" }, { command: "dualInput.panel.instruments", arguments: [] }],
    [{ kind: "expand", path: "mainScreen._instance", open: true }, { command: "dualInput.panel.expand", arguments: ["mainScreen._instance", true] }],
    [{ kind: "showCommon", shown: true }, { command: "dualInput.panel.showCommon", arguments: [true] }],
    [{ kind: "pick", path: "armedVerticalSpeed" }, { command: "dualInput.panel.pickField", arguments: ["armedVerticalSpeed"] }],
    [{ kind: "write" }, { command: "dualInput.panel.write", arguments: [] }],
    [{ kind: "add", adding: { what: "preset", id: "skis" } }, { command: "dualInput.panel.add", arguments: [{ what: "preset", id: "skis" }] }],
    [{ kind: "leave" }, { command: "dualInput.panel.leave", arguments: [] }],
    [{ kind: "record" }, { command: "dualInput.panel.record", arguments: [] }],
    [{ kind: "stop" }, { command: "dualInput.panel.stop", arguments: [] }],
    [{ kind: "play" }, { command: "dualInput.panel.play", arguments: [] }],
    [{ kind: "setUpMcp" }, { command: "dualInput.mcp.setUp", arguments: [] }],
  ]
  for (const [call, command] of calls) {
    assert.deepEqual(commandFor(call), command)
    bridge.heard(call)
  }
  assert.deepEqual(sent, calls.map(([, command]) => command))
  assert.deepEqual(posted, [])
  assert.deepEqual(revealed, [])
})

test("a reveal, opening the Problems panel, and a copy stay in the extension, and ready asks for the view, so none reaches the server", () => {
  const { bridge, sent, revealed, copied, problems } = bridged()
  const command = "claude mcp add --scope user dualinput -- C:\\mcp\\dualinput-mcp-launcher.exe"
  bridge.heard({ kind: "reveal", where: "bksq-baronpro.yaml:270:45" })
  bridge.heard({ kind: "problems" })
  bridge.heard({ kind: "copy", text: command })
  bridge.heard({ kind: "ready" })
  assert.equal(commandFor({ kind: "reveal", where: "bksq-baronpro.yaml:270:45" }), null)
  assert.equal(commandFor({ kind: "problems" }), null)
  assert.equal(commandFor({ kind: "copy", text: command }), null)
  assert.equal(commandFor({ kind: "ready" }), null)
  assert.deepEqual(revealed, ["bksq-baronpro.yaml:270:45"])
  assert.equal(problems(), 1)
  assert.deepEqual(copied, [command])
  assert.deepEqual(sent, [])
})

test("the calls on the author's changes go to the extension, and the changes it finds post with every view, through a stopped server", () => {
  const { bridge, sent, posted, changes } = bridged()
  const calls: ChangesCall[] = [
    { kind: "go", to: { kind: "overview" } },
    { kind: "open", path: "aircraft/bksq-baronpro.yaml" },
    { kind: "diff", path: "aircraft/bksq-baronpro.yaml" },
    { kind: "describe", words: "Fixed the fuel selector." },
    { kind: "update", path: "aircraft/bksq-baronpro.yaml" },
    { kind: "link", start: true },
    { kind: "submit", path: "aircraft/bksq-baronpro.yaml", words: "Fixed the fuel selector." },
    { kind: "withdraw", path: "aircraft/bksq-baronpro.yaml" },
    { kind: "discard", path: "aircraft/bksq-baronpro.yaml" },
    { kind: "card", url: "https://discord.com/channels/0/0/0" },
  ]
  for (const call of calls) {
    assert.equal(commandFor(call), null)
    bridge.heard(call)
  }
  assert.deepEqual(changes, calls)
  assert.deepEqual(sent, [])

  const mine: ChangesView = { files: [], account: "linked", contributor: "Sam", pending: {}, page: { kind: "overview" } }
  bridge.showChanges(mine)
  bridge.show(FLYING)
  bridge.reset()
  assert.deepEqual(
    posted.map((message) => message.view.changes),
    [mine, mine, mine],
  )
})

test("a build error's place reads as its file, and its line and column counted from 0", () => {
  assert.deepEqual(placeOf("bksq-baronpro.yaml:270:45"), { file: "bksq-baronpro.yaml", line: 269, character: 44 })
  assert.deepEqual(placeOf("gns-430.yaml:12"), { file: "gns-430.yaml", line: 11, character: 0 })
  assert.deepEqual(placeOf("C:\\profiles\\aircraft\\bksq-baronpro.yaml:3:1"), { file: "C:\\profiles\\aircraft\\bksq-baronpro.yaml", line: 2, character: 0 })
  assert.equal(placeOf("bksq-baronpro.yaml"), null)
  assert.equal(placeOf("bksq-baronpro.yaml:0:4"), null)
  assert.equal(placeOf(""), null)
})
