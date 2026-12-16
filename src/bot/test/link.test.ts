// Linking Discord, against the Worker on a local D1 and a stand-in for Discord's API
// (record/areas/profiles/09-getting-and-submitting.md, "Linking Discord", and its cases).

import assert from "node:assert/strict"
import path from "node:path"
import { after, before, test } from "node:test"

import { handFrom, handOf } from "@dualinput/signature/hand"

import { type LocalBackend, startWorker } from "../../../tools/lib/backend.ts"
import { ROOT } from "../../../tools/lib/repo.ts"
import type { NameAnswer, PageData } from "../src/page-data.ts"
import { type StandIn, startStandIn } from "./stand-ins.ts"

const SERVER = "3"
const INVITE = "https://discord.gg/example"
const ADDRESS = "https://bot.example"

let bot: LocalBackend
let discord: StandIn

/** The Discord accounts the stand-in knows, by the code its sign-in hands back for each, and which of them are in the server. */
const accounts = new Map<string, { id: string; username: string }>()
const members = new Set<string>()

before(async () => {
  discord = await startStandIn()
  discord.on("POST /oauth2/token", (call) => {
    const person = accounts.get((call.body as { code?: string }).code ?? "")
    return person ? { body: { access_token: `person-${person.id}`, token_type: "Bearer" } } : { status: 400, body: { error: "invalid_grant" } }
  })
  discord.on("GET /users/@me", (call) => {
    const id = String(call.headers.authorization).replace("Bearer person-", "")
    const person = [...accounts.values()].find((p) => p.id === id)
    return person ? { body: person } : { status: 401, body: { message: "401: Unauthorized", code: 0 } }
  })
  discord.on("GET /guilds/:server/members/:user", (_call, { server, user }) =>
    server === SERVER && members.has(user ?? "") ? { body: { user: { id: user } } } : { status: 404, body: { message: "Unknown Member", code: 10007 } },
  )
  bot = await startWorker({
    config: path.join(ROOT, "src", "bot", "wrangler.jsonc"),
    cron: "0 6 * * *",
    vars: { DISCORD_API: discord.url, DISCORD_SERVER_ID: SERVER, DISCORD_INVITE: INVITE, BOT_ADDRESS: ADDRESS, DISCORD_BOT_TOKEN: "bot-token", DISCORD_CLIENT_SECRET: "client-secret" },
  })
})

after(async () => {
  await bot?.stop()
  await discord?.stop()
})

/** A Discord account the stand-in signs in, in the server unless `member` is false. */
function person(id: string, username: string, { member = true } = {}) {
  accounts.set(`code-${id}`, { id, username })
  if (member) members.add(id)
  return `code-${id}`
}

let nonces = 0

/**
 * The extension's start of a linking, with a nonce of its own: the bot's redirect to Discord's
 * sign-in, the linking's ID it carries as its state, the cookie the browser keeps, as `name=value`,
 * and the nonce, which the extension trades the code with.
 */
async function start(): Promise<{ state: string; signIn: URL; browser: string; nonce: string }> {
  const nonce = `extension-nonce-${++nonces}-${"n".repeat(32)}`
  const answer = await fetch(`${bot.url}/v1/link?nonce=${nonce}`, { redirect: "manual" })
  assert.equal(answer.status, 302)
  const signIn = new URL(answer.headers.get("Location") ?? "")
  const browser = answer.headers.getSetCookie()[0]?.split(";")[0] ?? ""
  return { state: signIn.searchParams.get("state") ?? "", signIn, browser, nonce }
}

/** Discord's sign-in, back at the bot with `query` in the browser holding `browser`, and the data of the page the bot answers with. */
async function back(query: Record<string, string>, browser: string): Promise<Extract<PageData, { page: "name" }>> {
  const answer = await fetch(`${bot.url}/v1/link/discord?${new URLSearchParams(query)}`, { headers: { Cookie: browser } })
  assert.equal(answer.status, 200)
  const html = await answer.text()
  const json = /<script id="data" type="application\/json">(.*?)<\/script>/.exec(html)?.[1] ?? ""
  return JSON.parse(json) as Extract<PageData, { page: "name" }>
}

/** A page's request, from the browser holding `browser`, or the extension's, which holds none. */
async function post<T>(route: string, body: unknown, browser = ""): Promise<{ status: number; body: T }> {
  const answer = await fetch(`${bot.url}${route}`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: browser }, body: JSON.stringify(body) })
  return { status: answer.status, body: (await answer.json()) as T }
}

