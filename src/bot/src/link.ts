// Linking Discord: an author's first Submit opens Discord's sign-in through the bot, the bot checks
// that the account is in Dual Input's server, the author picks a display name on the bot's page and
// makes their signature, and the browser hands VS Code a one-time code, which the extension trades for a token
// (record/areas/profiles/09-getting-and-submitting.md, "Linking Discord"). The code travels in a
// `vscode://` link, so the token itself never sits in the browser's history.

import { handFrom, handOf } from "@dualinput/signature/hand"

import { accountByDiscord, inServer } from "./accounts.ts"
import { hashOf, randomId, secret } from "./ids.ts"
import type { Env } from "./index.ts"
import { displayName, nameKey } from "./names.ts"
import type { NameAnswer, NameStep } from "./page-data.ts"
import { page } from "./pages.ts"
import { accessToken, asPerson } from "./rest.ts"
import { saveHand } from "./signing.ts"

/**
 * How long a linking lasts from Discord's sign-in to the extension's token, after which it's over and the author starts
 * again. `LINKING_LASTS_MS` in src/apps/profile-extension/src/profiles-folder/bot.ts holds the extension's side of a
 * linking as long, so change both together.
 */
export const LINKING_LASTS_MS = 30 * 60_000

/** Discord's sign-in page, which the browser opens; the bot calls none of it, so tests need no stand-in for it. */
const DISCORD_SIGN_IN = "https://discord.com/oauth2/authorize"

/**
 * The address VS Code passes to the extension that registered for it, the profile extension, by
 * its ID (https://code.visualstudio.com/api/references/vscode-api#window.registerUriHandler).
 * `handleUri` in src/apps/profile-extension/src/profiles-folder/author.ts reads it, so change both together.
 */
const VS_CODE_LINK = "vscode://dual-input.dualinput-profiles/link"

type Linking = { id: string; created: number; discord: string | null; username: string | null; account: string | null }

/**
 * The cookie that ties a linking to the browser that started it. A linking's ID travels in
 * Discord's sign-in address, so without it, someone who started a linking could send its sign-in
 * to someone else and, once they signed in, take the code for their account from the bot's
 * requests. Discord's return is a top-level navigation, which takes a SameSite=Lax cookie along.
 */
const COOKIE = "linking"

/**
 * The secret the extension that starts a linking makes, as `nonce` in the page's address, and sends again with the
 * code. VS Code hands any `vscode://` link to the extension, so without it someone could make a link that carries a
 * code for their own account, and the extension of an author who opened it would submit under that account. The bot
 * keeps the nonce's hash with the linking, and a code trades only with the nonce it was given with.
 */
const NONCE = /^[\w-]{22,128}$/

/**
 * The extension's start: a linking of its own, tied to this browser and to the extension's nonce, and Discord's
 * sign-in, asking only for the account's identity.
 */
export async function startLinking(env: Env, url: URL): Promise<Response> {
  const nonce = url.searchParams.get("nonce") ?? ""
  if (!NONCE.test(nonce)) return page({ page: "name", linking: "", step: { at: "error" }, invite: env.DISCORD_INVITE })
  const id = randomId()
  const browser = secret()
  await env.DB.prepare("INSERT INTO linkings (id, created, browser, nonce) VALUES (?, ?, ?, ?)").bind(id, Date.now(), await hashOf(browser), await hashOf(nonce)).run()
  const signIn = new URL(DISCORD_SIGN_IN)
  signIn.search = new URLSearchParams({ client_id: env.DISCORD_APPLICATION_ID, response_type: "code", scope: "identify", redirect_uri: returnAddress(env), state: id }).toString()
  const cookie = `${COOKIE}=${browser}; Path=/v1/link; Max-Age=${LINKING_LASTS_MS / 1000}; HttpOnly; Secure; SameSite=Lax`
  return new Response(null, { status: 302, headers: { Location: signIn.toString(), "Set-Cookie": cookie } })
}

/** Discord's sign-in, back with a code for the account, or with an error when the author canceled. */
export async function discordReturned(env: Env, request: Request): Promise<Response> {
  const url = new URL(request.url)
  const linking = await linkingOf(env, url.searchParams.get("state") ?? "", request)
  const invite = env.DISCORD_INVITE
  if (!linking) return page({ page: "name", linking: "", step: { at: "error" }, invite })
  const code = url.searchParams.get("code")
  if (url.searchParams.has("error") || !code) return page({ page: "name", linking: linking.id, step: { at: "canceled" }, invite })
  try {
    const me = await asPerson<{ id: string; username: string }>(env, await accessToken(env, code, returnAddress(env)), "/users/@me")
    await env.DB.prepare("UPDATE linkings SET discord = ?, username = ? WHERE id = ?").bind(me.id, me.username, linking.id).run()
    const answer = await next(env, { ...linking, discord: me.id, username: me.username })
    return page({ page: "name", linking: linking.id, invite, ...answer })
  } catch (error) {
    // The author sees only that it failed, so the reason goes to the Worker's log.
    console.error("linking failed after Discord's sign-in:", error)
    return page({ page: "name", linking: linking.id, step: { at: "error" }, invite })
  }
}

/**
 * The name page's Continue: the name the author picked, taken for a new account unless someone holds it or it breaks the
 * rules. A new account makes its signature next, starting from the one its ID rolls.
 */
