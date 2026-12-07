// Discord's checks of the bot's address: a ping signed with the app's key gets a pong, and a
// request whose signature doesn't verify gets a 401
// (https://discord.com/developers/docs/interactions/overview#setting-up-an-endpoint).

import assert from "node:assert/strict"
import { generateKeyPairSync, sign } from "node:crypto"
import { test } from "node:test"

import worker, { type Env } from "../src/index.ts"

const ADDRESS = "https://bot.example/discord/interactions"

/**
 * A fresh app key, the Worker's environment holding its public half, and a way to sign with it. A
 * ping needs none of the environment's other parts, the database among them, so they're left out.
 */
function app() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519")
  const hex = Buffer.from(publicKey.export({ format: "jwk" }).x ?? "", "base64url").toString("hex")
  return {
    env: { DISCORD_APPLICATION_ID: "2", DISCORD_PUBLIC_KEY: hex, DISCORD_SERVER_ID: "3" } as Partial<Env> as Env,
    request(body: string, { timestamp = "1765052400", signedBody = body } = {}) {
      const signature = sign(null, Buffer.from(timestamp + signedBody), privateKey).toString("hex")
      return new Request(ADDRESS, {
        method: "POST",
        headers: { "X-Signature-Ed25519": signature, "X-Signature-Timestamp": timestamp, "Content-Type": "application/json" },
        body,
      })
    },
  }
}

const PING = JSON.stringify({ type: 1, id: "1", application_id: "2", token: "t", version: 1 })

/** A ping leaves no work to run after its answer, so the runtime's hook for that does nothing here. */
const CTX = { waitUntil: () => undefined }

test("a signed ping gets a pong", async () => {
  const a = app()
  const answer = await worker.fetch(a.request(PING), a.env, CTX)
  assert.equal(answer.status, 200)
  assert.deepEqual(await answer.json(), { type: 1 })
})

test("a request signed over other bytes, signed by another key, or unsigned gets a 401", async () => {
  const a = app()
  const other = app()
  const tampered = a.request(PING, { signedBody: PING.replace('"t"', '"u"') })
  assert.equal((await worker.fetch(tampered, a.env, CTX)).status, 401)
  assert.equal((await worker.fetch(other.request(PING), a.env, CTX)).status, 401)
  const unsigned = new Request(ADDRESS, { method: "POST", body: PING })
  assert.equal((await worker.fetch(unsigned, a.env, CTX)).status, 401)
})

test("anything but a POST to the interactions address gets a 404", async () => {
  const a = app()
  assert.equal((await worker.fetch(new Request(ADDRESS), a.env, CTX)).status, 404)
  assert.equal((await worker.fetch(new Request("https://bot.example/", { method: "POST", body: PING }), a.env, CTX)).status, 404)
})
