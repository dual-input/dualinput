// Every message the bot shows, with made-up submissions, which `node tools/bot.ts preview` posts
// in a channel of Dual Input's server and edits as this file and the code it draws with change,
// so each message's words and layout are settled by eye in Discord itself. Every name and line
// here is made up, and each user mention names the bot itself, the one account sure to exist. A
// reply only its presser sees is posted here as a plain message, labeled, since the bot can only
// send one as the answer to a press.

import { ActionRowBuilder, ButtonBuilder, ContainerBuilder, TextDisplayBuilder } from "@discordjs/builders"
import { ButtonStyle, MessageFlags, type RESTPostAPIChannelMessageJSONBody } from "discord-api-types/v10"

import { type CardView, cardMessage } from "../src/profiles/card.ts"
import { BELL, type ModuleView, type ProfileView, postTitle, summaryMessage } from "../src/profiles/summary.ts"
import { type ChangesView, changesMessage, commentMessage, liveMessage, removedMessage } from "../src/profiles/updates.ts"

/** The bot's own account, which each sample's mentions name. */
const BOT = "<@1579220925445054536>"

const BASE: CardView = {
  id: "sample",
  state: "waiting",
  description: "The avionics master switch now syncs, and the KAP 140's altitude knob steps by 100ft as in the sim.",
  submitter: BOT,
  approvers: [BOT, BOT, BOT],
  check: "passed",
  changes: "https://github.com/dual-input/profiles/pulls",
  checks: "https://github.com/dual-input/profiles/actions",
  open: "https://bot.dualinput.app/",
}

const CHANGES: ChangesView = { submitter: BOT, description: "The KAP 140's knob now steps by 100ft in both directions." }

/** A reviewer's reason for closing a submission, as Close asks for it. */
const CLOSED_BECAUSE = "It copies the KAP 140 module's entries. Import the module instead, then send it again."

/** A reply only its presser sees, posted here as a plain message with a label above it. */
function presserOnly(content: string, buttons: ButtonBuilder[] = []): RESTPostAPIChannelMessageJSONBody {
  const container = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(content))
  if (buttons.length) container.addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(buttons))
  const label = new TextDisplayBuilder().setContent("-# Preview of a reply only the presser sees")
  return { flags: MessageFlags.IsComponentsV2, components: [label.toJSON(), container.toJSON()], allowed_mentions: { parse: [] } }
}
const button = (label: string, style: ButtonStyle) => new ButtonBuilder().setStyle(style).setLabel(label).setCustomId(`sample:${label}`)

const C172: ProfileView = {
  name: "Cessna 172 Skyhawk",
  maker: "Asobo",
  status: "partial",
  contributors: [BOT, BOT],
  file: "https://github.com/dual-input/profiles/blob/main/aircraft/asobo-c172sp.yaml",
}

/**
 * A mention of the post an earlier sample opened, by the sample's name, which tools/bot.ts turns
 * into the post's own mention once it's posted, since its ID changes each time it's posted again.
 */
const postOf = (sample: string) => `<#post:${sample}>`

/** A module, which two of the sample profiles import. */
const GNS_530: ModuleView = {
  name: "GNS 530",
  usedBy: [postOf("post, partial"), postOf("post, flawless")],
  contributors: [BOT, BOT],
  file: "https://github.com/dual-input/profiles/blob/main/modules/asobo_mpa_gns530.yaml",
}

/** A profile taken out of the profiles, whose file links its last version, at the commit before the one that took it out. */
const TWIN_OTTER: ProfileView = {
  ...C172,
  name: "DHC-6 Twin Otter",
  maker: "Aerosoft",
  contributors: [BOT, BOT, BOT],
  file: "https://github.com/dual-input/profiles/blob/0000000/aircraft/aerosoft-dhc6.yaml",
}

/**
 * A sample message, and with `post`, the post in the profiles forum it opens, by its title, its
 * tags' names, the reactions the bot adds to it, and whether the bot closes it, or with `in`, the
 * name of the sample whose post it goes in.
 */
export type Sample = {
  name: string
  message: RESTPostAPIChannelMessageJSONBody
  post?: { title: string; tags?: string[]; reactions?: string[]; closed?: boolean }
  in?: string
}

/**
 * Each sample message, by a name the preview keeps it under, in the order they're posted. A role
 * mention names `role`, the bot's own role, which tools/bot.ts finds in the server, the one role
 * sure to exist there.
 */
