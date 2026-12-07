// GitHub's webhooks from the profiles' repository, which move a submission on after its card's
// buttons: CI's checks of its pull request, a merge however it came, a publish of `main` that takes
// merged submissions live, `main` moving, which rebases or outdates the waiting ones and takes a
// removed profile out, comments, and pull requests from outside the bot
// (record/areas/profiles/09-getting-and-submitting.md, "Going live", "The bot's requests").

import { followersRole } from "./followers.ts"
import { commitFile, fileAt, github, repo, setBranch, webPage } from "./github.ts"
import type { Env } from "./index.ts"
import { postOf, reopen } from "./posts.ts"
import { readFile } from "./profile-file.ts"
import { postTitle, summaryMessage, type SummaryView } from "./profiles/summary.ts"
import { commentMessage, liveMessage, removedMessage } from "./profiles/updates.ts"
import { BELL } from "./profiles/summary.ts"
import { discord } from "./rest.ts"
import { contributorsOf, editCard, type SubmissionRow, submissionOf } from "./submissions.ts"

/**
 * The jobs of the profiles' CI that the bot follows, by the names their workflow gives them: the
 * check a pull request runs, and the publish a push to `main` runs. The profiles repository's
 * `.github/workflows/ci.yml` names the same jobs, so change both together.
 */
const CHECK_JOB = "Build and check every profile"
const PUBLISH_JOB = "Publish to profiles.dualinput.app"

/** Who may open a pull request that changes a profile besides the bot: the repository's owner and its members. */
const CORE_TEAM = ["OWNER", "MEMBER", "COLLABORATOR"]

/**
 * A webhook, once its signature checks out against the secret the GitHub App was given. The work
 * runs after the answer, since GitHub waits 10s for one and a rebase of every waiting submission
 * can take longer.
 */
export async function webhook(env: Env, request: Request, ctx: ExecutionContext): Promise<Response> {
  const body = await request.text()
  if (!(await signed(env.GITHUB_WEBHOOK_SECRET, body, request.headers.get("X-Hub-Signature-256") ?? ""))) return new Response("the signature didn't verify", { status: 401 })
  const event = request.headers.get("X-GitHub-Event") ?? ""
  ctx.waitUntil(handle(env, event, JSON.parse(body)).catch((error) => console.error(`the ${event} webhook failed:`, error)))
  return new Response(null, { status: 202 })
}

// The payloads' parts the bot reads, as GitHub sends them (https://docs.github.com/en/webhooks/webhook-events-and-payloads).
type Job = { action: string; workflow_job: { name: string; conclusion: string | null; head_sha: string; head_branch: string | null } }
type Pull = { action: string; number: number; pull_request: { merged: boolean; merge_commit_sha: string | null; head: { ref: string }; user: { type: string }; author_association: string } }
type Push = { ref: string; before: string; after: string; commits: { added: string[]; removed: string[]; modified: string[] }[] }
type Comment = { action: string; issue?: { number: number; pull_request?: unknown }; pull_request?: { number: number }; comment: { body: string; user: { login: string; type: string }; path?: string; line?: number | null; start_line?: number | null; diff_hunk?: string } }

async function handle(env: Env, event: string, payload: unknown): Promise<void> {
  if (event === "workflow_job") return job(env, payload as Job)
  if (event === "pull_request") return pull(env, payload as Pull)
  if (event === "push") return pushed(env, payload as Push)
  if (event === "issue_comment" || event === "pull_request_review_comment") return comment(env, payload as Comment)
}

/** A job of the profiles' CI, done: a check marks its submission's card, if it's of the submission's newest commit, and a publish takes merges live. */
async function job(env: Env, { action, workflow_job: run }: Job): Promise<void> {
  if (action !== "completed" || (run.conclusion !== "success" && run.conclusion !== "failure")) return
  const passed = run.conclusion === "success"
  if (run.name === CHECK_JOB && run.head_branch?.startsWith("submission/")) {
    const row = await env.DB.prepare("SELECT id FROM submissions WHERE branch = ? AND head = ? AND state = 'waiting'").bind(run.head_branch, run.head_sha).first<{ id: string }>()
    if (!row) return
    await env.DB.prepare("UPDATE submissions SET checks = ? WHERE id = ?").bind(passed ? "passed" : "failed", row.id).run()
    return editCard(env, row.id)
  }
  if (run.name !== PUBLISH_JOB) return
  // A publish builds `main`'s newest commit, so it publishes each merge that commit holds.
  const merged = await env.DB.prepare("SELECT * FROM submissions WHERE state IN ('approved', 'unpublished') AND merge IS NOT NULL ORDER BY created").all<SubmissionRow>()
  for (const row of merged.results) {
    if (!(await holds(env, run.head_sha, row.merge ?? ""))) continue
    if (passed) await goLive(env, row)
    else if (row.state === "approved") {
      await env.DB.prepare("UPDATE submissions SET state = 'unpublished' WHERE id = ?").bind(row.id).run()
      await editCard(env, row.id)
    }
  }
}

