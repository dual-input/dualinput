// A VS Code window around the extension's parts, so a picture shows the Dual Input panel, the Sync log, the Testing panel,
// and the editor's lenses and boxes where an author sees them. It copies VS Code 1.148's window as its default themes, Dark 2026 and Light
// 2026, draw it: each part a card with rounded corners on the window's color, the editor's, the panel's, and the side
// bar's tab joined to its card's body, in the colors of `theme-defaults/themes/2026-dark.json` and `2026-light.json` (read
// in VS Code 1.148.0), at the places and sizes measured in a 1,300 by 886 window of the user's (user, 2026-11-28). VS
// Code's own parts, its logo among them, are drawn but do nothing, and other extensions' parts are left out. Each of our
// parts is a labeled region, so the docs site can crop a picture around one.

import type { CSSProperties, ReactNode, Ref } from "react"

import { ALONE, GLYPH } from "@dualinput/ui"
import type { Palette } from "../src/palette.ts"
import CODE_ICON from "./code-icon.svg"
import { Codicon, type CodiconName } from "./codicon.tsx"

/** VS Code's colors around our parts, in each of its 2026 themes. */
export type Chrome = {
  /** The window's own color, behind the cards: the title bar's, the activity bar's, the side bar's, the panel's, and the status bar's. */
  window: string
  /** A card's edge, `surface.border`. */
  border: string
  /** A tab strip's color behind its tabs, `editorGroupHeader.connectedTabsBackground`. */
  strip: string
  text: string
  dim: string
  editor: string
  editorText: string
  lineNumber: string
  activeLineNumber: string
  lineHighlight: string
  lens: string
  guide: string
  activeGuide: string
  /** The ruler's color, which the manifest's configurationDefaults give the profile language. */
  ruler: string
  commandCenter: string
  commandCenterBorder: string
  separator: string
  /** A field's icon in the breadcrumbs, VS Code's `symbolIcon.fieldForeground`. */
  field: string
  /** The profile language's icon, which tools/icons.ts draws in the kit's primary for dark themes and in sky 700 for light ones. */
  glyph: string
  /** A count's badge on a panel's tab, `badge.background` and `badge.foreground`. */
  badge: string
  badgeText: string
}

export const CHROME: Record<Palette, Chrome> = {
  dark: {
    window: "#191a1b",
    border: "#2a2b2c",
    strip: "#202122",
    text: "#bfbfbf",
    dim: "#8c8c8c",
    editor: "#121314",
    editorText: "#bbbebf",
    lineNumber: "#858889",
    activeLineNumber: "#bbbebf",
    lineHighlight: "#242526",
    lens: "#8c8c8c",
    guide: "#8384854d",
    activeGuide: "#838485",
    ruler: "#80808026",
    commandCenter: "#191a1b",
    commandCenterBorder: "#2e3031",
    separator: "#2a2b2c",
    field: "#75beff",
    glyph: "#74d4ff",
    badge: "#307e9f",
    badgeText: "#ffffff",
  },
  light: {
    window: "#fafafd",
    border: "#e4e5e6",
    strip: "#f0f0f3",
    text: "#202020",
    dim: "#606060",
    editor: "#ffffff",
    editorText: "#202020",
    lineNumber: "#606060",
    activeLineNumber: "#202020",
    lineHighlight: "#eaeaea40",
    lens: "#606060",
    guide: "#d3d3d3",
    activeGuide: "#939393",
    ruler: "#80808026",
    commandCenter: "#ffffff",
    commandCenterBorder: "#d8d8d8aa",
    separator: "#e4e5e6",
    field: "#007acc",
    glyph: "#0369a1",
    badge: "#0069cc",
    badgeText: "#ffffff",
  },
}

/** The window's size, as one of the user's measured: 1,300 by 886 at 100% (user, 2026-11-28). */
export const WINDOW = { width: 1300, height: 886 }

/** Where the parts sit, in the user's window: the title bar's height, the cards' gaps and corners, and the status bar's height. */
const TITLE_BAR = 36
const STATUS_BAR = 34
const GAP = 4
const EDGE = { left: 5, right: 6 }
const ACTIVITY_BAR = 44
const RADIUS = 8
/** A card's tab strip, inside its edge, and the corners of a tab joined to its card's body. */
const STRIP = 31
const TAB_RADIUS = 6

/** VS Code's own font for its parts, on Windows. */
export const UI_FONT = "'Segoe UI', system-ui, sans-serif"

