// A VS Code window around the extension's parts, so a picture shows the Dual Input panel, the Sync log, the Testing panel,
// and the editor's lenses and boxes where an author sees them. It copies VS Code 1.148's window as its default themes, Dark 2026 and Light
// 2026, draw it: each part a card with rounded corners on the window's color, the editor's, the panel's, and the side
// bar's tab joined to its card's body, in the colors of `theme-defaults/themes/2026-dark.json` and `2026-light.json` (read
// in VS Code 1.148.0), at the places and sizes measured in a 1,300 by 886 window of the user's (user, 2026-11-28). VS
// Code's own parts, its logo among them, are drawn but do nothing, and other extensions' parts are left out. Each of our
// parts is a labeled region, so the docs site can crop a picture around one.

import type { CSSProperties, ReactNode, Ref } from "react"

import { ALONE, GLYPH, ICON, placeGlyph } from "@dualinput/ui"
import manifest from "../package.json"
import type { Palette } from "../src/palette.ts"
import type { Dialog, Notice } from "../src/profiles-folder/submit-words.ts"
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
  /**
   * A folded line's background, `editor.foldBackground`, which the themes leave to VS Code's default, the selection's
   * color at 30% of its alpha (read in VS Code 1.148.0, workbench.desktop.main.js).
   */
  fold: string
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
  /** A dialog's box and a notification's, `editorWidget.background` and `notifications.background`, and their edges. */
  widget: string
  widgetBorder: string
  notice: string
  noticeBorder: string
  /** A dialog's detail, `descriptionForeground`. */
  description: string
  /** A button, `button.background` and `button.foreground`, and a secondary one, with its edge. */
  button: string
  buttonText: string
  secondary: string
  secondaryText: string
  secondaryBorder: string
  /** A message's icon, `notificationsInfoIcon.foreground` and `notificationsWarningIcon.foreground`. */
  info: string
  warning: string
  /** A link in a view's words, `textLink.foreground`. */
  link: string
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
    fold: "#27678242",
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
    widget: "#202122",
    widgetBorder: "#2a2b2c",
    notice: "#202122",
    noticeBorder: "#2a2b2c",
    description: "#8c8c8c",
    button: "#297aa0",
    buttonText: "#ffffff",
    // Dark Modern's, which Dark 2026 includes, with Dark 2026's edge.
    secondary: "transparent",
    secondaryText: "#cccccc",
    secondaryBorder: "#333536",
    info: "#3a94bc",
    warning: "#cca700",
    link: "#48a0c7",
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
    fold: "#0069cc13",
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
    widget: "#fafafd",
    widgetBorder: "#e2e2e5",
    notice: "#fafafd",
    noticeBorder: "#f0f1f2",
    description: "#606060",
    button: "#0069cc",
    buttonText: "#ffffff",
    secondary: "#eaeaea",
    secondaryText: "#202020",
    secondaryBorder: "#eaeaea",
    info: "#0069cc",
    warning: "#b69500",
    link: "#0069cc",
  },
}

/** The window's size, as one of the user's measured: 1,300 by 886 at 100% (user, 2026-11-28). */
export const WINDOW = { width: 1300, height: 886 }

/** The primary side bar's width with the Extensions view or the Explorer open, as in a screenshot of the user's VS Code (user, 2026-12-06). */
const PRIMARY_BAR = 300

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

/** The extension as VS Code's Marketplace lists it, from its manifest. */
export type Listing = { name: string; description: string; publisher: string }

/** The Explorer's tree: the open folder's name, and its folders, each open with its files or closed, one file picked. */
export type ExplorerView = { root: string; folders: { name: string; files: string[] | null }[]; picked: string }

export type WindowProps = {
  palette: Palette
  /** The window's width, the user's 1,300px unless a docs scene narrows it, so the editor's text reaches the side bar. */
  width?: number
  /** The open profile's file, as its tab names it. */
  file: string
  /** The editor holds an untitled file rather than a profile: its tab has no language icon, and it has no breadcrumbs. */
  untitled?: boolean
  /** Closes the secondary side bar, so the editor runs to the window's right edge, as before the Dual Input view is opened. */
  noSideBar?: boolean
  /** The Extensions view in the primary side bar, searched for the extension, or none, with that side bar closed. */
  extensions?: Listing | null
  /** The Explorer in the primary side bar, in place of the Extensions view, with a folder's tree or, in a window with no folder open, its welcome. */
  explorer?: ExplorerView | "no folder" | null
  /**
   * Blurs a part of the panel a docs picture takes in but isn't about: the MCP server's island, the last in the panel's
   * column, or everything under the status island and the build's, the column's first two.
   */
  blur?: "mcp" | "below-status"
  /** Closes the bottom panel, so the editor runs the window's height beside the side bar. */
  noBottomPanel?: boolean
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
  /** A dialog or a notification of VS Code's own that the extension shows, or null. */
  message: VsCodeMessage | null
  /** Its answer: the button pressed, or null for Cancel or its close button. */
  answer: (button: string | null) => void
  /** What VS Code draws over the window, as a quick pick at its top. */
  overlay?: ReactNode
}

