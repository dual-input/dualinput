// The aircraft the Supported aircraft page lists, with each profile's contributors, from the index the profiles' site
// publishes, which prepare.ts fetches as the site builds, so the list is the profiles pilots download
// (record/areas/docs/decisions.md, "The pilots' section covers Dual Input from installing it to sending a bug report").
// docs.yml builds the site each day as well as on each push, since the profiles publish from a repository of their own.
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
  /** Who wrote its profile, by the name they go by now, most lines first. */
  contributors: z.array(z.string()),
})

export type SupportedAircraft = z.infer<typeof listed>

/**
 * The index as src/engines/profile-engine/src/index.rs writes it, each profile's bundles oldest first, each bundle
 * carrying what the EFB app shows of its aircraft, of which the site reads the newest's, and its contributors, most
 * lines first, by their accounts' IDs, which `people` gives the names of.
 */
const index = z.object({
  profiles: z.array(z.object({ path: z.string(), bundles: z.array(aircraft).min(1), contributors: z.array(z.object({ person: z.string() })).default([]) })),
  people: z.record(z.string(), z.object({ name: z.string() })).default({}),
})

/**
 * The bot's contributors request (src/bot/src/contributors.ts): each profile's and module's file, and whoever submitted
 * it. An index that 0.5.0's builder or an older one wrote names nobody, so the list takes its credits from here until a
 * newer one has published.
 *
 * TODO: take this, `BOT`, and the bot's request out once https://profiles.dualinput.app/index.json has `people`.
 */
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

/** Fetches the profiles' index, and writes each profile's aircraft, as its newest bundle gives it, and who wrote it, for the build. */
export async function writeSupportedAircraft(): Promise<void> {
  const { profiles, people } = await fetched(`${PROFILES_SITE}/index.json`, index)
  const submitted = Object.keys(people).length ? undefined : await fetched(`${BOT}/v1/contributors`, credits)
  const list = profiles.map(({ path: profile, bundles, contributors }) => {
    const { maker, name, status } = bundles.at(-1)!
    // The index names a profile as an import names a module, `aircraft/asobo-c172sp`, and the bot by its file.
    const names = submitted ? submitted.files[`${profile}.yaml`] : contributors.map(({ person }) => people[person]?.name ?? "").filter(Boolean)
    return { maker, name, status, contributors: names ?? [] }
  })
  fs.writeFileSync(FILE, `${JSON.stringify(list, null, 2)}\n`)
}

/** Every published profile's aircraft, as prepare.ts wrote them. */
export function supportedAircraft(): SupportedAircraft[] {
  return z.array(listed).parse(JSON.parse(fs.readFileSync(FILE, "utf8")))
}

/** A profile's contributors as a line names them, whoever wrote most of it first: "xip, Kai, and Ava". */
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
