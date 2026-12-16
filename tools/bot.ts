// The submission bot's tools, run by hand (record/areas/profiles/09-getting-and-submitting.md,
// "How it works").
//
//   node tools/bot.ts preview <channel ID>
//   node tools/bot.ts chips
//   node tools/bot.ts commands
//   node tools/bot.ts deploy [commit]
//   node tools/bot.ts secret <name> [file]
//
// `deploy` builds the bot's pages, applies D1's migrations, and deploys the Worker, and
// .github/workflows/bot.yml runs it with the commit whenever CI passes on main. `secret` sets one
// of the Worker's secrets without its value showing anywhere.
//
// `chips` draws each profile status's badge as the EFB app draws it, deploys the bot's Worker,
// which serves the pictures, and then writes their addresses into src/bot/src/chips.ts.
//
// `commands` registers src/bot/src/commands.ts's commands in Dual Input's server, in place of
// the ones it had, which Discord shows at once, as it does a server's own commands.
//
// `preview` posts each of src/bot/dev/messages.ts's messages in the channel, as the bot, and
// edits them in place each time a file in src/bot/ or this tool changes, until it's stopped
// with Ctrl+C, so the bot's words and layout are settled by eye in Discord itself. Each round
// first draws the bot's own emoji from src/bot/dev/icons.ts, uploads any that changed to the
// Discord app, and writes their IDs into src/bot/src/emojis.ts. It asks for the bot's token with
// input it doesn't show, which keeps the token out of the terminal's history, or reads it from
// DISCORD_BOT_TOKEN, and runs each round as a Node of its own, handed the token in its
// environment, so a round reads every file as it is now, this tool's own code included. It
// keeps the messages' IDs in target/bot-preview/, so a later run edits the same messages rather
// than posting new ones.

import { spawnSync } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { fileURLToPath, pathToFileURL } from "node:url"

import { icons } from "lucide-react"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import sharp from "sharp"

import type { Icon } from "../src/bot/dev/icons.ts"
import type { Sample } from "../src/bot/dev/messages.ts"
import { QUIET, WRANGLER } from "./lib/backend.ts"
import { buildBotPages } from "./lib/bot-pages.ts"
import { ROOT } from "./lib/repo.ts"
import { Failed, main, output, run } from "./lib/run.ts"

const API = "https://discord.com/api/v10"
const EMOJIS = path.join(ROOT, "src", "bot", "src", "emojis.ts")
/** The bot's token, kept between runs, encrypted with Windows' DPAPI for this Windows account alone. */
const TOKEN = path.join(ROOT, "target", "bot-preview", "token")
const BOT = path.join(ROOT, "src", "bot")
const SELF = fileURLToPath(import.meta.url)

/** The side of each emoji's picture, which Discord shows at 22px in text and 48px alone. */
const EMOJI_PX = 128
/** The side of the icon drawn in it, centered, so the emoji keeps room from the text beside it. */
const ICON_PX = 80
/**
 * The side of an icon alone in a button, where Discord shows an emoji at 19.25px and draws its own
 * icons, such as a link button's, at 16px, so the two match.
 */
const BUTTON_ICON_PX = Math.round((EMOJI_PX * 16) / 19.25)
/** The side, on screen, of the picture Discord shows beside a section's text, which a chip there fills. */
const SQUARE_PX = 85

main(async () => {
  const [step, channel, ...rest] = process.argv.slice(2)
  if (step === "chips" && !channel) return chips()
  if (step === "commands" && !channel) return commands()
  if (step === "deploy" && (!channel || /^[0-9a-f]{40}$/.test(channel)) && !rest.length) return deploy(channel)
  if (step === "secret" && channel) return secret(channel, rest[0])
  if ((step !== "preview" && step !== "round") || !channel || !/^\d+$/.test(channel) || rest.length) {
    throw new Failed("usage: node tools/bot.ts preview <channel ID> | chips | commands | deploy [commit] | secret <name> [file]")
  }
  if (step === "round") return round(channel)
  let token = process.env.DISCORD_BOT_TOKEN || savedToken()
  let me = token ? ((await rest_(token)("GET", "/users/@me").catch(() => null)) as { username: string } | null) : null
  if (!me) {
    token = await askHidden("The bot's token, from its Bot page in Discord's Developer Portal: ")
    me = (await rest_(token)("GET", "/users/@me")) as { username: string }
    saveToken(token)
  }
  console.log(`Posting as ${me.username} in channel ${channel}. Ctrl+C stops.`)
  const run = () => spawnSync(process.execPath, [SELF, "round", channel], { cwd: ROOT, stdio: "inherit", env: { ...process.env, DISCORD_BOT_TOKEN: token } })
  run()
  let pending: NodeJS.Timeout | undefined
  const changed = (name: string | null) => {
    // The round writes src/bot/src/emojis.ts, which would otherwise start another round.
    if (!name || !/\.ts$/.test(name) || name.endsWith("emojis.ts")) return
    clearTimeout(pending)
    pending = setTimeout(run, 300)
  }
  fs.watch(BOT, { recursive: true }, (_event, name) => changed(name))
  fs.watch(SELF, (_event, name) => changed(name))
})

