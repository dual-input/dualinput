// The bot as its tests run it: the Worker on a local D1, through tools/lib/backend.ts, pointed at
// stand-ins for Discord and GitHub that hold a small Discord server and the profiles' repository,
// with a way to link an account as an author would.

import { createHmac, generateKeyPairSync, sign } from "node:crypto"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"

import { type LocalBackend, startWorker } from "../../../tools/lib/backend.ts"
import { ROOT } from "../../../tools/lib/repo.ts"
import type { NameAnswer } from "../src/page-data.ts"
import { type FakeDiscord, fakeDiscord, type FakeGitHub, fakeGitHub } from "./fakes.ts"
import { type StandIn, startStandIn } from "./stand-ins.ts"

export const SERVER = "3"
export const AIRCRAFT_FORUM = "40"
export const MODULES_FORUM = "41"
export const REVIEWER = "50"
export const AIRCRAFT_CLOSED_TAG = "60"
export const MODULES_CLOSED_TAG = "61"
export const OWNER = "70"
export const DEVELOPER = "80"
export const REPOSITORY = "dual-input/profiles"
const WEBHOOK_SECRET = "webhook-secret"

/** Who presses or types: their Discord account, and the roles they hold, Reviewer among them or not. */
export type Presser = { id: string; roles?: string[] }

export type Bot = {
  url: string
  worker: LocalBackend
  discord: FakeDiscord
  github: FakeGitHub
  discordApi: StandIn
  githubApi: StandIn
  /** Links a Discord account in the server, with `name` its display name, and returns its token and its mention. */
  link(id: string, name: string): Promise<{ token: string; mention: string }>
  /** A request to the bot, its body sent as JSON, with `token` as the author's. */
  send(method: string, route: string, body?: unknown, token?: string): Promise<{ status: number; body: Record<string, unknown> }>
  /** A press of the button `customId` by `presser`, signed as Discord signs it, with `token` the interaction's. */
  press(customId: string, presser: Presser, token?: string): Promise<Record<string, unknown>>
  /** Close's form, sent with `reason`. */
  closeForm(submission: string, reason: string, presser: Presser, token?: string): Promise<Record<string, unknown>>
  /** A command, as `/profiles name` is `command("profiles", [{ name: "name", type: 1, options: [...] }])`. */
  command(name: string, options: unknown[], presser: Presser, token?: string): Promise<Record<string, unknown>>
  /** GitHub's webhook for `event`, signed with the app's webhook secret unless `secret` says another; its status. */
  hook(event: string, payload: unknown, secret?: string): Promise<number>
  stop(): Promise<void>
}

/** Waits for `check` to hold, as for work the bot runs after its answer, up to 10s. */
export async function eventually(check: () => boolean | Promise<boolean>, what: string): Promise<void> {
  for (let waited = 0; waited < 10_000; waited += 50) {
    if (await check()) return
    await sleep(50)
  }
  throw new Error(`${what} didn't happen within 10s`)
}

