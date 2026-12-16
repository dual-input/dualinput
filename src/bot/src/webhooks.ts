// GitHub's webhooks from the profiles' repository, which move a submission on after its card's
// buttons: CI's checks of its pull request, a merge or a close however it came, a publish of `main`
// that takes merged submissions live, `main` moving, which rebases or outdates the waiting ones and
// takes a removed profile out or follows a renamed one, comments and reviews, and pull requests
// from outside the bot (record/areas/profiles/09-getting-and-submitting.md, "Going live", "The bot's requests").

import { memberRole } from "./followers.ts"
import { commitFile, compared, fileAt, github, mainHead, repo, setBranch, webPage } from "./github.ts"
import type { Env } from "./index.ts"
import { liveView, postOf, reopen } from "./posts.ts"
import { readFile } from "./profile-file.ts"
import { postTitle, summaryMessage, type SummaryView } from "./profiles/summary.ts"
import { commentMessage } from "./profiles/updates.ts"
import { discord } from "./rest.ts"
import { creditedOf } from "./contributors.ts"
import { PEOPLE } from "./people.ts"
import { send } from "./steps.ts"
import { CHANGEABLE, editCard, end, openFor, type SubmissionRow, submissionOf } from "./submissions.ts"

/**
 * The jobs of the profiles' CI that the bot follows, by the names their workflow gives them: the
 * check a pull request runs, and the publish a push to `main` runs. The profiles repository's
 * `.github/workflows/ci.yml` names the same jobs, so change both together.
 */
const CHECK_JOB = "Build and check every profile"
const PUBLISH_JOB = "Publish to profiles.dualinput.app"

/** Who may open a pull request that changes a profile besides the bot: the repository's owner, its organization's members, and its collaborators. */
const CORE_TEAM = ["OWNER", "MEMBER", "COLLABORATOR"]

/**
 * A webhook, once its signature checks out against the secret the GitHub App was given. The work
 * runs after the answer, since GitHub waits 10s for one, and a call to GitHub or Discord that waits
 * out a rate limit can take longer.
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
type Pull = { action: string; number: number; pull_request: { merged: boolean; merge_commit_sha: string | null; head: { ref: string }; user: { type: string }; author_association: string }; sender: { login: string } }
type Push = { ref: string; before: string; after: string; commits: { added: string[]; removed: string[]; modified: string[] }[] }
type Comment = { action: string; issue?: { number: number; pull_request?: unknown }; pull_request?: { number: number }; comment: { body: string; user: { login: string; type: string }; path?: string; line?: number | null; start_line?: number | null; diff_hunk?: string } }
type Review = { action: string; pull_request: { number: number }; review: { body: string | null; state: string; user: { login: string; type: string } } }

async function handle(env: Env, event: string, payload: unknown): Promise<void> {
  if (event === "workflow_job") return job(env, payload as Job)
  if (event === "pull_request") return pull(env, payload as Pull)
  if (event === "push") return pushed(env, payload as Push)
  if (event === "issue_comment" || event === "pull_request_review_comment") return comment(env, payload as Comment)
  if (event === "pull_request_review") return review(env, payload as Review)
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
  const merged = await env.DB.prepare("SELECT id FROM submissions WHERE state IN ('approved', 'unpublished') AND merge IS NOT NULL").all<{ id: string }>()
  await send(
    env,
    merged.results.map((row) => ({ kind: "publish", submission: row.id, commit: run.head_sha, passed })),
  )
}

/**
 * A publish step: a publish builds `main`'s newest commit, `commit`, so it publishes the
 * submission's merge if that commit holds it, which takes the submission live, or, when the
 * publish failed, marks it unpublished until one succeeds.
 */
export async function published(env: Env, id: string, commit: string, passed: boolean): Promise<void> {
  const row = await submissionOf(env, id)
  if (!row?.merge || (row.state !== "approved" && row.state !== "unpublished")) return
  if (!(await holds(env, commit, row.merge))) return
  if (passed) return goLive(env, row)
  if (row.state !== "approved") return
  await env.DB.prepare("UPDATE submissions SET state = 'unpublished' WHERE id = ?").bind(row.id).run()
  await editCard(env, row.id)
}