/** One round: the emoji, then each sample posted or edited, in order. */
async function round(channel: string): Promise<void> {
  const token = process.env.DISCORD_BOT_TOKEN
  if (!token) throw new Failed("a round runs from `node tools/bot.ts preview`, which hands it the token")
  if (!fs.existsSync(TOKEN)) saveToken(token)
  const discord = rest_(token)
  await emojis(discord)
  // The bot's own role, the one sure to exist in the server, which a sample's role mention names.
  const me = (await discord("GET", "/users/@me")) as { id: string }
  const roles = (await discord("GET", `/guilds/${serverId()}/roles`)) as { id: string; tags?: { bot_id?: string } }[]
  const role = roles.find((r) => r.tags?.bot_id === me.id)?.id ?? ""
  const { messages } = (await import(pathToFileURL(path.join(BOT, "dev", "messages.ts")).href)) as { messages: (role: string) => Sample[] }
  const MESSAGES = messages(role)
  const forum = MESSAGES.some((s) => s.post) ? await profilesForum(discord) : undefined
  const file = path.join(ROOT, "target", "bot-preview", `${channel}.json`)
  // Each sample's name, its message's ID, whether it opened a post, whose ID is its first message's
  // too, and the channel a message in a post went into.
  const posted: [string, string, boolean?, string?][] = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : []
  // A sample added, removed, or moved posts every message again, so they stay in the samples' order.
  const sameOrder = posted.length === MESSAGES.length && posted.every(([name], i) => name === MESSAGES[i]!.name)
  if (!sameOrder) {
    for (const [, id, post, where] of posted) await discord("DELETE", post ? `/channels/${id}` : `/channels/${where ?? channel}/messages/${id}`).catch(() => undefined)
    posted.length = 0
  }
  for (const [i, sample] of MESSAGES.entries()) {
    const id = posted[i]?.[1]
    // A sample in a post goes in the post an earlier sample opened, and any other in the channel.
    const where = sample.in ? posted.find(([name]) => name === sample.in)?.[1] : channel
    // A mention of a sample's post, `<#post:post, partial>`, becomes the post's own, as posted
    // earlier in this round.
    const postId = (name: string) => posted.find(([sampleName, , isPost]) => sampleName === name && isPost)?.[1]
    const message = JSON.parse(
      JSON.stringify(sample.message).replace(/<#post:([^>]+)>/g, (written, name: string) => (postId(name) ? `<#${postId(name)}>` : written)),
    ) as Sample["message"]
    try {
      if (sample.post && id) {
        // A closed post opens again for the round, since nothing in it can be edited while it's closed.
        await discord("PATCH", `/channels/${id}`, { name: sample.post.title, applied_tags: forum!.tags(sample.post.tags ?? []), archived: false })
        await discord("PATCH", `/channels/${id}/messages/${id}`, message)
      } else if (sample.post) {
        const thread = (await discord("POST", `/channels/${forum!.id}/threads`, { name: sample.post.title, applied_tags: forum!.tags(sample.post.tags ?? []), message })) as { id: string }
        posted[i] = [sample.name, thread.id, true]
      } else if (!where) throw new Failed(`no sample opened the post ${sample.in} before it`)
      else if (id) await discord("PATCH", `/channels/${where}/messages/${id}`, message)
      else posted[i] = [sample.name, ((await discord("POST", `/channels/${where}/messages`, message)) as { id: string }).id, false, where]
      // A post's first message carries the reactions its sample lists, which adding again leaves
      // as they are, and none of the bot's others, as the bot takes its bell off a closed post.
      const thread = posted[i]?.[1]
      if (sample.post && thread) {
        const wanted = sample.post.reactions ?? []
        for (const emoji of wanted) await discord("PUT", `/channels/${thread}/messages/${thread}/reactions/${encodeURIComponent(emoji)}/@me`)
        const { reactions = [] } = (await discord("GET", `/channels/${thread}/messages/${thread}`)) as { reactions?: { me: boolean; emoji: { name: string } }[] }
        for (const { emoji } of reactions.filter((r) => r.me && !wanted.includes(r.emoji.name))) {
          await discord("DELETE", `/channels/${thread}/messages/${thread}/reactions/${encodeURIComponent(emoji.name)}/@me`)
        }
      }
    } catch (error) {
      console.error(`${sample.name}: ${(error as Error).message}`)
    }
  }
  // A post the bot closes is closed once every sample in it is up to date.
  for (const [i, sample] of MESSAGES.entries()) {
    const thread = posted[i]?.[1]
    if (sample.post?.closed && thread) await discord("PATCH", `/channels/${thread}`, { archived: true }).catch((error: Error) => console.error(`${sample.name}: ${error.message}`))
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(posted.filter(Boolean)))
  console.log(`${new Date().toLocaleTimeString()}: ${MESSAGES.length} messages up to date`)
}

/**
 * Deploys the bot: its three pages built into public/pages/, which isn't committed, then D1's
 * migrations, then the Worker, so the Worker never runs against tables it doesn't know. Given the
 * commit CI passed on, it deploys nothing once main has moved past that commit, since a run of CI
 * that passes late, such as one run again, would otherwise put an older Worker over main's, on a
 * D1 holding main's newer migrations, as tools/backend.ts does for the backend.
 */
async function deploy(commit?: string): Promise<void> {
  if (commit) {
    // `git ls-remote` prints "<commit>\trefs/heads/main".
    const tip = output("git", ["ls-remote", "origin", "refs/heads/main"]).split("\t")[0]
    if (tip !== commit) return console.log(`main has moved past ${commit} to ${tip}, whose own CI run deploys the bot`)
  }
  await buildBotPages()
  const config = path.join(BOT, "wrangler.jsonc")
  run(process.execPath, [WRANGLER, "d1", "migrations", "apply", "DB", "--remote", "--config", config], { env: QUIET })
  run(process.execPath, [WRANGLER, "deploy", "--config", config], { env: QUIET })
}

/**
 * Sets one of the Worker's secrets, so its value never shows on screen or sits in the terminal's
 * history: the bot's token from the copy `preview` keeps, the GitHub App's key from the file GitHub
 * downloads, the webhook's secret drawn here and copied to the clipboard for GitHub's form, and
 * the client secret from the clipboard, which is cleared after.
 */
async function secret(name: string, file?: string): Promise<void> {
  // The list lives in here, since `main` above runs before the file's later lines define anything.
  const secrets = ["DISCORD_BOT_TOKEN", "DISCORD_CLIENT_SECRET", "GITHUB_APP_KEY", "GITHUB_WEBHOOK_SECRET"]
  if (!secrets.includes(name)) throw new Failed(`the bot's secrets are ${secrets.join(", ")}`)
  let value: string
  if (name === "DISCORD_BOT_TOKEN") {
    value = savedToken() ?? ""
    if (!value) throw new Failed("no bot token kept: run `node tools/bot.ts preview <channel ID>` once, which asks for it")
  } else if (name === "GITHUB_APP_KEY") {
    if (!file || !fs.existsSync(file)) throw new Failed("usage: node tools/bot.ts secret GITHUB_APP_KEY <the .pem file GitHub downloaded>")
    value = fs.readFileSync(file, "utf8").trim()
  } else if (name === "GITHUB_WEBHOOK_SECRET") {
    value = crypto.randomBytes(32).toString("hex")
    spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "Set-Clipboard -Value $env:DUALINPUT_SECRET"], { env: { ...process.env, DUALINPUT_SECRET: value } })
  } else {
    // Copied from the Developer Portal and read from the clipboard, since a paste into a hidden prompt can
    // arrive wrapped in the terminal's own markers, which Discord then refused as `invalid_client`.
    value = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "Get-Clipboard -Raw"], { encoding: "utf8" }).stdout.trim()
    if (!/^[\w-]{20,}$/.test(value)) throw new Failed("copy the client secret from the Developer Portal's OAuth2 page first; the clipboard doesn't hold one")
    spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "Set-Clipboard -Value ' '"])
  }
  const result = spawnSync(process.execPath, [WRANGLER, "secret", "put", name, "--config", path.join(BOT, "wrangler.jsonc")], { cwd: ROOT, env: QUIET, input: value, encoding: "utf8" })
  if (result.status !== 0) throw new Failed(`wrangler secret put ${name} exited with ${result.status}:\n${result.stdout}${result.stderr}`)
  console.log(`set ${name}${name === "GITHUB_WEBHOOK_SECRET" ? ", and copied it to the clipboard for the GitHub App's Webhook secret" : ""}`)
}

