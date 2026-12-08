// The editor's text as VS Code 1.148 draws a profile, at the user's 12.5px on 17px lines (user, 2026-11-28) in Consolas,
// VS Code's own font on Windows: the profile's lines from the scene's first to the end of its region, colored by
// highlight.ts, under the scopes sticky scroll holds at the top, with indentation guides, the current line's highlight,
// each lens `serve` sends above its line, each box after its line's value, where `boxColumn` in src/boxes.ts puts it,
// in the look `boxStyle` gives, and the entries the variant filter folds and dims.

import { Fragment, useEffect, useState } from "react"
import type { ReactNode } from "react"

import { type BoxKind, boxColumn, boxStyle, type BoxStyle } from "../src/boxes.ts"
import type { Palette } from "../src/palette.ts"
import { Codicon } from "./codicon.tsx"
import { highlight, type Token } from "./highlight.ts"
import type { Line, Profile } from "./profile.ts"
import { type Chrome, CHROME, UI_FONT } from "./window.tsx"

/** A lens's icon, as its title names VS Code's: `$(play)`, `$(inspect)`, `$(add)`, or `$(filter)`. */
export type Lens = { icon: "play" | "inspect" | "add" | "filter"; title: string }

/**
 * What the editor shows: its first line and the cursor's, by number, the lines sticky scroll holds at the top, the
 * lenses and boxes on lines by number, and what the variant filter does: each entry it folds, from its key's line to its
 * last, and each it leaves open but dims.
 */
export type EditorView = {
  first: number
  cursor: number
  sticky: number[]
  lenses: Record<number, Lens[]>
  boxes: Record<number, { text: string; kind: BoxKind }>
  folded?: { line: number; last: number }[]
  dimmed?: { line: number; last: number }[]
}

/**
 * How VS Code draws a folded entry, the filter's as any other: its key's line on the fold's background, a chevron in the
 * gutter at 140% of the editor's size, and `⋯` after the line's text, in `editor.foldPlaceholderForeground`, #808080 in
 * both themes; and how the extension dims one, at the opacity its decoration gives (read in VS Code 1.148.0,
 * workbench.desktop.main.css and .js, and in src/extension.ts, `Filtered`).
 */
const FOLD_PLACEHOLDER = "#808080"
const DIM = 0.45

const FONT = "Consolas, 'Courier New', monospace"
const SIZE = 12.5
const LINE = 17
/** A lens's line, between two of the text's, and its font, 90% of the editor's in VS Code's own font. */
const LENS_LINE = 14
const LENS_SIZE = 11.25
/** Where the line numbers end, and where the text starts, inside the editor's card. */
const NUMBERS = 47
const TEXT = 74
/** The overview ruler down the editor's right side. */
const RULER = 14
/** How many spaces an indentation level takes, the profile language's `editor.tabSize`. */
const TAB = 2

const LENS_ICONS = { play: "play", inspect: "inspect", add: "add", filter: "filter" } as const

/** Each profile's tokens in each palette, highlighted once. */
const tokens = new Map<Profile, Partial<Record<Palette, Promise<Token[][]>>>>()
function tokensIn(profile: Profile, palette: Palette): Promise<Token[][]> {
  const byPalette = tokens.get(profile) ?? tokens.set(profile, {}).get(profile)!
  return (byPalette[palette] ??= highlight(profile.lines.map((line) => line.text), palette))
}

/**
 * A box's CSS as VS Code writes it from an `after`'s fields: its `textDecoration` goes in as it's given, so the corners
 * and the padding `boxStyle` puts after its value land in the CSS too.
 */
const boxCss = ({ after }: BoxStyle) => `color:${after.color};background-color:${after.backgroundColor};margin:${after.margin};text-decoration:${after.textDecoration};`

const indentOf = (text: string) => text.length - text.trimStart().length

/** Each line's indentation for its guides: its own, or a blank line's, the lesser of the lines around it, as VS Code takes it. */
function guideIndents(lines: Line[]): number[] {
  const own = lines.map(({ text }) => (text.trim() ? indentOf(text) : null))
  return own.map((indent, at) => {
    if (indent !== null) return indent
    const before = own.slice(0, at).reverse().find((one) => one !== null) ?? 0
    const after = own.slice(at + 1).find((one) => one !== null) ?? 0
    return Math.min(before, after)
  })
}
const guides = new Map<Profile, number[]>()
const guidesOf = (profile: Profile) => guides.get(profile) ?? guides.set(profile, guideIndents(profile.lines)).get(profile)!

/** The lines under the cursor's line that sit deeper than it, whose guide at its indentation VS Code draws brighter. */
function activeGuide(profile: Profile, cursor: number): { from: number; to: number; column: number } {
  const lines = profile.lines
  const indents = guidesOf(profile)
  const at = lines.findIndex((line) => line.number === cursor)
  const column = indentOf(lines[at]!.text)
  let to = at
  while (to + 1 < lines.length && lines[to + 1]!.number === lines[to]!.number + 1 && indents[to + 1]! > column) to++
  return { from: lines[at]!.number + 1, to: lines[to]!.number, column }
}

