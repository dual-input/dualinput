// The messages between the Testing panel's webview and the extension, which posts it the notes of the file in the editor
// from `serve`'s list, so the panel draws in the webview as it draws on its dev page
// (record/areas/profiles/03-the-extension.md, its note of 2026-11-29).

import type { Palette } from "../../panel/src/view.ts"
import type { Syntax } from "../../src/syntax.ts"
import type { TestKey, TestNote } from "../../src/tests-panel.ts"

/**
 * From the extension: the palette, with the token colors it gives an entry's key and a field's, or the file the panel
 * shows, by its URI, with its notes, or a null URI before a profile has been in the editor; each when it changes and
 * once the webview is ready.
 */
export type ToTests = { kind: "palette"; palette: Palette; syntax: Syntax } | { kind: "file"; uri: string | null; notes: TestNote[] }

/** From the webview: `ready` once its script listens, since a message posted before then is lost; or a call of `TestsHost`'s. */
export type FromTests =
  | { kind: "ready" }
  | { kind: "check"; uri: string; note: TestKey; checked: boolean }
  | { kind: "uncheckAll"; uri: string }
  | { kind: "deleteChecked"; uri: string }
  | { kind: "open"; uri: string; line: number; character: number }
