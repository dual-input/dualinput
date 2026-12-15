// A page shows profile text in its colors in VS Code, in a code block fenced as ```profile. Shiki highlights the site's
// code, and here it runs the profile extension's own grammar, with each of the site's two themes taking one of the
// extension's palettes: the dark one over GitHub Dark, the light one over GitHub Light. Dual Input colors every token
// in a profile itself, whatever the theme (record/areas/profiles/03-the-extension.md, "Highlighting"), so the palette's
// rules alone give each token its color, and they color no other language's code, since each names a scope of the
// profile grammar's.
//
// A piece of profile text in a sentence, such as `variants:`, takes its colors too, from a role the page names after
// it: `variants:{:.field}`. The grammar can't color the piece alone, since a key's color comes from the line's indent
// and the block above it, which a sentence leaves out. A whole line of an entry, as `variants: [skis, floats]{:.line}`,
// is the exception: the grammar colors it once it's given an entry's indent.
import { createHighlighter, type HighlighterGeneric, type LanguageRegistration, type ThemeRegistrationRaw } from "shiki"
import { bundledThemes } from "shiki/themes"

import manifest from "../../apps/profile-extension/package.json"
import { type Palette, palettes } from "../../apps/profile-extension/src/palette.ts"
import grammar from "../../apps/profile-extension/syntaxes/dualinput-profile.tmLanguage.json"

/**
 * The grammar as Shiki takes a language. Its scripts embed `source.js`, JavaScript's grammar, which Shiki has, so it's
 * loaded first.
 */
const profile = { ...grammar, name: "dualinput-profile", displayName: grammar.name, aliases: ["profile"], embeddedLangs: ["javascript"] } as unknown as LanguageRegistration

/** A theme of the site's with the extension's palette for profile text after its own rules. */
async function withPalette(theme: "github-dark" | "github-light", palette: Palette): Promise<ThemeRegistrationRaw> {
  const base = (await bundledThemes[theme]()).default as ThemeRegistrationRaw
  const rules = palettes(manifest)[palette] as ThemeRegistrationRaw["settings"]
  return { ...base, name: `${theme}-dualinput`, tokenColors: [...(base.tokenColors ?? base.settings ?? []), ...rules] }
}

/**
 * The code plugin's options: the profile language, the two themes, and Oniguruma, the regular expressions VS Code runs
 * grammars with, since Shiki's JavaScript engine only translates them.
 */
export async function profileCode() {
  const [light, dark] = await Promise.all([withPalette("github-light", "light"), withPalette("github-dark", "dark")])
  return { engine: "oniguruma" as const, langs: ["javascript" as const, profile], themes: { light, dark } }
}

/** The roles a page can give a piece of profile text, each the grammar's scope for that piece in a profile. */
const ROLES = {
  // A key at a line's start, such as `state` or `maker`.
  top: "entity.name.tag.block.dualinput-profile",
  // An entry's key, such as `lights_beacon`.
  entry: "entity.name.tag.entry.dualinput-profile",
  // A key inside a block or an entry, such as `variants` or `read`.
  field: "entity.name.tag.field.dualinput-profile",
  // A name's kind, such as `A` or `K`.
  kind: "entity.name.function.kind.dualinput-profile",
  // A name inside a kind's quotes, such as `LIGHT BEACON:1`.
  name: "string.other.name.dualinput-profile",
  // A name call's argument after its name, such as the unit `'Percent'`.
  argument: "variable.parameter.argument.dualinput-profile",
  // A variant's ID, such as `base`.
  variant: "constant.other.variant.dualinput-profile",
  // One of the words a field takes, such as `partial` for `status` or `pilot_flying` for `owner`.
  word: "keyword.other.word.dualinput-profile",
  // A value, such as the beacon's 1.
  number: "constant.numeric.dualinput-profile",
  // A value said in a sentence, such as "reads as 0", in a value's color as plain text, since inline code's box around
  // each number made a sentence with several of them busy (user, 2026-12-15).
  plain: "constant.numeric.dualinput-profile",
  // The word that starts a test note, `@test`.
  test: "keyword.other.test.dualinput-profile",
  // What Dual Input gives a write function, `value`, or `state` with an entry's key after its dot, as `state.clock_top_mode`.
  given: "variable.language.given.dualinput-profile",
}
type Role = keyof typeof ROLES

