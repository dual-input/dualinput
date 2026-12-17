// Profile text in its colors in VS Code, for the pages outside it that show some: the docs
// (src/docs-site/lib/profile-code.ts), and the project memory's browser, a repository of its own, which reads this
// file from the checkout beside it (its browser/colors.ts). Shiki highlights their code, and here it runs the
// extension's own grammar, with GitHub's light and dark themes each taking one of the extension's palettes. Dual Input
// colors every token in a profile itself, whatever the theme (record/areas/profiles/03-the-extension.md,
// "Highlighting"), so the palette's rules alone give each token its color, and they color no other language's code,
// since each names a scope of the profile grammar's.
//
// It takes Shiki's own parts from its caller, whose Shiki it is, and imports only types of it. Node runs it with its
// types stripped, for the memory, so its JSON imports say what they are.
import type { HighlighterGeneric, LanguageRegistration, ThemedToken, ThemeRegistrationRaw } from "shiki"

import manifest from "../package.json" with { type: "json" }
import grammar from "../syntaxes/dualinput-profile.tmLanguage.json" with { type: "json" }
import { type Palette, palettes } from "./palette.ts"

/**
 * The grammar as Shiki takes a language. Its scripts embed `source.js`, JavaScript's grammar, which Shiki has, so load
 * `javascript` with it.
 */
export const language = { ...grammar, name: "dualinput-profile", displayName: grammar.name, aliases: ["profile"], embeddedLangs: ["javascript"] } as unknown as LanguageRegistration

const NAMES = { light: "github-light-dualinput", dark: "github-dark-dualinput" }

type Bundled = Record<"github-light" | "github-dark", () => Promise<{ default: object }>>

/** The two themes, from Shiki's `bundledThemes`, each with the extension's palette for profile text after its own rules. */
export async function themes(bundled: Bundled): Promise<Record<Palette, ThemeRegistrationRaw>> {
  const withPalette = async (palette: Palette): Promise<ThemeRegistrationRaw> => {
    const base = (await bundled[`github-${palette}`]()).default as ThemeRegistrationRaw
    const rules = palettes(manifest)[palette] as ThemeRegistrationRaw["settings"]
    return { ...base, name: NAMES[palette], tokenColors: [...(base.tokenColors ?? base.settings ?? []), ...rules] }
  }
  const [light, dark] = await Promise.all([withPalette("light"), withPalette("dark")])
  return { light, dark }
}

/**
 * What comes before a piece of profile text that stands alone, by where it would stand in a profile, since the grammar
 * knows a key by the line's indent and the block above it. A `line` of an entry needs an entry's indent before the
 * grammar colors its key as a field's and its value by the key, and a piece of a `script`, as `.repeat(presses)`, needs
 * the write function it stands in. A chained call takes its color only after the call it follows, so a piece that
 * starts with a dot gets `chained` before it too: `instrument()` before a line's `.fallback('')`, and `write()` before
 * a script's `.repeat(presses)`.
 */
const BEFORE = {
  top: { before: "", chained: "" },
  entry: { before: "state:\n  ", chained: "" },
  line: { before: "    ", chained: "read: instrument('', '')" },
  script: { before: "state:\n  entry:\n    write: |\n      ", chained: "write(H(''))" },
  note: { before: "notes: |\n  ", chained: "" },
}
export type Standing = keyof typeof BEFORE

/**
 * The tokens of a piece of profile text, a line or several, colored as it would be where it stands. The highlighter
 * has `language` and both `themes`.
 */
export function tokensOf(highlighter: HighlighterGeneric<string, string>, text: string, standing: Standing): ThemedToken[][] {
  const { before, chained } = BEFORE[standing]
  const indent = before.split("\n").at(-1) ?? ""
  const lead = text.startsWith(".") ? chained : ""
  const source = before + lead + text.replaceAll("\n", `\n${indent}`)
  const { tokens } = highlighter.codeToTokens(source, { lang: "dualinput-profile", themes: NAMES, defaultColor: false })
  return tokens.slice(before.split("\n").length - 1).map((line, i) => {
    let skip = indent.length + (i === 0 ? lead.length : 0)
    return line.flatMap((token) => {
      const content = token.content.slice(skip)
      skip = Math.max(0, skip - token.content.length)
      return content ? [{ ...token, content }] : []
    })
  })
}