/** A message of VS Code's own, with words from src/profiles-folder/submit-words.ts. */
export type VsCodeMessage = { kind: "dialog"; dialog: Dialog } | { kind: "notice"; notice: Notice }

export function Window({ palette, width = WINDOW.width, file, untitled = false, noSideBar = false, extensions = null, explorer = null, blur, noBottomPanel = false, sideBar, panel, shot, breadcrumbs, status, editor, view, log, tests, bottom, testsLeft, message, answer, overlay }: WindowProps) {
  const c = CHROME[palette]
  const body = WINDOW.height - TITLE_BAR - STATUS_BAR
  const primary = EDGE.left + ACTIVITY_BAR + GAP
  const left = primary + (extensions || explorer ? PRIMARY_BAR + GAP : 0)
  const middle = width - left - (noSideBar ? 0 : GAP + sideBar) - EDGE.right
  const editorHeight = noBottomPanel ? body : body - GAP - 2 - panel
  // The layout's controls sit left of the window's, and the command center shrinks to stay clear of them in a window
  // narrower than the user's.
  const layoutRight = 142
  const commandCenter = Math.min(492, width - layoutRight - 4 * 26 - 8 - 430)
  return (
    <div ref={shot} style={{ position: "relative", width, height: WINDOW.height, flexShrink: 0, boxSizing: "border-box", background: c.window, color: c.text, font: `13px ${UI_FONT}`, borderRadius: RADIUS, boxShadow: `0 0 0 1px ${c.border}`, overflow: "hidden" }}>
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
        <div style={{ position: "absolute", left: 430, top: 7, width: commandCenter, height: 22, boxSizing: "border-box", ...row, borderRadius: 6, background: c.commandCenter, border: `1px solid ${c.commandCenterBorder}`, color: c.text }}>
          <span style={{ flex: 1, paddingLeft: 10 }}>profiles</span>
          <span style={{ alignSelf: "stretch", width: 1, margin: "3px 0", background: c.commandCenterBorder }} />
          <Codicon name="chat-sparkle" style={{ margin: "0 4px 0 8px" }} />
          <Codicon name="chevron-down" size={12} style={{ margin: "0 8px 0 2px" }} />
        </div>
        <span style={{ position: "absolute", right: layoutRight, ...row }}>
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
          <span key={name} style={{ ...row, justifyContent: "center", height: 42.5, color: (name === "extensions" && extensions) || (name === "files" && explorer) ? c.text : undefined }}>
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

      {extensions && <Extensions c={c} listing={extensions} style={{ left: primary, top: TITLE_BAR, width: PRIMARY_BAR, height: body }} />}
      {explorer === "no folder" ? (
        <NoFolder c={c} style={{ left: primary, top: TITLE_BAR, width: PRIMARY_BAR, height: body }} />
      ) : (
        explorer && <Explorer c={c} view={explorer} style={{ left: primary, top: TITLE_BAR, width: PRIMARY_BAR, height: body }} />
      )}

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
              {untitled ? <Codicon name="list-flat" /> : <Glyph color={c.glyph} />}
              <span style={{ margin: "0 8px 0 6px" }}>{file}</span>
              <Codicon name="close" />
            </span>
          </JoinedTab>
        </Strip>
        <div style={{ ...row, height: untitled ? 4 : 22, flexShrink: 0, padding: "0 0 0 16px", color: c.dim, whiteSpace: "nowrap", overflow: "hidden" }} aria-hidden="true">
          {!untitled && breadcrumbs.map((crumb, at) => (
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
      {!noBottomPanel && (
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
      )}

      {/* The secondary side bar, with the Dual Input view open. */}
      {!noSideBar && (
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
        {/* The webview, which fills the card's body, and the panel within it, which sets itself in from its edges. The
            panel's islands are the children of the slide that brings them back from the changes' pages, under the Root
            and the column's own box, so the rule counts those three levels. When panel.tsx wraps the islands in another
            element, add a level here. The window sits outside the kit's Root, so the blur is a rule of its own rather
            than one of the kit's classes. */}
        {blur && <style>{'[data-blur="mcp"] > * > * > * > :last-child, [data-blur="below-status"] > * > * > * > :nth-child(n+3) { filter: blur(3px); }'}</style>}
        <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }} data-blur={blur}>
          {view}
        </div>
      </Card>
      )}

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

      {message?.kind === "dialog" && <DialogBox c={c} dialog={message.dialog} answer={answer} />}
      {message?.kind === "notice" && <NoticeToast c={c} notice={message.notice} answer={answer} />}
      {overlay}
    </div>
  )
}

/** A button in a dialog or a notification, VS Code's primary or secondary. */
function VsButton({ c, primary, onClick, children }: { c: Chrome; primary: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        margin: 4,
        height: 26,
        padding: "0 12px",
        borderRadius: 4,
        border: `1px solid ${primary ? c.button : c.secondaryBorder}`,
        background: primary ? c.button : c.secondary,
        color: primary ? c.buttonText : c.secondaryText,
        font: `13px ${UI_FONT}`,
        cursor: "pointer",
      }}
    >
      {children}
    </button>
  )
}