/**
 * The profile language's icon, the Dual Input glyph at 65% of a 16-unit square, nudged by its viewBox, as `languageIcons`
 * in tools/icons.ts draws it, so change both together.
 */
const LANGUAGE_ICON = { viewBox: "-1.5 0 16 16", scale: (16 * 0.65) / 32, offset: (16 - 16 * 0.65) / 2 }

export function Glyph({ color, size = 16 }: { color: string; size?: number }) {
  const { viewBox, scale, offset } = LANGUAGE_ICON
  return (
    <svg viewBox={viewBox} width={size} height={size} aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d={GLYPH} transform={`translate(${offset} ${offset}) scale(${scale})`} fill="none" stroke={color} strokeWidth={ALONE.stroke} strokeLinecap="round" />
    </svg>
  )
}

const row: CSSProperties = { display: "flex", alignItems: "center" }

/** A card: a part of the window with rounded corners and an edge of its own. */
function Card({ c, label, style, children }: { c: Chrome; label?: string; style: CSSProperties; children: ReactNode }) {
  return (
    <section aria-label={label} style={{ position: "absolute", boxSizing: "border-box", border: `1px solid ${c.border}`, borderRadius: RADIUS, overflow: "hidden", display: "flex", flexDirection: "column", background: c.window, ...style }}>
      {children}
    </section>
  )
}

/** A card's tab strip: its tabs, then its actions at the end. */
function Strip({ c, actions, children }: { c: Chrome; actions: ReactNode; children: ReactNode }) {
  return (
    <div style={{ ...row, height: STRIP, flexShrink: 0, background: c.strip }} aria-hidden="true">
      {children}
      <span style={{ flex: 1 }} />
      <div style={{ ...row, color: c.text, paddingRight: 6 }}>{actions}</div>
    </div>
  )
}

/**
 * The open tab, joined to its card's body below: it takes the body's color, with rounded top corners, and the strip curves
 * down into the body on each side of it. A first tab sits against the card's own corner, which clips it.
 */
function JoinedTab({ body, color, children }: { body: string; color: string; children: ReactNode }) {
  const shoulder = (side: "left" | "right"): CSSProperties => ({
    position: "absolute",
    bottom: 0,
    [side]: -TAB_RADIUS,
    width: TAB_RADIUS,
    height: TAB_RADIUS,
    background: `radial-gradient(circle at ${side === "left" ? "0 0" : "100% 0"}, transparent ${TAB_RADIUS - 0.5}px, ${body} ${TAB_RADIUS}px)`,
  })
  return (
    <span style={{ position: "relative", ...row, alignSelf: "stretch", background: body, color, borderTopLeftRadius: TAB_RADIUS, borderTopRightRadius: TAB_RADIUS }}>
      {children}
      <span style={shoulder("left")} />
      <span style={shoulder("right")} />
    </span>
  )
}

/** A toolbar's icon, in a 22px square as VS Code's action bars give each. */
function Action({ name, color, size = 16 }: { name: CodiconName; color: string; size?: number }) {
  return (
    <span style={{ ...row, justifyContent: "center", width: 26, height: 22, color }}>
      <Codicon name={name} size={size} />
    </span>
  )
}

/** A status bar item: its icon, then its words. */
function Item({ icon, children }: { icon?: CodiconName; children?: ReactNode }) {
  return (
    <span style={{ ...row, padding: "0 6px", height: "100%", whiteSpace: "nowrap" }}>
      {icon && <Codicon name={icon} size={14} style={{ marginRight: children === undefined ? 0 : 4 }} />}
      {children}
    </span>
  )
}

export type StatusBar = { line: number; column: number; errors: number }

export type WindowProps = {
  palette: Palette
  sideBar: number
  panel: number
  shot: Ref<HTMLDivElement>
  breadcrumbs: string[]
  status: StatusBar
  editor: ReactNode
  view: ReactNode
  log: ReactNode
  tests: ReactNode
  /** Which of the extension's views the bottom panel has open. */
  bottom: "sync-log" | "tests"
  /** The Tests tab's badge, the notes left to check, or none when there are none. */
  testsLeft: number
}

