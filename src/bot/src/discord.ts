// What every request from Discord goes through before the bot acts on it. Discord sends each
// command, button press, and modal to the bot's address, signed with the app's Ed25519 key, and
// refuses to save an address whose Worker answers a request with a bad signature as if it were
// good, so a request that doesn't verify gets a 401 and nothing else
// (https://discord.com/developers/docs/interactions/overview#setting-up-an-endpoint).

import { type APIInteraction, InteractionResponseType, InteractionType } from "discord-api-types/v10"

const SIGNATURE_HEADER = "X-Signature-Ed25519"
const TIMESTAMP_HEADER = "X-Signature-Timestamp"

/**
 * The interaction a request carries, once its signature verifies against `publicKey`, the app's
 * key in hex as the Developer Portal shows it, or the Response that refuses it. Discord signs the
 * timestamp header's text followed by the body's bytes.
 */
export async function verified(request: Request, publicKey: string): Promise<APIInteraction | Response> {
  const key = unhex(publicKey, 32)
  const signature = unhex(request.headers.get(SIGNATURE_HEADER) ?? "", 64)
  const timestamp = request.headers.get(TIMESTAMP_HEADER) ?? ""
  const body = new Uint8Array(await request.arrayBuffer())
  if (!key || !signature || !timestamp) return refuse()
  const signed = new Uint8Array([...new TextEncoder().encode(timestamp), ...body])
  try {
    const verifier = await crypto.subtle.importKey("raw", key, { name: "Ed25519" }, false, ["verify"])
    if (!(await crypto.subtle.verify({ name: "Ed25519" }, verifier, signature, signed))) return refuse()
  } catch {
    // A key that isn't a point on the curve fails the import, which is a signature that
    // didn't match.
    return refuse()
  }
  try {
    return JSON.parse(new TextDecoder().decode(body)) as APIInteraction
  } catch {
    return new Response("the body isn't JSON", { status: 400 })
  }
}

/** Discord's ping, which it sends to check the address, answered with a pong. */
export function pong(interaction: APIInteraction): Response | null {
  return interaction.type === InteractionType.Ping ? Response.json({ type: InteractionResponseType.Pong }) : null
}

function refuse(): Response {
  return new Response("the signature didn't verify", { status: 401 })
}

function unhex(text: string, length: number): Uint8Array<ArrayBuffer> | null {
  if (text.length !== length * 2 || !/^[0-9a-f]*$/i.test(text)) return null
  const out = new Uint8Array(length)
  for (let i = 0; i < length; i++) out[i] = parseInt(text.slice(i * 2, i * 2 + 2), 16)
  return out
}