/**
 * VS Code's modal dialog, as an extension's `{ modal: true }` message shows it with VS Code's custom dialogs: the window
 * dimmed, a box in its middle with the message's icon, its message, its detail, and its buttons at the bottom right, Cancel
 * last, at the sizes in VS Code 1.148's workbench stylesheet (read in VS Code 1.148.0,
 * out/vs/workbench/workbench.desktop.main.css, `.monaco-dialog-box`). Its shadow is a guess.
 */
function DialogBox({ c, dialog, answer }: { c: Chrome; dialog: Dialog; answer: (button: string | null) => void }) {
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "#00000080" }}>
      <div style={{ position: "relative", minWidth: 440, maxWidth: 560, padding: 4, boxSizing: "border-box", borderRadius: RADIUS, border: `1px solid ${c.widgetBorder}`, background: c.widget, color: c.text, boxShadow: "0 8px 24px #00000059" }}>
        <span style={{ position: "absolute", top: 8, right: 8, color: c.text, cursor: "pointer" }} onClick={() => answer(null)}>
          <Codicon name="close" />
        </span>
        <div style={{ display: "flex", padding: "16px 8px 0" }}>
          <Codicon name={dialog.icon} size={24} style={{ color: dialog.icon === "info" ? c.info : c.warning }} />
          <div style={{ padding: "0 20px 0 8px" }}>
            <p style={{ margin: "2px 0 12px", font: `600 14px/22px ${UI_FONT}` }}>{dialog.message}</p>
            <p style={{ margin: 0, color: c.description, lineHeight: "20px", whiteSpace: "pre-wrap" }}>{dialog.detail}</p>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", padding: "16px 0 0", marginLeft: 67 }}>
          <VsButton c={c} primary onClick={() => answer(dialog.button)}>
            {dialog.button}
          </VsButton>
          <VsButton c={c} primary={false} onClick={() => answer(null)}>
            Cancel
          </VsButton>
        </div>
      </div>
    </div>
  )
}

/**
 * A notification's toast, in the window's bottom right corner above the status bar: its icon and message, its close
 * button, and under them the extension that sent it and its button. Its place and sizes are a guess from VS Code's look.
 */
function NoticeToast({ c, notice, answer }: { c: Chrome; notice: Notice; answer: (button: string | null) => void }) {
  return (
    <div style={{ position: "absolute", right: 12, bottom: STATUS_BAR + 8, width: 450, boxSizing: "border-box", padding: "10px 8px 8px 12px", borderRadius: RADIUS, border: `1px solid ${c.noticeBorder}`, background: c.notice, color: c.text, boxShadow: "0 4px 16px #00000047" }}>
      <div style={{ display: "flex", alignItems: "flex-start" }}>
        <Codicon name={notice.icon} style={{ marginTop: 2, color: notice.icon === "info" ? c.info : c.warning }} />
        <p style={{ flex: 1, margin: "0 8px", lineHeight: "20px" }}>{notice.message}</p>
        <span style={{ ...row, color: c.dim }}>
          <Codicon name="gear" style={{ marginRight: 6 }} />
          <span style={{ cursor: "pointer" }} onClick={() => answer(null)}>
            <Codicon name="close" />
          </span>
        </span>
      </div>
      <div style={{ ...row, marginTop: 6 }}>
        <span style={{ flex: 1, paddingLeft: 24, color: c.dim, fontSize: 12 }}>Source: Dual Input Profiles</span>
        {notice.button && (
          <VsButton c={c} primary onClick={() => answer(notice.button)}>
            {notice.button}
          </VsButton>
        )}
      </div>
    </div>
  )
}

