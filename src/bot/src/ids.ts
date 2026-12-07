// The bot's random IDs and secrets, and the hash it keeps of a secret in place of the secret.

/** A random ID of ours, 16 bytes as hex, for an account, a linking, or a submission. */
export function randomId(): string {
  return hex(crypto.getRandomValues(new Uint8Array(16)))
}

/**
 * A secret the bot hands out once, 32 random bytes as base64url, so it can sit in a URL: a token for
 * the extension, or the one-time code the browser hands VS Code.
 */
export function secret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

/** The SHA-256 of `text`, as hex, which the bot keeps of a secret so its tables hold no secret itself. */
export async function hashOf(text: string): Promise<string> {
  return hashBytes(new TextEncoder().encode(text))
}

/**
 * The SHA-256 of `bytes`, as lowercase hex, which is how the profiles' CI names each version of a
 * file in `sources.json` (`hash` in src/engines/profile-engine/src/bundle.rs), so an author's
 * starting hash compares with one the bot works out.
 */
export async function hashBytes(bytes: Uint8Array): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>)))
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
}
