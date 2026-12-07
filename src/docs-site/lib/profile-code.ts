// A page shows profile text in its colors in VS Code, in a code block fenced as ```profile. Shiki highlights the site's
// code, and here it runs the profile extension's own grammar, with each of the site's two themes taking one of the
// extension's palettes: the dark one over GitHub Dark, the light one over GitHub Light. Dual Input colors every token
// in a profile itself, whatever the theme (record/areas/profiles/03-the-extension.md, "Highlighting"), so the palette's
// rules alone give each token its color, and they color no other language's code, since each names a scope of the
// profile grammar's.
//
// A piece of profile text in a sentence, such as `variants:`, takes its colors too, from a role the page names after
// it: `variants:{:.field}`. The grammar can't color the piece alone, since a key's color comes from the line's indent
// and the block above it, which a sentence leaves out.
import type { LanguageRegistration, ThemeRegistrationRaw } from "shiki"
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
  // An entry's ID, such as `lights_beacon`.
  entry: "entity.name.tag.entry.dualinput-profile",
  // A key inside a block or an entry, such as `variants` or `read`.
  field: "entity.name.tag.field.dualinput-profile",
  // A name's kind, such as `A` or `K`.
  kind: "entity.name.function.kind.dualinput-profile",
  // A name inside a kind's quotes, such as `LIGHT BEACON:1`.
  name: "string.other.name.dualinput-profile",
  // A variant's ID, such as `base`.
  variant: "constant.other.variant.dualinput-profile",
  // One of the words a field takes, such as `partial` for `status` or `pilot_flying` for `owner`.
  word: "keyword.other.word.dualinput-profile",
}
type Role = keyof typeof ROLES

/** The colon after a key, which the grammar colors apart from the key, as a key's piece in a sentence ends with one. */
const COLON = "punctuation.separator.key-value.mapping.dualinput-profile"
const KEYS = new Set<Role>(["top", "entry", "field"])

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
const STYLES = Object.fromEntries([...Object.values(ROLES), COLON].map((scope) => [scope, styleOf(scope)]))

type Node = { type: string; value?: string; children?: Node[]; data?: Record<string, unknown> }

const ROLE = /\{:\.([\w-]+)\}$/

/**
 * The page's Markdown with each piece of inline code's role dropped, for what shows the page as written: its Markdown
 * copy (lib/markdown.ts) and its search results (app/api/search/route.ts).
 */
export const withoutRoles = (markdown: string) => markdown.replace(/`([^`\n]*?)\{:\.[\w-]+\}`/g, "`$1`")

/**
 * Colors each piece of inline code a page gives a role, as `variants:{:.field}`, and drops the role from its text, on
 * the Markdown tree, ahead of the plugins that read a heading's words for its ID. A role the list doesn't have stops
 * the build.
 */
export function remarkProfileRoles() {
  return (tree: Node, file: { path?: string }) => {
    const visit = (node: Node) => {
      if (node.type === "inlineCode" && node.value) withRole(node, node.value, file.path)
      node.children?.forEach(visit)
    }
    visit(tree)
  }
}

function withRole(node: Node, value: string, page: string | undefined) {
  const found = ROLE.exec(value)
  if (!found) return
  const role = found[1]!
  if (!(role in ROLES)) throw new Error(`${page}: \`${value}\` gives the role "${role}", which isn't one of ${Object.keys(ROLES).join(", ")}`)
  const text = value.slice(0, found.index)
  const scope = ROLES[role as Role]
  const span = (on: string, value: string) => ({ type: "element", tagName: "span", properties: { style: STYLES[on] }, children: [{ type: "text", value }] })
  const colon = KEYS.has(role as Role) && text.endsWith(":")
  node.value = text
  // Fumadocs colors a span in inline code marked `shiki` from the variables its style gives.
  node.data = { ...node.data, hProperties: { className: ["shiki"] }, hChildren: colon ? [span(scope, text.slice(0, -1)), span(COLON, ":")] : [span(scope, text)] }
}