/** Registers the bot's commands in Dual Input's server, as the bot, with the token `preview` keeps. */
async function commands(): Promise<void> {
  const token = process.env.DISCORD_BOT_TOKEN || savedToken()
  if (!token) throw new Failed("no bot token: run `node tools/bot.ts preview <channel ID>` once to keep one, or set DISCORD_BOT_TOKEN")
  const discord = rest_(token)
  const me = (await discord("GET", "/users/@me")) as { id: string }
  const { COMMANDS } = (await import(pathToFileURL(path.join(BOT, "src", "commands.ts")).href)) as typeof import("../src/bot/src/commands.ts")
  const registered = (await discord("PUT", `/applications/${me.id}/guilds/${serverId()}/commands`, COMMANDS)) as { name: string }[]
  console.log(`registered ${registered.map((c) => `/${c.name}`).join(", ")}`)
}

function serverId(): string {
  return configured("DISCORD_SERVER_ID")
}

/** A value src/bot/wrangler.jsonc gives the bot, as `DISCORD_SERVER_ID`, so this tool writes none of them a second time. */
function configured(name: string): string {
  const config = fs.readFileSync(path.join(BOT, "wrangler.jsonc"), "utf8")
  const value = new RegExp(`"${name}":\\s*"([^"]+)"`).exec(config)?.[1]
  if (!value) throw new Failed(`src/bot/wrangler.jsonc names no ${name}`)
  return value
}

