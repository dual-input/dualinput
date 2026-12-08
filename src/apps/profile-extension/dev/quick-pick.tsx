// VS Code's quick pick with a checkbox on each item, as `showQuickPick` with `canPickMany` opens it at the window's top,
// so a picture shows the extension's "Filter entries by variant" as an author sees it. Its sizes come from VS Code
// 1.148's workbench.desktop.main.css, `.quick-input-*`, and its colors from `quickInput.*`, `checkbox.*`, `input.*`, and
// `button.*` in `theme-defaults/themes/2026-dark.json` and `2026-light.json` (read in VS Code 1.148.0), and its words,
// "{0} Selected" and "OK", from its nls.messages.json. It's drawn, not measured against a screenshot as the window is.

import type { Palette } from "../src/palette.ts"
import { Codicon } from "./codicon.tsx"
import { CHROME, UI_FONT } from "./window.tsx"

/** One item: its label, the description after it, and whether its checkbox is ticked. */
export type PickItem = { label: string; description?: string; picked: boolean }

/** A quick pick as the extension asks for one: its title, the placeholder in its empty input, and its items. */
export type Pick = { title: string; placeholder: string; items: PickItem[] }

type QuickColors = {
  background: string
  border: string
  text: string
  input: string
  inputBorder: string
  placeholder: string
  checkbox: string
  checkboxBorder: string
  checkboxText: string
  button: string
  buttonText: string
  focus: string
  focusText: string
}

const QUICK: Record<Palette, QuickColors> = {
  dark: {
    background: "#202122",
    border: "#2a2b2c",
    text: "#bfbfbf",
    input: "#191a1b",
    inputBorder: "#333536",
    placeholder: "#555555",
    checkbox: "#242526",
    checkboxBorder: "#707070",
    checkboxText: "#8c8c8c",
    button: "#297aa0",
    buttonText: "#ffffff",
    focus: "#297aa0",
    focusText: "#ffffff",
  },
  light: {
    background: "#fafafd",
    border: "#e2e2e5",
    text: "#202020",
    input: "#ffffff",
    inputBorder: "#d8d8d866",
    placeholder: "#999999",
    checkbox: "#eaeaea",
    checkboxBorder: "#868686",
    checkboxText: "#606060",
    button: "#0069cc",
    buttonText: "#ffffff",
    focus: "#0069cc",
    focusText: "#ffffff",
  },
}

/** The widget's width and its distance below the title bar, where it drops from the command center. */
const WIDTH = 600
const TOP = 36

function Checkbox({ q, checked }: { q: QuickColors; checked: boolean }) {
  return (
    <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 18, height: 18, flexShrink: 0, boxSizing: "border-box", border: `1px solid ${q.checkboxBorder}`, borderRadius: 3, background: q.checkbox, color: q.checkboxText }}>
      {checked && <Codicon name="check" size={16} />}
    </span>
  )
}

/**
 * The quick pick, its first item focused, as VS Code focuses it on opening: the title, the header with its toggle for
 * every checkbox, the input with its count of ticked items, and OK, and the items, each with its checkbox, its label,
 * and its description at 70% opacity.
 */
export function QuickPick({ palette, pick }: { palette: Palette; pick: Pick }) {
  const q = QUICK[palette]
  const c = CHROME[palette]
  const ticked = pick.items.filter((item) => item.picked).length
  return (
    <div role="dialog" aria-label={pick.title} style={{ position: "absolute", top: TOP, left: "50%", width: WIDTH, marginLeft: -WIDTH / 2, boxSizing: "border-box", border: `1px solid ${q.border}`, borderRadius: 8, overflow: "hidden", background: q.background, color: q.text, font: `13px ${UI_FONT}`, boxShadow: "0 0 20px rgba(0, 0, 0, 0.15)" }}>
      <div style={{ padding: "5px 0 3px", textAlign: "center" }}>{pick.title}</div>
      <div style={{ display: "flex", alignItems: "center", padding: "6px 6px 4px" }}>
        <Checkbox q={q} checked={ticked === pick.items.length} />
        <div style={{ position: "relative", flex: 1, marginLeft: 5, minHeight: 25, boxSizing: "border-box", padding: "4px 6px", border: `1px solid ${q.inputBorder}`, borderRadius: 4, background: q.input, color: q.placeholder }}>
          {pick.placeholder}
          <span style={{ position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)", padding: "2px 4px", borderRadius: 2, background: c.badge, color: c.badgeText, fontSize: 11 }}>{ticked} Selected</span>
        </div>
        <span style={{ marginLeft: 6, padding: "4px 8px", borderRadius: 4, background: q.button, color: q.buttonText, fontSize: 12, lineHeight: "16px" }}>OK</span>
      </div>
      <div role="listbox" aria-label="Variants" style={{ padding: "0 6px 7px", lineHeight: "22px" }}>
        {pick.items.map((item, at) => (
          <div key={item.label} role="option" aria-selected={item.picked} style={{ display: "flex", alignItems: "center", height: 22, padding: "0 4px", borderRadius: 3, background: at === 0 ? q.focus : undefined, color: at === 0 ? q.focusText : undefined }}>
            <Checkbox q={q} checked={item.picked} />
            <span style={{ marginLeft: 5, whiteSpace: "pre" }}>{item.label}</span>
            {item.description && <span style={{ marginLeft: "0.5em", fontSize: "0.9em", opacity: 0.7, whiteSpace: "pre" }}>{item.description}</span>}
          </div>
        ))}
      </div>
    </div>
  )
}