/**
 * A submission gone live: its card says so, its submitter becomes a contributor, given the Profile
 * developer role at their first, its post's summary shows the live file, the post pings its
 * followers, and a profile waiting for this module stops waiting.
 */
async function goLive(env: Env, row: SubmissionRow): Promise<void> {
  const taken = await env.DB.prepare("UPDATE submissions SET state = 'live' WHERE id = ? AND state IN ('approved', 'unpublished')").bind(row.id).run()
  if (!taken.meta.changes) return
  await env.DB.prepare("INSERT OR IGNORE INTO contributions (submission, file, account, merged) VALUES (?, ?, ?, ?)").bind(row.id, row.file, row.submitter, Date.now()).run()
  const submitter = await env.DB.prepare("SELECT discord, (SELECT COUNT(*) FROM contributions WHERE account = ?1) AS merges FROM accounts WHERE id = ?1").bind(row.submitter).first<{ discord: string; merges: number }>()
  if (submitter?.merges === 1) await discord(env, "PUT", `/guilds/${env.DISCORD_SERVER_ID}/members/${submitter.discord}/roles/${env.DISCORD_DEVELOPER_ROLE}`)
  await editCard(env, row.id)
  const post = await postOf(env, row.file)
  const view = await liveView(env, row.file)
  if (post && view) {
    await discord(env, "PATCH", `/channels/${post.thread}`, { name: postTitle(view), applied_tags: [], archived: false })
    await discord(env, "PATCH", `/channels/${post.thread}/messages/${post.thread}`, summaryMessage(view))
    const followers = await followersRole(env, post, postTitle(view))
    await discord(env, "POST", `/channels/${post.thread}/messages`, liveMessage({ followers }))
  }
  if (row.file.startsWith("modules/")) {
    const name = (row.file.split("/").pop() ?? "").replace(/\.yaml$/, "")
    const waiting = await env.DB.prepare("SELECT s.id FROM submissions s, json_each(s.imports) i WHERE s.state = 'waiting' AND i.value = ?").bind(name).all<{ id: string }>()
    for (const dependent of waiting.results) await editCard(env, dependent.id)
  }
}

/** A live file's summary: its name, maker, and status as `main` has them, its contributors, and for a module, the posts of the profiles that use it. */
async function liveView(env: Env, file: string): Promise<SummaryView | null> {
  const found = await fileAt(env, file, "main")
  const read = found && readFile(file, new TextDecoder().decode(found.bytes))
  if (!read || "error" in read) return null
  const contributors = (await contributorsOf(env, file)).map((c) => `<@${c.discord}>`)
  const source = webPage(env, `blob/main/${file}`)
  if (read.kind === "profile") return { name: read.name, maker: read.maker, status: read.status, contributors, file: source }
  const name = (file.split("/").pop() ?? "").replace(/\.yaml$/, "")
  const users = await env.DB.prepare(
    "SELECT DISTINCT p.thread FROM submissions s, json_each(s.imports) i JOIN posts p ON p.file = s.file WHERE s.state = 'live' AND i.value = ? AND s.file LIKE 'aircraft/%'",
  )
    .bind(name)
    .all<{ thread: string }>()
  return { name: read.name, usedBy: users.results.map((u) => `<#${u.thread}>`), contributors, file: source }
}

/** Whether `commit` holds `merge`, as `main`'s newest commit holds each merge before it. */
async function holds(env: Env, commit: string, merge: string): Promise<boolean> {
  if (commit === merge) return true
  const compared = await github<{ status: string }>(env, "GET", `${repo(env)}/compare/${merge}...${commit}`)
  return compared.status === "ahead" || compared.status === "identical"
}

/**
 * A pull request: one merged however it came counts as approved, so the user, as the
 * repository's admin, can merge on GitHub; one opened from outside the bot and the core team that
 * changes a profile or module is closed with a comment that points to the extension.
 */
async function pull(env: Env, { action, number, pull_request: pr }: Pull): Promise<void> {
  if (action === "closed" && pr.merged) {
    const row = await env.DB.prepare("SELECT id, state FROM submissions WHERE branch = ?").bind(pr.head.ref).first<{ id: string; state: string }>()
    if (!row) return
    await env.DB.prepare("UPDATE submissions SET merge = COALESCE(merge, ?) WHERE id = ?").bind(pr.merge_commit_sha, row.id).run()
    if (row.state === "waiting" || row.state === "stale") {
      await env.DB.prepare("UPDATE submissions SET state = 'approved', approved_version = version WHERE id = ?").bind(row.id).run()
      await editCard(env, row.id)
    }
    return
  }
  if (action !== "opened" || pr.user.type === "Bot" || CORE_TEAM.includes(pr.author_association)) return
  const files = await github<{ filename: string }[]>(env, "GET", `${repo(env)}/pulls/${number}/files?per_page=100`)
  if (!files.some((f) => f.filename.startsWith("aircraft/") || f.filename.startsWith("modules/"))) return
  await github(env, "POST", `${repo(env)}/issues/${number}/comments`, {
    body: "Profiles change through Dual Input's profile extension, which sends each change to its post on Dual Input's Discord server, where it's talked over and approved. https://docs.dualinput.app/profile-authors says how to set it up.",
  })
  await github(env, "PATCH", `${repo(env)}/pulls/${number}`, { state: "closed" })
}