/** The colon after a key, which the grammar colors apart from the key, as a key's piece in a sentence ends with one. */
const COLON = "punctuation.separator.key-value.mapping.dualinput-profile"
const KEYS = new Set<Role>(["top", "entry", "field"])
/** A call's parentheses and the dot before a chained call, which a kind's piece written as `A()` or `.fallback()` has. */
const PARENS = "punctuation.name-call.dualinput-profile"
const DOT = "punctuation.accessor.dualinput-profile"
/** The entry's key after `state.`, which a code block colors apart from `state`. */
const STATE_ENTRY = "variable.other.property.entry.dualinput-profile"

/**
 * A scope's look in both palettes, as the variables Shiki gives a token and Fumadocs' styles read. A palette without a
 * rule for one of the roles' scopes stops the build here, so a renamed scope can't leave pieces uncolored.
 */
function styleOf(scope: string): string {
  return (["light", "dark"] as const)
    .flatMap((palette) => {
      const rule = palettes(manifest)[palette].find((one) => (Array.isArray(one.scope) ? one.scope : [one.scope]).includes(scope))
      const settings = rule?.settings as { foreground?: string; fontStyle?: string } | undefined
      if (!settings?.foreground) throw new Error(`the profile extension's ${palette} palette has no color for ${scope}`)
      return [`--shiki-${palette}:${settings.foreground}`, ...(settings.fontStyle?.includes("bold") ? [`--shiki-${palette}-font-weight:bold`] : [])]
    })
    .join(";")
}
const STYLES = Object.fromEntries([...Object.values(ROLES), COLON, PARENS, DOT, STATE_ENTRY].map((scope) => [scope, styleOf(scope)]))
type Node = { type: string; value?: string; children?: Node[]; data?: Record<string, unknown> }

const ROLE = /\{:\.([\w-]+)\}$/

/**
 * The page's Markdown with each piece of inline code's role dropped, for what shows the page as written: its Markdown
 * copy (lib/markdown.ts) and its search results (app/api/search/route.ts). A `plain` value loses its backticks too.
 */
