// Discord's REST API, as the bot calls it: as itself, with its token, or as a person who signed in,
// with the access token Discord's sign-in gave for them. `DISCORD_API` names Discord's address, and
// a test's stand-in's in its place.

import type { Env } from "./index.ts"

/** Discord's answer to a call that failed, with its status and its own error, such as `{"code": 10007}` for an unknown member. */
export class DiscordError extends Error {
  readonly status: number
  readonly body: string
  constructor(status: number, body: string) {
    super(`Discord answered ${status}: ${body}`)
    this.status = status
    this.body = body
  }
}

/** Discord's error code for a member the server doesn't have (https://discord.com/developers/docs/topics/opcodes-and-status-codes#json). */
export const UNKNOWN_MEMBER = 10007

/** A call to Discord as the bot, which throws Discord's error on a refusal, waiting out a rate limit first. */
export async function discord<T = unknown>(env: Env, method: string, route: string, body?: unknown): Promise<T> {
  return call<T>(env, method, route, { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}` }, body)
}

/** A call to Discord as the person whose access token `bearer` is. */
export async function asPerson<T = unknown>(env: Env, bearer: string, route: string): Promise<T> {
  return call<T>(env, "GET", route, { Authorization: `Bearer ${bearer}` })
}

/** The access token Discord gives for `code`, the code its sign-in sent the browser back with. */
export async function accessToken(env: Env, code: string, redirect: string): Promise<string> {
  const answer = await fetch(`${env.DISCORD_API}/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${btoa(`${env.DISCORD_APPLICATION_ID}:${env.DISCORD_CLIENT_SECRET}`)}`,
    },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirect }),
  })
  const text = await answer.text()
  if (!answer.ok) throw new DiscordError(answer.status, text)
  return (JSON.parse(text) as { access_token: string }).access_token
}

/** How many times the bot waits out a rate limit before it gives up on a call. */
const RATE_LIMIT_TRIES = 3

async function call<T>(env: Env, method: string, route: string, headers: Record<string, string>, body?: unknown): Promise<T> {
  for (let tries = 1; ; tries++) {
    const answer = await fetch(`${env.DISCORD_API}${route}`, {
      method,
      headers: { ...headers, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (answer.status === 429 && tries < RATE_LIMIT_TRIES) {
      const { retry_after } = (await answer.json()) as { retry_after: number }
      await new Promise((resolve) => setTimeout(resolve, retry_after * 1000))
      continue
    }
    if (answer.status === 204) return undefined as T
    const text = await answer.text()
    if (!answer.ok) throw new DiscordError(answer.status, text)
    return JSON.parse(text) as T
  }
}
