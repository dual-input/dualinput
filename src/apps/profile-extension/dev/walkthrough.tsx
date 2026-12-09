// VS Code's walkthrough page, as VS Code opens the extension's walkthrough once the extension is installed, so the docs can
// picture the step an author starts from. It draws the manifest's own walkthrough, its title, its description, and each
// step with its words and its command's button, so the picture follows the manifest. It copies VS Code 1.148's page in an
// editor wider than 950px, where the step's picture shows beside the steps: the layout of `.gettingStartedDetailsContent`
// and its parts, and their colors, read in VS Code 1.148.0, out/vs/workbench/workbench.desktop.main.css and .js, and
// theme-defaults/themes/2026-dark.json and 2026-light.json with the colors' defaults where a theme gives none.

import type { CSSProperties } from "react"

import manifest from "../package.json"
import type { Palette } from "../src/palette.ts"
import { Codicon } from "./codicon.tsx"
import { CHROME, Glyph, UI_FONT } from "./window.tsx"

/**
 * The page's colors: `foreground`, `descriptionForeground`, `textLink.foreground`, `welcomePage.tileBackground` behind
 * the open step, `welcomePage.tileBorder` around it, `walkthrough.stepTitle.foreground` for its title, and the button's.
 * The page itself takes the editor's color, since the themes leave `welcomePage.background` unset.
 */
const COLORS: Record<Palette, Record<"page" | "text" | "description" | "link" | "tile" | "tileBorder" | "stepTitle" | "button" | "buttonText", string>> = {
  dark: { page: "#121314", text: "#bfbfbf", description: "#8c8c8c", link: "#48a0c7", tile: "#2b2b2b", tileBorder: "#ffffff1a", stepTitle: "#ffffff", button: "#297aa0", buttonText: "#ffffff" },
  light: { page: "#ffffff", text: "#202020", description: "#606060", link: "#0069cc", tile: "#f3f3f3", tileBorder: "#0000001a", stepTitle: "#000000", button: "#0069cc", buttonText: "#ffffff" },
}

/**
 * A step's picture, the extension's 128px icon, the glyph on black as the Extensions view draws it, which VS Code gives
 * a 1.5x density, so it shows at two thirds of its size, in the middle of the column beside the steps.
 */
const ICON = 128 / 1.5

/** A line of a step's description, as VS Code renders it: a line that's only a link is a button, and the rest are paragraphs. */
type Line = { kind: "text"; text: string } | { kind: "button"; label: string }

function lines(description: string): Line[] {
  return description.split("\n").map((line) => {
    const link = /^\[([^\]]+)\]\([^)]+\)$/.exec(line.trim())
    return link ? { kind: "button", label: link[1]! } : { kind: "text", text: line }
  })
}

export function Walkthrough({ palette }: { palette: Palette }) {
  const c = COLORS[palette]
  const walkthrough = manifest.contributes.walkthroughs[0]!
  const step = walkthrough.steps[0]!
  // The page's grid: a gap above the title of a quarter of its height less 100px, the title and the steps in the second
  // column, the picture in the fourth from the title's row to the steps', and the footer across the bottom.
  const grid: CSSProperties = {
    height: "100%",
    maxWidth: "80%",
    margin: "0 auto",
    padding: "0 32px",
    boxSizing: "border-box",
    display: "grid",
    gridTemplateColumns: "1fr 5fr 1fr 8fr",
    gridTemplateRows: "calc(25% - 100px) auto auto 1fr auto",
    gridTemplateAreas: `". back . media ." ". title . media ." ". steps . media ." ". . . media ." ". footer footer footer ."`,
  }
  return (
    <section aria-label="Walkthrough" style={{ position: "relative", height: "100%", overflow: "hidden", background: c.page, color: c.text, font: `13px/16px ${UI_FONT}` }}>
      <div style={grid}>
        <div style={{ gridArea: "title", alignSelf: "flex-end", display: "flex", width: "calc(100% - 16px)", boxSizing: "border-box", margin: "8px 8px 24px 0", padding: "4px 6px", lineHeight: "normal" }}>
          <div>
            <h2 style={{ margin: "0 0 8px", font: `400 26px ${UI_FONT}` }}>{walkthrough.title}</h2>
            <div style={{ color: c.description, fontSize: "1.4em", lineHeight: "1.4em" }}>{walkthrough.description}</div>
          </div>
        </div>
        <div style={{ gridArea: "steps", alignSelf: "center", height: "100%" }}>
          <div role="list">
            <div
              aria-label={step.title}
              style={{ display: "flex", width: "100%", boxSizing: "border-box", margin: "1px 0", padding: 16, borderRadius: 6, border: `1px solid ${c.tileBorder}`, background: c.tile, textAlign: "left" }}
            >
              <Codicon name="circle-large-outline" style={{ marginRight: 8, color: c.link }} />
              <div style={{ width: "100%" }}>
                <h3 style={{ margin: 0, font: `600 13px ${UI_FONT}`, color: c.stepTitle }}>{step.title}</h3>
                <div>
                  {lines(step.description).map((line, at) =>
                    line.kind === "text" ? (
                      <p key={at} style={{ margin: "13px 0", lineHeight: "1.3em" }}>
                        {line.text}
                      </p>
                    ) : (
                      <div key={at}>
                        <span
                          role="button"
                          style={{ display: "flex", width: "fit-content", boxSizing: "border-box", padding: "4px 8px", borderRadius: 4, border: `1px solid ${c.button}`, background: c.button, color: c.buttonText, font: `12px/16px ${UI_FONT}` }}
                        >
                          {line.label}
                        </span>
                      </div>
                    ),
                  )}
                </div>
              </div>
            </div>
          </div>
          <div style={{ display: "flex", padding: 16 }}>
            <span style={{ display: "flex", alignItems: "center", margin: 2, color: c.link }}>
              <Codicon name="check-all" style={{ paddingRight: 4 }} />
              Mark Done
            </span>
          </div>
        </div>
        <div role="img" aria-label={step.media.altText} style={{ gridArea: "2 / 4 / 4 / 5", display: "flex", justifyContent: "center", alignItems: "center" }}>
          <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: ICON, height: ICON, background: "#0a0a0a" }}>
            <Glyph color={CHROME.dark.glyph} size={ICON * (34 / 42)} />
          </span>
        </div>
      </div>
    </section>
  )
}
