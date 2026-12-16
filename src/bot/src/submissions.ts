// Submissions: an author's Submit, which the bot turns into a branch with one commit, a pull
// request, and a card in the profile's post; a new version from its submitter; and its ending by
// Withdraw (record/areas/profiles/09-getting-and-submitting.md, "Submitting"). The rest of a
// submission's life, its checks, approval, and going live, comes from the card's buttons and
// GitHub's webhooks.

import { MessageFlags } from "discord-api-types/v10"

import { type Account, accountOf, inServer } from "./accounts.ts"
import { type Contributor, contributorsOf } from "./contributors.ts"
import { commitFile, deleteBranch, fileAt, github, mainHead, repo, setBranch, webPage } from "./github.ts"
import { randomId } from "./ids.ts"
import type { Env } from "./index.ts"
import { endPost, livePost, openFirstPost, postLink, postOf, reopen } from "./posts.ts"
import { isSubmittable, moduleFile, type ReadFile, readFile } from "./profile-file.ts"
import { type CardState, type CardView, cardMessage, type CheckState, stageOf } from "./profiles/card.ts"
import { changesMessage } from "./profiles/updates.ts"
import type { ProfileStatus } from "./profiles/summary.ts"
import { discord } from "./rest.ts"

/** A submission as its row holds it. */
export type SubmissionRow = {
  id: string
  file: string
  name: string
  maker: string | null
  submitter: string
  state: CardState
  checks: CheckState
  description: string
  base: string | null
  adds: number
  branch: string
  pull: number | null
  head: string | null
  merge: string | null
  card: string | null
  version: number
  approved_version: number | null
  by: string | null
  reason: string | null
  paths: string
  imports: string
  created: number
}

/** The states in which a submission hasn't ended, and holds its file against any other. */
export const OPEN = ["waiting", "stale", "approved", "unpublished"] as const

/**
 * The states in which its submitter can still send a new version, before an approval merged it. The profile
 * extension's panel offers "Add changes" at these states' stages, `CHANGEABLE` in
 * src/apps/profile-extension/panel/src/changes.tsx, so change both together.
 */
export const CHANGEABLE: readonly CardState[] = ["waiting", "stale"]

/** The most an author's words may hold, well within what a card's text and a commit's message take. */
const DESCRIPTION_MAX = 2000

/** The largest file the bot takes, well past any profile's, and within what GitHub's API takes in one call. */
const FILE_MAX = 512 * 1024

const SQL_OPEN = `state IN (${OPEN.map((s) => `'${s}'`).join(", ")})`

/** Why the submitter's new version of an approved submission is refused. */
const APPROVED = "This submission was approved and is going live. Send your changes once it's live."

/** The open submission for `file`, if one holds it. */
export async function openFor(env: Env, file: string): Promise<SubmissionRow | null> {
  return env.DB.prepare(`SELECT * FROM submissions WHERE file = ? AND ${SQL_OPEN}`).bind(file).first<SubmissionRow>()
}

export async function submissionOf(env: Env, id: string): Promise<SubmissionRow | null> {
  return env.DB.prepare("SELECT * FROM submissions WHERE id = ?").bind(id).first<SubmissionRow>()
}

/**
 * The extension's Submit: the file, the hash of the version its author started from, none for a new
 * file, and their words. A file with another's submission waiting, or a starting version that isn't
 * the newest, is refused, so what goes live is what its submitter sent on top of what they saw.
 */
