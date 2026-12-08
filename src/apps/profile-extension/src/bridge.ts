// The bridge between the Dual Input panel's webview and the language server, `serve`, which owns most of what the panel
// shows. The server sends the panel's view whole, in its `dualInput/panel` notification, and the bridge hands it to the
// webview with the palette the extension picked and the author's changes, which the extension finds itself; each of the
// panel's calls goes back to the server as one of its commands, but a reveal, which opens a file, a copy, which writes
// the clipboard, and the calls on the author's changes, since only VS Code does those
// (record/areas/profiles/04-the-extension-in-the-sim.md, "The connection"). It imports nothing of VS Code's, so Node's
// test runner tests it alone.

import type { FromPanel, ToPanel } from "../panel/src/messages.ts"
import type { ChangesView, PanelView } from "../panel/src/view.ts"
import type { Palette } from "./palette.ts"
import type { Syntax } from "./syntax.ts"

/**
 * The view as the server sends it, which knows nothing of VS Code's theme or the author's changed files. A `palette` or
 * `syntax` it carries is replaced.
 */
export type ServerView = Omit<PanelView, "palette" | "syntax" | "changes">

/** What the panel shows until the server sends a view, and again once the server stops. */
export const NOT_RUNNING: ServerView = { status: { kind: "not-running" }, unpinned: false, body: { kind: "nothing" }, recorder: { kind: "off", why: "no-flight", lengthMs: null }, build: null, mcp: { kind: "not-set-up" } }

/**
 * The server's command for each of the panel's calls but `reveal`, `problems`, and `copy`, which takes the call's one
 * value, or none. `serve` takes each by this name, in tools/profile-builder/src/serve.rs, so change both together.
 */
export const PANEL_COMMANDS = {
  typed: "dualInput.panel.typed",
  run: "dualInput.panel.run",
  move: "dualInput.panel.move",
  tick: "dualInput.panel.tick",
  inspect: "dualInput.panel.inspect",
  instruments: "dualInput.panel.instruments",
  expand: "dualInput.panel.expand",
  showCommon: "dualInput.panel.showCommon",
  pick: "dualInput.panel.pickField",
  write: "dualInput.panel.write",
  add: "dualInput.panel.add",
  leave: "dualInput.panel.leave",
  record: "dualInput.panel.record",
  stop: "dualInput.panel.stop",
  play: "dualInput.panel.play",
  setUpMcp: "dualInput.mcp.setUp",
} as const

/** A command for the server, as LSP's `workspace/executeCommand` carries it. */
export type Command = { command: string; arguments: unknown[] }

/** The panel's calls on the author's changes, which the extension answers itself, from their profiles folder and the submission bot. */
export type ChangesCall = Extract<FromPanel, { kind: (typeof CHANGES_CALLS)[number] }>

const CHANGES_CALLS = ["go", "open", "diff", "describe", "update", "link", "submit", "withdraw", "discard", "card"] as const

/**
 * What the bridge asks of the extension: sending the server a command, opening a file at a build error's place,
 * opening the Problems panel, writing the clipboard, and answering a call on the author's changes.
 */
export type Ends = { execute(command: Command): void; reveal(where: string): void; problems(): void; copy(text: string): void; changes(call: ChangesCall): void }

/** The server's command for one of the panel's calls, or null for those that stay in the extension. */
export function commandFor(message: FromPanel): Command | null {
  switch (message.kind) {
    case "typed":
    case "run":
      return { command: PANEL_COMMANDS[message.kind], arguments: [message.text] }
    case "move":
    case "tick":
      return { command: PANEL_COMMANDS[message.kind], arguments: [message.row] }
    case "add":
      return { command: PANEL_COMMANDS.add, arguments: [message.adding] }
    case "inspect":
      return { command: PANEL_COMMANDS.inspect, arguments: [message.key] }
    case "expand":
      return { command: PANEL_COMMANDS.expand, arguments: [message.path, message.open] }
    case "showCommon":
      return { command: PANEL_COMMANDS.showCommon, arguments: [message.shown] }
    case "pick":
      return { command: PANEL_COMMANDS.pick, arguments: [message.path] }
    case "instruments":
    case "write":
    case "leave":
    case "record":
    case "stop":
    case "play":
    case "setUpMcp":
      return { command: PANEL_COMMANDS[message.kind], arguments: [] }
    case "ready":
    case "reveal":
    case "problems":
    case "copy":
    case "go":
    case "open":
    case "diff":
    case "describe":
    case "update":
    case "link":
    case "submit":
    case "withdraw":
    case "discard":
    case "card":
      return null
  }
}