/**
 * A submission gone live: its card says so, its submitter becomes a contributor, given the Profile
 * developer role at their first, its post's summary shows the live file, a ping step pings its
 * followers, and a card step redraws each profile that waited for this module.
 */
async function goLive(env: Env, row: SubmissionRow): Promise<void> {
  const taken = await env.DB.prepare("UPDATE submissions SET state = 'live' WHERE id = ? AND state IN ('approved', 'unpublished')").bind(row.id).run()
  if (!taken.meta.changes) return
  await env.DB.prepare("INSERT OR IGNORE INTO contributions (submission, file, account, merged) VALUES (?, ?, ?, ?)").bind(row.id, row.file, row.submitter, Date.now()).run()
  // Their first change to go live is when what they picked before it has something to sign.
  await send(env, [{ kind: "person", account: row.submitter }])
  const submitter = await env.DB.prepare("SELECT discord, (SELECT COUNT(*) FROM contributions WHERE account = ?1) AS merges FROM accounts WHERE id = ?1").bind(row.submitter).first<{ discord: string; merges: number }>()
  if (submitter?.merges === 1) await memberRole(env, "PUT", submitter.discord, env.DISCORD_DEVELOPER_ROLE)
  await editCard(env, row.id)
  const post = await postOf(env, row.file)
  const view = await liveView(env, row.file)
  if (post && view) {
    await env.DB.prepare("UPDATE posts SET ended = 0 WHERE thread = ?").bind(post.thread).run()
    await discord(env, "PATCH", `/channels/${post.thread}`, { name: postTitle(view), applied_tags: [], archived: false })
    await discord(env, "PATCH", `/channels/${post.thread}/messages/${post.thread}`, summaryMessage(view))
    await send(env, [{ kind: "ping", file: row.file, title: postTitle(view), update: "live" }])
  }
  if (row.file.startsWith("modules/")) {
    const name = (row.file.split("/").pop() ?? "").replace(/\.yaml$/, "")
    const waiting = await env.DB.prepare("SELECT s.id FROM submissions s, json_each(s.imports) i WHERE s.state = 'waiting' AND i.value = ?").bind(name).all<{ id: string }>()
    await send(
      env,
      waiting.results.map((dependent) => ({ kind: "card", submission: dependent.id })),
    )
  }
}

/** Whether `commit` holds `merge`, as `main`'s newest commit holds each merge before it. */
async function holds(env: Env, commit: string, merge: string): Promise<boolean> {
  if (commit === merge) return true
  const between = await compared(env, merge, commit)
  return between?.status === "ahead" || between?.status === "identical"
}

/**
 * A pull request: one merged however it came counts as approved, so the user, as the
 * repository's admin, can merge on GitHub; a waiting submission's closed on GitHub ends it as a
 * reviewer's Close does; one opened from outside the bot and the core team that changes a profile
 * or module is closed with a comment that points to the extension.
 */