export async function submit(env: Env, request: Request): Promise<Response> {
  const account = await accountOf(env, request)
  if (!account) return refuse(401, "unlinked", "Link Discord first.")
  if (account.blocked) return refuse(403, "blocked", "This account can't submit.")
  if (!(await inServer(env, account.discord))) return refuse(403, "left", "Rejoin Dual Input's Discord to submit.")
  const sent = (await request.json().catch(() => null)) as { file?: unknown; content?: unknown; base?: unknown; description?: unknown } | null
  const file = sent?.file
  const content = sent?.content
  const base = sent?.base ?? null
  // Their words become a public commit's message, so every control character goes but the line breaks.
  const description = typeof sent?.description === "string" ? sent.description.replace(/[^\P{Cc}\n]/gu, "").trim() : ""
  if (typeof file !== "string" || !isSubmittable(file) || typeof content !== "string" || content.length > FILE_MAX || (base !== null && typeof base !== "string") || !description || description.length > DESCRIPTION_MAX) {
    return refuse(400, "unreadable", "The request didn't read.")
  }
  const read = readFile(file, content)
  if ("error" in read) return refuse(422, "unreadable-file", read.error)

  const open = await openFor(env, file)
  if (open && open.submitter !== account.id) return refuse(409, "waiting", "Someone else's submission of this file is waiting.", { card: await cardLink(env, open) })
  if (open && !CHANGEABLE.includes(open.state)) return refuse(409, "approved", APPROVED)
  const main = await mainHead(env)
  const live = await fileAt(env, file, main)
  if ((live?.hash ?? null) !== base) return refuse(409, "outdated", "The file changed since you started working on it.", { newest: live?.hash ?? null })

  const change = { file, content, base, description, read, main, adds: live === null }
  const row = open ? await newVersion(env, account, open, change) : await newSubmission(env, account, change)
  return Response.json({ submission: row.id, card: await cardLink(env, row) })
}

type Change = { file: string; content: string; base: string | null; description: string; read: ReadFile; main: string; adds: boolean }

/**
 * A file's first open submission: its row first, which holds the file against a second Submit that
 * arrives meanwhile, then its branch, pull request, post, and card. When a step fails, what the
 * steps before it made is undone, so a failed Submit leaves nothing behind but a post it found.
 */
async function newSubmission(env: Env, account: Account, change: Change): Promise<SubmissionRow> {
  const id = randomId()
  const branch = `submission/${id}`
  const { read } = change
  try {
    await env.DB.prepare(
      "INSERT INTO submissions (id, file, name, maker, submitter, state, checks, description, base, adds, branch, version, paths, imports, created) VALUES (?, ?, ?, ?, ?, 'waiting', 'running', ?, ?, ?, ?, 1, ?, ?, ?)",
    )
      .bind(id, change.file, read.name, read.kind === "profile" ? read.maker : null, account.id, change.description, change.base, change.adds ? 1 : 0, branch, JSON.stringify(read.paths), JSON.stringify(read.imports), Date.now())
      .run()
  } catch (error) {
    if (String(error).includes("one_open_submission") || String(error).includes("UNIQUE")) throw new Refusal(409, "waiting", "Someone else's submission of this file is waiting.")
    throw error
  }
  let pull: number | null = null
  let made: string | null = null
  try {
    const commit = await commitFile(env, { parent: change.main, path: change.file, content: change.content, message: change.description, author: account })
    await setBranch(env, branch, commit, true)
    pull = (await github<{ number: number }>(env, "POST", `${repo(env)}/pulls`, { title: pullTitle(read, change.description), head: branch, base: "main", body: "Sent through Dual Input's submission bot." })).number
    const existing = await postOf(env, change.file)
    let thread: string
    if (change.adds) {
      const opened = await openFirstPost(env, change.file, read, branch)
      thread = opened.thread
      if (opened.made) made = thread
    } else {
      // A file that went live before the bot came gets its post now, if the daily check hasn't made it yet.
      const post = existing ?? (await livePost(env, change.file))
      if (!post) throw new Error(`the live file ${change.file} doesn't read, so it has no post`)
      thread = post.thread
      await reopen(env, thread)
    }
    await env.DB.prepare("UPDATE submissions SET pull = ?, head = ? WHERE id = ?").bind(pull, commit, id).run()
    const row = (await submissionOf(env, id)) as SubmissionRow
    const card = await discord<{ id: string }>(env, "POST", `/channels/${thread}/messages`, firstCard(await cardViewOf(env, row)))
    await env.DB.prepare("UPDATE submissions SET card = ? WHERE id = ?").bind(card.id, id).run()
    await github(env, "PATCH", `${repo(env)}/pulls/${pull}`, { body: pullBody(account.name, change.description, postLink(env, thread, card.id)) })
    return { ...row, card: card.id }
  } catch (error) {
    await env.DB.prepare("DELETE FROM submissions WHERE id = ?").bind(id).run()
    if (pull !== null) await github(env, "PATCH", `${repo(env)}/pulls/${pull}`, { state: "closed" }).catch(() => undefined)
    await deleteBranch(env, branch).catch(() => undefined)
    if (made) {
      await discord(env, "DELETE", `/channels/${made}`).catch(() => undefined)
      await env.DB.prepare("DELETE FROM posts WHERE thread = ?").bind(made).run()
    }
    throw error
  }
}

