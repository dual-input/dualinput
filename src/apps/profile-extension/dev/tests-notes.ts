// The Testing panel's scenes: the notes of the file in the editor, the Baron's profile, as the extension posts them from
// the language server's `dualInput/tests`. The notes are made up, on entries the Baron's profile in profile.ts holds.

import type { TestNote } from "../src/tests-panel.ts"
import { FACTS } from "./profile.ts"

/** The file the panel shows, the Baron's profile the editor holds, and its notes. */
export type TestsScene = { uri: string; notes: TestNote[] }

const BARON = "file:///c%3A/dualinput/profiles/aircraft/bksq-baronpro.yaml"

/** A note on the comment line above an entry of the Baron's. */
function note(entry: string, text: string, checked: boolean): TestNote {
  const line = FACTS.entries.find((one) => one.key === entry)!.line
  return { line: line - 2, character: 4, text, entry, checked }
}

const NOTES = (checked: (n: number) => boolean): TestNote[] => [
  note("battery", "both batteries come on from either seat", checked(0)),
  note("gear", "the gear handle moves on the other side within a second", checked(1)),
  note("mixture_1", "a mixture stays where the other pilot left it", checked(2)),
  note("ap_altitude", "altitude hold arms from either seat", checked(3)),
  note("cabin_climb_rate", "", checked(4)),
]

/** Each scene's file and notes, by the name scenes.ts gives it. */
export const SCENES: Record<string, TestsScene> = {
  "Some checked": { uri: BARON, notes: NOTES((n) => n < 2) },
  "All checked": { uri: BARON, notes: NOTES(() => true) },
  "None in the file": { uri: BARON, notes: [] },
}
