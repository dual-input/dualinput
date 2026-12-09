// VS Code's own icons, from @vscode/codicons, the font VS Code draws its parts and a lens's `$(play)` with, so the
// bench's window shows the icons VS Code shows. esbuild's dataurl loader, which tools/lib/dev-pages.ts gives `.ttf`
// files, puts the font in the script, since a page that opens as a file can't fetch it.

import type { CSSProperties } from "react"

import font from "@vscode/codicons/dist/codicon.ttf"

/** Each icon the window draws, by its name in @vscode/codicons' dist/codicon.csv, at its code point there. */
const CODES = {
  account: 0xeb99,
  add: 0xea60,
  "arrow-left": 0xea9b,
  "arrow-right": 0xea9c,
  beaker: 0xea79,
  bell: 0xeaa2,
  "chat-sparkle": 0xec4f,
  "check-all": 0xebb1,
  check: 0xeab2,
  "chevron-down": 0xeab4,
  "chevron-right": 0xeab6,
  "chrome-close": 0xeab8,
  "chrome-maximize": 0xeab9,
  "chrome-minimize": 0xeaba,
  "circle-large-outline": 0xebb5,
  "clear-all": 0xeabf,
  "collapse-all": 0xeac5,
  close: 0xea76,
  "debug-alt": 0xeb91,
  ellipsis: 0xea7c,
  error: 0xea87,
  extensions: 0xeae6,
  files: 0xeaf0,
  filter: 0xeaf1,
  gear: 0xeaf8,
  info: 0xea74,
  inspect: 0xebd1,
  layout: 0xebeb,
  "layout-panel": 0xebf2,
  "layout-sidebar-left-off": 0xec02,
  "layout-sidebar-right": 0xebf4,
  "list-flat": 0xeb84,
  "new-file": 0xea7f,
  "new-folder": 0xea80,
  play: 0xeb2c,
  refresh: 0xeb37,
  remote: 0xeb3a,
  "screen-full": 0xeb4c,
  search: 0xea6d,
  "settings-gear": 0xeb51,
  "source-control": 0xea68,
  "split-horizontal": 0xeb56,
  "symbol-field": 0xeb5f,
  "symbol-namespace": 0xea8b,
  "symbol-snippet": 0xeb66,
  warning: 0xea6c,
} as const

export type CodiconName = keyof typeof CODES

const FACE = "dualinput-bench-codicon"
const style = document.createElement("style")
style.textContent = `@font-face { font-family: ${FACE}; src: url(${font}) format("truetype"); }`
document.head.append(style)

export function Codicon({ name, size = 16, style: more }: { name: CodiconName; size?: number; style?: CSSProperties }) {
  return (
    <span aria-hidden="true" style={{ display: "inline-block", flexShrink: 0, width: size, height: size, font: `normal normal normal ${size}px/1 ${FACE}`, textAlign: "center", ...more }}>
      {String.fromCodePoint(CODES[name])}
    </span>
  )
}