export function Window({ palette, sideBar, panel, shot, breadcrumbs, status, editor, view, log, tests, bottom, testsLeft }: WindowProps) {
  const c = CHROME[palette]
  const body = WINDOW.height - TITLE_BAR - STATUS_BAR
  const middle = WINDOW.width - EDGE.left - ACTIVITY_BAR - GAP - GAP - sideBar - EDGE.right
  const left = EDGE.left + ACTIVITY_BAR + GAP
  const editorHeight = body - GAP - 2 - panel
  return (
    <div ref={shot} style={{ position: "relative", width: WINDOW.width, height: WINDOW.height, flexShrink: 0, boxSizing: "border-box", background: c.window, color: c.text, font: `13px ${UI_FONT}`, borderRadius: RADIUS, boxShadow: `0 0 0 1px ${c.border}`, overflow: "hidden" }}>
      {/* The title bar: VS Code's logo, the app's menus, the command center with the folder's name, and the layout's and window's controls. */}
      <div style={{ ...row, position: "absolute", left: 0, right: 0, top: 0, height: TITLE_BAR, color: c.text }} aria-hidden="true">
        {/* VS Code's own logo, its media/code-icon.svg, drawn 16px wide in the middle of its slot, as VS Code draws it. */}
        <span style={{ ...row, justifyContent: "center", width: 37 }}>
          <img src={CODE_ICON} alt="" width={16} height={16} />
        </span>
        {["File", "Edit", "Selection", "View", "Go", "Run"].map((menu) => (
          <span key={menu} style={{ padding: "0 7px" }}>
            {menu}
          </span>
        ))}
        <span style={{ ...row, padding: "0 7px", color: c.dim }}>
          <Codicon name="ellipsis" />
        </span>
        <span style={{ position: "absolute", left: 377, ...row, color: c.dim }}>
          <Action name="arrow-left" color={c.dim} />
          <Action name="arrow-right" color={c.separator} />
        </span>
        <div style={{ position: "absolute", left: 430, top: 7, width: 492, height: 22, boxSizing: "border-box", ...row, borderRadius: 6, background: c.commandCenter, border: `1px solid ${c.commandCenterBorder}`, color: c.text }}>
          <span style={{ flex: 1, paddingLeft: 10 }}>profiles</span>
          <span style={{ alignSelf: "stretch", width: 1, margin: "3px 0", background: c.commandCenterBorder }} />
          <Codicon name="chat-sparkle" style={{ margin: "0 4px 0 8px" }} />
          <Codicon name="chevron-down" size={12} style={{ margin: "0 8px 0 2px" }} />
        </div>
        <span style={{ position: "absolute", left: 1054, ...row }}>
          {(["layout", "layout-sidebar-left-off", "layout-panel", "layout-sidebar-right"] as const).map((name) => (
            <Action key={name} name={name} color={c.text} />
          ))}
        </span>
        <span style={{ position: "absolute", right: 0, top: 0, ...row }}>
          {(["chrome-minimize", "chrome-maximize", "chrome-close"] as const).map((name) => (
            <span key={name} style={{ ...row, justifyContent: "center", width: 46, height: TITLE_BAR, color: c.text }}>
              <Codicon name={name} />
            </span>
          ))}
        </span>
      </div>

      {/* The activity bar, with the primary side bar closed, and VS Code's own views in it. */}
      <Card c={c} style={{ left: EDGE.left, top: TITLE_BAR, width: ACTIVITY_BAR, height: body, alignItems: "center", color: c.dim }}>
        <span style={{ height: 4 }} />
        {(["files", "source-control", "search", "debug-alt", "extensions", "beaker"] as const).map((name) => (
          <span key={name} style={{ ...row, justifyContent: "center", height: 42.5 }}>
            <Codicon name={name} size={24} />
          </span>
        ))}
        <span style={{ flex: 1 }} />
        {(["account", "settings-gear"] as const).map((name) => (
          <span key={name} style={{ ...row, justifyContent: "center", height: 42 }}>
            <Codicon name={name} size={24} />
          </span>
        ))}
      </Card>

      {/* The editor: the profile's tab, its breadcrumbs, and its text. */}
      <Card c={c} label="Editor" style={{ left, top: TITLE_BAR, width: middle, height: editorHeight, background: c.editor }}>
        <Strip
          c={c}
          actions={
            <>
              <Action name="split-horizontal" color={c.text} />
              <Action name="ellipsis" color={c.text} />
            </>
          }
        >
          <JoinedTab body={c.editor} color={c.text}>
            <span style={{ ...row, padding: "0 8px 0 10px" }}>
              <Glyph color={c.glyph} />
              <span style={{ margin: "0 8px 0 6px" }}>bksq-baronpro.yaml</span>
              <Codicon name="close" />
            </span>
          </JoinedTab>
        </Strip>
        <div style={{ ...row, height: 22, flexShrink: 0, padding: "0 0 0 16px", color: c.dim }} aria-hidden="true">
          {breadcrumbs.map((crumb, at) => (
            <span key={at} style={row}>
              {at > 0 && <Codicon name="chevron-right" style={{ margin: "0 2px" }} />}
              {at === 1 && <Glyph color={c.glyph} />}
              {at > 1 && at < breadcrumbs.length - 1 && <Codicon name="symbol-namespace" />}
              {at > 1 && at === breadcrumbs.length - 1 && <Codicon name="symbol-field" style={{ color: c.field }} />}
              <span style={{ marginLeft: at >= 1 ? 4 : 0 }}>{crumb}</span>
            </span>
          ))}
        </div>
        <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>{editor}</div>
      </Card>

      {/* The bottom panel, with the Sync log's tab or the Testing panel's open. */}
      <Card c={c} label={bottom === "tests" ? "Testing" : "Sync log"} style={{ left, top: TITLE_BAR + editorHeight + GAP + 2, width: middle, height: panel }}>
        <Strip
          c={c}
          actions={
            <>
              <Action name="screen-full" color={c.text} />
              <Action name="close" color={c.text} />
            </>
          }
        >
          {["Problems", "Output", "Debug Console", "Terminal"].map((tab, at) => (
            <span key={tab} style={{ ...row, alignSelf: "stretch", color: c.dim }}>
              {at > 0 && <span style={{ width: 1, height: 16, background: c.separator }} />}
              <span style={{ padding: "0 16px" }}>{tab}</span>
            </span>
          ))}
          {(["sync-log", "tests"] as const).map((tab) => {
            const title = (
              <span style={{ ...row, padding: "0 16px" }}>
                {tab === "tests" ? "Testing" : "Sync log"}
                {tab === "tests" && testsLeft > 0 && (
                  <span style={{ marginLeft: 6, minWidth: 18, height: 18, boxSizing: "border-box", padding: "0 5px", borderRadius: 9, background: c.badge, color: c.badgeText, font: `11px/18px ${UI_FONT}`, textAlign: "center" }}>{testsLeft}</span>
                )}
              </span>
            )
            return tab === bottom ? (
              <JoinedTab key={tab} body={c.window} color={c.text}>
                {title}
              </JoinedTab>
            ) : (
              <span key={tab} style={{ ...row, alignSelf: "stretch", color: c.dim }}>
                <span style={{ width: 1, height: 16, background: c.separator }} />
                {title}
              </span>
            )
          })}
        </Strip>
        {/* The webview, which fills the card's body, and the view within it, which sets itself in from its edges. */}
        <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>{bottom === "tests" ? tests : log}</div>
      </Card>

      {/* The secondary side bar, with the Dual Input view open. */}
      <Card c={c} label="Dual Input" style={{ left: left + middle + GAP, top: TITLE_BAR, width: sideBar, height: body }}>
        <Strip
          c={c}
          actions={
            <>
              {/* The extension's Show Sync log action, which its manifest gives `$(list-flat)`. */}
              <Action name="list-flat" color={c.text} />
              <span style={{ width: 1, height: 16, margin: "0 4px", background: c.separator }} />
              <Action name="screen-full" color={c.text} />
              <Action name="close" color={c.text} />
            </>
          }
        >
          <JoinedTab body={c.window} color={c.text}>
            <span style={{ padding: "0 16px" }}>Dual Input</span>
          </JoinedTab>
        </Strip>
        {/* The webview, which fills the card's body, and the panel within it, which sets itself in from its edges. */}
        <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>{view}</div>
      </Card>

      {/* The status bar, VS Code's own items, with the problems a failed build gives. */}
      <section aria-label="Status bar" style={{ ...row, position: "absolute", left: 0, right: 0, bottom: 0, height: STATUS_BAR, padding: "0 16px 0 18px", boxSizing: "border-box", color: c.dim, font: `12px ${UI_FONT}` }}>
        <Item icon="remote" />
        <Item icon="source-control">main</Item>
        <Item icon="error">
          {status.errors}
          <Codicon name="warning" size={14} style={{ margin: "0 4px 0 6px" }} />0
        </Item>
        <span style={{ flex: 1 }} />
        <Item>
          Ln {status.line}, Col {status.column}
        </Item>
        <Item>Spaces: 2</Item>
        <Item>UTF-8</Item>
        <Item>LF</Item>
        <Item icon="symbol-namespace">Dual Input Profile</Item>
        <Item icon="bell" />
      </section>
    </div>
  )
}
