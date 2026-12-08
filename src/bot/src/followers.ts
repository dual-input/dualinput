// A profile's followers: everyone who reacted to its summary with the bell holds its role, which the
// update that a change went live mentions, so the post pings one role rather than a list of people
// (record/areas/profiles/09-getting-and-submitting.md, "Following a profile"). The bot hears no
// reaction as it's made, since it holds no connection to Discord, so it reads who reacted only
// when it's about to ping them.

import type { Env } from "./index.ts"
import { closeEnded, type PostRow, postOf } from "./posts.ts"
import { BELL } from "./profiles/summary.ts"
import { liveMessage, removedMessage } from "./profiles/updates.ts"
import { discord, DiscordError } from "./rest.ts"
import { type PingStep, send } from "./steps.ts"

/** Discord's error code for a server that holds as many roles as it may (https://discord.com/developers/docs/topics/opcodes-and-status-codes#json). */
const TOO_MANY_ROLES = 30005

/** The most reactions Discord lists in one answer. */
const PAGE = 100

/**
 * The most calls a ping step plans for reading who reacted and changing who holds the role. It
 * leaves its 50 room for making the role, the update, and ending the post, and for Discord's
 * answers that a call came too soon, each of which takes another call when it's tried again; how
 * soon Discord answers so for role changes is unmeasured.
 */
const PING_CALLS = 20

/**
 * A ping step: gives the post's role to those who reacted with the bell and takes it from those
 * who took theirs back, making the role first if the post has none, as many as its calls allow.
 * While any are left it sends itself again, and once everyone's done, it mentions the role in the
 * update, and after a removal, ends the post. The posts table keeps who holds the role after each
 * change, so the next step goes on where this one stopped.
 */
export async function ping(env: Env, step: PingStep): Promise<void> {
  const post = await postOf(env, step.file)
  if (!post) return
  const role = post.role ?? (await makeRole(env, post, step.title))
  const { people, pages } = await reactorsOf(env, post.thread)
  const holders = new Set(post.role ? (JSON.parse(post.followers) as string[]) : [])
  const reacted = new Set(people)
  const changes = [...[...reacted].filter((person) => !holders.has(person)).map((person) => ({ person, gives: true })), ...[...holders].filter((person) => !reacted.has(person)).map((person) => ({ person, gives: false }))]
  const now = changes.slice(0, Math.max(1, PING_CALLS - pages))
  try {
    for (const { person, gives } of now) {
      await memberRole(env, gives ? "PUT" : "DELETE", person, role)
      // Someone who left the server since they reacted counts as holding the role, since their
      // reaction stays, so the next step doesn't try them again.
      if (gives) holders.add(person)
      else holders.delete(person)
    }
  } finally {
    await env.DB.prepare("UPDATE posts SET role = ?, followers = ?, changed = ? WHERE file = ?").bind(role, JSON.stringify([...holders]), Date.now(), post.file).run()
  }
  if (now.length < changes.length) return send(env, [step])
  const followers = `<@&${role}>`
  await discord(env, "POST", `/channels/${post.thread}/messages`, step.update === "live" ? liveMessage({ followers }) : removedMessage({ followers }))
  if (step.update === "removed") await closeEnded(env, post.file, post.thread)
}

/**
 * Makes the post's role and keeps it at once, so a step that fails after this one makes no second.
 * The role carries no permissions, since anyone who reacts gets it, and Discord gives a role it
 * makes the server's defaults, among them mentioning every role, unless it's told otherwise; and it
 * isn't mentionable, so only the bot and those the server lets mention every role ping it.
 * A server holds a limited number of roles, so when it's full the bot deletes the role of the post
 * that has gone longest without a change, whose followers stop getting pings, and tries once more.
 */
async function makeRole(env: Env, post: PostRow, title: string): Promise<string> {
  const make = () => discord<{ id: string }>(env, "POST", `/guilds/${env.DISCORD_SERVER_ID}/roles`, { name: title.slice(0, 100), permissions: "0", mentionable: false })
  let role: string
  try {
    role = (await make()).id
  } catch (error) {
    if (!(error instanceof DiscordError && error.body.includes(String(TOO_MANY_ROLES)))) throw error
    const oldest = await env.DB.prepare("SELECT file, role FROM posts WHERE role IS NOT NULL AND file != ? ORDER BY changed LIMIT 1").bind(post.file).first<{ file: string; role: string }>()
    if (!oldest) throw error
    await discord(env, "DELETE", `/guilds/${env.DISCORD_SERVER_ID}/roles/${oldest.role}`)
    await env.DB.prepare("UPDATE posts SET role = NULL, followers = '[]' WHERE file = ?").bind(oldest.file).run()
    role = (await make()).id
  }
  await env.DB.prepare("UPDATE posts SET role = ?, followers = '[]', changed = ? WHERE file = ?").bind(role, Date.now(), post.file).run()
  return role
}

/** Everyone but the bot who reacted to the post's summary with the bell, page by page, and how many pages that took. */
async function reactorsOf(env: Env, thread: string): Promise<{ people: string[]; pages: number }> {
  const people: string[] = []
  for (let after = "", pages = 1; ; pages++) {
    const page = await discord<{ id: string; bot?: boolean }[]>(env, "GET", `/channels/${thread}/messages/${thread}/reactions/${encodeURIComponent(BELL)}?limit=${PAGE}${after ? `&after=${after}` : ""}`)
    people.push(...page.filter((user) => !user.bot).map((user) => user.id))
    if (page.length < PAGE) return { people, pages }
    after = page.at(-1)?.id ?? ""
  }
}

/** Gives someone a role, or takes it, unless they've left the server, which Discord answers with a 404. */
export async function memberRole(env: Env, method: "PUT" | "DELETE", person: string, role: string): Promise<void> {
  try {
    await discord(env, method, `/guilds/${env.DISCORD_SERVER_ID}/members/${person}/roles/${role}`)
  } catch (error) {
    if (!(error instanceof DiscordError && error.status === 404)) throw error
  }
}
