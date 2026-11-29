// The aircraft the Supported aircraft page lists, read from each profile in profiles/aircraft/ as the site builds, with
// the fields the profile gives them (src/engines/profile-engine/src/format.rs), so the list can't drift from the
// profiles pilots download (record/areas/docs/decisions.md, "The pilots' section covers Dual Input from installing it to
// sending a bug report").
import fs from "node:fs"
import path from "node:path"

import { parse } from "yaml"
import { z } from "zod"

import { PROFILES } from "./paths.ts"

const profile = z.object({
  /** Who makes the aircraft, such as "Black Square". */
  maker: z.string().min(1),
  /** The aircraft's model, such as "Baron 58P Professional". */
  name: z.string().min(1),
  /** How well a shared cockpit works in the aircraft, as its profile's authors judge it, best first. */
  status: z.enum(["flawless", "complete", "partial", "experimental"]),
  /** Who wrote the profile, where the profile says. */
  authors: z.string().optional(),
})

export type SupportedAircraft = z.infer<typeof profile>

/** Every profile's aircraft, read again on each call, so a profile edited while `npm run dev` runs shows on the next load. */
export function supportedAircraft(): SupportedAircraft[] {
  return fs
    .readdirSync(PROFILES)
    .filter((name) => name.endsWith(".yaml"))
    .map((name) => {
      const read = profile.safeParse(parse(fs.readFileSync(path.join(PROFILES, name), "utf8")))
      if (!read.success) throw new Error(`profiles/aircraft/${name}: ${read.error.message}`)
      return read.data
    })
}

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
