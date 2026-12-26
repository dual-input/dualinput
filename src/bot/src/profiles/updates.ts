// The updates the bot posts in a profile's post, under a submission's card, as the submission
// moves on: each a small card of its own, so it stands apart from what people write in the post.
// The post gets one only for news everyone following it wants; news for its submitter alone,
// such as their submission going outdated or being closed, stays on the card.
// Their words and layout are a draft the user settles by eye in Discord, through
// `node tools/bot.ts preview`.

import { ContainerBuilder, TextDisplayBuilder } from "@discordjs/builders"
import { AllowedMentionsTypes, MessageFlags, type RESTPostAPIChannelMessageJSONBody } from "discord-api-types/v10"

import { cut, icon } from "../layout.ts"

/** What the update shows when a submitter sends a new version of their submission. */
export interface ChangesView {
  /** The submitter, as a mention. */
  submitter: string
  /** What they wrote about what this version changes. */
  description: string
}

/** What the update shows when a submission goes live, or the profile is taken out of the profiles. */
export interface LiveView {
  /** The profile's role, which everyone who follows it holds, as a mention: `<@&id>`. */
  followers: string
}

/** A new version: who sent it, and their words in the smallest text, under the card they changed. */
export function changesMessage(view: ChangesView): RESTPostAPIChannelMessageJSONBody {
  return update(`${icon("added")} **${view.submitter} added changes**\n-# ${view.description}`)
}

/**
 * A submission gone live, then in the smallest text the profile's role, which pings its
 * followers: the one message that does, since the card above it was edited, and Discord pings no
 * one for an edit. It names Dual Input and not the sim, since the core fetches the profiles as it
 * starts, which it also does when a pilot restarts Dual Input with the sim running.
 */
export function liveMessage(view: LiveView): RESTPostAPIChannelMessageJSONBody {
  return { ...update(`${icon("live")} **Submission is live.** Restart Dual Input to get it.\n-# ${view.followers}`), allowed_mentions: { parse: [AllowedMentionsTypes.Role] } }
}

/**
 * A profile taken out of the profiles, which pings its followers as a submission going live does,
 * since pilots who fly it lose it as they'd get a change.
 */
export function removedMessage(view: LiveView): RESTPostAPIChannelMessageJSONBody {
  return { ...update(`${icon("ended")} **Profile taken out.** Pilots lose it the next time they start the sim.\n-# ${view.followers}`), allowed_mentions: { parse: [AllowedMentionsTypes.Role] } }
}

/** What the update shows of a comment on the submission's pull request on GitHub. */
export interface CommentView {
  /** The commenter's GitHub login, since GitHub knows them by no Discord account. */
  author: string
  /** The comment, in the Markdown GitHub and Discord mostly share. */
  body: string
  /** For a comment on lines: the file, the lines, as "line 42" or "lines 41–42", and those lines as the diff shows them. */
  on?: { path: string; lines: string; diff: string }
  /** For a review's own words: whether the review asks for changes, which its update says. */
  asksForChanges?: boolean
}

/**
 * The most text one message's components hold together
 * (https://discord.com/developers/docs/components/reference), while GitHub takes a comment 16
 * times as long, so a long comment's update is cut.
 */
const TEXT_MAX = 4000

/** The most of a comment's lines its update shows, which leaves the comment itself most of the room. */
const DIFF_MAX = 1000

/**
 * A comment on GitHub, brought into the post, where the talk about a submission happens, with
 * the lines it's on colored as a diff, which is what GitHub adds that a message here can't. It reads
 * in GitHub's order for a comment on lines: who and where in one line, so the file and lines sit
 * over the code they name, then the lines, then the comment as plain text, which the line naming
 * its commenter at the top makes theirs (user, 2026-12-08).
 */
export function commentMessage(view: CommentView): RESTPostAPIChannelMessageJSONBody {
  const head = view.on
    ? `${icon("comment")} **${view.author}** on ${view.on.path}, ${view.on.lines}\n`
    : `${icon("comment")} **${view.author}** ${view.asksForChanges ? "asked for changes" : "commented"} on GitHub\n`
  const lines = view.on ? `\`\`\`diff\n${cut(view.on.diff, DIFF_MAX)}\n\`\`\`\n` : ""
  return update(`${head}${lines}${cut(view.body, TEXT_MAX - head.length - lines.length)}`)
}

function update(content: string): RESTPostAPIChannelMessageJSONBody {
  const container = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(content))
  return { flags: MessageFlags.IsComponentsV2, components: [container.toJSON()], allowed_mentions: { parse: [] } }
}
