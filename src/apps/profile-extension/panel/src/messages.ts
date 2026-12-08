// The messages between the Dual Input panel's webview and the extension. The extension posts each `PanelView` that
// `serve` sends, and the webview posts each of `PanelHost`'s calls back, so the panel draws in the webview as it draws on
// its dev page, with the extension standing where the dev page's stand-in stands
// (record/areas/profiles/04-the-extension-in-the-sim.md, "The connection").

import type { Adding, Going, PanelView } from "./view.ts"

/** From the extension: the view to draw, whole. */
export type ToPanel = { kind: "view"; view: PanelView }

/**
 * From the webview: `ready` once its script listens, since a view posted before then is lost, and a webview VS Code
 * hid and showed again loads afresh and asks again; or one of `PanelHost`'s calls, by its name.
 */
export type FromPanel =
  | { kind: "ready" }
  | { kind: "typed"; text: string }
  | { kind: "run"; text: string }
  | { kind: "reveal"; where: string }
  | { kind: "problems" }
  | { kind: "move"; row: string }
  | { kind: "inspect"; key: string }
  | { kind: "instruments" }
  | { kind: "expand"; path: string; open: boolean }
  | { kind: "showCommon"; shown: boolean }
  | { kind: "pick"; path: string }
  | { kind: "tick"; row: string }
  | { kind: "write" }
  | { kind: "add"; adding: Adding }
  | { kind: "leave" }
  | { kind: "record" }
  | { kind: "stop" }
  | { kind: "play" }
  | { kind: "setUpMcp" }
  | { kind: "copy"; text: string }
  | { kind: "go"; to: Going }
  | { kind: "open"; path: string }
  | { kind: "diff"; path: string }
  | { kind: "describe"; words: string }
  | { kind: "update"; path: string }
  | { kind: "link"; start: boolean }
  | { kind: "submit"; path: string; words: string }
  | { kind: "withdraw"; path: string }
  | { kind: "discard"; path: string }
  | { kind: "card"; url: string }
