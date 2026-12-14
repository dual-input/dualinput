// The Testing panel's scenes: the notes of the file in the editor, the Baron's profile, as the extension posts them from
// the language server's `dualInput/tests`. The notes are made up, on entries the Baron's profile in profile.ts holds, and
// the two after the doors' values are in profile.ts's lines too, so the editor shows them.

import type { TestNote } from "../src/tests-panel.ts"
import { C172_TESTS, FACTS } from "./profile.ts"

/** The file the panel shows, the Baron's profile the editor holds, and its notes. */
export type TestsScene = { uri: string; notes: TestNote[] }

const BARON = "file:///c%3A/dualinput/profiles/aircraft/bksq-baronpro.yaml"

/** A note on the comment line right above an entry of the Baron's, which is about the entry. */
function above(entry: string, text: string): Omit<TestNote, "checked"> {
  const line = FACTS.entries.find((one) => one.key === entry)!.line
  return { line: line - 2, character: 4, text, entry, field: null, order: 0, of: 1 }
}

/** A note at `line`, counted from 1 as the editor counts, about the entry and field it touches, or about none. */
function at(line: number, character: number, text: string, entry: string | null = null, field: string | null = null): Omit<TestNote, "checked"> {
  return { line: line - 1, character, text, entry, field, order: 0, of: 1 }
}

const NOTES = (checked: (n: number) => boolean): TestNote[] =>
  [
    at(24, 2, "the profile loads on the 58P Press"),
    above("battery", "both batteries come on from either seat"),
    above("gear", "the gear handle moves on the other side within a second"),
    at(748, 33, "the door opens for both pilots", "pilot_door", "read"),
    at(753, 34, "closing it seals the cabin on both sides", "cabin_door", "write"),
    above("cabin_climb_rate", ""),
  ].map((note, n) => ({ ...note, checked: checked(n) }))

/**
 * The docs' Testing page's notes, the two in profile.ts's `C172_TESTS`, each at its `@test` and about the entry it
 * touches, the standby battery's checked.
 */
const C172_FILE = "file:///c%3A/dualinput/profiles/aircraft/asobo-c172sp.yaml"
const C172_NOTES = C172_TESTS.lines.filter((line) => line.text.includes("@test"))
function c172Note(n: number, entry: string, field: string | null, checked: boolean): TestNote {
  const { number, text } = C172_NOTES[n]!
  const character = text.indexOf("@test")
  return { line: number - 1, character, text: text.slice(character + "@test ".length), entry, field, order: 0, of: 1, checked }
}

/** Each scene's file and notes, by the name scenes.ts gives it. */
export const SCENES: Record<string, TestsScene> = {
  "Some checked": { uri: BARON, notes: NOTES((n) => n < 2) },
  "All checked": { uri: BARON, notes: NOTES(() => true) },
  "None in the file": { uri: BARON, notes: [] },
  "Docs: two notes": { uri: C172_FILE, notes: [c172Note(0, "magnetos", "owner", false), c172Note(1, "standby_battery", null, true)] },
}