function LineNumber({ c, number, current }: { c: Chrome; number: number; current: boolean }) {
  return <span style={{ position: "absolute", left: 0, width: NUMBERS, textAlign: "right", color: current ? c.activeLineNumber : c.lineNumber }}>{number}</span>
}

export function Editor({ palette, view, profile }: { palette: Palette; view: EditorView; profile: Profile }) {
  const [painted, setPainted] = useState<Token[][] | null>(null)
  useEffect(() => {
    let current = true
    setPainted(null)
    void tokensIn(profile, palette).then((found) => current && setPainted(found))
    return () => {
      current = false
    }
  }, [profile, palette])
  const c = CHROME[palette]
  const lines = profile.lines
  const indents = guidesOf(profile)
  const active = activeGuide(profile, view.cursor)

  // The region the first line is in, to its end, since the next region's lines aren't the next in the file, without the
  // lines a fold hides under its key's.
  const folded = view.folded ?? []
  const dimmed = [...folded, ...(view.dimmed ?? [])]
  const hidden = (number: number) => folded.some(({ line, last }) => number > line && number <= last)
  const start = Math.max(0, lines.findIndex((line) => line.number === view.first))
  const shown: number[] = []
  for (let at = start; at < lines.length && (at === start || lines[at]!.number === lines[at - 1]!.number + 1); at++) if (!hidden(lines[at]!.number)) shown.push(at)

  // The rows scroll up so the first one sticky scroll doesn't hold starts at its edge, lens and all, as VS Code scrolls
  // them under it.
  const held = view.sticky.length
  const above = shown.slice(0, held).reduce((sum, at) => sum + LINE + (view.lenses[lines[at]!.number] ? LENS_LINE : 0), 0)
  const scrolled = held > 0 ? above - (held * LINE + 1) : 0

  const text = (at: number, withBoxes: boolean) => {
    const line = lines[at]!
    const box = withBoxes ? view.boxes[line.number] : undefined
    return painted ? withBox(painted[at]!, box && { at: boxColumn(line.text), ...box }, palette) : line.text
  }

  return (
    <div style={{ position: "relative", height: "100%", overflow: "hidden", background: c.editor, color: c.editorText, font: `${SIZE}px/${LINE}px ${FONT}` }}>
      {/* The ruler at column 100, which the manifest's configurationDefaults give the profile language. */}
      <div aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, left: TEXT, marginLeft: "100ch", borderLeft: `1px solid ${c.ruler}` }} />
      <div style={{ marginTop: -scrolled }}>
        {shown.map((at) => {
          const { number } = lines[at]!
          const lenses = view.lenses[number]
          const current = number === view.cursor
          const levels = Math.ceil(indents[at]! / TAB)
          const fold = folded.some(({ line }) => line === number)
          const dim = dimmed.some(({ line, last }) => number >= line && number <= last)
          return (
            <Fragment key={number}>
              {lenses && (
                <div style={{ display: "flex", alignItems: "center", height: LENS_LINE, paddingLeft: TEXT, color: c.lens }}>
                  <span style={{ width: `${indentOf(lines[at]!.text)}ch`, flexShrink: 0 }} />
                  <span style={{ display: "flex", alignItems: "center", font: `${LENS_SIZE}px ${UI_FONT}`, whiteSpace: "pre" }}>
                    {lenses.map((lens, index) => (
                      <Fragment key={index}>
                        {index > 0 && " | "}
                        <Codicon name={LENS_ICONS[lens.icon]} size={12} />
                        {` ${lens.title}`}
                      </Fragment>
                    ))}
                  </span>
                </div>
              )}
              <div style={{ position: "relative", height: LINE }}>
                {current && <div style={{ position: "absolute", top: 0, bottom: 0, left: TEXT, right: 0, background: c.lineHighlight }} />}
                {fold && <div style={{ position: "absolute", top: 0, bottom: 0, left: TEXT, right: 0, background: c.fold }} />}
                {Array.from({ length: levels }, (_, level) => {
                  const lit = level * TAB === active.column && number >= active.from && number <= active.to
                  return <span key={level} style={{ position: "absolute", top: 0, bottom: 0, left: TEXT, marginLeft: `${level * TAB}ch`, borderLeft: `1px solid ${lit ? c.activeGuide : c.guide}` }} />
                })}
                <LineNumber c={c} number={number} current={current} />
                {fold && (
                  <span style={{ position: "absolute", top: 0, bottom: 0, left: NUMBERS + 2, width: TEXT - NUMBERS - 4, display: "flex", alignItems: "center", justifyContent: "center", color: c.dim }}>
                    <Codicon name="chevron-right" size={SIZE * 1.4} />
                  </span>
                )}
                <span style={{ position: "absolute", left: TEXT, whiteSpace: "pre" }}>
                  <span style={{ opacity: dim ? DIM : undefined }}>{text(at, true)}</span>
                  {fold && <span style={{ color: FOLD_PLACEHOLDER, margin: "0.1em 0.2em 0" }}>{"⋯"}</span>}
                </span>
              </div>
            </Fragment>
          )
        })}
      </div>
      {/* Sticky scroll: the scopes the top line sits in, held at the top with an edge under them. */}
      {view.sticky.length > 0 && (
        <div style={{ position: "absolute", top: 0, left: 0, right: RULER, background: c.editor, borderBottom: `1px solid ${c.border}` }}>
          {view.sticky.map((number) => {
            const at = lines.findIndex((line) => line.number === number)
            return (
              <div key={number} style={{ position: "relative", height: LINE }}>
                <LineNumber c={c} number={number} current={false} />
                <span style={{ position: "absolute", left: TEXT, whiteSpace: "pre" }}>{text(at, false)}</span>
              </div>
            )
          })}
        </div>
      )}
      {/* The overview ruler, edged on its left. */}
      <div aria-hidden="true" style={{ position: "absolute", top: 0, bottom: 0, right: 0, width: RULER, borderLeft: `1px solid ${c.border}`, background: c.editor }} />
    </div>
  )
}

