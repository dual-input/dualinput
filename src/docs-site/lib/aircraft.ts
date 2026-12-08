// The aircraft the Supported aircraft page lists, from the index the profiles' site publishes, with each profile's
// contributors from the submission bot, both of which prepare.ts fetches as the site builds, so the list is the profiles
// pilots download (record/areas/docs/decisions.md, "The pilots' section covers Dual Input from installing it to sending
// a bug report"). docs.yml builds the site each day as well as on each push, since the profiles publish from a
// repository of their own.
import fs from "node:fs"
import path from "node:path"

import { z } from "zod"

import { BOT, GENERATED, PROFILES_SITE } from "./paths.ts"

const aircraft = z.object({
  /** Who makes the aircraft, such as "Black Square". */
  maker: z.string().min(1),
  /** The aircraft's model, such as "Baron 58P Professional". */
  name: z.string().min(1),
  /** How well a shared cockpit works in the aircraft, as its profile's authors judge it, best first. */
  status: z.enum(["flawless", "complete", "partial", "experimental"]),
})

const listed = aircraft.extend({
  /** Who changed its profile, by display name, most changes first, as the bot credits them. */
  contributors: z.array(z.string()),
})

export type SupportedAircraft = z.infer<typeof listed>

/**
 * The index as src/engines/profile-engine/src/index.rs writes it, each profile's bundles oldest first, each bundle
 * carrying what the EFB app shows of its aircraft, of which the site reads the newest's.
 */
const index = z.object({ profiles: z.array(z.object({ path: z.string(), bundles: z.array(aircraft).min(1) })) })

/** The bot's contributors request (src/bot/src/contributors.ts): each profile's and module's file and its contributors. */
const credits = z.object({ files: z.record(z.string(), z.array(z.string())) })

/** What prepare.ts writes, which git ignores. */
const FILE = path.join(GENERATED, "aircraft.json")

async function fetched<T>(url: string, schema: z.ZodType<T>): Promise<T> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  const read = schema.safeParse(await response.json())
  if (!read.success) throw new Error(`${url}: ${read.error.message}`)
  return read.data
}

/** Fetches the profiles' index and their contributors, and writes each profile's aircraft, as its newest bundle gives it, for the build. */
export async function writeSupportedAircraft(): Promise<void> {
  const [published, credited] = await Promise.all([fetched(`${PROFILES_SITE}/index.json`, index), fetched(`${BOT}/v1/contributors`, credits)])
  const list = published.profiles.map(({ path: profile, bundles }) => {
    const { maker, name, status } = bundles.at(-1)!
    // The index names a profile as an import names a module, `aircraft/asobo-c172sp`, and the bot by its file.
    return { maker, name, status, contributors: credited.files[`${profile}.yaml`] ?? [] }
  })
  fs.writeFileSync(FILE, `${JSON.stringify(list, null, 2)}\n`)
}

/** Every published profile's aircraft, as prepare.ts wrote them. */
export function supportedAircraft(): SupportedAircraft[] {
  return z.array(listed).parse(JSON.parse(fs.readFileSync(FILE, "utf8")))
}

/** A profile's contributors as a line names them, "xip, Kai, and Ava". */
export function credit(contributors: string[]): string {
  return new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(contributors)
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