/** A new account's name, then its signature, kept as its ID rolls it, and what the bot answers after both. */
async function named(linking: string, name: string, browser: string): Promise<{ status: number; body: NameAnswer }> {
  const { step } = (await post<NameAnswer>("/v1/link/name", { linking, name }, browser)).body
  assert.ok(step.at === "sign", JSON.stringify(step))
  return post<NameAnswer>("/v1/link/signature", { linking, hand: step.hand }, browser)
}

/** The one-time code a `vscode://` link carries. */
function codeIn(link: string | undefined): string {
  return new URL(link ?? "").searchParams.get("code") ?? ""
}

test("a member with no account picks a name and makes a signature, and the browser's code trades once for a token", async () => {
  const code = person("101", "mia_flies")
  const { state, signIn, browser, nonce } = await start()
  assert.equal(signIn.origin + signIn.pathname, "https://discord.com/oauth2/authorize")
  assert.equal(signIn.searchParams.get("scope"), "identify")
  assert.equal(signIn.searchParams.get("redirect_uri"), `${ADDRESS}/v1/link/discord`)

  const shown = await back({ code, state }, browser)
  assert.deepEqual(shown, { page: "name", linking: state, invite: INVITE, step: { at: "pick", discord: "mia_flies", name: "mia_flies" } })

  const { step } = (await post<NameAnswer>("/v1/link/name", { linking: state, name: "  Mia  Flies " }, browser)).body
  assert.ok(step.at === "sign", JSON.stringify(step))
  assert.equal(step.name, "Mia Flies")
  assert.deepEqual(handFrom(step.hand), step.hand)
  // Nothing that isn't a signature is kept, and the author hears it failed.
  assert.deepEqual((await post<NameAnswer>("/v1/link/signature", { linking: state, hand: { ...step.hand, handwriting: "a font of their own" } }, browser)).body, { step: { at: "error" } })
  const picked = await post<NameAnswer>("/v1/link/signature", { linking: state, hand: { ...step.hand, slant: 3 } }, browser)
  assert.deepEqual(picked.body.step, { at: "done" })
  assert.match(picked.body.link ?? "", /^vscode:\/\/dual-input\.dualinput-profiles\/link\?code=[\w-]{43}$/)

  const traded = await post<{ token?: string; name?: string }>("/v1/token", { code: codeIn(picked.body.link), nonce })
  assert.equal(traded.status, 200)
  assert.match(traded.body.token ?? "", /^[\w-]{43}$/)
  assert.equal(traded.body.name, "Mia Flies")
  const again = await post<{ error?: string }>("/v1/token", { code: codeIn(picked.body.link), nonce })
  assert.equal(again.status, 403)
})

test("Me answers a token's contributor name, and refuses an unknown token, or none, as unlinked", async () => {
  const { state, browser, nonce } = await start()
  await back({ code: person("111", "kai_flies"), state }, browser)
  const picked = await named(state, "Kai", browser)
  const { token } = (await post<{ token: string }>("/v1/token", { code: codeIn(picked.body.link), nonce })).body
  const me = async (authorization?: string) => {
    const answer = await fetch(`${bot.url}/v1/me`, { headers: authorization ? { Authorization: authorization } : {} })
    return { status: answer.status, body: (await answer.json()) as unknown }
  }
  assert.deepEqual(await me(`Bearer ${token}`), { status: 200, body: { name: "Kai" } })
  for (const authorization of [`Bearer ${"t".repeat(43)}`, undefined]) {
    assert.deepEqual(await me(authorization), { status: 401, body: { error: "unlinked", message: "Link Discord first." } }, authorization)
  }
})

test("a code trades only with the nonce its linking started with, so a link someone made with a code for their own account links nobody else", async () => {
  // Someone links their own account, and sends the hand-back link to an author, whose extension trades it with its own
  // nonce, or with none.
  const theirs = await start()
  await back({ code: person("701", "forger"), state: theirs.state }, theirs.browser)
  const picked = await named(theirs.state, "Forger", theirs.browser)
  const code = codeIn(picked.body.link)
  const authors = await start()
  assert.equal((await post("/v1/token", { code, nonce: authors.nonce })).status, 403)
  assert.equal((await post("/v1/token", { code })).status, 400)
  // The refusals leave the code to the extension that started its linking.
  assert.equal((await post("/v1/token", { code, nonce: theirs.nonce })).status, 200)
})

