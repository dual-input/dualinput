// A profile's followers: everyone who reacted to its summary with the bell holds its role, which the
// update that a change went live mentions, so the post pings one role rather than a list of people
// (record/areas/profiles/09-getting-and-submitting.md, "Following a profile"). The bot hears no
// reaction as it's made, since it holds no connection to Discord, so it reads who reacted only
// when it's about to ping them.

import type { Env } from "./index.ts"
import type { PostRow } from "./posts.ts"
import { BELL } from "./profiles/summary.ts"
import { discord, DiscordError } from "./rest.ts"

/** Discord's error code for a server that holds as many roles as it may (https://discord.com/developers/docs/topics/opcodes-and-status-codes#json). */
const TOO_MANY_ROLES = 30005

/** The most reactions Discord lists in one answer. */
const PAGE = 100

/**
 * Gives the post's role to everyone who reacted with the bell and takes it from anyone who took
 * theirs back, making the role first if the post has none, and returns its mention. A server
 * holds a limited number of roles, so when it's full the bot deletes the role of the post that
 * has gone longest without a change, whose followers stop getting pings, and tries once more.
 */
export async function followersRole(env: Env, post: PostRow, title: string): Promise<string> {
  const role = post.role ?? (await makeRole(env, post, title))
  const reactors = await reactorsOf(env, post.thread)
  const before = new Set(JSON.parse(post.followers) as string[])
  const now = new Set(reactors)
  for (const person of now) if (!before.has(person)) await discord(env, "PUT", `/guilds/${env.DISCORD_SERVER_ID}/members/${person}/roles/${role}`)
  for (const person of before) if (!now.has(person)) await memberRoleGone(env, person, role)
  await env.DB.prepare("UPDATE posts SET role = ?, followers = ?, changed = ? WHERE file = ?").bind(role, JSON.stringify([...now]), Date.now(), post.file).run()
  return `<@&${role}>`
}

async function makeRole(env: Env, post: PostRow, title: string): Promise<string> {
  const make = () => discord<{ id: string }>(env, "POST", `/guilds/${env.DISCORD_SERVER_ID}/roles`, { name: title.slice(0, 100), mentionable: false })
  try {
    return (await make()).id
  } catch (error) {
    if (!(error instanceof DiscordError && error.body.includes(String(TOO_MANY_ROLES)))) throw error
    const oldest = await env.DB.prepare("SELECT file, role FROM posts WHERE role IS NOT NULL AND file != ? ORDER BY changed LIMIT 1").bind(post.file).first<{ file: string; role: string }>()
    if (!oldest) throw error
    await discord(env, "DELETE", `/guilds/${env.DISCORD_SERVER_ID}/roles/${oldest.role}`)
    await env.DB.prepare("UPDATE posts SET role = NULL, followers = '[]' WHERE file = ?").bind(oldest.file).run()
    return (await make()).id
  }
}

/** Everyone but the bot who reacted to the post's summary with the bell, page by page. */
async function reactorsOf(env: Env, thread: string): Promise<string[]> {
  const people: string[] = []
  for (let after = ""; ; ) {
    const page = await discord<{ id: string; bot?: boolean }[]>(env, "GET", `/channels/${thread}/messages/${thread}/reactions/${encodeURIComponent(BELL)}?limit=${PAGE}${after ? `&after=${after}` : ""}`)
    people.push(...page.filter((user) => !user.bot).map((user) => user.id))
    if (page.length < PAGE) return people
    after = page.at(-1)?.id ?? ""
  }
}

/** Takes the role from someone, who may have left the server since. */
async function memberRoleGone(env: Env, person: string, role: string): Promise<void> {
  try {
    await discord(env, "DELETE", `/guilds/${env.DISCORD_SERVER_ID}/members/${person}/roles/${role}`)
  } catch (error) {
    if (!(error instanceof DiscordError && error.status === 404)) throw error
  }
}