/** The panel's view and palette, and the webview it posts them to while one is open. */
export class PanelBridge {
  private view: ServerView = NOT_RUNNING
  /** The author's changes, null outside a profiles folder, which the extension sends, so a server that stops leaves them be. */
  private changes: ChangesView | null = null
  private post: ((message: ToPanel) => void) | null = null
  private palette: Palette
  private readonly ends: Ends
  private readonly syntax: Record<Palette, Syntax>

  /** `syntax` is each palette's token colors, from `syntaxes()` in syntax.ts. */
  constructor(palette: Palette, ends: Ends, syntax: Record<Palette, Syntax>) {
    this.palette = palette
    this.ends = ends
    this.syntax = syntax
  }

  /**
   * A webview resolved, which posts `ready` once its script listens; `post` sends it a message. Returns what detaches
   * it, which leaves alone a webview that resolved after it, so the order in which VS Code disposes one webview and
   * resolves the next doesn't matter.
   */
  attach(post: (message: ToPanel) => void): () => void {
    this.post = post
    return () => {
      if (this.post === post) this.post = null
    }
  }

  /** The server's `dualInput/panel`. */
  show(view: ServerView): void {
    this.view = view
    this.send()
  }

  /** Whether the panel shows Run, as the server last sent it, which the cursor moves only while it does. */
  showsRun(): boolean {
    return this.view.body.kind === "run"
  }

  /** The server stopped, so nothing tells the panel its state any more. */
  reset(): void {
    this.show(NOT_RUNNING)
  }

  /** The author's changes as the extension last found them. */
  showChanges(changes: ChangesView | null): void {
    this.changes = changes
    this.send()
  }

  /** The extension picked another palette, as the theme or `dualInput.colors` changed. */
  repaint(palette: Palette): void {
    if (palette === this.palette) return
    this.palette = palette
    this.send()
  }

  /** A message from the webview. */
  heard(message: FromPanel): void {
    if (message.kind === "ready") return this.send()
    if (message.kind === "reveal") return this.ends.reveal(message.where)
    if (message.kind === "problems") return this.ends.problems()
    if (message.kind === "copy") return this.ends.copy(message.text)
    if (isChangesCall(message)) return this.ends.changes(message)
    const command = commandFor(message)
    if (command) this.ends.execute(command)
  }

  private send(): void {
    this.post?.({ kind: "view", view: { ...this.view, palette: this.palette, syntax: this.syntax[this.palette], changes: this.changes } })
  }
}

function isChangesCall(message: FromPanel): message is ChangesCall {
  return (CHANGES_CALLS as readonly string[]).includes(message.kind)
}

/** A place in a file, with its line and character counted from 0, as VS Code counts them. */
export type Place = { file: string; line: number; character: number }

/**
 * The place a build error's `where` names, as `bksq-baronpro.yaml:270:45`, a file and its line and column counted from
 * 1, or null for text of another shape. The file may be a whole path, a drive's colon included, since only the last
 * colons part it from the line and column; a `where` with no column names the line's start.
 */
export function placeOf(where: string): Place | null {
  const parts = /^(.+?):(\d+)(?::(\d+))?$/.exec(where.trim())
  if (!parts) return null
  const line = Number(parts[2])
  const column = parts[3] === undefined ? 1 : Number(parts[3])
  if (line < 1 || column < 1) return null
  return { file: parts[1]!, line: line - 1, character: column - 1 }
}
