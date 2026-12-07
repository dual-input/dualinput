// Linking Discord, against the Worker on a local D1 and a stand-in for Discord's API
// (record/areas/profiles/09-getting-and-submitting.md, "Linking Discord", and its cases).

import assert from "node:assert/strict"
import path from "node:path"
import { after, before, test } from "node:test"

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

/** The extension's start of a linking: the bot's redirect to Discord's sign-in, and the linking's ID it carries as its state. */
async function start(): Promise<{ state: string; signIn: URL }> {
  const answer = await fetch(`${bot.url}/v1/link`, { redirect: "manual" })
  assert.equal(answer.status, 302)
  const signIn = new URL(answer.headers.get("Location") ?? "")
  return { state: signIn.searchParams.get("state") ?? "", signIn }
}

/** Discord's sign-in, back at the bot with `query`, and the data of the page the bot answers with. */
async function back(query: Record<string, string>): Promise<Extract<PageData, { page: "name" }>> {
  const answer = await fetch(`${bot.url}/v1/link/discord?${new URLSearchParams(query)}`)
  assert.equal(answer.status, 200)
  const html = await answer.text()
  const json = /<script id="data" type="application\/json">(.*?)<\/script>/.exec(html)?.[1] ?? ""
  return JSON.parse(json) as Extract<PageData, { page: "name" }>
}

async function post<T>(route: string, body: unknown): Promise<{ status: number; body: T }> {
  const answer = await fetch(`${bot.url}${route}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  return { status: answer.status, body: (await answer.json()) as T }
}

/** The one-time code a `vscode://` link carries. */
function codeIn(link: string | undefined): string {
  return new URL(link ?? "").searchParams.get("code") ?? ""
}

test("a member with no account picks a name, and the browser's code trades once for a token", async () => {
  const code = person("101", "mia_flies")
  const { state, signIn } = await start()
  assert.equal(signIn.origin + signIn.pathname, "https://discord.com/oauth2/authorize")
  assert.equal(signIn.searchParams.get("scope"), "identify")
  assert.equal(signIn.searchParams.get("redirect_uri"), `${ADDRESS}/v1/link/discord`)

  const shown = await back({ code, state })
  assert.deepEqual(shown, { page: "name", linking: state, invite: INVITE, step: { at: "pick", discord: "mia_flies", name: "mia_flies" } })

  const picked = await post<NameAnswer>("/v1/link/name", { linking: state, name: "  Mia  Flies " })
  assert.deepEqual(picked.body.step, { at: "done" })
  assert.match(picked.body.link ?? "", /^vscode:\/\/dual-input\.dualinput-profiles\/link\?code=[\w-]{43}$/)

  const traded = await post<{ token?: string }>("/v1/token", { code: codeIn(picked.body.link) })
  assert.equal(traded.status, 200)
  assert.match(traded.body.token ?? "", /^[\w-]{43}$/)
  const again = await post<{ error?: string }>("/v1/token", { code: codeIn(picked.body.link) })
  assert.equal(again.status, 403)
})

test("a name someone holds, in another case or form, is refused, and so is one that breaks the rules", async () => {
  const first = await start()
  await back({ code: person("201", "holder"), state: first.state })
  assert.deepEqual((await post<NameAnswer>("/v1/link/name", { linking: first.state, name: "Ünal" })).body.step, { at: "done" })

  const second = await start()
  await back({ code: person("202", "other"), state: second.state })
  // "ÜNAL" in another case, and "Ünal" with its Ü typed as a U and a combining mark.
  for (const name of ["ÜNAL", "Ünal"]) {
    assert.deepEqual((await post<NameAnswer>("/v1/link/name", { linking: second.state, name })).body.step, { at: "pick", discord: "other", name: name.normalize("NFC"), taken: name.normalize("NFC") })
  }
  for (const name of ["m", "x".repeat(33), "mia 💀", "a<b"]) {
    assert.deepEqual((await post<NameAnswer>("/v1/link/name", { linking: second.state, name })).body.step, { at: "pick", discord: "other", name, broken: name })
  }
  assert.deepEqual((await post<NameAnswer>("/v1/link/name", { linking: second.state, name: "Ünal 2" })).body.step, { at: "done" })
})

test("an account outside the server is asked to join, and goes on once it has", async () => {
  const { state } = await start()
  const shown = await back({ code: person("301", "newcomer", { member: false }), state })
  assert.deepEqual(shown.step, { at: "join" })
  assert.deepEqual((await post<NameAnswer>("/v1/link/member", { linking: state })).body.step, { at: "join" })
  members.add("301")
  assert.deepEqual((await post<NameAnswer>("/v1/link/member", { linking: state })).body.step, { at: "pick", discord: "newcomer", name: "newcomer" })
})

test("an author who linked before skips the name, and a second PC's token leaves the first's", async () => {
  const code = person("401", "returning")
  const first = await start()
  await back({ code, state: first.state })
  const picked = await post<NameAnswer>("/v1/link/name", { linking: first.state, name: "Returning" })
  assert.equal((await post("/v1/token", { code: codeIn(picked.body.link) })).status, 200)

  const second = await start()
  const shown = await back({ code, state: second.state })
  assert.deepEqual(shown.step, { at: "done" })
  assert.equal((await post("/v1/token", { code: codeIn(shown.link) })).status, 200)
})

test("a canceled sign-in shows so, and an unknown or finished linking shows the error", async () => {
  const { state } = await start()
  assert.deepEqual((await back({ error: "access_denied", state })).step, { at: "canceled" })
  assert.deepEqual((await back({ code: "code-nobody", state: "no-such-linking" })).step, { at: "error" })
  assert.deepEqual((await post<NameAnswer>("/v1/link/name", { linking: "no-such-linking", name: "Anyone" })).body.step, { at: "error" })
})

test("the daily check removes a linking left unfinished, whose code then trades for nothing", async () => {
  const { state } = await start()
  await back({ code: person("501", "slow"), state })
  const picked = await post<NameAnswer>("/v1/link/name", { linking: state, name: "Slow" })
  bot.execute(`UPDATE linkings SET created = created - ${31 * 60_000} WHERE id = '${state}'`)
  await bot.scheduled()
  assert.equal((await post("/v1/token", { code: codeIn(picked.body.link) })).status, 403)
})
