// The aircraft the Supported aircraft page lists, from the index the profiles' site publishes, which prepare.ts fetches
// as the site builds, so the list is the profiles pilots download (record/areas/docs/decisions.md, "The pilots' section
// covers Dual Input from installing it to sending a bug report"). docs.yml builds the site each day as well as on each
// push, since the profiles publish from a repository of their own.
import fs from "node:fs"
import path from "node:path"

import { z } from "zod"

import { GENERATED, PROFILES_SITE } from "./paths.ts"

const aircraft = z.object({
  /** Who makes the aircraft, such as "Black Square". */
  maker: z.string().min(1),
  /** The aircraft's model, such as "Baron 58P Professional". */
  name: z.string().min(1),
  /** How well a shared cockpit works in the aircraft, as its profile's authors judge it, best first. */
  status: z.enum(["flawless", "complete", "partial", "experimental"]),
})

export type SupportedAircraft = z.infer<typeof aircraft>

/**
 * The index as src/engines/profile-engine/src/index.rs writes it, each profile's bundles oldest first, each bundle
 * carrying what the EFB app shows of its aircraft, of which the site reads the newest's.
 */
const index = z.object({ profiles: z.array(z.object({ path: z.string(), bundles: z.array(aircraft).min(1) })) })

/** What prepare.ts writes, which git ignores. */
const FILE = path.join(GENERATED, "aircraft.json")

/** Fetches the profiles' index and writes each profile's aircraft, as its newest bundle gives it, for the build. */
export async function writeSupportedAircraft(): Promise<void> {
  const url = `${PROFILES_SITE}/index.json`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  const read = index.safeParse(await response.json())
  if (!read.success) throw new Error(`${url}: ${read.error.message}`)
  const list = read.data.profiles.map(({ bundles }) => {
    const { maker, name, status } = bundles.at(-1)!
    return { maker, name, status }
  })
  fs.writeFileSync(FILE, `${JSON.stringify(list, null, 2)}\n`)
}

/** Every published profile's aircraft, as prepare.ts wrote them. */
export function supportedAircraft(): SupportedAircraft[] {
  return z.array(aircraft).parse(JSON.parse(fs.readFileSync(FILE, "utf8")))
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
