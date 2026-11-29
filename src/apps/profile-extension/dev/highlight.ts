// The editor's colors, worked out as VS Code works them out: vscode-textmate and vscode-oniguruma, the libraries VS Code
// highlights with, run the profile grammar over the lines, under the token colors the manifest's configurationDefaults
// give each palette. Dual Input colors every token in a profile itself, whatever the theme (record/areas/profiles/03-the-extension.md,
// "Highlighting"), so those rules alone give each token the color VS Code paints it.
//
// VS Code's own JavaScript grammar ships with VS Code rather than in npm, so inside a script a stand-in for `source.js`
// gives the scopes the real one gives the forms the 58P's scripts use, as src/grammar.test.ts's stand-in does. A form it
// doesn't know falls back to the palette's rule for the script's own scope.

// Both packages mark their CommonJS as compiled from ES modules, so esbuild gives a default import their `default`, which
// they lack, and the names come in whole.
import * as oniguruma from "vscode-oniguruma"
import wasm from "vscode-oniguruma/release/onig.wasm"
import * as textmate from "vscode-textmate"
import type { IRawTheme, Registry } from "vscode-textmate"

import manifest from "../package.json"
import grammar from "../syntaxes/dualinput-profile.tmLanguage.json"
import { type Palette, palettes } from "../src/palette.ts"

/** A run of a line's text in one look. */
export type Token = { text: string; color: string; bold: boolean; italic: boolean }

/** The color VS Code paints text no rule colors, each Modern theme's `editor.foreground`. */
const FOREGROUND: Record<Palette, string> = { dark: "#cccccc", light: "#3b3b3b" }

const JAVASCRIPT = {
  scopeName: "source.js",
  patterns: [
    // A line comment as VS Code's JavaScript grammar scopes it, `//` and then its text, which a test note's rule reaches into.
    { begin: "(^[ \\t]+)?((//))", beginCaptures: { 2: { name: "comment.line.double-slash.js" }, 3: { name: "punctuation.definition.comment.js" } }, end: "(?=$)", contentName: "comment.line.double-slash.js" },
    { begin: "'", end: "'", name: "string.quoted.single.js" },
    { begin: '"', end: '"', name: "string.quoted.double.js" },
    { begin: "\\{", end: "\\}", beginCaptures: { 0: { name: "punctuation.definition.block.js" } }, endCaptures: { 0: { name: "punctuation.definition.block.js" } }, patterns: [{ include: "$self" }] },
    { begin: "\\(", end: "\\)", beginCaptures: { 0: { name: "meta.brace.round.js" } }, endCaptures: { 0: { name: "meta.brace.round.js" } }, patterns: [{ include: "$self" }] },
    { match: "=>", name: "storage.type.function.arrow.js" },
    { match: "\\b(?:const|let|var)\\b", name: "storage.type.js" },
    { match: "\\b(?:if|else)\\b", name: "keyword.control.conditional.js" },
    { match: "\\breturn\\b", name: "keyword.control.flow.js" },
    { match: "\\bMath\\b", name: "support.constant.math.js" },
    { match: "\\b\\d+(?:\\.\\d+)?\\b", name: "constant.numeric.decimal.js" },
    { match: "===?|!==?|<=|>=|<|>", name: "keyword.operator.comparison.js" },
    { match: "\\|\\||&&|!", name: "keyword.operator.logical.js" },
    { match: "[?:]", name: "keyword.operator.ternary.js" },
    { match: "=", name: "keyword.operator.assignment.js" },
    { match: "[-+*/%]", name: "keyword.operator.arithmetic.js" },
    { match: "(\\.)([A-Za-z_$][\\w$]*)(?=\\s*\\()", captures: { 1: { name: "punctuation.accessor.js" }, 2: { name: "entity.name.function.js" } } },
    { match: "(\\.)([A-Za-z_$][\\w$]*)", captures: { 1: { name: "punctuation.accessor.js" }, 2: { name: "variable.other.property.js" } } },
    { match: "[A-Za-z_$][\\w$]*(?=\\s*\\()", name: "entity.name.function.js" },
    { match: "[A-Za-z_$][\\w$]*", name: "variable.other.readwrite.js" },
  ],
}

let loading: Promise<Registry> | undefined

async function registry(): Promise<Registry> {
  await oniguruma.loadWASM(wasm)
  return new textmate.Registry({
    onigLib: Promise.resolve({ createOnigScanner: (sources) => new oniguruma.OnigScanner(sources), createOnigString: (text) => new oniguruma.OnigString(text) }),
    loadGrammar: async (scope) => {
      if (scope === "source.dualinput-profile") return textmate.parseRawGrammar(JSON.stringify(grammar), "dualinput-profile.tmLanguage.json")
      if (scope === "source.js") return textmate.parseRawGrammar(JSON.stringify(JAVASCRIPT), "javascript.json")
      return null
    },
  })
}

/**
 * Each line's tokens in `palette`. VS Code packs a token's look into its metadata, with the font style at bits 11 to 14
 * and the color's index at bits 15 to 23, by vscode-textmate's `EncodedTokenAttributes`, which it doesn't export.
 */
export async function highlight(lines: string[], palette: Palette): Promise<Token[][]> {
  const found = await (loading ??= registry())
  found.setTheme({ settings: [{ settings: { foreground: FOREGROUND[palette] } }, ...(palettes(manifest)[palette] as IRawTheme["settings"])] })
  const profile = await found.loadGrammar("source.dualinput-profile")
  if (!profile) throw new Error("the profile grammar didn't load")
  const colors = found.getColorMap()
  let stack = textmate.INITIAL
  return lines.map((line) => {
    const result = profile.tokenizeLine2(line, stack)
    stack = result.ruleStack
    const tokens: Token[] = []
    for (let at = 0; at < result.tokens.length; at += 2) {
      const start = result.tokens[at]!
      const end = at + 2 < result.tokens.length ? result.tokens[at + 2]! : line.length
      const metadata = result.tokens[at + 1]!
      const style = (metadata >>> 11) & 0xf
      if (end > start) tokens.push({ text: line.slice(start, end), color: colors[(metadata >>> 15) & 0x1ff]!, italic: (style & 1) !== 0, bold: (style & 2) !== 0 })
    }
    return tokens
  })
}