/**
 * A new version from the submitter: the branch's one commit replaced by one on `main`'s newest,
 * the card edited in place, and an update with their words in the post. An approval holds for the
 * version it was given, so this one waits for its own. An approval that came between the Submit's
 * read and this version's row takes it: the merge GitHub was asked for names the old commit, so it
 * refuses a branch this version moved, and this version is refused, as a Submit after it would be.
 */
async function newVersion(env: Env, account: Account, open: SubmissionRow, change: Change): Promise<SubmissionRow> {
  const { read } = change
  const commit = await commitFile(env, { parent: change.main, path: change.file, content: change.content, message: change.description, author: account })
  await setBranch(env, open.branch, commit, false)
  const taken = await env.DB.prepare(
    "UPDATE submissions SET state = 'waiting', checks = 'running', version = version + 1, description = ?, base = ?, head = ?, name = ?, maker = ?, paths = ?, imports = ? WHERE id = ? AND version = ? AND state IN ('waiting', 'stale')",
  )
    .bind(change.description, change.base, commit, read.name, read.kind === "profile" ? read.maker : null, JSON.stringify(read.paths), JSON.stringify(read.imports), open.id, open.version)
    .run()
  if (!taken.meta.changes) throw new Refusal(409, "approved", APPROVED)
  const row = (await submissionOf(env, open.id)) as SubmissionRow
  const post = await postOf(env, row.file)
  if (post && row.card) {
    await reopen(env, post.thread)
    await discord(env, "PATCH", `/channels/${post.thread}/messages/${row.card}`, cardMessage(await cardViewOf(env, row)))
    await discord(env, "POST", `/channels/${post.thread}/messages`, changesMessage({ submitter: `<@${account.discord}>`, description: change.description }))
    if (row.pull !== null) await github(env, "PATCH", `${repo(env)}/pulls/${row.pull}`, { body: pullBody(account.name, change.description, postLink(env, post.thread, row.card)) })
  }
  return row
}

/** The extension's Withdraw, by the submission's submitter, which ends it as the card's Withdraw does. */
export async function withdrawRequest(env: Env, request: Request, id: string): Promise<Response> {
  const account = await accountOf(env, request)
  if (!account) return refuse(401, "unlinked", "Link Discord first.")
  const row = await submissionOf(env, id)
  if (!row || row.submitter !== account.id) return refuse(403, "not-yours", "Only its submitter can withdraw a submission.")
  if (!CHANGEABLE.includes(row.state)) return refuse(409, "ended", "This submission isn't waiting.")
  await end(env, row, "withdrawn", account.discord)
  return Response.json({})
}

/**
 * Ends a waiting submission, withdrawn by its submitter or closed by a reviewer with their reason,
 * `by` naming who did it by their Discord account, or none for a close on GitHub, whose closer has none:
 * its pull request closes, its branch goes, its card says so, and a first submission's post ends,
 * since nothing of its profile is live and nothing waits.
 */
export async function end(env: Env, row: SubmissionRow, how: "withdrawn" | "closed", by: string | null, reason?: string): Promise<void> {
  await env.DB.prepare("UPDATE submissions SET state = ?, by = ?, reason = ? WHERE id = ?").bind(how, by, reason ?? null, row.id).run()
  if (row.pull !== null) await github(env, "PATCH", `${repo(env)}/pulls/${row.pull}`, { state: "closed" })
  await deleteBranch(env, row.branch)
  const ended = (await submissionOf(env, row.id)) as SubmissionRow
  const post = await postOf(env, row.file)
  if (!post) return
  await reopen(env, post.thread)
  if (row.card) await discord(env, "PATCH", `/channels/${post.thread}/messages/${row.card}`, cardMessage(await cardViewOf(env, ended)))
  if (row.adds && !(await fileAt(env, row.file, "main"))) await endPost(env, row.file, post.thread, readOf(row), how)
}

