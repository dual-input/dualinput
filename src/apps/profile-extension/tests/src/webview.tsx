// The Testing panel in its VS Code webview: it holds the file's notes the extension posts and draws them, and posts each
// check, Uncheck all, Delete checked, and each note's opening back, which the extension sends on. Hide checked is the
// webview's own, kept in VS Code's state for the webview, which outlives the page VS Code drops while the panel is hidden.
// tools/lib/profile-extension.ts bundles this file as the webview's script.

import { createRoot } from "react-dom/client"

import type { Palette } from "../../panel/src/view.ts"
import type { Syntax } from "../../src/syntax.ts"
import { keyOf, type TestNote, withCheck } from "../../src/tests-panel.ts"
import type { FromTests, ToTests } from "./messages.ts"
import { Tests, type TestsHost } from "./tests.tsx"

/** VS Code's handle on the webview's host, which a webview can take once. */
declare function acquireVsCodeApi(): { postMessage(message: FromTests): void; getState(): unknown; setState(state: unknown): void }

const vscode = acquireVsCodeApi()
const send = (message: FromTests) => vscode.postMessage(message)

let uri: string | null = null
let notes: TestNote[] = []
let palette: Palette = "dark"
let syntax: Syntax = {}
let hideChecked = (vscode.getState() as { hideChecked?: unknown } | undefined)?.hideChecked === true

const host: TestsHost = {
  // A check shows at once, ahead of the notes `serve` sends back.
  check: (file, note, checked) => {
    notes = withCheck(notes, note, checked)
    draw()
    send({ kind: "check", uri: file, note: keyOf(note), checked })
  },
  uncheckAll: (file) => send({ kind: "uncheckAll", uri: file }),
  deleteChecked: (file) => send({ kind: "deleteChecked", uri: file }),
  open: (file, note) => send({ kind: "open", uri: file, line: note.line, character: note.character }),
  hideChecked: (hide) => {
    hideChecked = hide
    vscode.setState({ hideChecked })
    draw()
  },
}

const root = createRoot(document.getElementById("root") as HTMLElement)
const draw = () => root.render(<Tests uri={uri} notes={notes} palette={palette} syntax={syntax} hideChecked={hideChecked} host={host} />)

window.addEventListener("message", (event: MessageEvent<ToTests>) => {
  const message = event.data
  if (message.kind === "palette") ({ palette, syntax } = message)
  else ({ uri, notes } = message)
  draw()
})
send({ kind: "ready" })
