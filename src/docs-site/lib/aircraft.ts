// The aircraft the Supported aircraft page lists, each with the fields its profile gives it
// (src/engines/profile-engine/src/format.rs), grouped by maker as the page and its Markdown copy show them.
// TODO: until prepare.ts generates this list from profiles/, every entry but the Baron 58P is a made-up example that
// shows the list's design, so the site can't go live with them.

export type SupportedAircraft = {
  /** Who makes the aircraft, such as "Black Square". */
  maker: string
  /** The aircraft's model, such as "Baron 58P". */
  name: string
  maturity: "stable" | "experimental"
  /** Who wrote the profile, where the profile says. */
  authors?: string
}

export const supportedAircraft: SupportedAircraft[] = [
  // The one real entry, from profiles/aircraft/bksq-baronpro.yaml.
  { maker: "Black Square", name: "Baron 58P", maturity: "experimental", authors: "Dual Input" },
  { maker: "Asobo", name: "Cessna 172 Skyhawk", maturity: "stable", authors: "Dual Input" },
  { maker: "Fenix Simulations", name: "A320", maturity: "stable", authors: "Dual Input" },
  { maker: "iniBuilds", name: "A350-900", maturity: "stable", authors: "Dual Input" },
  { maker: "PMDG", name: "737-800", maturity: "experimental", authors: "Dual Input" },
  { maker: "Synaptic Simulations", name: "A220-300", maturity: "experimental", authors: "Dual Input" },
  { maker: "A2A", name: "PA-24 Comanche 250", maturity: "stable", authors: "Dual Input" },
]

/** The maturity as the EFB app's badge spells it. */
export function maturityLabel(maturity: SupportedAircraft["maturity"]): string {
  return maturity === "stable" ? "Stable" : "Experimental"
}

/** The aircraft by maker, makers and models each in alphabetical order, ignoring case, so "iniBuilds" sorts under I. */
export function byMaker(aircraft: SupportedAircraft[]): [string, SupportedAircraft[]][] {
  const order = (a: string, b: string) => a.localeCompare(b, "en", { sensitivity: "base" })
  const groups = new Map<string, SupportedAircraft[]>()
  for (const entry of aircraft) groups.set(entry.maker, [...(groups.get(entry.maker) ?? []), entry])
  return [...groups]
    .sort(([a], [b]) => order(a, b))
    .map(([maker, list]) => [maker, list.sort((a, b) => order(a.name, b.name))])
}
