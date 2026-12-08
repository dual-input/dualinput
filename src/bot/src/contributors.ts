// Each profile's and module's contributors: the people whose submissions to it went live, most
// first, by their current display names, which the docs' list of supported aircraft reads
// (record/areas/profiles/09-getting-and-submitting.md, "Linking Discord").

import type { Env } from "./index.ts"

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

/** The Contributors request, which the docs site makes as it builds: each file's contributors by display name, most first. */
export async function contributorsRequest(env: Env): Promise<Response> {
  const rows = await env.DB.prepare(
    "SELECT c.file, a.name, COUNT(*) AS changes, MIN(c.merged) AS since FROM contributions c JOIN accounts a ON a.id = c.account GROUP BY c.file, c.account ORDER BY c.file, changes DESC, since",
  ).all<{ file: string; name: string }>()
  const files: Record<string, string[]> = {}
  for (const row of rows.results) (files[row.file] ??= []).push(row.name)
  return Response.json({ files })
}
