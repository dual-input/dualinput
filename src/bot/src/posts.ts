// Each profile's and module's post in the Profiles forum, whose first message is its summary card
// (record/areas/profiles/09-getting-and-submitting.md, "A profile's post"): opened at its first
// submission, opened again when a profile that ended is submitted again, and ended, with the
// Closed tag, when nothing of it is live and nothing waits.

import { webPage } from "./github.ts"
import type { Env } from "./index.ts"
import type { ReadFile } from "./profile-file.ts"
import { BELL, postTitle, summaryMessage, type SummaryView } from "./profiles/summary.ts"
import { discord } from "./rest.ts"

/** A file's post: its thread, whose first message, the summary card, shares its ID, and its followers' role. */
export type PostRow = { file: string; thread: string; role: string | null; followers: string; changed: number | null }

export async function postOf(env: Env, file: string): Promise<PostRow | null> {
  return env.DB.prepare("SELECT file, thread, role, followers, changed FROM posts WHERE file = ?").bind(file).first<PostRow>()
}

/** A link to a post, or to one of its messages, as Discord's own `discord.com/channels` address. */
export function postLink(env: Env, thread: string, message?: string): string {
  return `https://discord.com/channels/${env.DISCORD_SERVER_ID}/${thread}${message ? `/${message}` : ""}`
}

/** The summary of a profile or module that nothing of is live, from its file as `read`, which `file` shows on GitHub. */
export function notLiveView(read: ReadFile, file: string, notLive: "waiting" | "withdrawn" | "closed"): SummaryView {
  return read.kind === "profile" ? { name: read.name, maker: read.maker, status: read.status, contributors: [], file, notLive } : { name: read.name, usedBy: [], contributors: [], file, notLive }
}

/**
 * The post a first submission goes in: a new one, holding the summary of a profile not live yet, or
 * the post of one that ended, opened again with the Closed tag taken off and its summary set back
 * to "Not live yet". The bot reacts with the bell, so following is a tap.
 */
export async function openFirstPost(env: Env, file: string, read: ReadFile, branch: string): Promise<{ thread: string; made: boolean }> {
  const view = notLiveView(read, webPage(env, `blob/${branch}/${file}`), "waiting")
  const existing = await postOf(env, file)
  let thread: string
  if (existing) {
    thread = existing.thread
    await discord(env, "PATCH", `/channels/${thread}`, { name: postTitle(view), archived: false, applied_tags: [] })
    await discord(env, "PATCH", `/channels/${thread}/messages/${thread}`, summaryMessage(view))
  } else {
    thread = (await discord<{ id: string }>(env, "POST", `/channels/${env.DISCORD_PROFILES_FORUM}/threads`, { name: postTitle(view), message: summaryMessage(view) })).id
    await env.DB.prepare("INSERT INTO posts (file, thread) VALUES (?, ?)").bind(file, thread).run()
  }
  await discord(env, "PUT", `/channels/${thread}/messages/${thread}/reactions/${encodeURIComponent(BELL)}/@me`)
  return { thread, made: !existing }
}

/**
 * Opens a live profile's post that Discord closed for want of messages, so a submission's card can
 * go in it. Writing in a closed post that isn't locked would open it too, but the bot opens it
 * first rather than lean on that.
 */
export async function reopen(env: Env, thread: string): Promise<void> {
  await discord(env, "PATCH", `/channels/${thread}`, { archived: false })
}

/**
 * Ends the post of a profile or module whose first submission was withdrawn or closed: its summary
 * says it never went live, the bot takes its own bell off, since nothing will go live to ping
 * anyone about, and the post closes with the Closed tag, which lists it under "Older Posts".
 */
export async function endPost(env: Env, thread: string, read: ReadFile, how: "withdrawn" | "closed"): Promise<void> {
  await discord(env, "PATCH", `/channels/${thread}/messages/${thread}`, summaryMessage(notLiveView(read, "", how)))
  await discord(env, "DELETE", `/channels/${thread}/messages/${thread}/reactions/${encodeURIComponent(BELL)}/@me`)
  await discord(env, "PATCH", `/channels/${thread}`, { applied_tags: [env.DISCORD_CLOSED_TAG], archived: true })
}