/** A line's tokens, with the box, where it has one, between the token that ends at its column and the next. */
function withBox(line: Token[], box: { at: number; text: string; kind: BoxKind } | undefined, palette: Palette): ReactNode[] {
  const drawn: ReactNode[] = []
  const draw = (token: Token, text: string) => drawn.push(<span key={drawn.length} style={{ color: token.color, fontWeight: token.bold ? "bold" : undefined, fontStyle: token.italic ? "italic" : undefined }}>{text}</span>)
  const css = box && boxCss(boxStyle(box.kind, palette))
  const drawBox = () => drawn.push(<span key={drawn.length} ref={(element) => void (element && (element.style.cssText = css!))}>{box!.text}</span>)
  let column = 0
  let boxed = !box
  for (const token of line) {
    const end = column + token.text.length
    if (!boxed && box!.at <= end) {
      draw(token, token.text.slice(0, box!.at - column))
      drawBox()
      draw(token, token.text.slice(box!.at - column))
      boxed = true
    } else draw(token, token.text)
    column = end
  }
  if (!boxed) drawBox()
  return drawn
}

/**
 * An empty untitled file, as VS Code opens one with nothing installed to edit a profile: line 1 and the hint VS Code
 * writes in an empty file, whose start a screenshot of the user's VS Code shows (user, 2026-12-06).
 */
export function Untitled({ palette }: { palette: Palette }) {
  const c = CHROME[palette]
  return (
    <div style={{ position: "relative", height: "100%", overflow: "hidden", background: c.editor, color: c.editorText, font: `${SIZE}px/${LINE}px ${FONT}` }}>
      <div style={{ position: "relative", height: LINE }}>
        <div style={{ position: "absolute", top: 0, bottom: 0, left: TEXT, right: 0, background: c.lineHighlight }} />
        <LineNumber c={c} number={1} current />
        <span style={{ position: "absolute", left: TEXT, whiteSpace: "pre", fontStyle: "italic", color: c.field }}>
          Generate code (Ctrl+I), or select a language (Ctrl+K M). Start typing to dismiss or don't show this again.
        </span>
      </div>
    </div>
  )
}
/**
 * A new, empty profile with a word typed and VS Code's suggestion list open under it, as the language server offers the
 * new profile snippet in an empty file in `profiles/aircraft/`: the matched letters in the list's highlight color, and
 * the picked suggestion's detail on its right.
 */
export function Suggesting({ palette, typed, label, detail }: { palette: Palette; typed: string; label: string; detail: string }) {
  const c = CHROME[palette]
  return (
    <div style={{ position: "relative", height: "100%", overflow: "hidden", background: c.editor, color: c.editorText, font: `${SIZE}px/${LINE}px ${FONT}` }}>
      <div style={{ position: "relative", height: LINE }}>
        <div style={{ position: "absolute", top: 0, bottom: 0, left: TEXT, right: 0, background: c.lineHighlight }} />
        <LineNumber c={c} number={1} current />
        <span style={{ position: "absolute", left: TEXT, whiteSpace: "pre" }}>
          {typed}
          <span style={{ borderLeft: `2px solid ${c.editorText}` }} />
        </span>
      </div>
      <div role="listbox" aria-label="Suggestions" style={{ position: "absolute", top: LINE + 2, left: TEXT - 4, width: 460, boxSizing: "border-box", padding: 2, border: `1px solid ${c.border}`, borderRadius: 4, background: c.window, boxShadow: "0 4px 12px rgba(0, 0, 0, 0.35)", font: `13px ${UI_FONT}` }}>
        <div style={{ display: "flex", alignItems: "center", height: 22, padding: "0 6px", borderRadius: 3, background: c.lineHighlight, outline: `1px solid ${c.badge}`, outlineOffset: -1 }}>
          <Codicon name="symbol-snippet" style={{ color: c.text, marginRight: 6 }} />
          <span style={{ whiteSpace: "pre" }}>
            <span style={{ color: c.field, fontWeight: 600 }}>{typed}</span>
            {label.slice(typed.length)}
          </span>
          <span style={{ flex: 1 }} />
          <span style={{ marginLeft: 16, color: c.dim, fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{detail}</span>
        </div>
      </div>
    </div>
  )
}