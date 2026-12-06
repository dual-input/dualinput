// The Testing panel's bridge, between `serve`, which finds each `@test` comment in the workspace's profiles and modules
// and keeps their checks, and the panel's webview, which draws the notes of the file in the editor for an author to check
// off on a test flight (record/areas/profiles/03-the-extension.md, its note of 2026-11-29). `serve` keeps the checks in a
// file every server on the PC reads, so a note an AI checks through the MCP server shows checked here too. The bridge
// posts the webview the file's notes from the list `serve` sends, and sends `serve` the panel's commands. It imports
// nothing of VS Code's, so Node's test runner tests it alone.

import type { Palette } from "../panel/src/view.ts"
import type { FromTests, ToTests } from "../tests/src/messages.ts"
import type { Command } from "./bridge.ts"
import type { Syntax } from "./syntax.ts"

/**
 * The server's commands the panel sends. `COMMANDS` in tools/profile-builder/src/serve.rs lists them too, so change both
 * together.
 */
export const TESTS_COMMANDS = { check: "dualInput.tests.check", uncheckAll: "dualInput.tests.uncheckAll", deleteChecked: "dualInput.tests.deleteChecked" } as const

/** One note, as the server's `dualInput/tests` gives it: where its `@test` starts, in lines and UTF-16 units from 0. */
export type TestNote = {
  line: number
  character: number
  /** What it says to check, which may be empty. */
  text: string
  /** The key of the entry it's about, or null for a note that touches no entry. */
  entry: string | null
  /** The entry's field it's about, by its keys from the entry, as `read` or `write.inc`, or null for the entry itself. */
  field: string | null
  /** Its order among the file's notes with the same text, entry, and field, from 0. */
  order: number
  /** How many of the file's notes have the same text, entry, and field. */
  of: number
  checked: boolean
}

/**
 * What a note's check is kept by: its text, entry, field, order, and how many notes share the first three, so two notes
 * with the same words check apart, and deleting a checked one never checks the one that takes its order. `Check` in
 * tools/profile-builder/src/serve/test_notes.rs holds the same five and says why, so change both together.
 */
export type TestKey = Pick<TestNote, "text" | "entry" | "field" | "order" | "of">

/** A note's key, as `dualInput.tests.check` takes it, with nothing else of the note's. */
export function keyOf({ text, entry, field, order, of }: TestKey): TestKey {
  return { text, entry, field, order, of }
}

function sameNote(a: TestKey, b: TestKey): boolean {
  return a.text === b.text && a.entry === b.entry && a.field === b.field && a.order === b.order && a.of === b.of
}

/**
 * Where a note is, as its row names it: the entry and field it touches, as `magneto.read`, or else its line, from 1, as
 * an editor numbers it.
 */
export function notePlace(note: TestNote): { label: string; named: boolean } {
  if (note.entry === null) return { label: `line ${note.line + 1}`, named: false }
  return { label: note.field === null ? note.entry : `${note.entry}.${note.field}`, named: true }
}

/** The server's `dualInput/tests`: each file that holds a note, by its URI, with its notes in the order of their lines. */
export type TestList = { files: { uri: string; notes: TestNote[] }[] }

/** How many of `notes` are checked, and how many there are. */
export function counts(notes: TestNote[]): { checked: number; all: number } {
  return { checked: notes.filter((note) => note.checked).length, all: notes.length }
}

/** A note's words: its text, or `@test` for one with nothing after it, so its row still shows what it is. */
export function noteLabel(note: TestNote): string {
  return note.text || "@test"
}

/** The notes with one checked or unchecked, by its key, as the server's next list will have them. */
export function withCheck(notes: TestNote[], key: TestKey, checked: boolean): TestNote[] {
  return notes.map((note) => (sameNote(note, key) ? { ...note, checked } : note))
}

/**
 * What the bridge asks of the extension: sending `serve` a command, with what it does in words for the message a failure
 * shows, as "uncheck the tests", which answers whether `serve` took it; opening a note's line in its file; and showing
 * how many of the file's notes are left to check on the panel's tab.
 */
export type TestsEnds = { execute(command: Command, what: string): Promise<boolean>; open(uri: string, line: number, character: number): void; left(count: number): void }

export class TestsBridge {
  private list: TestList = { files: [] }
  /** The profile or module the panel shows, the one last in the editor, or null before any was. */
  private file: string | null = null
  private post: ((message: ToTests) => void) | null = null
  private palette: Palette
  private readonly ends: TestsEnds
  /** The token colors each palette gives an entry's key and a field's, which the extension reads from its manifest. */
  private readonly syntax: Record<Palette, Syntax>

  constructor(palette: Palette, ends: TestsEnds, syntax: Record<Palette, Syntax>) {
    this.palette = palette
    this.ends = ends
    this.syntax = syntax
  }

  /**
   * A webview resolved, which posts `ready` once its script listens; `post` sends it a message. Returns what detaches
   * it, which leaves alone a webview that resolved after it.
   */
  attach(post: (message: ToTests) => void): () => void {
    this.post = post
    return () => {
      if (this.post === post) this.post = null
    }
  }

  /** The server's `dualInput/tests`, or an empty list once the server stops. */
  show(list: TestList): void {
    this.list = list
    this.report()
  }

  /**
   * A profile or a module came to the editor, by its URI as VS Code writes it, as the server writes it too. Another kind
   * of file leaves the panel on the last, so the author can look away from it mid-flight.
   */
  focus(file: string): void {
    if (file === this.file) return
    this.file = file
    this.report()
  }

  /** The extension picked another palette, as the theme or `dualInput.colors` changed. */
  repaint(palette: Palette): void {
    if (palette === this.palette) return
    this.palette = palette
    this.post?.(this.painted())
  }

  /** A message from the webview. */
  heard(message: FromTests): void {
    switch (message.kind) {
      case "ready":
        this.post?.(this.painted())
        this.post?.(this.shown())
        return
      case "check":
        return this.send({ command: TESTS_COMMANDS.check, arguments: [message.uri, keyOf(message.note), message.checked] }, `${message.checked ? "check" : "uncheck"} the test`)
      case "uncheckAll":
        return this.send({ command: TESTS_COMMANDS.uncheckAll, arguments: [message.uri] }, "uncheck the tests")
      case "deleteChecked":
        return this.send({ command: TESTS_COMMANDS.deleteChecked, arguments: [message.uri] }, "delete the checked tests")
      case "open":
        return this.ends.open(message.uri, message.line, message.character)
    }
  }

  private painted(): ToTests {
    return { kind: "palette", palette: this.palette, syntax: this.syntax[this.palette] }
  }

  private shown(): ToTests {
    const notes = this.list.files.find((file) => file.uri === this.file)?.notes ?? []
    return { kind: "file", uri: this.file, notes }
  }

  /** Posts the file's notes, and counts what's left of them for the tab. */
  private report(): void {
    const shown = this.shown()
    if (shown.kind === "file") {
      const { checked, all } = counts(shown.notes)
      this.ends.left(all - checked)
    }
    this.post?.(shown)
  }

  /**
   * Sends `serve` a command, whose list comes back in `dualInput/tests`. The webview shows a check at once, ahead of that
   * list, so one `serve` didn't take goes back to the notes it last sent.
   */
  private send(command: Command, what: string): void {
    void this.ends.execute(command, what).then((took) => {
      if (!took) this.post?.(this.shown())
    })
  }
}
