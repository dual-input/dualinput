// The submission bot's requests, as the extension makes them (record/areas/profiles/09-getting-and-submitting.md, "The
// bot's requests"): Waiting, which every submission still open; Changes, whose submissions to a file went live since the
// author started; Submit, Withdraw, and Version; Token, which trades linking's one-time code for the token each other
// request carries and the account's contributor name; and Me, which gives that name again, after a rename. A refusal
// comes back as the bot's kind and sentence, since the extension acts on its kind. It imports nothing of VS Code's, so
// Node's test runner tests it against a fake bot.

import { randomBytes } from "node:crypto"

import type { Stage } from "../../panel/src/view.ts"
import type { Fetch } from "./site.ts"

/**
 * The submission bot. `BOT_ADDRESS` in src/bot/wrangler.jsonc and `BOT` in src/docs-site/lib/paths.ts name the same
 * address, so change all three together.
 */
export const BOT = "https://bot.dualinput.app"

/**
 * A submission that hasn't ended, as the Waiting request lists it: its file, the paths its variants cover, its submitter's
 * display name, its card on Discord, which is null for the moment before the bot posts it, its stage, its pull request,
 * and whether it's the author's own, which the bot says from the token the request carries.
 */
export type Waiting = { submission: string; file: string; paths: string[]; submitter: string; card: string | null; stage: Stage; pullRequest: string | null; mine: boolean }

/** A submission's newest file, as the Version request gives it for "Open in VS Code", with the hash it started from. */
export type Version = { submission: string; file: string; content: string; base: string | null }

/** The bot's refusal: its kind, such as `outdated`, and its sentence for the author. */
export type Refusal = { kind: string; message: string }

export type Answer<T> = { ok: true; value: T } | { ok: false; refusal: Refusal }

const STAGES: readonly Stage[] = ["modules", "checking", "checks-failed", "waiting", "outdated", "approved", "publish-failed"]

/** The bot's requests, each with the author's token when they've linked, from `token`. */
export class Bot {
  private readonly fetch: Fetch
  private readonly token: () => Promise<string | undefined>
  readonly address: string

  constructor(fetch: Fetch, token: () => Promise<string | undefined>, address = BOT) {
    this.fetch = fetch
    this.token = token
    this.address = address
  }

  /**
   * The page that starts linking Discord in the browser, which hands the code back through a `vscode://` link, for the
   * linking whose nonce is `nonce`.
   */
  linkPage(nonce: string): string {
    return `${this.address}/v1/link?${new URLSearchParams({ nonce })}`
  }

  async waiting(): Promise<Waiting[]> {
    const answer = await this.ask<{ waiting?: unknown }>("GET", "/v1/waiting")
    if (!answer.ok) throw new Error(answer.refusal.message)
    const list = Array.isArray(answer.value.waiting) ? (answer.value.waiting as Partial<Waiting>[]) : []
    return list.flatMap((one) =>
      typeof one.submission === "string" && typeof one.file === "string"
        ? [
            {
              submission: one.submission,
              file: one.file,
              paths: Array.isArray(one.paths) ? one.paths.filter((path) => typeof path === "string") : [],
              submitter: typeof one.submitter === "string" ? one.submitter : "someone",
              card: typeof one.card === "string" ? one.card : null,
              stage: STAGES.includes(one.stage as Stage) ? (one.stage as Stage) : "waiting",
              pullRequest: typeof one.pullRequest === "string" ? one.pullRequest : null,
              mine: one.mine === true,
            },
          ]
        : [],
    )
  }

  /** The display names of whose submissions to `file` went live since the version whose hash is `since`, or since nothing, oldest first. */
  async changes(file: string, since: string | null): Promise<string[]> {
    const query = new URLSearchParams({ file, ...(since ? { since } : {}) })
    const answer = await this.ask<{ by?: unknown }>("GET", `/v1/changes?${query}`)
    if (!answer.ok) throw new Error(answer.refusal.message)
    return Array.isArray(answer.value.by) ? answer.value.by.filter((name): name is string => typeof name === "string") : []
  }

  /** Opens a submission of `file`, or sends a new version of the author's own, from the version whose hash is `base`. */
  submit(sent: { file: string; content: string; base: string | null; description: string }): Promise<Answer<{ submission: string; card: string | null }>> {
    return this.ask("POST", "/v1/submissions", sent)
  }

