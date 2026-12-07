// Who a request from the extension comes from: the account its token was given to at linking
// (record/areas/profiles/09-getting-and-submitting.md, "Linking Discord").

import { hashOf } from "./ids.ts"
import type { Env } from "./index.ts"

/** A linked person: our ID for them, their Discord account, their display name, and whether `/block` stopped them. */
export type Account = { id: string; discord: string; name: string; blocked: number }

/** The account whose token the request's `Authorization: Bearer <token>` header carries, or none. */
export async function accountOf(env: Env, request: Request): Promise<Account | null> {
  const token = /^Bearer (\S+)$/.exec(request.headers.get("Authorization") ?? "")?.[1]
  if (!token) return null
  return env.DB.prepare("SELECT a.id, a.discord, a.name, a.blocked FROM tokens t JOIN accounts a ON a.id = t.account WHERE t.hash = ?").bind(await hashOf(token)).first<Account>()
}

/** The account whose Discord account is `discord`, as an interaction names its presser, or none. */
export async function accountByDiscord(env: Env, discord: string): Promise<Account | null> {
  return env.DB.prepare("SELECT id, discord, name, blocked FROM accounts WHERE discord = ?").bind(discord).first<Account>()
}
