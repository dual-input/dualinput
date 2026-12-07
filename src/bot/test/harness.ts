// The bot as its tests run it: the Worker on a local D1, through tools/lib/backend.ts, pointed at
// stand-ins for Discord and GitHub that hold a small Discord server and the profiles' repository,
// with a way to link an account as an author would.

import { generateKeyPairSync } from "node:crypto"
import path from "node:path"

import { type LocalBackend, startWorker } from "../../../tools/lib/backend.ts"
import { ROOT } from "../../../tools/lib/repo.ts"
import type { NameAnswer } from "../src/page-data.ts"
import { type FakeDiscord, fakeDiscord, type FakeGitHub, fakeGitHub } from "./fakes.ts"
import { type StandIn, startStandIn } from "./stand-ins.ts"

export const SERVER = "3"
export const FORUM = "40"
export const REVIEWER = "50"
export const CLOSED_TAG = "60"
export const REPOSITORY = "dual-input/profiles"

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
  stop(): Promise<void>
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
  discordApi.on("GET /guilds/:server/members/:user", (_call, { user }) => ({ body: { user: { id: user } } }))
  // GitHub hands an app's key out as PKCS#1, which the bot wraps for Web Crypto, so the tests sign with one too.
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs1", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } })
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
      DISCORD_PROFILES_FORUM: FORUM,
      DISCORD_REVIEWER_ROLE: REVIEWER,
      DISCORD_CLOSED_TAG: CLOSED_TAG,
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
  return {
    url,
    worker,
    discord,
    github,
    discordApi,
    githubApi,
    send,
    async link(id, name) {
      people.set(id, name.toLowerCase())
      const started = await fetch(`${url}/v1/link`, { redirect: "manual" })
      const state = new URL(started.headers.get("Location") ?? "").searchParams.get("state") ?? ""
      await fetch(`${url}/v1/link/discord?code=${id}&state=${state}`)
      const picked = (await send("POST", "/v1/link/name", { linking: state, name })).body as NameAnswer
      const code = new URL(picked.link ?? "").searchParams.get("code")
      const traded = await send("POST", "/v1/token", { code })
      return { token: String(traded.body.token), mention: `<@${id}>` }
    },
    async stop() {
      await worker.stop()
      await discordApi.stop()
      await githubApi.stop()
    },
  }
}