/**
 * The Extensions view, searched for the extension, as VS Code's Marketplace lists it, drawn from a screenshot of the
 * user's VS Code (user, 2026-12-06), with the other extensions that search finds left out: its header, the search box,
 * with the focus, as after typing the search, and the extension's row, with its icon and Install.
 */
function Extensions({ c, listing, style }: { c: Chrome; listing: Listing; style: CSSProperties }) {
  const { scale, offset } = placeGlyph(ICON.side, ICON.share)
  return (
    <Card c={c} label="Extensions" style={style}>
      <div style={{ ...row, height: 35, flexShrink: 0, padding: "0 6px 0 12px", fontWeight: 600 }} aria-hidden="true">
        <span style={{ flex: 1 }}>Extensions: Marketplace</span>
        <Action name="refresh" color={c.text} />
        <Action name="ellipsis" color={c.text} />
      </div>
      <div style={{ ...row, height: 26, flexShrink: 0, margin: "0 12px", padding: "0 4px 0 8px", boxSizing: "border-box", borderRadius: 4, border: `1px solid ${c.badge}`, background: c.editor }}>
        <span style={{ flex: 1 }}>dual input</span>
        <Action name="clear-all" color={c.text} />
        <Action name="filter" color={c.text} />
      </div>
      <div style={{ ...row, alignItems: "flex-start", margin: "8px 4px 0", padding: "10px 12px 10px 14px" }}>
        {/* The extension's icon as `appIcon` in tools/icons.ts draws its icon.png, the glyph centered on a rounded square, so change both together. */}
        <svg viewBox={`0 0 ${ICON.side} ${ICON.side}`} width={42} height={42} aria-hidden="true" style={{ flexShrink: 0, marginTop: 4 }}>
          <rect width={ICON.side} height={ICON.side} rx={ICON.radius} fill="#0a0a0a" />
          <path d={GLYPH} transform={`translate(${offset} ${offset}) scale(${scale})`} fill="none" stroke={CHROME.dark.glyph} strokeWidth={ICON.stroke} strokeLinecap="round" />
        </svg>
        <div style={{ minWidth: 0, flex: 1, marginLeft: 14 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>{listing.name}</div>
          <div style={{ color: c.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 2 }}>{listing.description}</div>
          <div style={{ ...row, marginTop: 6 }}>
            <span style={{ flex: 1, fontWeight: 600, fontSize: 12 }}>{listing.publisher}</span>
            <span role="button" aria-label="Install" style={{ padding: "1px 8px", borderRadius: 3, background: c.badge, color: c.badgeText, fontSize: 12 }}>
              Install
            </span>
          </div>
        </div>
      </div>
    </Card>
  )
}
/**
 * The welcome a view shows with nothing in it, one line to an item: a line that's only a link is a button, and a
 * paragraph's links take the link's color, as VS Code renders a view's welcome content.
 */
type Welcome = { button: string } | { parts: (string | { link: string })[] }

/** A view's welcome, as package.json's `viewsWelcome` and VS Code write it, with each link as `[words](target)`. */
function welcomeOf(contents: string): Welcome[] {
  return contents.split("\n").map((line) => {
    const only = /^\[([^\]]+)\]\([^)]+\)$/.exec(line.trim())
    if (only) return { button: only[1]! }
    const parts: (string | { link: string })[] = []
    let rest = line
    for (let link = /\[([^\]]+)\]\([^)]+\)/.exec(rest); link; link = /\[([^\]]+)\]\([^)]+\)/.exec(rest)) {
      if (link.index > 0) parts.push(rest.slice(0, link.index))
      parts.push({ link: link[1]! })
      rest = rest.slice(link.index + link[0].length)
    }
    if (rest) parts.push(rest)
    return { parts }
  })
}

/**
 * The Explorer's welcome in a window with no folder open and an editor open, in the order VS Code 1.148 sorts its
 * groups: its own, `2_open`, the Git extension's, `5_scm`, which shows where Git is installed, and then the
 * extension's, which names no group and so sorts as `9_more` (read in VS Code 1.148.0, workbench.desktop.main.js, and
 * extensions/git/package.json and package.nls.json).
 */
const NO_FOLDER = [
  "You have not yet opened a folder.\n[Open Folder](command:)\nOpening a folder will close all currently open editors. To keep them open, [add a folder](command:) instead.",
  "You can clone a repository locally.\n[Clone Repository](command:git.clone)",
  "To learn more about how to use Git and source control in VS Code [read our docs](https://aka.ms/vscode-scm).",
  manifest.contributes.viewsWelcome.find(({ view }) => view === "explorer")!.contents,
].flatMap(welcomeOf)

