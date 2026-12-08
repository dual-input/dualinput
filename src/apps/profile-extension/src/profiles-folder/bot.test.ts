// Tests the submission bot's requests as the extension makes them, against a fake bot: each carries the author's token
// once they've linked, the Waiting list reads with its stages, a refusal comes back as the bot's kind and sentence, and
// each refusal leads the extension to what the panel should show (record/areas/profiles/09-getting-and-submitting.md,
// "The bot's requests").
//
//   node --test src/apps/profile-extension/src/profiles-folder/bot.test.ts

import assert from "node:assert/strict"
import { test } from "node:test"

import { afterRefusal, Bot, lastingLinking, newLinking } from "./bot.ts"
import type { Fetch } from "./site.ts"

type Call = { method: string; url: string; authorization: string | null; body: unknown }

/** A bot that answers each request with `answer`'s status and body, and the calls it took. */
function fakeBot(answer: (call: Call) => { status: number; body: unknown }, token?: string) {
  const calls: Call[] = []
  const fetch: Fetch = async (url, init) => {
    const call = { method: init?.method ?? "GET", url, authorization: new Headers(init?.headers).get("Authorization"), body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined }
    calls.push(call)
    const { status, body } = answer(call)
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status })
  }
  return { bot: new Bot(fetch, async () => token, "https://bot.example"), calls }
}

test("each request carries the author's token once they've linked, and none before", async () => {
  const linked = fakeBot(() => ({ status: 200, body: { waiting: [] } }), "the-token")
  await linked.bot.waiting()
  assert.equal(linked.calls[0]?.authorization, "Bearer the-token")
  const unlinked = fakeBot(() => ({ status: 200, body: { waiting: [] } }))
  await unlinked.bot.waiting()
  assert.equal(unlinked.calls[0]?.authorization, null)
})

test("the Waiting list reads each submission, with a stage it doesn't know read as waiting for approval", async () => {
  const entry = { submission: "s1", file: "aircraft/asobo-c172sp.yaml", paths: ["asobo_c172sp"], submitter: "Mia", card: "https://discord.com/channels/0/1/2", stage: "checks-failed", pullRequest: "https://github.com/dual-input/profiles/pull/7", mine: true }
  const { bot } = fakeBot(() => ({ status: 200, body: { waiting: [entry, { ...entry, submission: "s2", card: null, stage: "something new", pullRequest: null, mine: undefined }, { file: "no submission" }] } }))
  assert.deepEqual(await bot.waiting(), [entry, { ...entry, submission: "s2", card: null, stage: "waiting", pullRequest: null, mine: false }])
})

test("Changes asks by the file and the version it started from, or by the file alone for one started from nothing", async () => {
  const { bot, calls } = fakeBot(() => ({ status: 200, body: { by: ["Mia", "Kai"] } }))
  assert.deepEqual(await bot.changes("aircraft/asobo-c172sp.yaml", "ab".repeat(32)), ["Mia", "Kai"])
  await bot.changes("aircraft/asobo-c172sp.yaml", null)
  assert.deepEqual(
    calls.map(({ url }) => url),
    [`https://bot.example/v1/changes?file=aircraft%2Fasobo-c172sp.yaml&since=${"ab".repeat(32)}`, "https://bot.example/v1/changes?file=aircraft%2Fasobo-c172sp.yaml"],
  )
})

test("Submit sends the file, its starting version, and the author's words, and a refusal comes back as the bot's kind and sentence", async () => {
  const sent = { file: "aircraft/asobo-c172sp.yaml", content: "name: C172\n", base: "ab".repeat(32), description: "Fixed the fuel selector." }
  const accepted = fakeBot(() => ({ status: 200, body: { submission: "s1", card: "https://discord.com/channels/0/1/2" } }), "the-token")
  assert.deepEqual(await accepted.bot.submit(sent), { ok: true, value: { submission: "s1", card: "https://discord.com/channels/0/1/2" } })
  assert.deepEqual(accepted.calls[0], { method: "POST", url: "https://bot.example/v1/submissions", authorization: "Bearer the-token", body: sent })

  const refused = fakeBot(() => ({ status: 409, body: { error: "outdated", message: "The file changed since you started working on it.", newest: "cd".repeat(32) } }), "the-token")
  assert.deepEqual(await refused.bot.submit(sent), { ok: false, refusal: { kind: "outdated", message: "The file changed since you started working on it." } })

  // An answer that isn't the bot's, as a proxy's page, says its status.
  const proxied = fakeBot(() => ({ status: 502, body: "<html>Bad gateway</html>" }), "the-token")
  assert.deepEqual(await proxied.bot.submit(sent), { ok: false, refusal: { kind: "status-502", message: "The bot answered 502." } })
})