/**
 * The Waiting request: each open submission's file, the paths its variants cover, its submitter, its card, its stage as
 * the card says it, and its pull request, for the extension's checks as an author types and for its panel. A request
 * that carries an author's token marks their own submissions `mine`, so their panel shows each one's progress on any PC
 * they linked, where the rest are someone else's, which the panel keeps them from submitting over.
 */
export async function waiting(env: Env, request: Request): Promise<Response> {
  const account = await accountOf(env, request)
  const rows = await env.DB.prepare(
    `SELECT s.*, a.name AS submitter_name, p.thread FROM submissions s JOIN accounts a ON a.id = s.submitter LEFT JOIN posts p ON p.file = s.file WHERE s.${SQL_OPEN} ORDER BY s.created`,
  ).all<SubmissionRow & { submitter_name: string; thread: string | null }>()
  // A module whose own submission is open holds back the profiles that import it, as the card's "Waiting for modules" says.
  const open = new Set(rows.results.map((row) => row.file))
  return Response.json({
    waiting: rows.results.map((row) => ({
      submission: row.id,
      file: row.file,
      paths: JSON.parse(row.paths) as string[],
      submitter: row.submitter_name,
      card: row.thread && row.card ? postLink(env, row.thread, row.card) : null,
      stage: stageOf(row.state, row.checks, (JSON.parse(row.imports) as string[]).some((name) => open.has(moduleFile(name)))),
      pullRequest: row.pull === null ? null : webPage(env, `pull/${row.pull}`),
      mine: row.submitter === account?.id,
    })),
  })
}

/** The Version request: a submission's newest file, for "Open in VS Code". */
export async function version(env: Env, id: string): Promise<Response> {
  const row = await submissionOf(env, id)
  if (!row) return refuse(404, "unknown", "No submission has this ID.")
  if (!CHANGEABLE.includes(row.state)) return refuse(410, row.state, "This submission isn't waiting.")
  const found = await fileAt(env, row.file, row.branch)
  if (!found) return refuse(404, "unknown", "The submission's file isn't on its branch.")
  // A byte-order mark stays in the text, so the file the extension writes from it hashes as the one on the branch.
  return Response.json({ submission: row.id, file: row.file, content: new TextDecoder("utf-8", { ignoreBOM: true }).decode(found.bytes), base: row.base })
}

/** Draws a submission's card again from its row, opening its post first if Discord closed it. */
export async function editCard(env: Env, id: string): Promise<void> {
  const row = (await submissionOf(env, id)) as SubmissionRow
  const post = await postOf(env, row.file)
  if (!post || !row.card) return
  await reopen(env, post.thread)
  await discord(env, "PATCH", `/channels/${post.thread}/messages/${row.card}`, cardMessage(await cardViewOf(env, row)))
}

/** What a submission's card shows, from its row and the tables it names. */
export async function cardViewOf(env: Env, row: SubmissionRow): Promise<CardView> {
  const mention = async (account: string | null) => {
    if (!account) return undefined
    const found = await env.DB.prepare("SELECT discord FROM accounts WHERE id = ?").bind(account).first<{ discord: string }>()
    return found ? `<@${found.discord}>` : undefined
  }
  const imports = JSON.parse(row.imports) as string[]
  const waitingModules = imports.length
    ? (
        await env.DB.prepare(`SELECT p.thread FROM submissions s JOIN posts p ON p.file = s.file WHERE s.${SQL_OPEN} AND s.file IN (${imports.map(() => "?").join(", ")})`)
          .bind(...imports.map(moduleFile))
          .all<{ thread: string }>()
      ).results.map((p) => `<#${p.thread}>`)
    : []
  return {
    id: row.id,
    state: row.state,
    description: row.description,
    submitter: (await mention(row.submitter)) ?? "someone",
    adds: Boolean(row.adds),
    approvers: await approversOf(env, row),
    check: row.checks,
    modules: waitingModules.length ? waitingModules : undefined,
    by: row.by ? `<@${row.by}>` : undefined,
    reason: row.reason ?? undefined,
    changes: webPage(env, `pull/${row.pull}/files`),
    checks: webPage(env, `pull/${row.pull}/checks`),
    open: `${env.BOT_ADDRESS}/open/${row.id}`,
  }
}