/**
 * The Aircraft forum, which a sample with `post` opens a post in, as the bot opens a profile's, by
 * the ID src/bot/wrangler.jsonc gives the bot, so a renamed forum still takes the samples, and its
 * tags' IDs by their names, which a sample names them by.
 */
async function profilesForum(discord: Discord): Promise<{ id: string; tags: (names: string[]) => string[] }> {
  const id = configured("DISCORD_AIRCRAFT_FORUM")
  const forum = (await discord("GET", `/channels/${id}`)) as { id: string; available_tags?: { id: string; name: string }[] }
  // A tag the forum lacks is left off, with a warning, so a sample still shows until someone adds it.
  const tags = (names: string[]) =>
    names.flatMap((name) => {
      const tag = forum.available_tags?.find((t) => t.name === name)
      if (!tag) console.warn(`the Aircraft forum has no tag named ${name}, so it's left off`)
      return tag ? [tag.id] : []
    })
  return { id: forum.id, tags }
}

/**
 * Draws each icon, uploads each the app lacks under a name that carries its picture's hash, as
 * `live_1a2b3c4d`, deletes every other emoji of the app, an older picture or an icon taken out,
 * and writes src/bot/src/emojis.ts when what it holds changed. Discord can't change an emoji's
 * picture, only its name, so a redrawn icon is a new emoji.
 */