export async function startBot(): Promise<Bot> {
  const discordApi = await startStandIn()
  const githubApi = await startStandIn()
  const discord = fakeDiscord(discordApi)
  const github = fakeGitHub(githubApi, REPOSITORY)
  const people = new Map<string, string>()
  discordApi.on("POST /oauth2/token", (call) => ({ body: { access_token: `person-${(call.body as { code: string }).code}` } }))
  discordApi.on("GET /users/@me", (call) => {
    const id = String(call.headers.authorization).replace("Bearer person-", "")
    return { body: { id, username: people.get(id) ?? id } }
  })
  // GitHub hands an app's key out as PKCS#1, which the bot wraps for Web Crypto, so the tests sign with one too.
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs1", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } })
  // The Discord app's key, whose public half the bot checks each interaction against.
  const app = generateKeyPairSync("ed25519")
  const appPublicKey = Buffer.from(app.publicKey.export({ format: "jwk" }).x ?? "", "base64url").toString("hex")
  const worker = await startWorker({
    config: path.join(ROOT, "src", "bot", "wrangler.jsonc"),
    cron: "0 6 * * *",
    vars: {
      DISCORD_API: discordApi.url,
      DISCORD_SERVER_ID: SERVER,
      DISCORD_INVITE: "https://discord.gg/example",
      BOT_ADDRESS: "https://bot.example",
      DISCORD_BOT_TOKEN: "bot-token",
      DISCORD_CLIENT_SECRET: "client-secret",
      DISCORD_AIRCRAFT_FORUM: AIRCRAFT_FORUM,
      DISCORD_MODULES_FORUM: MODULES_FORUM,
      DISCORD_REVIEWER_ROLE: REVIEWER,
      DISCORD_OWNER: OWNER,
      DISCORD_DEVELOPER_ROLE: DEVELOPER,
      GITHUB_WEBHOOK_SECRET: WEBHOOK_SECRET,
      DISCORD_PUBLIC_KEY: appPublicKey,
      DISCORD_AIRCRAFT_CLOSED_TAG: AIRCRAFT_CLOSED_TAG,
      DISCORD_MODULES_CLOSED_TAG: MODULES_CLOSED_TAG,
      GITHUB_API: githubApi.url,
      GITHUB_REPOSITORY: REPOSITORY,
      GITHUB_APP_ID: "7",
      GITHUB_INSTALLATION_ID: "8",
      GITHUB_APP_KEY: privateKey,
    },
  })
  const url = worker.url
  const send: Bot["send"] = async (method, route, body, token) => {
    const answer = await fetch(`${url}${route}`, {
      method,
      headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await answer.text()
    return { status: answer.status, body: text.startsWith("{") ? (JSON.parse(text) as Record<string, unknown>) : { text } }
  }
  let tokens = 0
  const interact = async (body: Record<string, unknown>, presser: Presser, token = `interaction-${++tokens}`) => {
    const text = JSON.stringify({ id: "1", application_id: "2", version: 1, token, member: { user: { id: presser.id }, roles: presser.roles ?? [] }, ...body })
    const timestamp = String(Math.floor(Date.now() / 1000))
    const signature = sign(null, Buffer.from(timestamp + text), app.privateKey).toString("hex")
    const answer = await fetch(`${url}/discord/interactions`, { method: "POST", headers: { "Content-Type": "application/json", "X-Signature-Ed25519": signature, "X-Signature-Timestamp": timestamp }, body: text })
    return (await answer.json()) as Record<string, unknown>
  }
  return {
    url,
    worker,
    discord,
    github,
    discordApi,
    githubApi,
    send,
    press: (customId, presser, token) => interact({ type: 3, data: { custom_id: customId, component_type: 2 } }, presser, token),
    closeForm: (submission, reason, presser, token) =>
      interact({ type: 5, data: { custom_id: `closing:${submission}`, components: [{ type: 18, id: 1, component: { type: 4, id: 2, custom_id: "reason", value: reason } }] } }, presser, token),
    command: (name, options, presser, token) => interact({ type: 2, data: { id: "1", name, type: 1, options } }, presser, token),
    async hook(event, payload, secret = WEBHOOK_SECRET) {
      const text = JSON.stringify(payload)
      const signature = `sha256=${createHmac("sha256", secret).update(text).digest("hex")}`
      const answer = await fetch(`${url}/github/webhooks`, { method: "POST", headers: { "Content-Type": "application/json", "X-GitHub-Event": event, "X-Hub-Signature-256": signature }, body: text })
      return answer.status
    },
    async link(id, name) {
      people.set(id, name.toLowerCase())
      // The browser that started the linking carries it on with the cookie the bot set, and the extension trades the
      // code with the nonce it started it with.
      const nonce = `nonce-of-${id}-${"x".repeat(32)}`
      const started = await fetch(`${url}/v1/link?nonce=${nonce}`, { redirect: "manual" })
      const state = new URL(started.headers.get("Location") ?? "").searchParams.get("state") ?? ""
      const browser = { Cookie: started.headers.getSetCookie()[0]?.split(";")[0] ?? "" }
      await fetch(`${url}/v1/link/discord?code=${id}&state=${state}`, { headers: browser })
      const picked = (await (await fetch(`${url}/v1/link/name`, { method: "POST", headers: { "Content-Type": "application/json", ...browser }, body: JSON.stringify({ linking: state, name }) })).json()) as NameAnswer
      // A new account goes on to its signature, and keeps the one its ID rolls.
      const hand = picked.step.at === "sign" ? picked.step.hand : undefined
      const signed = hand ? ((await (await fetch(`${url}/v1/link/signature`, { method: "POST", headers: { "Content-Type": "application/json", ...browser }, body: JSON.stringify({ linking: state, hand }) })).json()) as NameAnswer) : picked
      const code = new URL(signed.link ?? "").searchParams.get("code")
      const traded = await send("POST", "/v1/token", { code, nonce })
      return { token: String(traded.body.token), mention: `<@${id}>` }
    },
    async stop() {
      await worker.stop()
      await discordApi.stop()
      await githubApi.stop()
    },
  }
}
