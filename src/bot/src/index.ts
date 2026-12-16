// The submission bot: Dual Input's Discord bot, in a Cloudflare Worker of its own, which takes
// an author's change from the profile extension, posts its card in the profile's post on
// Dual Input's Discord server, and merges it into dual-input/profiles once someone allowed to
// approve it does (record/areas/profiles/09-getting-and-submitting.md, "How it works"). It
// answers requests and holds no connection to Discord.

import { meRequest } from "./accounts.ts"
import { verified } from "./discord.ts"
import { handle } from "./interactions.ts"
import { discordReturned, LINKING_LASTS_MS, pickHand, pickName, recheckMember, startLinking, tradeCode } from "./link.ts"
import { changesRequest, contributorsRequest } from "./contributors.ts"
import { openPage } from "./open.ts"
import { dailyPeople } from "./people.ts"
import { dailyPosts } from "./posts.ts"
import { signPage, signRequest, SIGNING_LASTS_MS } from "./signing.ts"
import { runStep, type Step } from "./steps.ts"
import { refusalAnswer, submit, version, waiting, withdrawRequest } from "./submissions.ts"
import { webhook } from "./webhooks.ts"

/** What src/bot/wrangler.jsonc gives the Worker, and the secrets set on it by hand. */
export interface Env {
  DB: D1Database
  /** The Discord app's ID, which registering the bot's commands and its sign-in need. */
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
  /** The Aircraft forum, where each profile's post goes. */
  DISCORD_AIRCRAFT_FORUM: string
  /** The Modules forum, where each module's post goes. */
  DISCORD_MODULES_FORUM: string
  /** The Reviewer role, which the user gives, and which a card mentions first among who can approve. */
  DISCORD_REVIEWER_ROLE: string
  /** The user's own Discord account, the one that may `/block`, `/unblock`, and close any submission. */
  DISCORD_OWNER: string
  /** The Profile developer role, which the bot gives each submitter at their first merge. */
  DISCORD_DEVELOPER_ROLE: string
  /** The secret the GitHub App signs each webhook with, a secret of the Worker's. */
  GITHUB_WEBHOOK_SECRET: string
  /** Each forum's Closed tag, which marks an ended post, one for each since a tag belongs to one forum. */
  DISCORD_AIRCRAFT_CLOSED_TAG: string
  DISCORD_MODULES_CLOSED_TAG: string
  /** GitHub's REST API, as `https://api.github.com`, or a test's stand-in. */
  GITHUB_API: string
  /** The profiles' repository, as `dual-input/profiles`. */
  GITHUB_REPOSITORY: string
  /** The bot's GitHub App's ID, which its JWT names. */
  GITHUB_APP_ID: string
  /** The app's installation on the profiles' repository. */
  GITHUB_INSTALLATION_ID: string
  /** The app's private key, a secret, as the PEM GitHub hands out. */
  GITHUB_APP_KEY: string
  /** The queue of the bot's steps, which the Worker sends and takes back one a run. */
  STEPS: Queue<Step>
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      return await route(request, env, ctx)
    } catch (error) {
      const refusal = refusalAnswer(error)
      if (refusal) return refusal
      throw error
    }
  },

  /**
   * The daily check: linkings left unfinished go, since their codes can't be traded once they're
   * over, and so do the signature page's links that are over; each profile's post gets a step,
   * which makes it, opens it, and draws its summary again; and so does each person who picked a name
   * or a signature, in case the step that should have written it failed.
   */
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    await env.DB.prepare("DELETE FROM linkings WHERE created <= ?").bind(Date.now() - LINKING_LASTS_MS).run()
    await env.DB.prepare("DELETE FROM signings WHERE created <= ?").bind(Date.now() - SIGNING_LASTS_MS).run()
    await dailyPeople(env)
    // A GitHub that's down leaves the posts for tomorrow's check.
    await dailyPosts(env).catch((error) => console.error("the daily check of the posts failed:", error))
  },

  /**
   * One of the bot's steps: src/bot/wrangler.jsonc gives the queue's consumer one a run, so each
   * has its own 50 calls. A step that throws runs again later, as many times as the config says.
   */
  async queue(batch: MessageBatch<Step>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      try {
        await runStep(env, message.body)
        message.ack()
      } catch (error) {
        console.error(`the ${message.body.kind} step ${JSON.stringify(message.body)} failed, try ${message.attempts}:`, error)
        message.retry()
      }
    }
  },
}

/** Each request by its method and path; a path that names a submission carries its ID. */
async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url)
  switch (`${request.method} ${url.pathname}`) {
    case "POST /discord/interactions": {
      const interaction = await verified(request, env.DISCORD_PUBLIC_KEY)
      return interaction instanceof Response ? interaction : handle(env, interaction, ctx)
    }
    case "GET /v1/link":
      return startLinking(env, url)
    case "GET /v1/link/discord":
      return discordReturned(env, request)
    case "POST /v1/link/name":
      return pickName(env, request)
    case "POST /v1/link/signature":
      return pickHand(env, request)
    case "POST /v1/link/member":
      return recheckMember(env, request)
    case "POST /v1/token":
      return tradeCode(env, request)
    case "GET /v1/me":
      return meRequest(env, request)
    case "POST /v1/signature":
      return signRequest(env, request)
    case "POST /v1/submissions":
      return submit(env, request)
    case "GET /v1/waiting":
      return waiting(env, request)
    case "GET /v1/changes":
      return changesRequest(env, url)
    case "GET /v1/contributors":
      return contributorsRequest(env)
    case "POST /github/webhooks":
      return webhook(env, request, ctx)
  }
  const [, id, withdraw] = /^\/v1\/submissions\/(\w+)(\/withdraw)?$/.exec(url.pathname) ?? []
  if (id && request.method === "GET" && !withdraw) return version(env, id)
  if (id && request.method === "POST" && withdraw) return withdrawRequest(env, request, id)
  const [, opened] = /^\/open\/(\w+)$/.exec(url.pathname) ?? []
  if (opened && request.method === "GET") return openPage(env, opened)
  const [, signing] = /^\/sign\/([\w-]+)$/.exec(url.pathname) ?? []
  if (signing && request.method === "GET") return signPage(env, signing)
  return new Response("no such request", { status: 404 })
}
