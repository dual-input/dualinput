// A page shows profile text in its colors in VS Code, in a code block fenced as ```profile. Shiki highlights the site's
// code, and here it runs the profile extension's own grammar, with each of the site's two themes taking one of the
// extension's palettes: the dark one over GitHub Dark, the light one over GitHub Light. Dual Input colors every token
// in a profile itself, whatever the theme (record/areas/profiles/03-the-extension.md, "Highlighting"), so the palette's
// rules alone give each token its color, and they color no other language's code, since each names a scope of the
// profile grammar's.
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