async function pull(env: Env, { action, number, pull_request: pr, sender }: Pull): Promise<void> {
  // A submission is found by its pull request's number, never by its branch's name, since anyone can open a pull request
  // from a fork whose branch has a submission's name, and the bot closes such a pull request itself when it changes a profile.
  // The bot's own Withdraw and Close end a submission before they close its pull request, so their close finds none waiting.
  if (action === "closed" && !pr.merged) {
    const row = await env.DB.prepare(`SELECT * FROM submissions WHERE pull = ? AND state IN (${CHANGEABLE.map((s) => `'${s}'`).join(", ")})`).bind(number).first<SubmissionRow>()
    if (row) await end(env, row, "closed", null, `Closed on GitHub by ${sender.login}.`)
    return
  }
  if (action === "closed" && pr.merged) {
    const row = await env.DB.prepare("SELECT id, state FROM submissions WHERE pull = ?").bind(number).first<{ id: string; state: string }>()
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
 * `main` moved: a rebase step for each waiting submission, a rename step for each profile or module whose file was
 * renamed, and a removal step for each one taken out. A push's event lists a renamed file as one removed and one added,
 * so the comparison of the push's two commits, where GitHub marks renames, tells the two apart. A push that rewrote the
 * history has no such comparison, so it follows no rename, and a file it lists as removed is one only if `before` held it,
 * which its step checks. A push of people.yaml alone changes no profile, so nothing waiting has to be checked again.
 */
async function pushed(env: Env, push: Push): Promise<void> {
  if (push.ref !== "refs/heads/main") return
  const changed = push.commits.flatMap((c) => [...c.added, ...c.removed, ...c.modified])
  if (changed.length && changed.every((file) => file === PEOPLE)) return
  const waiting = await env.DB.prepare("SELECT id FROM submissions WHERE state = 'waiting'").all<{ id: string }>()
  const removed = new Set(push.commits.flatMap((c) => c.removed))
  for (const c of push.commits) for (const file of [...c.added, ...c.modified]) removed.delete(file)
  const profiles = [...removed].filter((file) => file.startsWith("aircraft/") || file.startsWith("modules/"))
  const renames = new Map<string, string>()
  if (profiles.length) {
    const between = await compared(env, push.before, push.after)
    // A file moved between aircraft/ and modules/ changes kind, and with it its forum, so it counts as taken out and new.
    const folder = (file: string) => file.slice(0, file.indexOf("/"))
    for (const f of between?.files ?? []) if (f.status === "renamed" && f.previous_filename && profiles.includes(f.previous_filename) && folder(f.filename) === folder(f.previous_filename)) renames.set(f.previous_filename, f.filename)
  }
  await send(env, [
    ...waiting.results.map((row) => ({ kind: "rebase", submission: row.id }) as const),
    ...[...renames].map(([from, to]) => ({ kind: "rename", from, to }) as const),
    ...profiles.filter((file) => !renames.has(file)).map((file) => ({ kind: "removal", file, before: push.before }) as const),
  ])
}

/**
 * A rename step, for a live profile or module whose file the core team renamed: its post, followers' role, contributions,
 * and submissions move to the new path, and its summary is drawn from the file there, so its followers aren't told
 * pilots lose a profile they keep, and its contributors keep their credit and their right to approve. A submission
 * waiting on the old path has no file left to change, so it closes first, saying where the file went. An ended post
 * already at the new path, from a first submission there that never went live, gives way to the renamed file's.
 */
export async function renamed(env: Env, from: string, to: string): Promise<void> {
  const open = await openFor(env, from)
  if (open && CHANGEABLE.includes(open.state)) await end(env, open, "closed", null, `Its file was renamed to ${to}, so send the changes again from there.`)
  await env.DB.batch([
    env.DB.prepare("DELETE FROM posts WHERE file = ? AND ended = 1").bind(to),
    env.DB.prepare("UPDATE OR IGNORE posts SET file = ? WHERE file = ?").bind(to, from),
    env.DB.prepare("UPDATE contributions SET file = ? WHERE file = ?").bind(to, from),
    env.DB.prepare("UPDATE OR IGNORE submissions SET file = ? WHERE file = ?").bind(to, from),
  ])
  const post = await postOf(env, to)
  const view = await liveView(env, to)
  if (!post || !view) return
  await reopen(env, post.thread)
  await discord(env, "PATCH", `/channels/${post.thread}`, { name: postTitle(view) })
  await discord(env, "PATCH", `/channels/${post.thread}/messages/${post.thread}`, summaryMessage(view))
}

/**
 * A rebase step, after `main` moved: a waiting submission whose file `main` changed goes outdated,
 * since only a change from outside the submissions can touch a file one holds, and otherwise it
 * moves onto `main`'s newest commit, so its checks run against what's there now. A step can run
 * after a later push's, so it reads `main` as it is when it runs, not as its push left it.
 */
export async function rebase(env: Env, id: string): Promise<void> {
  const row = await submissionOf(env, id)
  if (row?.state !== "waiting") return
  const main = await mainHead(env)
  const live = await fileAt(env, row.file, main)
  if ((live?.hash ?? null) !== row.base) {
    await env.DB.prepare("UPDATE submissions SET state = 'stale' WHERE id = ? AND version = ?").bind(row.id, row.version).run()
  } else {
    const file = await fileAt(env, row.file, row.head ?? row.branch)
    if (!file) return
    const author = await env.DB.prepare("SELECT name FROM accounts WHERE id = ?").bind(row.submitter).first<{ name: string }>()
    // A byte-order mark stays in the text, so the rebase commits the file its submitter sent.
    const content = new TextDecoder("utf-8", { ignoreBOM: true }).decode(file.bytes)
    const commit = await commitFile(env, { parent: main, path: row.file, content, message: row.description, author: { id: row.submitter, name: author?.name ?? "someone" } })
    await setBranch(env, row.branch, commit, false)
    const taken = await env.DB.prepare("UPDATE submissions SET head = ?, checks = 'running' WHERE id = ? AND version = ?").bind(commit, row.id, row.version).run()
    // A new version that came while this step ran had its commit replaced by this one, the old
    // version's, so the branch goes back to the new version's.
    if (!taken.meta.changes) {
      const newer = await submissionOf(env, id)
      if (newer?.head) await setBranch(env, row.branch, newer.head, false)
      return
    }
  }
  await editCard(env, row.id)
}

/**
 * A removal step, for a live profile or module taken out of the repository: its summary says so,
 * with its contributors and its last version, and a ping step pings its followers, since pilots
 * who fly it lose it, then ends its post with the Closed tag, the bot's own bell taken off.
 */
export async function takenOut(env: Env, file: string, before: string): Promise<void> {
  const post = await postOf(env, file)
  const last = await fileAt(env, file, before)
  const read = last && readFile(file, new TextDecoder().decode(last.bytes))
  if (!post || !read || "error" in read) return
  const contributors = await creditedOf(env, file)
  const source = webPage(env, `blob/${before}/${file}`)
  const view: SummaryView =
    read.kind === "profile" ? { name: read.name, maker: read.maker, status: read.status, contributors, file: source, notLive: "removed" } : { name: read.name, maker: read.maker, usedBy: [], contributors, file: source, notLive: "removed" }
  await reopen(env, post.thread)
  await discord(env, "PATCH", `/channels/${post.thread}/messages/${post.thread}`, summaryMessage(view))
  await send(env, [{ kind: "ping", file, title: postTitle(view), update: "removed" }])
}

/** A comment on a submission's pull request, brought into its post, with the lines it's on for a comment on lines. */
async function comment(env: Env, { action, issue, pull_request, comment: said }: Comment): Promise<void> {
  const number = pull_request?.number ?? (issue?.pull_request ? issue.number : undefined)
  if (action !== "created" || number === undefined || said.user.type === "Bot") return
  let on: { path: string; lines: string; diff: string } | undefined
  if (said.path && said.line && said.diff_hunk) {
    const first = said.start_line ?? said.line
    const count = said.line - first + 1
    on = { path: said.path, lines: count > 1 ? `lines ${first}–${said.line}` : `line ${said.line}`, diff: said.diff_hunk.split("\n").slice(-count).join("\n") }
  }
  await intoPost(env, number, commentMessage({ author: said.user.login, body: said.body, on }))
}

/**
 * A review's own words on a submission's pull request, brought into its post as a comment's are. A review's comments on
 * lines come as comments of their own, and a review with no words of its own, as an approval often is, brings nothing.
 */
async function review(env: Env, { action, pull_request: { number }, review: said }: Review): Promise<void> {
  if (action !== "submitted" || !said.body?.trim() || said.user.type === "Bot") return
  await intoPost(env, number, commentMessage({ author: said.user.login, body: said.body, asksForChanges: said.state === "changes_requested" }))
}

/** Posts `message` in the post of the submission whose pull request is `number`, if it's one of the bot's. */
async function intoPost(env: Env, number: number, message: ReturnType<typeof commentMessage>): Promise<void> {
  const row = await env.DB.prepare("SELECT id FROM submissions WHERE pull = ?").bind(number).first<{ id: string }>()
  const submission = row && (await submissionOf(env, row.id))
  const post = submission && (await postOf(env, submission.file))
  if (!post) return
  await reopen(env, post.thread)
  await discord(env, "POST", `/channels/${post.thread}/messages`, message)
}

/** Whether `signature`, GitHub's `sha256=` header, is the HMAC-SHA256 of `body` with the webhook's secret. */
async function signed(secret: string, body: string, signature: string): Promise<boolean> {
  const sent = /^sha256=([0-9a-f]{64})$/.exec(signature)?.[1]
  if (!sent || !secret) return false
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"])
  const bytes = Uint8Array.from(sent.match(/../g) ?? [], (b) => parseInt(b, 16))
  return crypto.subtle.verify("HMAC", key, bytes, new TextEncoder().encode(body))
}