test("a start without the extension's nonce starts no linking", async () => {
  for (const query of ["", "?nonce=short"]) {
    const answer = await fetch(`${bot.url}/v1/link${query}`, { redirect: "manual" })
    assert.equal(answer.status, 200, query)
    assert.equal(answer.headers.getSetCookie().length, 0, query)
    assert.match(await answer.text(), /"step":\{"at":"error"\}/, query)
  }
})

test("a name someone holds, in another case or form, is refused, and so is one that breaks the rules", async () => {
  const first = await start()
  await back({ code: person("201", "holder"), state: first.state }, first.browser)
  assert.deepEqual((await named(first.state, "Ünal", first.browser)).body.step, { at: "done" })

  const second = await start()
  await back({ code: person("202", "other"), state: second.state }, second.browser)
  // "ÜNAL" in another case, and "Ünal" with its Ü typed as a U and a combining mark.
  for (const name of ["ÜNAL", "Ünal"]) {
    assert.deepEqual((await post<NameAnswer>("/v1/link/name", { linking: second.state, name }, second.browser)).body.step, { at: "pick", discord: "other", name: name.normalize("NFC"), taken: name.normalize("NFC") })
  }
  for (const name of ["m", "x".repeat(33), "mia 💀", "a<b"]) {
    assert.deepEqual((await post<NameAnswer>("/v1/link/name", { linking: second.state, name }, second.browser)).body.step, { at: "pick", discord: "other", name, broken: name })
  }
  assert.deepEqual((await named(second.state, "Ünal 2", second.browser)).body.step, { at: "done" })
})

test("an account outside the server is asked to join, and goes on once it has", async () => {
  const { state, browser } = await start()
  const shown = await back({ code: person("301", "newcomer", { member: false }), state }, browser)
  assert.deepEqual(shown.step, { at: "join" })
  assert.deepEqual((await post<NameAnswer>("/v1/link/member", { linking: state }, browser)).body.step, { at: "join" })
  members.add("301")
  assert.deepEqual((await post<NameAnswer>("/v1/link/member", { linking: state }, browser)).body.step, { at: "pick", discord: "newcomer", name: "newcomer" })
})

test("an author who linked before skips the name and the signature, and a second PC's token leaves the first's", async () => {
  const code = person("401", "returning")
  const first = await start()
  await back({ code, state: first.state }, first.browser)
  const picked = await named(first.state, "Returning", first.browser)
  assert.equal((await post("/v1/token", { code: codeIn(picked.body.link), nonce: first.nonce })).status, 200)

  const second = await start()
  const shown = await back({ code, state: second.state }, second.browser)
  assert.deepEqual(shown.step, { at: "done" })
  assert.equal((await post("/v1/token", { code: codeIn(shown.link), nonce: second.nonce })).status, 200)
})

test("a linking carried on from another browser than the one that started it shows the error and gives no code", async () => {
  // Someone starts a linking and sends its sign-in to a member, who signs in from their own browser.
  const theirs = await start()
  const code = person("601", "target")
  assert.deepEqual((await back({ code, state: theirs.state }, "")).step, { at: "error" })
  assert.deepEqual((await back({ code, state: theirs.state }, "linking=another")).step, { at: "error" })
  // Nor do the page's requests answer for that linking without its browser's cookie.
  for (const route of ["/v1/link/member", "/v1/link/name", "/v1/link/signature"]) {
    const answer = await post<NameAnswer>(route, { linking: theirs.state, name: "Target", hand: handOf("target", "Target") })
    assert.deepEqual([answer.body.step, answer.body.link], [{ at: "error" }, undefined], route)
  }
})

test("a canceled sign-in shows so, and an unknown or finished linking shows the error", async () => {
  const { state, browser } = await start()
  assert.deepEqual((await back({ error: "access_denied", state }, browser)).step, { at: "canceled" })
  assert.deepEqual((await back({ code: "code-nobody", state: "no-such-linking" }, browser)).step, { at: "error" })
  assert.deepEqual((await post<NameAnswer>("/v1/link/name", { linking: "no-such-linking", name: "Anyone" }, browser)).body.step, { at: "error" })
})

test("the daily check removes a linking left unfinished, whose code then trades for nothing", async () => {
  const { state, browser, nonce } = await start()
  await back({ code: person("501", "slow"), state }, browser)
  const picked = await named(state, "Slow", browser)
  bot.execute(`UPDATE linkings SET created = created - ${31 * 60_000} WHERE id = '${state}'`)
  await bot.scheduled()
  assert.equal((await post("/v1/token", { code: codeIn(picked.body.link), nonce })).status, 403)
})
