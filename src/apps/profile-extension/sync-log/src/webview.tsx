// The Sync log in its VS Code webview: it holds the rows the extension posts and draws them, and posts Clear and each
// link's reveal back, which the extension sends on to `serve`, Export's copy and save, which the extension does itself,
// and an option, which the extension writes into the author's settings. tools/lib/profile-extension.ts bundles this file
// as the webview's script.

import { createRoot } from "react-dom/client"

import type { Syntax } from "../../src/syntax.ts"
import type { FromSyncLog, ToSyncLog } from "./messages.ts"
import { type Held, take } from "./rows.ts"
import { SyncLog } from "./sync-log.tsx"
import type { Palette, SyncLogHost, SyncLogOptions } from "./view.ts"

/** VS Code's handle on the webview's host, which a webview can take once. */
declare function acquireVsCodeApi(): { postMessage(message: FromSyncLog): void }

const vscode = acquireVsCodeApi()
const send = (message: FromSyncLog) => vscode.postMessage(message)

const host: SyncLogHost = {
  clear: () => send({ kind: "clear" }),
  // An option shows at once, ahead of the setting the extension writes and posts back.
  option: (name, on) => {
    options = { ...options, [name]: on }
    draw()
    send({ kind: "option", name, on })
  },
  reveal: (entry) => send({ kind: "reveal", entry }),
  copy: () => send({ kind: "copy" }),
  save: () => send({ kind: "save" }),
}

const held: Held = new Map()
let palette: Palette = "dark"
let syntax: Syntax = {}
// The settings' defaults, until the extension posts what the author's settings hold.
let options: SyncLogOptions = { clearOnPlay: true, hidePlaybackCatchUp: true }
const root = createRoot(document.getElementById("root") as HTMLElement)
const draw = () => root.render(<SyncLog rows={[...held.values()]} palette={palette} syntax={syntax} options={options} host={host} />)

window.addEventListener("message", (event: MessageEvent<ToSyncLog>) => {
  const message = event.data
  if (message.kind === "palette") ({ palette, syntax } = message)
  else if (message.kind === "options") options = message.options
  else take(held, message)
  draw()
})
send({ kind: "ready" })