/**
 * The contributors who may approve a change to a submission's file, besides reviewers, who approve
 * anything: everyone with a change merged into the file, its submitter only when they submitted
 * the file first, and nobody blocked (record/areas/profiles/09-getting-and-submitting.md,
 * "Approving"). A new profile or module needs a reviewer, so this holds for a change alone. The
 * card's list and Approve's check both read it.
 */
export async function approvingContributors(env: Env, row: SubmissionRow): Promise<Contributor[]> {
  const contributors = await contributorsOf(env, row.file)
  const first = contributors[0]?.first
  return contributors.filter((c) => !c.blocked && (c.account !== row.submitter || c.account === first))
}

/** Who can approve a submission, each as a mention, the Reviewer role first. */
export async function approversOf(env: Env, row: SubmissionRow): Promise<string[]> {
  const reviewers = `<@&${env.DISCORD_REVIEWER_ROLE}>`
  if (row.adds) return [reviewers]
  return [reviewers, ...(await approvingContributors(env, row)).map((c) => `<@${c.discord}>`)]
}

/** A card's first posting: silent, so the approvers it mentions see the mention without a sound or a push, as edits never ping. */
function firstCard(view: CardView) {
  const message = cardMessage(view)
  return { ...message, flags: MessageFlags.IsComponentsV2 | MessageFlags.SuppressNotifications, allowed_mentions: { parse: ["users", "roles"] } }
}

/** A Discord link to a submission's card, in its file's post, or none before the card is posted. */
export async function cardLink(env: Env, row: SubmissionRow): Promise<string | null> {
  const post = row.card ? await postOf(env, row.file) : null
  return post && row.card ? postLink(env, post.thread, row.card) : null
}

/** A submission's file as its row remembers it, enough to show its post's summary once it ends. */
function readOf(row: SubmissionRow): ReadFile {
  const lists = { imports: JSON.parse(row.imports) as string[], paths: JSON.parse(row.paths) as string[] }
  // A summary of a profile that never went live shows no status, so any stands in.
  return row.maker !== null ? { kind: "profile", name: row.name, maker: row.maker, status: "partial" satisfies ProfileStatus, ...lists } : { kind: "module", name: row.name, ...lists }
}

/** The pull request's title: what it's for, then the first line of its submitter's words, cut to fit GitHub's list. */
function pullTitle(read: ReadFile, description: string): string {
  const what = read.kind === "profile" ? `${read.name} · ${read.maker}` : read.name
  const line = description.split("\n")[0] ?? ""
  return `${what}: ${line.length > 72 ? `${line.slice(0, 71)}…` : line}`
}

/**
 * The pull request's description: who submitted it, since the bot's account opens it, a link to its card, where the talk
 * happens, and their words for the newest version, quoted. GitHub notifies the account an "@name" in a description names,
 * so a zero-width space follows each "@", and a submitter's thanks to "@Mia" on Discord doesn't ping a stranger on GitHub.
 */
function pullBody(submitter: string, description: string, card: string): string {
  const words = description
    .replaceAll("@", "@​")
    .split("\n")
    .map((line) => `> ${line}`.trimEnd())
    .join("\n")
  return `Submitted by **${submitter}** on Dual Input's Discord, where it's talked over and approved: ${card}.\n\n${words}`
}

/** A refusal the extension shows its author: its kind, which the extension acts on, and a sentence for the author. */
export class Refusal extends Error {
  readonly status: number
  readonly kind: string
  readonly extra: Record<string, unknown>
  constructor(status: number, kind: string, message: string, extra: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.kind = kind
    this.extra = extra
  }
}

function refuse(status: number, kind: string, message: string, extra: Record<string, unknown> = {}): Response {
  return Response.json({ error: kind, message, ...extra }, { status })
}

/** The answer to a Refusal thrown deep in a request, or none for any other error. */
export function refusalAnswer(error: unknown): Response | null {
  return error instanceof Refusal ? refuse(error.status, error.kind, error.message, error.extra) : null
}