async function emojis(discord: Discord): Promise<void> {
  const { ICONS } = (await import(pathToFileURL(path.join(BOT, "dev", "icons.ts")).href)) as { ICONS: Record<string, Icon> }
  const app = ((await discord("GET", "/applications/@me")) as { id: string }).id
  const { items } = (await discord("GET", `/applications/${app}/emojis`)) as { items: { id: string; name: string; animated?: boolean }[] }
  const written: Record<string, string> = {}
  const kept = new Set<string>()
  for (const [key, drawn] of Object.entries(ICONS)) {
    const picture = await emojiPicture(drawn)
    const name = `${key}_${crypto.createHash("sha256").update(picture.data).digest("hex").slice(0, 8)}`
    let emoji = items.find((e) => e.name === name)
    if (!emoji) {
      emoji = (await discord("POST", `/applications/${app}/emojis`, { name, image: `data:${picture.type};base64,${picture.data.toString("base64")}` })) as typeof emoji
      console.log(`uploaded the emoji ${name}${emoji!.animated ? ", animated" : ""}`)
    }
    // Message text names an animated emoji with an `a` before its name.
    written[key] = `<${emoji!.animated ? "a" : ""}:${emoji!.name}:${emoji!.id}>`
    kept.add(emoji!.id)
  }
  for (const old of items.filter((e) => !kept.has(e.id))) {
    await discord("DELETE", `/applications/${app}/emojis/${old.id}`)
    console.log(`deleted the emoji ${old.name}`)
  }
  const text = `// Written by \`node tools/bot.ts preview\` from src/bot/dev/icons.ts: each of the bot's own emoji
// as Discord's message text writes it, the app's emoji by name and ID.

export const EMOJIS: Record<string, string> = ${JSON.stringify(written, null, 2).replace(/"([a-z]+)":/g, "$1:")}
`
  if (!fs.existsSync(EMOJIS) || fs.readFileSync(EMOJIS, "utf8") !== text) fs.writeFileSync(EMOJIS, text)
}

/** A spinning icon's frames, 40ms each, so it turns once a second, as Tailwind's `animate-spin` does in the apps. */
const TURN_FRAMES = 25

/**
 * An icon's picture: the icon centered in the emoji's square, or for one that spins, a turn of it
 * as an animated WebP, which keeps its smooth edges see-through where a GIF's would be either
 * solid or clear.
 */
