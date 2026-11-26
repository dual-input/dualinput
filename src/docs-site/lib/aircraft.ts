// The aircraft the Supported aircraft page lists, each with the fields its profile gives it
// (src/engines/profile-engine/src/format.rs), grouped by maker as the page and its Markdown copy show them.
// TODO: until prepare.ts generates this list from profiles/, every entry but the Baron 58P is a made-up example that
// shows the list's design, named in Lorem ipsum so that, if one reached the live site, no pilot would take it for a
// real aircraft, developer, or profile.

export type SupportedAircraft = {
  /** Who makes the aircraft, such as "Black Square". */
  maker: string
  /** The aircraft's model, such as "Baron 58P". */
  name: string
  /** How well a shared cockpit works in the aircraft, as its profile's authors judge it, best first. */
  status: "flawless" | "complete" | "partial" | "experimental"
  /** Who wrote the profile, where the profile says. */
  authors?: string
}

export const supportedAircraft: SupportedAircraft[] = [
  // The one real entry, from profiles/aircraft/bksq-baronpro.yaml, whose status is partial, since only seven of its
  // breakers sync.
  { maker: "Black Square", name: "Baron 58P", status: "partial", authors: "Dual Input" },
  { maker: "Lorem Aero", name: "Ipsum 200", status: "flawless", authors: "Dolor Sit" },
  { maker: "Lorem Aero", name: "Ipsum 300", status: "complete", authors: "Dolor Sit" },
  { maker: "Consectetur Simulations", name: "Adipiscing A1", status: "complete", authors: "Elit Sed" },
  { maker: "Tempor Works", name: "Incididunt Twin", status: "partial", authors: "Labore Magna" },
  { maker: "Aliqua Aviation", name: "Veniam Jet", status: "experimental", authors: "Nostrud Ullamco" },
]

/** The status as the EFB app's badge spells it. */
export function statusLabel(status: SupportedAircraft["status"]): string {
  return status.charAt(0).toUpperCase() + status.slice(1)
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
