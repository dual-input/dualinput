// Who a request from the extension comes from: the account its token was given to at linking
// (record/areas/profiles/09-getting-and-submitting.md, "Linking Discord").

import { hashOf } from "./ids.ts"
import type { Env } from "./index.ts"
import { discord, DiscordError, UNKNOWN_MEMBER } from "./rest.ts"

/** A linked person: our ID for them, their Discord account, their display name, and whether `/block` stopped them. */
export type Account = { id: string; discord: string; name: string; blocked: number }

/** The account whose token the request's `Authorization: Bearer <token>` header carries, or none. */
export async function accountOf(env: Env, request: Request): Promise<Account | null> {
  const token = /^Bearer (\S+)$/.exec(request.headers.get("Authorization") ?? "")?.[1]
  if (!token) return null
  return env.DB.prepare("SELECT a.id, a.discord, a.name, a.blocked FROM tokens t JOIN accounts a ON a.id = t.account WHERE t.hash = ?").bind(await hashOf(token)).first<Account>()
}

/**
 * The extension's Me request: the contributor name of the account its token was given to, which the extension shows
 * under Submit and asks for at each check, so a rename with `/profiles name` shows there.
 */
export async function meRequest(env: Env, request: Request): Promise<Response> {
  const account = await accountOf(env, request)
  if (!account) return Response.json({ error: "unlinked", message: "Link Discord first." }, { status: 401 })
  return Response.json({ name: account.name })
}

/**
 * Whether the Discord account `discord` is in Dual Input's server: linking asks it before it gives a token, and Submit
 * asks it each time, so someone banned from the server or kicked out of it stops submitting with the token they hold.
 */
export async function inServer(env: Env, discordId: string): Promise<boolean> {
  try {
    await discord(env, "GET", `/guilds/${env.DISCORD_SERVER_ID}/members/${discordId}`)
    return true
  } catch (error) {
    if (error instanceof DiscordError && error.status === 404 && error.body.includes(String(UNKNOWN_MEMBER))) return false
    throw error
  }
}

/** The account whose Discord account is `discord`, as an interaction names its presser, or none. */
export async function accountByDiscord(env: Env, discord: string): Promise<Account | null> {
  return env.DB.prepare("SELECT id, discord, name, blocked FROM accounts WHERE discord = ?").bind(discord).first<Account>()
}
