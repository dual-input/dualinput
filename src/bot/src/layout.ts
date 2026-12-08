// What every card of the bot's shares in its layout.

import { MediaGalleryBuilder, MediaGalleryItemBuilder } from "@discordjs/builders"
import type { APIMessageComponentEmoji } from "discord-api-types/v10"

import { CHIPS } from "./chips.ts"
import { EMOJIS } from "./emojis.ts"

/**
 * The gap between a card's parts: a transparent picture wider than any card, which Discord
 * shrinks to the card's width, so every card is as wide as Discord lets one be, 600px, rather
 * than as wide as its text (`node tools/bot.ts chips` draws it). Discord sizes a card to its
 * widest part and has no setting for its width.
 */
export function gap(): MediaGalleryBuilder {
  return new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(CHIPS.gap ?? "").setDescription("A gap"))
}

/** One of the bot's own emoji, from src/bot/dev/icons.ts, or nothing before it's uploaded. */
export const icon = (name: string) => EMOJIS[name] ?? ""

/** `text` cut to `max` characters, ending in "…" where it's cut, for a field Discord refuses past a length. */
export function cut(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(0, max - 1))}…`
}

/** The same emoji as a button takes it, by its name and ID. */
export function buttonEmoji(name: string): APIMessageComponentEmoji | undefined {
  const [, animated, emojiName, id] = /^<(a?):(\w+):(\d+)>$/.exec(EMOJIS[name] ?? "") ?? []
  return id ? { name: emojiName, id, animated: animated === "a" } : undefined
}
