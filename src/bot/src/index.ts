// The submission bot: Dual Input's Discord bot, in a Cloudflare Worker of its own, which takes
// an author's change from the profile extension, posts its card in the profile's post on
// Dual Input's Discord server, and merges it into dual-input/profiles once someone allowed to
// approve it does (record/areas/profiles/09-getting-and-submitting.md, "How it works"). It
// answers requests and holds no connection to Discord.

import { pong, verified } from "./discord.ts"
import { discordReturned, LINKING_LASTS_MS, pickName, recheckMember, startLinking, tradeCode } from "./link.ts"

/** What src/bot/wrangler.jsonc gives the Worker, and the secrets set on it by hand. */
export interface Env {
  DB: D1Database
  /** The Discord app's ID, which registering the bot's commands and its sign-in name. */
  DISCORD_APPLICATION_ID: string
  /** The app's public key, in hex, which Discord signs each interaction with the private half of. */
  DISCORD_PUBLIC_KEY: string
  /** Dual Input's Discord server, the one server the bot serves. */
  DISCORD_SERVER_ID: string
  /** Discord's REST API, as `https://discord.com/api/v10`, or a test's stand-in. */
  DISCORD_API: string
  /** The server's invite, which the name page links for an author who isn't in it. */
  DISCORD_INVITE: string
  /** The bot's own address, as `https://bot.dualinput.app`, which Discord's sign-in sends the browser back to. */
  BOT_ADDRESS: string
  /** The bot's token, a secret, which its calls to Discord carry. */
  DISCORD_BOT_TOKEN: string
  /** The app's OAuth2 secret, which trading a sign-in's code for its access token needs. */
  DISCORD_CLIENT_SECRET: string
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    switch (`${request.method} ${url.pathname}`) {
      case "POST /discord/interactions":
        return interaction(request, env)
      case "GET /v1/link":
        return startLinking(env)
      case "GET /v1/link/discord":
        return discordReturned(env, url)
      case "POST /v1/link/name":
        return pickName(env, request)
      case "POST /v1/link/member":
        return recheckMember(env, request)
      case "POST /v1/token":
        return tradeCode(env, request)
    }
    return new Response("no such request", { status: 404 })
  },

  /** The daily check: linkings left unfinished go, since their codes can't be traded once they're over. */
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    await env.DB.prepare("DELETE FROM linkings WHERE created <= ?").bind(Date.now() - LINKING_LASTS_MS).run()
  },
}

async function interaction(request: Request, env: Env): Promise<Response> {
  const interaction = await verified(request, env.DISCORD_PUBLIC_KEY)
  if (interaction instanceof Response) return interaction
  return pong(interaction) ?? new Response("no such interaction", { status: 400 })
}
