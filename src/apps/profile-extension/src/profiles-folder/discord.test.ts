// Tests opening a card's link in Discord's app: a Discord link becomes a `discord://` one while the app is installed,
// every other link opens as it is, and the app counts as installed when either of Windows' hives registers its links.
// The links' numbers are made up.
//
//   node --test src/apps/profile-extension/src/profiles-folder/discord.test.ts

import assert from "node:assert/strict"
import { test } from "node:test"

import { discordAppInstalled, linkToOpen } from "./discord.ts"

test("a card's Discord link opens in Discord's app while it's installed, and in the browser otherwise", () => {
  const card = "https://discord.com/channels/1/2/3"
  assert.equal(linkToOpen(card, true), "discord://-/channels/1/2/3")
  assert.equal(linkToOpen(card, false), card)
  // A post's link, which names no message.
  assert.equal(linkToOpen("https://discord.com/channels/1/2", true), "discord://-/channels/1/2")
})

test("any other link opens as it is, a pull request's among them", () => {
  const others = [
    "https://github.com/dual-input/profiles/pull/7",
    "https://github.com/dual-input/profiles/pull/7/checks",
    "https://discord.gg/example",
    "https://discord.com/channels/1/2/3?jump=1",
    "https://example.com/?to=https://discord.com/channels/1/2/3",
    "",
  ]
  for (const url of others) assert.equal(linkToOpen(url, true), url)
})

test("Discord's app counts as installed when the user's or the machine's classes register its links, and never off Windows", async () => {
  /** A registry that holds a `URL Protocol` value under `keys` alone, and fails as `reg` does for any other. */
  const registry = (...keys: string[]) => async (key: string) => {
    if (!keys.includes(key)) throw new Error("ERROR: The system was unable to find the specified registry key or value.")
  }
  assert.equal(await discordAppInstalled("win32", registry("HKCU\\Software\\Classes\\discord")), true)
  assert.equal(await discordAppInstalled("win32", registry("HKLM\\Software\\Classes\\discord")), true)
  assert.equal(await discordAppInstalled("win32", registry()), false)
  assert.equal(await discordAppInstalled("darwin", registry("HKCU\\Software\\Classes\\discord")), false)
})
