// The profile extension's colors for each kind of profile text, as the variables Fumadocs' code styles read,
// `--shiki-light` and `--shiki-dark`, from the palettes in the extension's manifest. A code block, a piece of profile
// text in a sentence (lib/profile-code.ts), and a drawing (components/sync-diagram.tsx) all take them from here, so
// profile text has one color in all three.
import manifest from "../../apps/profile-extension/package.json"
import { palettes } from "../../apps/profile-extension/src/palette.ts"

/**
 * A scope's look in both palettes, as the variables Shiki gives a token and Fumadocs' styles read. A palette without a
 * rule for the scope stops the build here, so a renamed scope can't leave text uncolored.
 */
export function styleOf(scope: string): string {
  return Object.entries(variablesOf(scope))
    .map(([name, value]) => `${name}:${value}`)
    .join(";")
}

/** The same look as a React style, for an element that takes the variables itself, such as an SVG `tspan`. */
export function variablesOf(scope: string): Record<string, string> {
  return Object.fromEntries(
    (["light", "dark"] as const).flatMap((palette) => {
      const rule = palettes(manifest)[palette].find((one) => (Array.isArray(one.scope) ? one.scope : [one.scope]).includes(scope))
      const settings = rule?.settings as { foreground?: string; fontStyle?: string } | undefined
      if (!settings?.foreground) throw new Error(`the profile extension's ${palette} palette has no color for ${scope}`)
      return [[`--shiki-${palette}`, settings.foreground], ...(settings.fontStyle?.includes("bold") ? [[`--shiki-${palette}-font-weight`, "bold"]] : [])]
    }),
  )
}