export const withoutRoles = (markdown: string) => markdown.replace(/`([^`\n]*?)\{:\.plain\}`/g, "$1").replace(/`([^`\n]*?)\{:\.[\w-]+\}`/g, "`$1`")

/**
 * Colors each piece of inline code a page gives a role, as `variants:{:.field}`, and drops the role from its text, on
 * the Markdown tree, ahead of the plugins that read a heading's words for its ID. A role the list doesn't have stops
 * the build. A heading's piece keeps its colors but loses inline code's box and font, so a page of such headings, as
 * Functions is, reads as a page of headings (user, 2026-12-15).
 */
export function remarkProfileRoles() {
  return async (tree: Node, file: { path?: string }) => {
    const lines: Node[] = []
    const inHeadings: Node[] = []
    const visit = (node: Node, inHeading = false) => {
      if (node.type === "inlineCode" && node.value) {
        if (inHeading && ROLE.test(node.value)) inHeadings.push(node)
        if (LINES[ROLE.exec(node.value)?.[1] ?? ""] !== undefined) lines.push(node)
        else withRole(node, node.value, file.path)
      }
      node.children?.forEach((child) => visit(child, inHeading || node.type === "heading"))
    }
    visit(tree)
    if (lines.length > 0) {
      const highlighter = await lineHighlighter()
      for (const node of lines) asLine(node, highlighter)
    }
    for (const node of inHeadings) node.data = { ...node.data, hName: "span", hProperties: { className: ["plain-value"] } }
  }
}

/**
 * What comes before a piece the grammar colors, by the piece's role: a `line` of an entry needs an entry's indent before
 * the grammar colors its key as a field's and its value by the key, and a piece of a `script`, as `.repeat(presses)`,
 * needs the write function it stands in. A chained call takes its color only after the call it follows, so a piece that
 * starts with a dot gets `chained` before it too: `instrument()` before a line's `.fallback('')`, and `write()` before a
 * script's `.repeat(presses)`.
 */
const LINES: Record<string, { before: string; chained: string }> = {
  line: { before: "    ", chained: "read: instrument('', '')" },
  script: { before: "state:\n  entry:\n    write: |\n      ", chained: "write(H(''))" },
}

/** A highlighter typed for any language's name, since the profile's isn't one of Shiki's bundled ones. */
type Highlighter = HighlighterGeneric<string, string>

let highlighter: Promise<Highlighter> | undefined
/** One highlighter, with the code blocks' language and themes, for every page's lines, made for the first. */
function lineHighlighter(): Promise<Highlighter> {
  return (highlighter ??= profileCode().then(({ langs, themes }) => createHighlighter({ langs, themes: [themes.light, themes.dark] }) as Promise<Highlighter>))
}

/** Colors a piece given one of `LINES`' roles token by token, as a code block colors it. */
function asLine(node: Node, highlighter: Highlighter) {
  const { before: start, chained } = LINES[ROLE.exec(node.value!)![1]!]!
  const text = node.value!.replace(ROLE, "")
  const before = text.startsWith(".") ? start + chained : start
  const tokens = highlighter.codeToTokens(before + text, { lang: "dualinput-profile", themes: { light: "github-light-dualinput", dark: "github-dark-dualinput" }, defaultColor: false }).tokens.at(-1) ?? []
  let skip = before.split("\n").at(-1)!.length
  const children = tokens.flatMap((token) => {
    const value = token.content.slice(skip)
    skip = Math.max(0, skip - token.content.length)
    if (!value) return []
    const style = Object.entries(token.htmlStyle ?? {})
      .map(([name, color]) => `${name}:${color}`)
      .join(";")
    return [{ type: "element", tagName: "span", properties: { style }, children: [{ type: "text", value }] }]
  })
  node.value = text
  node.data = { ...node.data, hProperties: { className: ["shiki"] }, hChildren: children }
}

function withRole(node: Node, value: string, page: string | undefined) {
  const found = ROLE.exec(value)
  if (!found) return
  const role = found[1]!
  if (!(role in ROLES)) throw new Error(`${page}: \`${value}\` gives the role "${role}", which isn't one of ${Object.keys(ROLES).join(", ")}`)
  const text = value.slice(0, found.index)
  const scope = ROLES[role as Role]
  if (role === "plain") {
    node.value = text
    node.data = { ...node.data, hName: "span", hProperties: { className: ["plain-value"], style: STYLES[scope] }, hChildren: [{ type: "text", value: text }] }
    return
  }
  const span = (on: string, value: string) => ({ type: "element", tagName: "span", properties: { style: STYLES[on] }, children: [{ type: "text", value }] })
  const colon = KEYS.has(role as Role) && text.endsWith(":")
  // A kind written as a call, `A()` or a chained `.fallback()`, colors only its name, as a code block does.
  const call = role === "kind" && /^\.?\w+\(\)$/.test(text)
  const dot = call && text.startsWith(".")
  const entry = role === "given" ? /^state\.(\w+)$/.exec(text)?.[1] : undefined
  const pieces = colon
    ? [span(scope, text.slice(0, -1)), span(COLON, ":")]
    : call
      ? [...(dot ? [span(DOT, ".")] : []), span(scope, text.slice(dot ? 1 : 0, -2)), span(PARENS, "()")]
      : entry
        ? [span(scope, "state"), span(DOT, "."), span(STATE_ENTRY, entry)]
        : [span(scope, text)]
  node.value = text
  // Fumadocs colors a span in inline code marked `shiki` from the variables its style gives.
  node.data = { ...node.data, hProperties: { className: ["shiki"] }, hChildren: pieces }
}
