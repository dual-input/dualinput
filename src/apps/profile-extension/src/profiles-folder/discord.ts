// Opening a submission's card in Discord's app where the author has it, rather than in the browser. The bot links each
// card as `https://discord.com/channels/<server>/<channel>/<message>`, which the browser opens, so the extension rewrites
// such a link to Discord's own `discord://` scheme when Windows says Discord's app takes it. It imports nothing of VS
// Code's, so Node's test runner tests it alone.

import { execFile } from "node:child_process"
import { promisify } from "node:util"

/** A link to a Discord channel or one of its messages, as `postLink` in src/bot/src/posts.ts makes a card's. */
const CHANNEL = /^https:\/\/discord\.com\/channels\/(\d+(?:\/\d+){1,2})$/

/**
 * The link to open for `url`: a Discord channel's or message's as `discord://-/channels/<server>/<channel>/<message>`,
 * while Discord's app is installed, and any other link as it is, as a pull request's on GitHub. That Discord's app opens
 * the `discord://-/channels/` form at the message is unverified, and opening a card from the panel with Discord installed
 * settles it.
 */
export function linkToOpen(url: string, appInstalled: boolean): string {
  const channel = appInstalled ? CHANNEL.exec(url)?.[1] : undefined
  return channel ? `discord://-/channels/${channel}` : url
}

/**
 * Whether Discord's app is installed, by Windows' registration of its `discord://` links: a `discord` key under the
 * user's or the machine's `Software\Classes` that holds a `URL Protocol` value, which marks a key as a link scheme an app
 * takes (documented, https://learn.microsoft.com/en-us/previous-versions/windows/internet-explorer/ie-developer/platform-apis/aa767914(v=vs.85)).
 * Discord's installer registers it under the user's (measured on Windows 11 with Discord 1.0.9271, 2026-12-08). On any
 * other platform, or where the registry can't be read, it counts as not installed, so a card opens in the browser.
 */
export async function discordAppInstalled(platform: NodeJS.Platform = process.platform, read: (key: string) => Promise<unknown> = urlProtocol): Promise<boolean> {
  if (platform !== "win32") return false
  for (const key of ["HKCU\\Software\\Classes\\discord", "HKLM\\Software\\Classes\\discord"]) {
    try {
      await read(key)
      return true
    } catch {
      // The key or its value is missing, or the registry couldn't be read, so the next key answers.
    }
  }
  return false
}

/** Reads a key's `URL Protocol` value with Windows' `reg`, which exits with an error when the key or the value is missing. */
function urlProtocol(key: string): Promise<unknown> {
  return promisify(execFile)("reg", ["query", key, "/v", "URL Protocol"], { windowsHide: true })
}
