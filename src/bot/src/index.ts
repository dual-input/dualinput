// The submission bot: Dual Input's Discord bot, in a Cloudflare Worker of its own, which takes
// an author's change from the profile extension, posts its card in the profile's post on
// Dual Input's Discord server, and merges it into dual-input/profiles once someone allowed to
// approve it does (record/areas/profiles/09-getting-and-submitting.md, "How it works"). It
// answers requests and holds no connection to Discord.

import { pong, verified } from "./discord.ts"

/** The address that Discord sends interactions to, which the app's Developer Portal names. */
const INTERACTIONS = "/discord/interactions"

/** What src/bot/wrangler.jsonc gives the Worker. */
export interface Env {
  /** The Discord app's ID, which registering the bot's commands names. */
  DISCORD_APPLICATION_ID: string
  /** The app's public key, in hex, which Discord signs each interaction with the private half of. */
  DISCORD_PUBLIC_KEY: string
  /** Dual Input's Discord server, the one server the bot serves. */
  DISCORD_SERVER_ID: string
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname
    if (path === INTERACTIONS && request.method === "POST") return interaction(request, env)
    return new Response("no such request", { status: 404 })
  },
}

async function interaction(request: Request, env: Env): Promise<Response> {
  const interaction = await verified(request, env.DISCORD_PUBLIC_KEY)
  if (interaction instanceof Response) return interaction
  return pong(interaction) ?? new Response("no such interaction", { status: 400 })
}
