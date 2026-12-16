// Making a signature: the page `/profiles signature` links, and what it saves
// (record/areas/profiles/09-getting-and-submitting.md, "Signatures"). Discord said who typed the
// command, so the link it answers with, which only they see, stands in for a sign-in.

import { type Hand, handFrom, handOf } from "@dualinput/signature/hand"

import { hashOf, secret } from "./ids.ts"
import type { Env } from "./index.ts"
import type { SignStep } from "./page-data.ts"
import { page } from "./pages.ts"
import { send } from "./steps.ts"

/** How long a link works, which the reply that holds it says, `signatureLink` in src/bot/src/profiles/replies.ts. */
export const SIGNING_LASTS_MS = 30 * 60_000

/** An account with what drawing its signature takes. */
type Signer = { id: string; name: string; signature: string | null }

/** A link to the signature page for `account`, for 30 minutes. */
export async function signingLink(env: Env, account: string): Promise<string> {
  const key = secret()
  await env.DB.prepare("INSERT INTO signings (hash, account, created) VALUES (?, ?, ?)").bind(await hashOf(key), account, Date.now()).run()
  return `${env.BOT_ADDRESS}/sign/${key}`
}

/** The signature page, which opens on the signature its person has, or says its link is over. */
export async function signPage(env: Env, key: string): Promise<Response> {
  const signer = await signerOf(env, key)
  return page({ page: "sign", signing: key, step: signer ? { at: "pick", name: signer.name, hand: handNow(signer) } : { at: "over" } })
}

/** The page's Save, which its link allows as often as they like until it's over. */
export async function signRequest(env: Env, request: Request): Promise<Response> {
  const sent = (await request.json().catch(() => null)) as { signing?: unknown; hand?: unknown } | null
  const signer = typeof sent?.signing === "string" ? await signerOf(env, sent.signing) : null
  const hand = handFrom(sent?.hand)
  const answer = (step: SignStep) => Response.json({ step })
  if (!signer) return answer({ at: "over" })
  if (!hand) return answer({ at: "error" })
  await saveHand(env, signer.id, hand)
  return answer({ at: "saved" })
}

/** Keeps `hand` as the account's signature, and sends the step that writes it into the profiles' repository. */
export async function saveHand(env: Env, account: string, hand: Hand): Promise<void> {
  await env.DB.prepare("UPDATE accounts SET signature = ? WHERE id = ?").bind(JSON.stringify(hand), account).run()
  await send(env, [{ kind: "person", account }])
}

/** The hand someone signs in now: the one they made, or the one their account's ID rolls. */
export function handNow(signer: Signer): Hand {
  return handFrom(signer.signature === null ? null : JSON.parse(signer.signature)) ?? handOf(signer.id, signer.name)
}

/** Whose signature the link `key` changes, while it lasts and unless they were blocked since it was made. */
async function signerOf(env: Env, key: string): Promise<Signer | null> {
  return env.DB.prepare("SELECT a.id, a.name, a.signature FROM signings s JOIN accounts a ON a.id = s.account WHERE s.hash = ? AND s.created > ? AND a.blocked = 0")
    .bind(await hashOf(key), Date.now() - SIGNING_LASTS_MS)
    .first<Signer>()
}