async function emojiPicture(drawn: Icon): Promise<{ data: Buffer; type: string }> {
  let svg: string
  if ("svg" in drawn) svg = drawn.svg
  else {
    const component = icons[drawn.icon as keyof typeof icons]
    if (!component) throw new Failed(`src/bot/dev/icons.ts: Lucide has no icon ${drawn.icon}`)
    // A filled icon keeps a thinner stroke of the same color, which rounds its corners.
    const fill = drawn.filled ? { fill: drawn.color, strokeWidth: 1.5 } : { strokeWidth: 2 }
    svg = renderToStaticMarkup(createElement(component, { size: ICON_PX, color: drawn.color, ...fill }))
  }
  const side = drawn.button ? BUTTON_ICON_PX : ICON_PX
  const margin = (EMOJI_PX - side) / 2
  const frame = (markup: string) =>
    sharp(Buffer.from(markup), { density: 300 })
      .resize(side, side)
      .extend({ top: margin, bottom: margin, left: margin, right: margin, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer()
  if (!("spins" in drawn && drawn.spins)) return { data: await frame(svg), type: "image/png" }
  // Each frame turns the icon's drawing about the center of Lucide's 24-unit square.
  const turned = (degrees: number) => svg.replace(/^(<svg[^>]*>)([\s\S]*)(<\/svg>)$/, `$1<g transform="rotate(${degrees} 12 12)">$2</g>$3`)
  const frames = await Promise.all(Array.from({ length: TURN_FRAMES }, (_, i) => frame(turned((i * 360) / TURN_FRAMES))))
  const data = await sharp(frames, { join: { animated: true } }).webp({ lossless: true, loop: 0, delay: 1000 / TURN_FRAMES }).toBuffer()
  return { data, type: "image/webp" }
}

/**
 * Each profile status's badge, drawn by Edge from the rules the EFB app's `StatusBadge` draws its
 * chip with: the UI kit's Badge (src/packages/ui/src/marks.tsx), its variant for the status
 * (src/platform/efb-shell/src/session/aircraft-picker.tsx), Geist Medium, and the Lucide icon, so
 * change these when either changes. Each is a square tile of the chip's fill, the icon over the
 * label, which fills the square Discord shows beside a section's text, drawn at 2x, and written
 * into src/bot/public/chips/ under a name carrying its hash, which the bot's Worker serves, since
 * Discord keeps a picture it fetched by its address; src/bot/src/chips.ts names them.
 */
async function chips(): Promise<void> {
  const { chromium } = await import("playwright-core")
  const font = fs.readFileSync(path.join(ROOT, "src", "packages", "ui", "fonts", "Geist-Medium.ttf")).toString("base64")
  const svg = (name: keyof typeof icons, size: number) => renderToStaticMarkup(createElement(icons[name], { size, strokeWidth: 2, "aria-hidden": true }))
  // A picture keeps its colors in both of Discord's themes, and see-through fills all but
  // vanished on the light theme's white (record/areas/profiles/log.md, 2026-12-07). So each tile is
  // opaque, a dark chip on the light theme, and flat: a hairline edge drawn at 2x landed between
  // pixels once Discord drew the tile at 85px, and looked thin and uneven at the corners on a
  // screen of ordinary density (user, 2026-12-07). Complete stands a step lighter than Partial, and
  // Flawless a step lighter again, with the violet-to-sky of the apps' Flawless badge only tinting
  // its gray, so it reads as the best status without turning colorful.
  const NEUTRAL = "background: #2e2f34"
  const STATUSES = {
    flawless: ["Flawless", "Gem", "background: linear-gradient(90deg, #4e4d5c, #44515c); color: #ece9fb"],
    complete: ["Complete", "CircleCheck", "background: #3b3c42; color: #f4f4f5"],
    partial: ["Partial", "Contrast", `${NEUTRAL}; color: #a1a1aa`],
    experimental: ["Experimental", "FlaskConical", "background: #3a301c; color: #f5c451"],
  } as const
  // The badges of a profile with nothing live, a faint icon alone in the neutral fill of no
  // status, which reads as "not yet" or "not at all" with no word to name it: a new profile's
  // hourglass while its first submission waits, and once that submission ended without going
  // live, the crossed circle its card shows for the ending. The icon fades as one layer, since a
  // see-through stroke color fades each of its paths on its own, and they overlap where they meet.
  const FAINT = { new: "Hourglass", ended: "CircleX" } as const
  // A module's badge, in place of a status, which a module doesn't have: a tile like a status's,
  // in the neutral fill of no status, with a puzzle piece for something profiles fit into theirs.
  const KINDS = { module: ["Module", "Puzzle", `${NEUTRAL}; color: #e4e4e7`] } as const
  const html = `<style>
@font-face { font-family: "DualInput Geist"; font-weight: 500; src: url(data:font/ttf;base64,${font}) format("truetype"); }
body { margin: 0; background: transparent; font-family: "DualInput Geist"; }
.tile { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; width: ${SQUARE_PX}px; height: ${SQUARE_PX}px; border-radius: 8px; font-size: 12px; line-height: 16px; font-weight: 500; white-space: nowrap; margin: 4px; }
.tile .icon { display: flex; }
</style>${Object.entries({ ...STATUSES, ...KINDS })
    .map(([key, [label, iconName, style]]) => `<span class="tile" id="${key}-tile" style="${style}"><span class="icon">${svg(iconName, 20)}</span><span class="label">${label}</span></span>`)
    .join("")}${Object.entries(FAINT)
    .map(([key, iconName]) => `<span class="tile" id="${key}-tile" style="background: #2a2b30; color: #a1a1aa"><span class="icon" style="opacity: 0.5">${svg(iconName, 20)}</span></span>`)
    .join("")}`
  const browser = await chromium.launch({ channel: "msedge", args: ["--disable-gpu", "--disable-lcd-text"] })
  const folder = path.join(BOT, "public", "chips")
  fs.rmSync(folder, { recursive: true, force: true })
  fs.mkdirSync(folder, { recursive: true })
  const written: Record<string, string> = {}
  const chipsAt = `${configured("BOT_ADDRESS")}/chips`
  try {
    const page = await (await browser.newContext({ deviceScaleFactor: 2 })).newPage()
    await page.setContent(html)
    await page.evaluate(() => document.fonts.ready)
    for (const key of [...Object.keys(STATUSES), ...Object.keys(KINDS), ...Object.keys(FAINT)]) {
      const png = await page.locator(`#${key}-tile`).screenshot({ omitBackground: true })
      const name = `${key}-badge-${crypto.createHash("sha256").update(png).digest("hex").slice(0, 8)}.png`
      fs.writeFileSync(path.join(folder, name), png)
      written[`${key}-tile`] = `${chipsAt}/${name}`
    }
    // The gap between a card's parts: a picture wider than the widest card and 1px tall, all of it
    // transparent, which Discord shows in a media gallery shrunk to the card's width, with its
    // gallery's space around it, so it widens every card to Discord's 600px whatever its text.
    const gap = await sharp({ create: { width: 1200, height: 1, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer()
    const gapName = `widen-${crypto.createHash("sha256").update(gap).digest("hex").slice(0, 8)}.png`
    fs.writeFileSync(path.join(folder, gapName), gap)
    written.gap = `${chipsAt}/${gapName}`
  } finally {
    await browser.close()
  }
  // The pictures go live before their addresses are written, since a preview round starts when
  // src/bot/src/chips.ts changes, and Discord remembers a picture it failed to fetch.
  await deploy()
  // A deployed file takes some seconds to reach every Cloudflare server, so each address waits
  // until it answers.
  for (const address of Object.values(written)) {
    for (let tries = 0; ; tries++) {
      if ((await fetch(address, { method: "HEAD" })).ok) break
      if (tries === 30) throw new Failed(`the Worker doesn't serve ${address} yet`)
      await sleep(1000)
    }
  }
  fs.writeFileSync(
    path.join(BOT, "src", "chips.ts"),
    `// Written by \`node tools/bot.ts chips\`: each profile status's badge as a square tile, at the
// address the bot's Worker serves it from src/bot/public/chips/.

export const CHIPS: Record<string, string> = ${JSON.stringify(written, null, 2)}
`,
  )
  // The Worker deployed above still names the pictures before these, so it goes out again with their addresses.
  await deploy()
  console.log(`drew ${Object.keys(written).length} badges into src/bot/public/chips/`)
}
type Discord = (method: string, route: string, body?: unknown) => Promise<unknown>

/** Discord's REST API as the bot, which waits out a rate limit and throws Discord's own error otherwise. */
function rest_(token: string): Discord {
  return async function discord(method, route, body) {
    for (;;) {
      const answer = await fetch(`${API}${route}`, {
        method,
        headers: { Authorization: `Bot ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      })
      if (answer.status === 429) {
        const { retry_after } = (await answer.json()) as { retry_after: number }
        await sleep(retry_after * 1000)
        continue
      }
      if (answer.status === 204) return undefined
      const text = await answer.text()
      if (!answer.ok) throw new Failed(`Discord answered ${method} ${route} with ${answer.status}: ${text}`)
      return JSON.parse(text)
    }
  }
}

/** The token kept from an earlier run, or nothing when there's none or it won't decrypt. */
function savedToken(): string | undefined {
  if (!fs.existsSync(TOKEN)) return undefined
  const script = "$s = ConvertTo-SecureString -String (Get-Content -Raw -LiteralPath $env:DUALINPUT_TOKEN_FILE).Trim(); [Net.NetworkCredential]::new('', $s).Password"
  const result = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
    encoding: "utf8",
    env: { ...process.env, DUALINPUT_TOKEN_FILE: TOKEN },
  })
  return result.status === 0 ? result.stdout.trim() || undefined : undefined
}

/** Keeps the token for later runs, encrypted by Windows for this account, so the file is useless anywhere else. */
function saveToken(token: string): void {
  const script = "ConvertFrom-SecureString -SecureString (ConvertTo-SecureString -String $env:DUALINPUT_TOKEN -AsPlainText -Force)"
  const result = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
    encoding: "utf8",
    env: { ...process.env, DUALINPUT_TOKEN: token },
  })
  if (result.status !== 0) return console.error(`The token wasn't kept for later runs: ${result.stderr}`)
  fs.mkdirSync(path.dirname(TOKEN), { recursive: true })
  fs.writeFileSync(TOKEN, result.stdout.trim())
}

/** Reads a line from the terminal without showing it. */
function askHidden(question: string): Promise<string> {
  const input = process.stdin
  if (!input.isTTY) throw new Failed("the token is asked for in a terminal; set DISCORD_BOT_TOKEN to run without one")
  process.stdout.write(question)
  input.setRawMode(true)
  input.resume()
  return new Promise((resolve) => {
    let text = ""
    const read = (chunk: Buffer) => {
      for (const character of chunk.toString("utf8")) {
        if (character === "\r" || character === "\n") {
          input.off("data", read)
          input.setRawMode(false)
          input.pause()
          process.stdout.write("\n")
          // A terminal can wrap a paste in bracketed-paste markers, which aren't part of what was pasted.
          resolve(text.replace(/\u001b\[20[01]~/g, "").replace(/[\u0000-\u001f\u007f]/g, "").trim())
          return
        }
        if (character === "\u0003") process.exit(130)
        if (character === "\u007f" || character === "\b") text = text.slice(0, -1)
        else text += character
      }
    }
    input.on("data", read)
  })
}
