// Each profile's post in the Aircraft forum and each module's in the Modules forum, whose first message is its summary card
// (record/areas/profiles/09-getting-and-submitting.md, "A profile's post"): opened at its first
// submission, opened again when a profile that ended is submitted again, and ended, with the
// Closed tag, when nothing of it is live and nothing waits.

import { accountByDiscord } from "./accounts.ts"
import { contributorsOf } from "./contributors.ts"
import { fileAt, github, repo, webPage } from "./github.ts"
import type { Env } from "./index.ts"
import { isSubmittable, type ReadFile, readFile } from "./profile-file.ts"
import { BELL, postTitle, summaryMessage, type SummaryView } from "./profiles/summary.ts"
import { discord } from "./rest.ts"
import { send } from "./steps.ts"

/** A file's post: its thread, whose first message, the summary card, shares its ID, and its followers' role. */
export type PostRow = { file: string; thread: string; role: string | null; followers: string; changed: number | null; ended: number }

/** The forum a file's post goes in, by its kind, and that forum's Closed tag. */
function forumOf(env: Env, file: string): { forum: string; closed: string } {
  return file.startsWith("modules/") ? { forum: env.DISCORD_MODULES_FORUM, closed: env.DISCORD_MODULES_CLOSED_TAG } : { forum: env.DISCORD_AIRCRAFT_FORUM, closed: env.DISCORD_AIRCRAFT_CLOSED_TAG }
}

export async function postOf(env: Env, file: string): Promise<PostRow | null> {
  return env.DB.prepare("SELECT file, thread, role, followers, changed, ended FROM posts WHERE file = ?").bind(file).first<PostRow>()
}

/**
 * A live file's summary: its name, maker, and status as `main` has them, its contributors, and for
 * a module, the posts of the live profiles that import it. Reading a profile keeps its imports on
 * its post, as `main` names them, which is where its modules' summaries find it, so a profile from
 * before the bot, which no submission names, is listed too.
 */
export async function liveView(env: Env, file: string): Promise<SummaryView | null> {
  const found = await fileAt(env, file, "main")
  const read = found && readFile(file, new TextDecoder().decode(found.bytes))
  if (!read || "error" in read) return null
  const contributors = (await contributorsOf(env, file)).map((c) => `<@${c.discord}>`)
  const source = webPage(env, `blob/main/${file}`)
  if (read.kind === "profile") {
    await env.DB.prepare("UPDATE posts SET imports = ? WHERE file = ?").bind(JSON.stringify(read.imports), file).run()
    return { name: read.name, maker: read.maker, status: read.status, contributors, file: source }
  }
  const name = (file.split("/").pop() ?? "").replace(/\.yaml$/, "")
  const users = await env.DB.prepare("SELECT DISTINCT p.thread FROM posts p, json_each(p.imports) i WHERE p.ended = 0 AND p.file LIKE 'aircraft/%' AND i.value = ?")
    .bind(name)
    .all<{ thread: string }>()
  return { name: read.name, maker: read.maker, usedBy: users.results.map((u) => `<#${u.thread}>`), contributors, file: source }
}

/**
 * A live file's post, made now if the file went live before the bot came and has none yet: its
 * summary and the bell, as a first submission's post gets. A file from before the bot is credited
 * to the user's account, if they've linked one by then, as its contributions from before
 * (record/areas/build/plan.md, "25e The submission bot").
 */
export async function livePost(env: Env, file: string): Promise<PostRow | null> {
  const existing = await postOf(env, file)
  if (existing) return existing
  const owner = await accountByDiscord(env, env.DISCORD_OWNER)
  if (owner) await env.DB.prepare("INSERT INTO contributions (submission, file, account, merged) SELECT ?, ?, ?, 0 WHERE NOT EXISTS (SELECT 1 FROM contributions WHERE file = ?)").bind(`before-the-bot:${file}`, file, owner.id, file).run()
  const view = await liveView(env, file)
  if (!view) return null
  const thread = (await discord<{ id: string }>(env, "POST", `/channels/${forumOf(env, file).forum}/threads`, { name: postTitle(view), message: summaryMessage(view) })).id
  await env.DB.prepare("INSERT INTO posts (file, thread) VALUES (?, ?)").bind(file, thread).run()
  await discord(env, "PUT", `/channels/${thread}/messages/${thread}/reactions/${encodeURIComponent(BELL)}/@me`)
  return postOf(env, file)
}