  withdraw(submission: string): Promise<Answer<unknown>> {
    return this.ask("POST", `/v1/submissions/${encodeURIComponent(submission)}/withdraw`, {})
  }

  version(submission: string): Promise<Answer<Version>> {
    return this.ask("GET", `/v1/submissions/${encodeURIComponent(submission)}`)
  }

  /**
   * Trades linking's one-time code, with the nonce the linking started with, for the author's token and their contributor
   * name, or null for a bot that gave none.
   */
  async trade(code: string, nonce: string): Promise<{ token: string; name: string | null }> {
    const answer = await this.ask<{ token?: unknown; name?: unknown }>("POST", "/v1/token", { code, nonce })
    if (!answer.ok) throw new Error(answer.refusal.message)
    if (typeof answer.value.token !== "string") throw new Error("the bot gave no token")
    return { token: answer.value.token, name: typeof answer.value.name === "string" ? answer.value.name : null }
  }

  /** The contributor name of the account the author's token belongs to, which `/profiles name` changes. */
  async me(): Promise<Answer<string>> {
    const answer = await this.ask<{ name?: unknown }>("GET", "/v1/me")
    if (!answer.ok) return answer
    if (typeof answer.value.name !== "string") throw new Error("the bot gave no name")
    return { ok: true, value: answer.value.name }
  }

  /**
   * One request, with the token when there is one. An answer of 400 or more is a refusal, in the bot's words, and one
   * that isn't the bot's, as from a proxy, says its status; a failure to reach the bot throws.
   */
  private async ask<T>(method: string, route: string, body?: unknown): Promise<Answer<T>> {
    const token = await this.token()
    const answer = await this.fetch(`${this.address}${route}`, {
      method,
      headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const read = (await answer.json().catch(() => null)) as Record<string, unknown> | null
    if (answer.ok) return { ok: true, value: (read ?? {}) as T }
    const kind = typeof read?.error === "string" ? read.error : `status-${answer.status}`
    const message = typeof read?.message === "string" ? read.message : typeof read?.error === "string" ? read.error : `The bot answered ${answer.status}.`
    return { ok: false, refusal: { kind, message } }
  }
}

/**
 * How long a linking lasts, from the bot's page to the trade of its code. `LINKING_LASTS_MS` in src/bot/src/link.ts
 * holds the bot's own linkings as long, so change both together.
 */
const LINKING_LASTS_MS = 30 * 60_000

/**
 * A linking this PC started: the nonce the extension sent the bot's page, which it sends again with the code, and when.
 * VS Code hands the extension any `vscode://` link, so someone could make one that carries a code for their own
 * account, and an author who opened it would submit under that account. The bot trades a code only with the nonce
 * its linking started with, and the extension trades only while a linking it started lasts.
 */
export type Linking = { nonce: string; at: number }

/** A new linking, at `now`, with a nonce of 32 random bytes as base64url, as the bot's own secrets are. */
export function newLinking(now: number): Linking {
  return { nonce: randomBytes(32).toString("base64url"), at: now }
}

/** The linking `kept` holds, as `JSON.stringify` wrote it, while it lasts at `now`, or null. */
export function lastingLinking(kept: string | undefined, now: number): Linking | null {
  let read: Partial<Linking>
  try {
    read = JSON.parse(kept ?? "") as Partial<Linking>
  } catch {
    return null
  }
  if (typeof read.nonce !== "string" || typeof read.at !== "number" || now - read.at > LINKING_LASTS_MS || now < read.at) return null
  return { nonce: read.nonce, at: read.at }
}

/**
 * What the extension does after a refusal, so the panel shows what stands in the way: `relink` forgets a token the bot
 * doesn't know, so the file's page asks to link Discord; `sources` checks the profiles' site, after the bot found a
 * newer live version than the one the author started from; `waiting` asks for the Waiting list, after the bot found the
 * file held by someone else's submission, or the author's own moved on; and `say` shows the bot's sentence, for what the
 * panel can't show.
 */
export function afterRefusal(refusal: Refusal): "relink" | "sources" | "waiting" | "say" {
  switch (refusal.kind) {
    case "unlinked":
      return "relink"
    case "outdated":
      return "sources"
    case "waiting":
    case "approved":
    case "ended":
    case "not-yours":
      return "waiting"
    default:
      return "say"
  }
}
