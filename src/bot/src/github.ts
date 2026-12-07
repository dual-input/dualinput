// GitHub's REST API, as the bot calls it: as its GitHub App, installed on the profiles' repository
// alone (record/areas/profiles/09-getting-and-submitting.md, "How it works"). The app signs a JWT
// with its private key, trades it for an installation token, which lasts an hour, and makes each
// call with that. `GITHUB_API` names GitHub's address, and a test's stand-in's in its place.

import { hashBytes } from "./ids.ts"
import type { Env } from "./index.ts"

/** GitHub's answer to a call that failed, with its status and its own error. */
export class GitHubError extends Error {
  readonly status: number
  readonly body: string
  constructor(status: number, body: string) {
    super(`GitHub answered ${status}: ${body}`)
    this.status = status
    this.body = body
  }
}

/** The installation token this isolate last got, kept until a few minutes before it lapses. */
let installation: { token: string; until: number } | null = null

/** How long before an installation token lapses the bot gets another, so a call never carries one that lapses on the way. */
const RENEW_BEFORE_MS = 5 * 60_000

/** A call to GitHub as the bot's app on the profiles' repository, which throws GitHub's error on a refusal. */
export async function github<T = unknown>(env: Env, method: string, route: string, body?: unknown): Promise<T> {
  return call<T>(env, method, route, `Bearer ${await installationToken(env)}`, body)
}

/** The repository's path, as `/repos/dual-input/profiles`, which most calls start with. */
export function repo(env: Env): string {
  return `/repos/${env.GITHUB_REPOSITORY}`
}

/** A file on a branch of the profiles' repository, its bytes and their hash, or none when it isn't there. */
export async function fileAt(env: Env, path: string, ref: string): Promise<{ bytes: Uint8Array; hash: string } | null> {
  try {
    const found = await github<{ content: string }>(env, "GET", `${repo(env)}/contents/${path}?ref=${encodeURIComponent(ref)}`)
    const bytes = Uint8Array.from(atob(found.content.replace(/\n/g, "")), (c) => c.charCodeAt(0))
    return { bytes, hash: await hashBytes(bytes) }
  } catch (error) {
    if (error instanceof GitHubError && error.status === 404) return null
    throw error
  }
}

/** The commit `main` points at. */
export async function mainHead(env: Env): Promise<string> {
  return (await github<{ object: { sha: string } }>(env, "GET", `${repo(env)}/git/ref/heads/main`)).object.sha
}

/**
 * A commit on `parent` that writes `content` to `path`, by `author`, with `message`, which no
 * branch points at yet. Its email is the bot's, since nobody gives the bot theirs.
 */
export async function commitFile(env: Env, change: { parent: string; path: string; content: string; message: string; author: string }): Promise<string> {
  const parent = await github<{ tree: { sha: string } }>(env, "GET", `${repo(env)}/git/commits/${change.parent}`)
  const tree = await github<{ sha: string }>(env, "POST", `${repo(env)}/git/trees`, {
    base_tree: parent.tree.sha,
    tree: [{ path: change.path, mode: "100644", type: "blob", content: change.content }],
  })
  const author = { name: change.author, email: COMMIT_EMAIL }
  const commit = await github<{ sha: string }>(env, "POST", `${repo(env)}/git/commits`, { message: change.message, tree: tree.sha, parents: [change.parent], author })
  return commit.sha
}

/** The address every commit the bot makes gives its author, which no inbox reads. */
const COMMIT_EMAIL = "submissions@bot.dualinput.app"

/** Points `branch` at `sha`, making it when `make`, and moving it to a commit not after its own otherwise. */
export async function setBranch(env: Env, branch: string, sha: string, make: boolean): Promise<void> {
  if (make) await github(env, "POST", `${repo(env)}/git/refs`, { ref: `refs/heads/${branch}`, sha })
  else await github(env, "PATCH", `${repo(env)}/git/refs/heads/${branch}`, { sha, force: true })
}

/** Deletes `branch`, and does nothing when it's already gone. */
export async function deleteBranch(env: Env, branch: string): Promise<void> {
  try {
    await github(env, "DELETE", `${repo(env)}/git/refs/heads/${branch}`)
  } catch (error) {
    if (!(error instanceof GitHubError && (error.status === 404 || error.status === 422))) throw error
  }
}

/** The page of the repository at `path` on GitHub, as a person opens it. */
export function webPage(env: Env, path: string): string {
  return `https://github.com/${env.GITHUB_REPOSITORY}/${path}`
}

async function installationToken(env: Env): Promise<string> {
  if (installation && installation.until > Date.now() + RENEW_BEFORE_MS) return installation.token
  const got = await call<{ token: string; expires_at: string }>(env, "POST", `/app/installations/${env.GITHUB_INSTALLATION_ID}/access_tokens`, `Bearer ${await appJwt(env)}`)
  installation = { token: got.token, until: Date.parse(got.expires_at) }
  return got.token
}

/**
 * The JWT that says the bot is its GitHub App: signed with the app's key, issued a minute ago,
 * since GitHub's clock may run behind ours, and lasting the 10 minutes GitHub allows at most
 * (https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-json-web-token-jwt-for-a-github-app).
 */
async function appJwt(env: Env): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const part = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)))
  const unsigned = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iat: now - 60, exp: now + 9 * 60, iss: env.GITHUB_APP_ID })}`
  const key = await crypto.subtle.importKey("pkcs8", privateKeyDer(env.GITHUB_APP_KEY), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"])
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)))
  return `${unsigned}.${base64url(signature)}`
}

/**
 * The app's private key as PKCS#8, which Web Crypto imports. GitHub hands the key out as PKCS#1,
 * "BEGIN RSA PRIVATE KEY", which Web Crypto refuses, so that one is wrapped in PKCS#8's few bytes:
 * a version, the RSA algorithm's ID, and the PKCS#1 key as an octet string (RFC 5208, section 5).
 */
function privateKeyDer(pem: string): Uint8Array<ArrayBuffer> {
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s/g, "")), (c) => c.charCodeAt(0))
  if (!pem.includes("BEGIN RSA PRIVATE KEY")) return der
  const rsaAlgorithm = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]
  const body = [0x02, 0x01, 0x00, ...rsaAlgorithm, 0x04, ...derLength(der.length), ...der]
  return new Uint8Array([0x30, ...derLength(body.length), ...body])
}

/** A DER length: one byte under 128, and otherwise a byte saying how many bytes follow. */
function derLength(length: number): number[] {
  if (length < 0x80) return [length]
  const bytes: number[] = []
  for (let left = length; left > 0; left >>= 8) bytes.unshift(left & 0xff)
  return [0x80 | bytes.length, ...bytes]
}

function base64url(bytes: Uint8Array): string {
  let text = ""
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

async function call<T>(env: Env, method: string, route: string, authorization: string, body?: unknown): Promise<T> {
  const answer = await fetch(`${env.GITHUB_API}${route}`, {
    method,
    headers: {
      Authorization: authorization,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      // GitHub refuses a call with no User-Agent.
      "User-Agent": "dualinput-bot",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (answer.status === 204) return undefined as T
  const text = await answer.text()
  if (!answer.ok) throw new GitHubError(answer.status, text)
  return JSON.parse(text) as T
}
