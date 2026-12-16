// Each profile's and module's contributors. Who a post credits comes from the published index, where
// the profiles' publish adds up who wrote each line
// (record/areas/profiles/09-getting-and-submitting.md, "Credit"). Who may approve a change comes
// from the bot's own table of the submissions that went live, and so do the Contributors request,
// which the docs' list of supported aircraft makes, and the Changes request.

import { fileAt } from "./github.ts"
import type { Env } from "./index.ts"
import { isSubmittable } from "./profile-file.ts"

/** A file's contributor, whether they're blocked, and who submitted the file first. */
export type Contributor = { account: string; discord: string; name: string; blocked: number; first: string }

/** A file's contributors, most merged changes first. */
export async function contributorsOf(env: Env, file: string): Promise<Contributor[]> {
  const rows = await env.DB.prepare(
    "SELECT c.account, a.discord, a.name, a.blocked, COUNT(*) AS changes, MIN(c.merged) AS since, (SELECT account FROM contributions WHERE file = ?1 ORDER BY merged LIMIT 1) AS first FROM contributions c JOIN accounts a ON a.id = c.account WHERE c.file = ?1 GROUP BY c.account ORDER BY changes DESC, since",
  )
    .bind(file)
    .all<Contributor>()
  return rows.results
}

/** What the bot reads of the published index, whose types are in src/engines/profile-engine/src/index.rs. */
type Index = { profiles: Credited[]; modules?: Credited[]; people?: Record<string, { name: string }> }
type Credited = { path: string; contributors?: { person: string }[] }

/**
 * Who a file's post credits: everyone who wrote a line of it, most lines first, each as their Discord account's mention.
 * A file the index credits nobody for yet, such as any file until a builder that counts has published it, credits whoever
 * submitted it.
 */
export async function creditedOf(env: Env, file: string): Promise<string[]> {
  const published = await fileAt(env, "index.json", "pages")
  const index: Index = published ? JSON.parse(new TextDecoder().decode(published.bytes)) : { profiles: [] }
  const path = file.replace(/\.yaml$/, "")
  const people = ([...index.profiles, ...(index.modules ?? [])].find((one) => one.path === path)?.contributors ?? []).map((one) => one.person)
  if (!people.length) return (await contributorsOf(env, file)).map((one) => `<@${one.discord}>`)
  const linked = await env.DB.prepare("SELECT id, discord FROM accounts WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(people)).all<{ id: string; discord: string }>()
  const discord = new Map(linked.results.map((one) => [one.id, one.discord]))
  // Someone with no account here has no one to mention, so they go by the name the index gives them.
  return people.map((id) => (discord.has(id) ? `<@${discord.get(id)}>` : (index.people?.[id]?.name ?? ""))).filter(Boolean)
}

/**
 * The Changes request, which the extension makes for a file whose live version moved on since the version an author
 * started from, `since`, by its hash, or from nothing when it names none: whose submissions to the file went live from
 * then on, by display name, oldest first, as "Bring in Mia's changes" names them. It goes by hashes rather than times,
 * since the time an author's PC took a version is neither the time that version went live nor on the bot's clock. Each
 * submission keeps the hash it started from, and the bot refuses one that doesn't start from the newest version, so the
 * newest live submission that started from `since` is the first change after it, and each later one followed it. A
 * change from outside the submissions, such as the core team's, names nobody, and when one came first, no submission
 * started from `since`, so the answer names nobody either.
 */
export async function changesRequest(env: Env, url: URL): Promise<Response> {
  const file = url.searchParams.get("file") ?? ""
  const since = url.searchParams.get("since") || null
  if (!isSubmittable(file) || (since !== null && !/^[0-9a-f]{64}$/.test(since))) return Response.json({ error: "unreadable", message: "The request didn't read." }, { status: 400 })
  const rows = await env.DB.prepare(
    "SELECT a.name FROM contributions c JOIN accounts a ON a.id = c.account WHERE c.file = ?1 AND c.merged >= (SELECT MAX(c2.merged) FROM contributions c2 JOIN submissions s ON s.id = c2.submission WHERE c2.file = ?1 AND s.base IS ?2) ORDER BY c.merged",
  )
    .bind(file, since)
    .all<{ name: string }>()
  return Response.json({ by: [...new Set(rows.results.map((row) => row.name))] })
}

/** The Contributors request, which the docs site makes as it builds: each file's contributors by display name, most first. */
export async function contributorsRequest(env: Env): Promise<Response> {
  const rows = await env.DB.prepare(
    "SELECT c.file, a.name, COUNT(*) AS changes, MIN(c.merged) AS since FROM contributions c JOIN accounts a ON a.id = c.account GROUP BY c.file, c.account ORDER BY c.file, changes DESC, since",
  ).all<{ file: string; name: string }>()
  const files: Record<string, string[]> = {}
  for (const row of rows.results) (files[row.file] ??= []).push(row.name)
  return Response.json({ files })
}