test("each refusal leads to what the panel shows: linking again, a newer live version, or the Waiting list, and otherwise the bot's sentence", () => {
  const after = (kind: string) => afterRefusal({ kind, message: "" })
  assert.equal(after("unlinked"), "relink")
  assert.equal(after("outdated"), "sources")
  for (const kind of ["waiting", "approved", "ended", "not-yours"]) assert.equal(after(kind), "waiting")
  for (const kind of ["blocked", "unreadable", "unreadable-file", "unknown", "status-502"]) assert.equal(after(kind), "say")
})

test("linking's code trades for a token and the contributor name with the linking's nonce, and Withdraw and Version name the submission", async () => {
  const { bot, calls } = fakeBot(({ url }) => (url.endsWith("/v1/token") ? { status: 200, body: { token: "the-token", name: "Kai" } } : url.endsWith("/withdraw") ? { status: 200, body: {} } : { status: 410, body: { error: "withdrawn", message: "This submission isn't waiting." } }))
  assert.deepEqual(await bot.trade("the-code", "the-nonce"), { token: "the-token", name: "Kai" })
  assert.deepEqual(calls[0]?.body, { code: "the-code", nonce: "the-nonce" })
  assert.deepEqual(await bot.withdraw("s1"), { ok: true, value: {} })
  assert.deepEqual(await bot.version("s1"), { ok: false, refusal: { kind: "withdrawn", message: "This submission isn't waiting." } })
  assert.deepEqual(
    calls.map(({ method, url }) => `${method} ${url}`),
    ["POST https://bot.example/v1/token", "POST https://bot.example/v1/submissions/s1/withdraw", "GET https://bot.example/v1/submissions/s1"],
  )
  assert.equal(bot.linkPage("the-nonce"), "https://bot.example/v1/link?nonce=the-nonce")

  // A bot from before Token gave the name gives none.
  const older = fakeBot(() => ({ status: 200, body: { token: "the-token" } }))
  assert.deepEqual(await older.bot.trade("the-code", "the-nonce"), { token: "the-token", name: null })
})

test("Me asks with the token for its contributor name, and a token the bot doesn't know comes back as unlinked", async () => {
  const linked = fakeBot(() => ({ status: 200, body: { name: "Kai" } }), "the-token")
  assert.deepEqual(await linked.bot.me(), { ok: true, value: "Kai" })
  assert.deepEqual(linked.calls[0], { method: "GET", url: "https://bot.example/v1/me", authorization: "Bearer the-token", body: undefined })
  const forgotten = fakeBot(() => ({ status: 401, body: { error: "unlinked", message: "Link Discord first." } }), "an-old-token")
  assert.deepEqual(await forgotten.bot.me(), { ok: false, refusal: { kind: "unlinked", message: "Link Discord first." } })
})

test("a linking this PC started lasts 30 minutes, and anything else kept reads as none, so a link nobody here asked for trades nothing", () => {
  const started = newLinking(1_000_000)
  assert.match(started.nonce, /^[\w-]{43}$/)
  assert.notEqual(newLinking(1_000_000).nonce, started.nonce)
  const kept = JSON.stringify(started)
  assert.deepEqual(lastingLinking(kept, 1_000_000 + 30 * 60_000), started)
  assert.equal(lastingLinking(kept, 1_000_000 + 30 * 60_000 + 1), null)
  for (const other of [undefined, "", "not JSON", JSON.stringify({ nonce: 7, at: 1_000_000 }), JSON.stringify({ nonce: "n" })]) assert.equal(lastingLinking(other, 1_000_000), null)
})
