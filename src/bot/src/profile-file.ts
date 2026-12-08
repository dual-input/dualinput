// What the bot reads of a submitted file: whether it's a profile or a module, its name, a
// profile's maker and status, the modules it imports, and the paths its variants cover
// (record/areas/profiles/01-format-and-delivery.md). The extension and the profiles' CI build the
// whole file; the bot reads only what its posts, cards, and refusals show.

import { parse } from "yaml"

import type { ProfileStatus } from "./profiles/summary.ts"

/** A profile's or a module's file, as the bot reads it. */
export type ReadFile =
  | { kind: "profile"; name: string; maker: string; status: ProfileStatus; imports: string[]; paths: string[] }
  | { kind: "module"; name: string; maker?: string; imports: string[]; paths: string[] }

const STATUSES: readonly string[] = ["flawless", "complete", "partial", "experimental"]

/** A file's path in the profiles' repository: a profile in `aircraft/` or a module in `modules/`, as `aircraft/asobo-c172sp.yaml`. */
const PATH = /^(aircraft|modules)\/[a-z0-9][a-z0-9._-]*\.yaml$/

/** Whether `path` names a file a submission can change. */
export function isSubmittable(path: string): boolean {
  return PATH.test(path)
}

/** The module an import names, as `modules/asobo_mpa_gns530.yaml` for `asobo_mpa_gns530`. */
export function moduleFile(name: string): string {
  return `modules/${name}.yaml`
}

/** `text`, the file at `path`, read, or the reason it doesn't read. */
export function readFile(path: string, text: string): ReadFile | { error: string } {
  let doc: unknown
  try {
    doc = parse(text)
  } catch {
    return { error: "the file isn't YAML" }
  }
  if (!doc || typeof doc !== "object") return { error: "the file has no fields" }
  const fields = doc as Record<string, unknown>
  const imports = importsOf(fields.import)
  const paths = pathsOf(fields.aircraft)
  if (path.startsWith("modules/")) {
    // A module names itself and its maker with `name` and `maker`, and `maker: none` says it has
    // none, as fuel's does. The checker refuses a module without either, so until the live modules
    // gain them, and in a submission whose checks fail, its file's name stands in, with no maker.
    const name = typeof fields.name === "string" && fields.name.trim() ? fields.name.trim() : (path.split("/").pop() ?? path).replace(/\.yaml$/, "")
    const maker = typeof fields.maker === "string" && fields.maker.trim() && fields.maker.trim() !== "none" ? fields.maker.trim() : undefined
    return { kind: "module", name, maker, imports, paths }
  }
  const { name, maker, status } = fields
  if (typeof name !== "string" || !name.trim()) return { error: "the profile has no `name`" }
  if (typeof maker !== "string" || !maker.trim()) return { error: "the profile has no `maker`" }
  if (typeof status !== "string" || !STATUSES.includes(status)) return { error: "the profile's `status` isn't one of flawless, complete, partial, or experimental" }
  return { kind: "profile", name: name.trim(), maker: maker.trim(), status: status as ProfileStatus, imports, paths }
}

/** The modules an `import` list names, each a name, or a map from a name to its options. */
function importsOf(list: unknown): string[] {
  if (!Array.isArray(list)) return []
  return list.flatMap((entry) => (typeof entry === "string" ? [entry] : entry && typeof entry === "object" ? Object.keys(entry) : []))
}

/** Every path `aircraft.variants` gives, each variant a path or a list of them. */
function pathsOf(aircraft: unknown): string[] {
  const variants = aircraft && typeof aircraft === "object" ? (aircraft as Record<string, unknown>).variants : undefined
  if (!variants || typeof variants !== "object") return []
  return Object.values(variants as Record<string, unknown>).flatMap((value) => (typeof value === "string" ? [value] : Array.isArray(value) ? value.filter((p): p is string => typeof p === "string") : []))
}