/**
 * The daily check: a step for each profile and module on `main`, and for each post of one not live
 * that hasn't ended, such as a first submission's that waits.
 */
export async function dailyPosts(env: Env): Promise<void> {
  const tree = await github<{ tree: { path: string; type: string }[] }>(env, "GET", `${repo(env)}/git/trees/main?recursive=1`)
  const live = new Set(tree.tree.filter((entry) => entry.type === "blob" && isSubmittable(entry.path)).map((entry) => entry.path))
  const open = await env.DB.prepare("SELECT file FROM posts WHERE ended = 0").all<{ file: string }>()
  const waiting = open.results.map((post) => post.file).filter((file) => !live.has(file))
  await send(env, [...[...live].map((file) => ({ kind: "post", file, live: true }) as const), ...waiting.map((file) => ({ kind: "post", file, live: false }) as const)])
}

/**
 * A file's post, as the daily check keeps it: a live file gets its post if it has none; a post that
 * hasn't ended opens again if Discord closed it for want of messages, which Discord does after a
 * week at most, so the open posts are the profiles pilots can fly or that wait
 * (record/areas/profiles/09-getting-and-submitting.md, "A profile's post"); and a live file's
 * title and summary are drawn again, so a redrawn badge, a contributor's new name, or a name or
 * maker changed on `main` reaches every post. Opening the post and titling it are one call.
 */
export async function postStep(env: Env, file: string, live: boolean): Promise<void> {
  const post = live ? await livePost(env, file) : await postOf(env, file)
  if (!post || post.ended) return
  const view = live ? await liveView(env, file) : null
  await discord(env, "PATCH", `/channels/${post.thread}`, view ? { archived: false, name: postTitle(view) } : { archived: false })
  if (view) await discord(env, "PATCH", `/channels/${post.thread}/messages/${post.thread}`, summaryMessage(view))
}

/** A link to a post, or to one of its messages, as Discord's own `discord.com/channels` address. */
export function postLink(env: Env, thread: string, message?: string): string {
  return `https://discord.com/channels/${env.DISCORD_SERVER_ID}/${thread}${message ? `/${message}` : ""}`
}

/** The summary of a profile or module that nothing of is live, from its file as `read`, which `file` shows on GitHub. */
export function notLiveView(read: ReadFile, file: string, notLive: "waiting" | "withdrawn" | "closed"): SummaryView {
  return read.kind === "profile" ? { name: read.name, maker: read.maker, status: read.status, contributors: [], file, notLive } : { name: read.name, maker: read.maker, usedBy: [], contributors: [], file, notLive }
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
    await env.DB.prepare("UPDATE posts SET ended = 0 WHERE thread = ?").bind(thread).run()
  } else {
    thread = (await discord<{ id: string }>(env, "POST", `/channels/${forumOf(env, file).forum}/threads`, { name: postTitle(view), message: summaryMessage(view) })).id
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
export async function endPost(env: Env, file: string, thread: string, read: ReadFile, how: "withdrawn" | "closed"): Promise<void> {
  await discord(env, "PATCH", `/channels/${thread}/messages/${thread}`, summaryMessage(notLiveView(read, "", how)))
  await closeEnded(env, file, thread)
}

/** Closes `file`'s ended post with its forum's Closed tag, its bell taken off, since nothing of it will go live to ping anyone about. */
export async function closeEnded(env: Env, file: string, thread: string): Promise<void> {
  await env.DB.prepare("UPDATE posts SET ended = 1 WHERE thread = ?").bind(thread).run()
  await discord(env, "DELETE", `/channels/${thread}/messages/${thread}/reactions/${encodeURIComponent(BELL)}/@me`)
  await discord(env, "PATCH", `/channels/${thread}`, { applied_tags: [forumOf(env, file).closed], archived: true })
}
