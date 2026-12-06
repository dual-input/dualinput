// Tests the Testing panel's bridge between the language server's list of test notes and the panel's webview, and the
// helpers the webview draws with (record/areas/profiles/03-the-extension.md, its note of 2026-11-29).
//
//   node --test src/apps/profile-extension/src/tests-panel.test.ts

import assert from "node:assert/strict"
import { test } from "node:test"

import type { ToTests } from "../tests/src/messages.ts"
import type { Command } from "./bridge.ts"
import type { Palette } from "./palette.ts"
import type { Syntax } from "./syntax.ts"
import { counts, keyOf, noteLabel, notePlace, type TestList, type TestNote, TestsBridge, withCheck } from "./tests-panel.ts"

/** Token colors for each palette, an entry's key alone, to tell which palette's the bridge posted. */
const SYNTAX: Record<Palette, Syntax> = {
  dark: { entry: { color: "#81b4f6", bold: true, italic: false } },
  light: { entry: { color: "#025eb8", bold: true, italic: false } },
}

const C172 = "file:///c%3A/dualinput/profiles/aircraft/asobo-c172sp.yaml"
const BARON = "file:///c%3A/dualinput/profiles/aircraft/bksq-baronpro.yaml"
const RADIO = "file:///c%3A/dualinput/profiles/modules/radio.yaml"

function note(fields: Partial<TestNote>): TestNote {
  return { line: 9, character: 4, text: "the key holds START", entry: "magneto", field: null, order: 0, of: 1, checked: false, ...fields }
}

test("a note's place is the entry and field it touches, in the link's color, or else its line from 1, muted", () => {
  assert.deepEqual(notePlace(note({})), { label: "magneto", named: true })
  assert.deepEqual(notePlace(note({ field: "write.inc" })), { label: "magneto.write.inc", named: true })
  assert.deepEqual(notePlace(note({ entry: null })), { label: "line 10", named: false })
})

const C172_NOTES = [note({ checked: true }), note({ line: 20, text: "the bug follows", entry: "heading_bug" })]
const BARON_NOTES = [note({ line: 3, text: "both batteries come on", entry: "battery" })]
const LIST: TestList = {
  files: [
    { uri: C172, notes: C172_NOTES },
    { uri: BARON, notes: BARON_NOTES },
  ],
}

/** A bridge with its webview attached, what it posted, what it sent `serve`, and the counts left it reported. */
function bridged(takes = true) {
  const posted: ToTests[] = []
  const sent: Command[] = []
  const left: number[] = []
  const opened: [string, number, number][] = []
  const bridge = new TestsBridge("dark", { execute: async (command) => (sent.push(command), takes), open: (...at) => opened.push(at), left: (count) => left.push(count) }, SYNTAX)
  bridge.attach((message) => posted.push(message))
  return { bridge, posted, sent, left, opened }
}

test("the panel shows the notes of the file last in the editor alone, and nothing before one is", () => {
  const { bridge, posted } = bridged()
  bridge.show(LIST)
  bridge.focus(BARON)
  assert.deepEqual(posted, [
    { kind: "file", uri: null, notes: [] },
    { kind: "file", uri: BARON, notes: BARON_NOTES },
  ])
})

test("a webview that's ready gets the palette and the file's notes", () => {
  const { bridge, posted } = bridged()
  bridge.show(LIST)
  bridge.focus(C172)
  posted.length = 0
  bridge.heard({ kind: "ready" })
  assert.deepEqual(posted, [
    { kind: "palette", palette: "dark", syntax: SYNTAX.dark },
    { kind: "file", uri: C172, notes: C172_NOTES },
  ])
})

test("the tab counts what's left to check in the file the panel shows", () => {
  const { bridge, left } = bridged()
  bridge.focus(C172)
  bridge.show(LIST)
  bridge.focus(BARON)
  bridge.focus(RADIO)
  assert.deepEqual(left, [0, 1, 1, 0])
})

test("a check goes to the server by its file and the note's key alone, and one the server refuses puts the file's notes back", async () => {
  const { bridge, posted, sent } = bridged(false)
  bridge.show(LIST)
  bridge.focus(BARON)
  posted.length = 0
  bridge.heard({ kind: "check", uri: BARON, note: BARON_NOTES[0]!, checked: true })
  await new Promise((resolve) => setImmediate(resolve))
  const key = { text: "both batteries come on", entry: "battery", field: null, order: 0, of: 1 }
  assert.deepEqual(sent, [{ command: "dualInput.tests.check", arguments: [BARON, key, true] }])
  assert.deepEqual(posted, [{ kind: "file", uri: BARON, notes: BARON_NOTES }])
})

test("Uncheck all and Delete checked go to the server on the file, and opening a note goes to the extension with its place", () => {
  const { bridge, sent, opened } = bridged()
  bridge.heard({ kind: "uncheckAll", uri: C172 })
  bridge.heard({ kind: "deleteChecked", uri: C172 })
  bridge.heard({ kind: "open", uri: C172, line: 20, character: 4 })
  assert.deepEqual(sent, [
    { command: "dualInput.tests.uncheckAll", arguments: [C172] },
    { command: "dualInput.tests.deleteChecked", arguments: [C172] },
  ])
  assert.deepEqual(opened, [[C172, 20, 4]])
})

test("a check flips one note by its key, and the counts follow", () => {
  assert.deepEqual(counts(withCheck(C172_NOTES, keyOf(C172_NOTES[1]!), true)), { checked: 2, all: 2 })
})

test("notes that say the same check apart, on different entries and in order on one", () => {
  const same = "confirm this works"
  const notes = [note({ line: 3, text: same, of: 2 }), note({ line: 4, text: same, order: 1, of: 2 }), note({ line: 20, text: same, entry: "heading_bug" })]
  const checked = (list: TestNote[]) => list.map((one) => one.checked)
  assert.deepEqual(checked(withCheck(notes, keyOf(notes[1]!), true)), [false, true, false])
  assert.deepEqual(checked(withCheck(notes, keyOf(notes[2]!), true)), [false, false, true])
})

test("a note that says nothing after @test still has words", () => {
  assert.equal(noteLabel(note({ text: "" })), "@test")
})