/**
 * `main` moved: each waiting submission whose file `main` changed goes outdated, since only a
 * change from outside the submissions can touch a file one holds, and each other waiting
 * submission moves onto the new `main`, so its checks run against what's there now. A profile or
 * module removed from `main` is taken out.
 */
async function pushed(env: Env, push: Push): Promise<void> {
  if (push.ref !== "refs/heads/main") return
  const waiting = await env.DB.prepare("SELECT * FROM submissions WHERE state IN ('waiting', 'stale')").all<SubmissionRow>()
  for (const row of waiting.results) {
    const live = await fileAt(env, row.file, push.after)
    if ((live?.hash ?? null) !== row.base) {
      if (row.state === "stale") continue
      await env.DB.prepare("UPDATE submissions SET state = 'stale' WHERE id = ?").bind(row.id).run()
    } else {
      if (row.state !== "waiting") continue
      const file = await fileAt(env, row.file, row.branch)
      if (!file) continue
      const author = await env.DB.prepare("SELECT name FROM accounts WHERE id = ?").bind(row.submitter).first<{ name: string }>()
      const commit = await commitFile(env, { parent: push.after, path: row.file, content: new TextDecoder().decode(file.bytes), message: row.description, author: author?.name ?? "someone" })
      await setBranch(env, row.branch, commit, false)
      await env.DB.prepare("UPDATE submissions SET head = ?, checks = 'running' WHERE id = ?").bind(commit, row.id).run()
    }
    await editCard(env, row.id)
  }
  const removed = new Set(push.commits.flatMap((c) => c.removed))
  for (const c of push.commits) for (const file of [...c.added, ...c.modified]) removed.delete(file)
  for (const file of removed) if (file.startsWith("aircraft/") || file.startsWith("modules/")) await takenOut(env, file, push.before)
}

/**
 * A live profile or module taken out of the repository: its summary says so, with its contributors
 * and its last version, its followers are pinged, since pilots who fly it lose it, and its post
 * ends with the Closed tag, the bot's own bell taken off.
 */
async function takenOut(env: Env, file: string, before: string): Promise<void> {
  const post = await postOf(env, file)
  const last = await fileAt(env, file, before)
  const read = last && readFile(file, new TextDecoder().decode(last.bytes))
  if (!post || !read || "error" in read) return
  const contributors = (await contributorsOf(env, file)).map((c) => `<@${c.discord}>`)
  const source = webPage(env, `blob/${before}/${file}`)
  const view: SummaryView =
    read.kind === "profile" ? { name: read.name, maker: read.maker, status: read.status, contributors, file: source, notLive: "removed" } : { name: read.name, usedBy: [], contributors, file: source, notLive: "removed" }
  await reopen(env, post.thread)
  await discord(env, "PATCH", `/channels/${post.thread}/messages/${post.thread}`, summaryMessage(view))
  const followers = await followersRole(env, post, postTitle(view))
  await discord(env, "POST", `/channels/${post.thread}/messages`, removedMessage({ followers }))
  await discord(env, "DELETE", `/channels/${post.thread}/messages/${post.thread}/reactions/${encodeURIComponent(BELL)}/@me`)
  await discord(env, "PATCH", `/channels/${post.thread}`, { applied_tags: [env.DISCORD_CLOSED_TAG], archived: true })
}

/** A comment on a submission's pull request, brought into its post, with the lines it's on for a comment on lines. */
async function comment(env: Env, { action, issue, pull_request, comment: said }: Comment): Promise<void> {
  const number = pull_request?.number ?? (issue?.pull_request ? issue.number : undefined)
  if (action !== "created" || number === undefined || said.user.type === "Bot") return
  const row = await env.DB.prepare("SELECT id FROM submissions WHERE pull = ?").bind(number).first<{ id: string }>()
  const submission = row && (await submissionOf(env, row.id))
  const post = submission && (await postOf(env, submission.file))
  if (!post) return
  let on: { path: string; lines: string; diff: string } | undefined
  if (said.path && said.line && said.diff_hunk) {
    const first = said.start_line ?? said.line
    const count = said.line - first + 1
    on = { path: said.path, lines: count > 1 ? `lines ${first}–${said.line}` : `line ${said.line}`, diff: said.diff_hunk.split("\n").slice(-count).join("\n") }
  }
  await reopen(env, post.thread)
  await discord(env, "POST", `/channels/${post.thread}/messages`, commentMessage({ author: said.user.login, body: said.body, on }))
}

/** Whether `signature`, GitHub's `sha256=` header, is the HMAC-SHA256 of `body` with the webhook's secret. */
async function signed(secret: string, body: string, signature: string): Promise<boolean> {
  const sent = /^sha256=([0-9a-f]{64})$/.exec(signature)?.[1]
  if (!sent || !secret) return false
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"])
  const bytes = Uint8Array.from(sent.match(/../g) ?? [], (b) => parseInt(b, 16))
  return crypto.subtle.verify("HMAC", key, bytes, new TextEncoder().encode(body))
}