export async function pickName(env: Env, request: Request): Promise<Response> {
  const sent = await read<{ linking?: unknown; name?: unknown }>(request)
  const linking = await linkingOf(env, typeof sent?.linking === "string" ? sent.linking : "", request)
  if (!linking?.discord || !linking.username || typeof sent?.name !== "string") return answer({ step: { at: "error" } })
  if (linking.account) return answer(await next(env, linking))
  const typed = sent.name
  const discordName = linking.username
  const name = displayName(typed)
  if (name === null) return answer({ step: { at: "pick", discord: discordName, name: typed, broken: typed } })
  const id = randomId()
  try {
    await env.DB.prepare("INSERT INTO accounts (id, discord, name, name_key, created) VALUES (?, ?, ?, ?, ?)").bind(id, linking.discord, name, nameKey(name), Date.now()).run()
  } catch (error) {
    // The table's unique keys settle two links at once: one name, or one Discord account, held twice.
    const message = String(error)
    if (message.includes("accounts.name_key")) return answer({ step: { at: "pick", discord: discordName, name, taken: name } })
    if (!message.includes("accounts.discord")) throw error
    return answer(await next(env, linking))
  }
  return answer({ step: { at: "sign", name, hand: handOf(id, name) } })
}

/**
 * The signature step's Continue: the signature the author made, kept unless it's the one their ID rolls, which whatever
 * draws it works out again from the ID.
 */
export async function pickHand(env: Env, request: Request): Promise<Response> {
  const sent = await read<{ linking?: unknown; hand?: unknown }>(request)
  const linking = await linkingOf(env, typeof sent?.linking === "string" ? sent.linking : "", request)
  const account = linking?.discord ? await accountByDiscord(env, linking.discord) : null
  const hand = handFrom(sent?.hand)
  if (!linking || !account || !hand) return answer({ step: { at: "error" } })
  if (JSON.stringify(hand) !== JSON.stringify(handFrom(handOf(account.id, account.name)))) await saveHand(env, account.id, hand)
  return answer(await next(env, linking))
}

/** The join page's Continue: the server's check again, once the author says they joined. */
export async function recheckMember(env: Env, request: Request): Promise<Response> {
  const sent = await read<{ linking?: unknown }>(request)
  const linking = await linkingOf(env, typeof sent?.linking === "string" ? sent.linking : "", request)
  if (!linking?.discord) return answer({ step: { at: "error" } })
  return answer(await next(env, linking))
}

/**
 * The extension's trade of the one-time code, with the nonce it started the linking with, for a token, which works once,
 * and the account's contributor name, which the extension shows under Submit.
 */
export async function tradeCode(env: Env, request: Request): Promise<Response> {
  const sent = await read<{ code?: unknown; nonce?: unknown }>(request)
  if (typeof sent?.code !== "string" || typeof sent.nonce !== "string") return Response.json({ error: "the request didn't read" }, { status: 400 })
  const linking = await env.DB.prepare("SELECT l.id, l.account, a.name FROM linkings l JOIN accounts a ON a.id = l.account WHERE l.code = ? AND l.nonce = ? AND l.created > ?")
    .bind(await hashOf(sent.code), await hashOf(sent.nonce), Date.now() - LINKING_LASTS_MS)
    .first<{ id: string; account: string; name: string }>()
  if (!linking) return Response.json({ error: "the code isn't one the bot gave, or it's over" }, { status: 403 })
  const token = secret()
  // The linking goes with the trade, so its code can't be traded twice.
  const [taken] = await env.DB.batch([
    env.DB.prepare("DELETE FROM linkings WHERE id = ?").bind(linking.id),
    env.DB.prepare("INSERT INTO tokens (hash, account, created) VALUES (?, ?, ?)").bind(await hashOf(token), linking.account, Date.now()),
  ])
  if (!taken?.meta.changes) return Response.json({ error: "the code isn't one the bot gave, or it's over" }, { status: 403 })
  return Response.json({ token, name: linking.name })
}

/**
 * Where a signed-in linking goes next: joining the server first, for an account that isn't in it;
 * the hand-back to VS Code, for one with an account; or the name page, for one without.
 */
async function next(env: Env, linking: Linking): Promise<NameAnswer> {
  const discordId = linking.discord ?? ""
  if (!(await inServer(env, discordId))) return { step: { at: "join" } }
  const account = await env.DB.prepare("SELECT id FROM accounts WHERE discord = ?").bind(discordId).first<{ id: string }>()
  if (!account) return { step: { at: "pick", discord: linking.username ?? "", name: linking.username ?? "" } satisfies NameStep }
  const code = secret()
  await env.DB.prepare("UPDATE linkings SET account = ?, code = ? WHERE id = ?").bind(account.id, await hashOf(code), linking.id).run()
  return { step: { at: "done" }, link: `${VS_CODE_LINK}?code=${code}` }
}

/** The linking `id` names, if it isn't over and `request` comes from the browser that started it. */
async function linkingOf(env: Env, id: string, request: Request): Promise<Linking | null> {
  const browser = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(request.headers.get("Cookie") ?? "")?.[1]
  if (!id || !browser) return null
  return env.DB.prepare("SELECT id, created, discord, username, account FROM linkings WHERE id = ? AND browser = ? AND created > ?")
    .bind(id, await hashOf(browser), Date.now() - LINKING_LASTS_MS)
    .first<Linking>()
}

/** The address Discord's sign-in sends the browser back to, which the app's Developer Portal lists among its redirects. */
function returnAddress(env: Env): string {
  return `${env.BOT_ADDRESS}/v1/link/discord`
}

function answer(body: NameAnswer): Response {
  return Response.json(body)
}

async function read<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T
  } catch {
    return null
  }
}