export const messages = (role: string): Sample[] => [
  { name: "post, partial", message: summaryMessage({ ...C172, contributors: Array(14).fill(BOT) }), post: { title: postTitle(C172), reactions: [BELL] } },
  { name: "post, flawless", message: summaryMessage({ ...C172, name: "Baron 58P Professional", maker: "Black Square", status: "flawless", contributors: [BOT] }), post: { title: postTitle({ ...C172, name: "Baron 58P Professional", maker: "Black Square", status: "flawless", contributors: [BOT] }), reactions: [BELL] } },
  { name: "post, complete", message: summaryMessage({ ...C172, name: "PA-24-250 Comanche", maker: "A2A Simulations", status: "complete" }), post: { title: postTitle({ ...C172, name: "PA-24-250 Comanche", maker: "A2A Simulations", status: "complete" }), reactions: [BELL] } },
  { name: "post, experimental", message: summaryMessage({ ...C172, name: "A320 Block 2", maker: "Fenix", status: "experimental", contributors: [BOT] }), post: { title: postTitle({ ...C172, name: "A320 Block 2", maker: "Fenix", status: "experimental", contributors: [BOT] }), reactions: [BELL] } },
  { name: "post, module", message: summaryMessage(GNS_530), post: { title: postTitle(GNS_530), reactions: [BELL] } },
  {
    name: "post, new",
    message: summaryMessage({ ...C172, name: "King Air 350i", maker: "Asobo", status: "complete", contributors: [], notLive: "waiting" }),
    post: { title: postTitle({ ...C172, name: "King Air 350i", maker: "Asobo" }), reactions: [BELL] },
  },
  {
    name: "post, new: its first submission",
    in: "post, new",
    message: cardMessage({ ...BASE, adds: true, approvers: [BOT], description: "A first profile for the King Air: its electrical and fuel panels, the autopilot, and both G1000s." }),
  },
  {
    name: "post, never live",
    message: summaryMessage({ ...C172, name: "Citation Longitude", maker: "Asobo", contributors: [], notLive: "closed" }),
    post: { title: postTitle({ ...C172, name: "Citation Longitude", maker: "Asobo" }), tags: ["Closed"], closed: true },
  },
  {
    name: "post, never live: its first submission",
    in: "post, never live",
    message: cardMessage({ ...BASE, state: "closed", by: BOT, adds: true, approvers: [BOT], description: "A first profile for the Longitude: its electrical panel and the autopilot." }),
  },
  {
    name: "post, taken out",
    message: summaryMessage({ ...TWIN_OTTER, notLive: "removed" }),
    post: { title: postTitle(TWIN_OTTER), tags: ["Closed"], closed: true },
  },
  { name: "post, taken out: its update", in: "post, taken out", message: removedMessage({ followers: `<@&${role}>` }) },
  { name: "card, waiting for its modules", message: cardMessage({ ...BASE, check: "running", modules: [postOf("post, module"), postOf("post, module")] }) },
  { name: "card, checking", message: cardMessage({ ...BASE, check: "running" }) },
  { name: "card, checks failed", message: cardMessage({ ...BASE, check: "failed" }) },
  { name: "card, waiting", message: cardMessage(BASE) },
  { name: "card, out of date", message: cardMessage({ ...BASE, state: "stale" }) },
  { name: "update, added changes", message: changesMessage(CHANGES) },
  {
    name: "update, a comment on GitHub",
    message: commentMessage({
      author: "kai-m",
      body: "This toggles, so if both pilots press it at once it ends up where it started. Write through `_Set` with the value instead.",
      on: {
        path: "aircraft/asobo-c172sp.yaml",
        lines: "lines 41–42",
        diff: "   avionics_master:\n     read: A('AVIONICS MASTER SWITCH:1', 'Bool')\n-    write: K('AVIONICS_MASTER_SET')\n+    write: B('AVIONICS_MASTER_Toggle')",
      },
    }),
  },
  { name: "card, approved", message: cardMessage({ ...BASE, state: "approved", by: BOT }) },
  { name: "card, publishing failed", message: cardMessage({ ...BASE, state: "unpublished", by: BOT }) },
  { name: "card, live", message: cardMessage({ ...BASE, state: "live" }) },
  { name: "update, live", message: liveMessage({ followers: `<@&${role}>` }) },
  { name: "card, withdrawn", message: cardMessage({ ...BASE, state: "withdrawn" }) },
  { name: "card, closed", message: cardMessage({ ...BASE, state: "closed", by: BOT, reason: CLOSED_BECAUSE }) },
  {
    name: "reply, approve",
    message: presserOnly("Publish this submission to every pilot?", [button("Publish", ButtonStyle.Success), button("Cancel", ButtonStyle.Secondary)]),
  },
  { name: "reply, can't approve", message: presserOnly("Only a reviewer or one of this profile's contributors can approve it.") },
  { name: "reply, can't approve a new profile", message: presserOnly("Only a reviewer can approve a new profile.") },
  { name: "reply, can't approve your own", message: presserOnly("Only a reviewer or another of this profile's contributors can approve your own change.") },
  { name: "reply, more, to its submitter", message: presserOnly("**Other options**", [button("Withdraw", ButtonStyle.Danger)]) },
  { name: "reply, more, to a reviewer", message: presserOnly("**Other options**", [button("Close", ButtonStyle.Danger)]) },
  { name: "reply, more, to anyone else", message: presserOnly("No other options available.") },
  { name: "reply, withdrawn", message: presserOnly("Withdrawn. To send it again, select Submit in VS Code.") },
  { name: "reply, name", message: presserOnly("Your name on profiles is now **mia**.") },
  { name: "reply, name taken", message: presserOnly("Someone already uses **mia**. Pick another with `/profiles name`.") },
  { name: "reply, name before linking", message: presserOnly("You pick a name the first time you submit a profile from VS Code.") },
  { name: "reply, block", message: presserOnly(`Blocked ${BOT}. They can't submit or approve, and their 2 waiting submissions are closed.`) },
  { name: "reply, unblock", message: presserOnly(`Unblocked ${BOT}. They can submit and approve again.`) },
  { name: "reply, something went wrong", message: presserOnly("Something went wrong on our side. Try again in a minute.") },
]
