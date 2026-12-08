// The profiles' site, where the author's profiles folder gets every profile and module. CI publishes each file's every
// version under its SHA-256, as `sources/<hash>.yaml`, kept for good, and `sources.json`, which maps each file's path
// to the hash of its newest version (record/areas/profiles/09-getting-and-submitting.md, "Where the files come from").
// The extension never asks GitHub, which allows an address with no account 60 requests an hour. It imports nothing of
// VS Code's, so Node's test runner tests it against a fake site.

import { createHash } from "node:crypto"

/**
 * The profiles' site. `SITE_URL` in src/platform/profile-loader/src/lib.rs and `PROFILES_SITE` in
 * src/docs-site/lib/paths.ts name the same site, so change all three together.
 */
export const PROFILES_SITE = "https://profiles.dualinput.app"

/** Each file's path in the profiles folder, as `aircraft/asobo-c172sp.yaml`, and the SHA-256 of its newest version in hex. */
export type Sources = Record<string, string>

/** `fetch`, or a test's stand-in for it. */
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>

/** sources.json as the site last answered it, and its ETag, which the next fetch sends so an unchanged answer has no body. */
export type Fetched = { sources: Sources; etag: string | null }

/** A path the site may name: a profile in `aircraft/`, or a module anywhere under `modules/`, with no part that starts with a dot. */
const PATH = /^(?:aircraft|modules)\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*\.yaml$/
const HASH = /^[0-9a-f]{64}$/

/** Whether a path from the site or the bot names a file in the profiles folder, and nothing outside it. */
export function isFilePath(path: string): boolean {
  return PATH.test(path)
}

/** The SHA-256 of a file's bytes, or of a text's UTF-8, in hex, as sources.json and the submission bot name a version. */
export function hashOf(content: string | Uint8Array): string {
  return createHash("sha256").update(content).digest("hex")
}

/** A file's or a version's text, with any byte-order mark kept, so the text written back out hashes as its bytes did. */
export function decode(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes)
}

/**
 * The newest sources.json, or null when it hasn't changed since the answer `etag` came with. An entry the site shouldn't
 * name is left out, since the extension writes each file at its path, and `../` would write outside the folder.
 *
 * An answer with no entry left throws, since staying current removes each file the answer leaves out: a sources.json of
 * a shape this extension doesn't read, such as a list, would otherwise empty every author's folder.
 */
export async function fetchSources(fetch: Fetch, etag: string | null, site = PROFILES_SITE): Promise<Fetched | null> {
  const answer = await fetch(`${site}/sources.json`, { headers: etag ? { "If-None-Match": etag } : {} })
  if (answer.status === 304) return null
  if (!answer.ok) throw new Error(`${site} answered ${answer.status} for sources.json`)
  const read: unknown = await answer.json()
  const sources: Sources = {}
  if (read && typeof read === "object" && !Array.isArray(read)) for (const [path, hash] of Object.entries(read)) if (isFilePath(path) && typeof hash === "string" && HASH.test(hash)) sources[path] = hash
  if (Object.keys(sources).length === 0) throw new Error(`${site}'s sources.json names no file this extension can read`)
  return { sources, etag: answer.headers.get("ETag") }
}

/** A version's text, by its hash, which it's checked against, so a download cut short never stands in for the version. */
export async function fetchVersion(fetch: Fetch, hash: string, site = PROFILES_SITE): Promise<string> {
  const answer = await fetch(`${site}/sources/${hash}.yaml`)
  if (!answer.ok) throw new Error(`${site} answered ${answer.status} for the version ${hash.slice(0, 7)}`)
  const bytes = new Uint8Array(await answer.arrayBuffer())
  if (hashOf(bytes) !== hash) throw new Error(`the version ${hash.slice(0, 7)} from ${site} didn't match its hash`)
  return decode(bytes)
}
