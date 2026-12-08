// A profile's summary: the first message of its post in the Aircraft or Modules forum, which the bot keeps
// current, and which Discord shows as the post's preview in the forum's list, so the forum reads
// as a catalog of every profile. Submissions' cards and updates follow it inside the post. Its
// words and layout are a draft the user settles by eye in Discord, through
// `node tools/bot.ts preview`.

import { ActionRowBuilder, ButtonBuilder, ContainerBuilder, SectionBuilder, TextDisplayBuilder, ThumbnailBuilder } from "@discordjs/builders"
import { ButtonStyle, MessageFlags, type RESTPostAPIChannelMessageJSONBody } from "discord-api-types/v10"

import { CHIPS } from "../chips.ts"
import { cut, gap as wideGap } from "../layout.ts"

/** How well a shared cockpit works in the aircraft, as the profile's `status` gives it. */
export type ProfileStatus = "flawless" | "complete" | "partial" | "experimental"

/** What a summary shows of a profile or module. */
export type SummaryView = ProfileView | ModuleView

/** What a summary shows of a profile, which names its maker and its status. */
export interface ProfileView extends Shown {
  maker: string
  status: ProfileStatus
}

/** What a summary shows of a module, which has no status, and lists who uses it. */
export interface ModuleView extends Shown {
  /** The posts of the profiles that import it, each as a mention: `<#id>`. */
  usedBy: string[]
}

/** What a summary shows of either. */
interface Shown {
  /** Its name, as its file gives it. */
  name: string
  /** Its maker, as its file gives it, which a module of the sim's own systems, such as fuel, has none of. */
  maker?: string
  /** Each contributor, as a mention, most changes first. */
  contributors: string[]
  /**
   * Its file on GitHub: the live version's, a new profile's submitted version's, or for one
   * taken out, its last version's.
   */
  file: string
  /**
   * Why nothing of it is live: its first submission waits, or was withdrawn or closed, or it was
   * taken out of the profiles.
   */
  notLive?: "waiting" | "withdrawn" | "closed" | "removed"
}

/**
 * The reaction that subscribes someone to a profile's updates: the bot adds it to the summary,
 * so subscribing is a tap, and when a change goes live it gives the profile's role to everyone
 * who reacted with it, takes it from anyone who took theirs back, and mentions the role. A
 * reaction shows each person whether they reacted, which a button can't. Discord's own bell,
 * since a member may not be able to react with the app's own emoji.
 */
export const BELL = "🔔"

/** The status as the EFB app's badge spells it. */
const STATUS: Record<ProfileStatus, string> = { flawless: "Flawless", complete: "Complete", partial: "Partial", experimental: "Experimental" }

const isModule = (view: SummaryView): view is ModuleView => "usedBy" in view

/**
 * The post's title, which the forum's list shows beside the badge alone, so it names the maker
 * too, since two makers' aircraft, or two makers' GNS 530s, can share a name. Discord takes a
 * post's title up to 100 characters (https://discord.com/developers/docs/resources/channel#channel-object).
 */
export function postTitle(view: SummaryView): string {
  return cut(view.maker ? `${view.name} · ${view.maker}` : view.name, 100)
}

/**
 * The name and maker beside the badge, a square tile of the EFB app's chip for a profile's
 * status, then the contributors, since they're the people who can approve a change. A module's
 * lists the profiles that import it, which a change to it reaches too.
 */
export function summaryMessage(view: SummaryView): RESTPostAPIChannelMessageJSONBody {
  const text = (content: string) => new TextDisplayBuilder().setContent(content)
  // A profile with nothing live shows a faint badge in place of a status, so the forum's list
  // doesn't show pilots a status for a profile they can't fly; its submission's card, under this
  // one, names who sent it.
  const { notLive } = view
  const module = isModule(view)
  const badge = notLive !== undefined ? (notLive === "waiting" ? "new" : "ended") : module ? "module" : view.status
  const contributors = `Contributors: ${view.contributors.join(" ")}`
  const usedBy = module && (view.usedBy.length ? `Used by ${view.usedBy.join(", ")}` : "Not used by any profile yet.")
  const stands = {
    live: usedBy ? `${usedBy}\n\n${contributors}` : contributors,
    waiting: "Not live yet. Its first submission is waiting for approval.",
    withdrawn: "Never went live. Its first submission was withdrawn.",
    closed: "Never went live. Its first submission was closed.",
    removed: `No longer live. It was taken out of the profiles.\n\n${contributors}`,
  }[notLive ?? "live"]
  const heading = view.maker ? `## ${view.name}\n### ${view.maker}` : `## ${view.name}`
  const description = notLive !== undefined ? "Not live" : module ? "Module" : STATUS[view.status]
  const container = new ContainerBuilder()
    .addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(text(`${heading}\n${stands}`))
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(CHIPS[`${badge}-tile`] ?? "").setDescription(description)),
    )
    .addMediaGalleryComponents(wideGap())
  const message = (...parts: (ContainerBuilder | TextDisplayBuilder)[]): RESTPostAPIChannelMessageJSONBody => ({
    flags: MessageFlags.IsComponentsV2,
    components: parts.map((part) => part.toJSON()),
    allowed_mentions: { parse: [] },
  })
  const source = (label: string) => new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(label).setURL(view.file))
  // A first submission that ended took its branch with it, so its file has no page to view. Once
  // nothing will go live, there's nothing to ping anyone about, so the bell's line goes too.
  if (notLive === "withdrawn" || notLive === "closed") return message(container)
  if (notLive === "removed") return message(container.addActionRowComponents(source("View last version")))
  // Outside the card, right above the reaction it explains.
  const bell = text(`-# React with ${BELL} to get pinged when ${notLive === "waiting" ? "it" : "a change"} goes live.`)
  return message(container.addActionRowComponents(source("View source")), bell)
}