/**
 * The Explorer in a window with no folder open, as VS Code 1.148 draws it: its title, the No Folder Opened section with
 * its welcome, a paragraph or a button to each line, in a column 20px in from each side with 1em above each, its
 * buttons at most 300px wide, and the Outline and Timeline sections closed at the bottom.
 */
function NoFolder({ c, style }: { c: Chrome; style: CSSProperties }) {
  const header = (title: string, open: boolean, top: boolean): ReactNode => (
    <div style={{ ...row, height: 22, flexShrink: 0, paddingLeft: 2, fontSize: 11, fontWeight: 700, borderTop: top ? `1px solid ${c.border}` : undefined }} aria-hidden="true">
      <Codicon name={open ? "chevron-down" : "chevron-right"} />
      <span style={{ marginLeft: 2 }}>{title}</span>
    </div>
  )
  return (
    <Card c={c} label="Explorer" style={style}>
      <div style={{ ...row, height: 35, flexShrink: 0, padding: "0 6px 0 20px", fontSize: 11 }} aria-hidden="true">
        <span style={{ flex: 1 }}>EXPLORER</span>
        <Action name="ellipsis" color={c.text} />
      </div>
      {header("NO FOLDER OPENED", true, false)}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "0 20px 1em", boxSizing: "border-box" }}>
        {NO_FOLDER.map((item, at) =>
          "button" in item ? (
            <div key={at} style={{ width: "100%", maxWidth: 300, marginTop: "1em" }}>
              <span
                role="button"
                aria-label={item.button}
                style={{ display: "flex", justifyContent: "center", boxSizing: "border-box", padding: "4px 8px", borderRadius: 4, border: `1px solid ${c.button}`, background: c.button, color: c.buttonText, font: `12px/16px ${UI_FONT}` }}
              >
                {item.button}
              </span>
            </div>
          ) : (
            <p key={at} style={{ width: "100%", margin: "1em 0 0", lineHeight: "1.4em" }}>
              {item.parts.map((part, index) => (typeof part === "string" ? part : <span key={index} style={{ color: c.link }}>{part.link}</span>))}
            </p>
          ),
        )}
      </div>
      <span style={{ flex: 1 }} />
      {header("OUTLINE", false, true)}
      {header("TIMELINE", false, true)}
    </Card>
  )
}

/**
 * The Explorer with the profiles folder open, as VS Code draws it: its title, the folder's section with its actions, and
 * the tree, each folder with its chevron and each profile with the profile language's icon, the picked file
 * highlighted.
 */
function Explorer({ c, view, style }: { c: Chrome; view: ExplorerView; style: CSSProperties }) {
  const line = (depth: number): CSSProperties => ({ ...row, height: 22, paddingLeft: 8 + depth * 16, whiteSpace: "nowrap" })
  return (
    <Card c={c} label="Explorer" style={style}>
      <div style={{ ...row, height: 35, flexShrink: 0, padding: "0 6px 0 20px", fontSize: 11 }} aria-hidden="true">
        <span style={{ flex: 1 }}>EXPLORER</span>
        <Action name="ellipsis" color={c.text} />
      </div>
      <div style={{ ...row, height: 22, flexShrink: 0, paddingLeft: 2, fontSize: 11, fontWeight: 700 }} aria-hidden="true">
        <Codicon name="chevron-down" />
        <span style={{ flex: 1, marginLeft: 2 }}>{view.root}</span>
        {(["new-file", "new-folder", "refresh", "collapse-all"] as const).map((name) => (
          <Action key={name} name={name} color={c.text} />
        ))}
      </div>
      <div role="tree" aria-label="Files">
      {view.folders.map((folder) => (
        <div key={folder.name}>
          <div style={line(0)}>
            <Codicon name={folder.files ? "chevron-down" : "chevron-right"} />
            <span style={{ marginLeft: 6 }}>{folder.name}</span>
          </div>
          {(folder.files ?? []).map((file) => (
            <div key={file} style={{ ...line(1), paddingLeft: 30, background: file === view.picked ? c.lineHighlight : undefined, outline: file === view.picked ? `1px solid ${c.badge}` : undefined, outlineOffset: -1 }}>
              <Glyph color={c.glyph} />
              <span style={{ marginLeft: 6 }}>{file}</span>
            </div>
          ))}
        </div>
      ))}
      </div>
    </Card>
  )
}