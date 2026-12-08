// A submission's card: the message the bot posts in the profile's post and keeps current as
// the submission waits, is approved, and goes live, so everyone following the post sees where
// it stands (record/areas/profiles/09-getting-and-submitting.md, "Going live"). Its words and
// layout are a draft the user settles by eye in Discord, through `node tools/bot.ts preview`.

import { ActionRowBuilder, ButtonBuilder, ContainerBuilder, SeparatorBuilder, TextDisplayBuilder } from "@discordjs/builders"
import { type APIMessageTopLevelComponent, ButtonStyle, MessageFlags, type RESTPostAPIChannelMessageJSONBody, SeparatorSpacingSize } from "discord-api-types/v10"

import { buttonEmoji, icon } from "../layout.ts"

/**
 * Where a submission stands, as its card shows it. A stale one waits on a version the live
 * profile has moved past, from a change outside the submissions, such as the core team's to
 * every profile, so the bot won't merge it until its submitter sends it again with that change in.
 * An unpublished one was merged, but CI's publish failed, so pilots don't get it until a later
 * publish succeeds.
 */
export type CardState = "waiting" | "stale" | "approved" | "unpublished" | "live" | "withdrawn" | "closed"

/** Where CI's automated checks of the submission's pull request stand. */
export type CheckState = "running" | "passed" | "failed"

/**
 * Where a submission that hasn't ended stands, as its card's line says it, which the Waiting request gives the profile
 * extension's panel too. `Stage` in src/apps/profile-extension/panel/src/view.ts names the same stages, so change both
 * together.
 */
export type Stage = "modules" | "checking" | "checks-failed" | "waiting" | "outdated" | "approved" | "publish-failed"

/**
 * A submission's stage, from its state, its checks, and whether a module it imports waits as a submission of its own, or
 * its state once it went live or ended. A waiting submission stands where its checks do, since no one can approve it
 * before they pass, and its checks wait for its modules.
 */
export function stageOf(state: CardState, check: CheckState, modules: boolean): Stage | Extract<CardState, "live" | "withdrawn" | "closed"> {
  switch (state) {
    case "waiting":
      if (modules) return "modules"
      return check === "running" ? "checking" : check === "failed" ? "checks-failed" : "waiting"
    case "stale":
      return "outdated"
    case "approved":
      return "approved"
    case "unpublished":
      return "publish-failed"
    default:
      return state
  }
}

/** What a card shows of a submission. */
export interface CardView {
  /** The submission's ID, which its buttons carry. */
  id: string
  state: CardState
  /** What its submitter wrote about what they changed, a line or a few. */
  description: string
  /** The submitter, as a mention. */
  submitter: string
  /** Whether it adds a profile or module, which only reviewers approve. */
  adds?: boolean
  /** Who can approve it, each as a mention, the Reviewer role's first: `<@&id>` or `<@id>`. */
  approvers: string[]
  check: CheckState
  /**
   * The modules it imports that are waiting as submissions of their own, each as a mention of
   * their post, `<#id>`: its checks wait for them to go live, since until then they'd fail for
   * want of the modules.
   */
  modules?: string[]
  /** Who approved, withdrew, or closed it, as a mention, for a card in those states. */
  by?: string
  /** Why it was closed, in its closer's words, which Close asks for. */
  reason?: string
  /** Its pull request's page of changes on GitHub. */
  changes: string
  /** Its automated checks' page on GitHub. */
  checks: string
  /** The bot's page that hands the browser its `vscode://` link. */
  open: string
}

/**
 * The card as a message the bot edits, which pings nobody. When the bot first posts a card, it
 * adds Discord's flag for a silent message, `MessageFlags.SuppressNotifications`, and lets the
 * approvers' mentions through, so they see the mention without a sound or a push.
 */
export function cardMessage(view: CardView): RESTPostAPIChannelMessageJSONBody {
  return { flags: MessageFlags.IsComponentsV2, components: card(view), allowed_mentions: { parse: [] } }
}

/**
 * What the submission is, its submitter and their words, then where it stands, then what anyone
 * can do about it, each a little apart from the next. The post already names the profile, and the
 * Changes button shows what it changes, so the card carries neither.
 */
export function card(view: CardView): APIMessageTopLevelComponent[] {
  const text = (content: string) => new TextDisplayBuilder().setContent(content)
  // Discord's smaller blank separator, which adds 8px to the 8px it keeps between a card's parts.
  const gap = () => new SeparatorBuilder().setDivider(false).setSpacing(SeparatorSpacingSize.Small)
  const container = new ContainerBuilder()
    .addTextDisplayComponents(text(`### ${view.adds ? "New profile" : "New submission"} by ${view.submitter}\n${view.description}`))
    .addSeparatorComponents(gap())
    .addTextDisplayComponents(text(status(view)))
    .addSeparatorComponents(gap())
    .addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(actions(view)))
  return [container.toJSON()]
}

/** Where it stands, by its stage. */
function status(view: CardView): string {
  const approvers = either(view.approvers)
  const modules = view.modules ?? []
  switch (stageOf(view.state, view.check, modules.length > 0)) {
    case "modules":
      return line("waiting", "Waiting for modules", `Checks run once ${both(modules)} ${modules.length > 1 ? "are" : "is"} live. Then ${approvers} can approve it.`)
    case "checking":
      return line("working", "Running automated checks", `Once they pass, ${approvers} can approve it.`)
    case "checks-failed":
      return line("failed", "Automated checks failed", `[See what failed](${view.checks}). A new version runs them again.`)
    case "waiting":
      return line("waiting", "Waiting for approval", `Checks passed. ${approvers} can approve it.`)
    case "outdated":
      return line("stale", "Outdated", `The profile changed after it was sent, so ${view.submitter} needs to send it again.`)
    case "approved":
      return line("working", `Approved by ${view.by ?? "a reviewer"}`, "Publishing…")
    case "publish-failed":
      return line("failed", "Publishing failed", `Approved by ${view.by ?? "a reviewer"}. It goes live as soon as a publish succeeds.`)
    case "live":
      return line("live", "Live", "Pilots get it the next time they start the sim.")
    case "withdrawn":
      return line("ended", `Withdrawn by ${view.by ?? view.submitter}`)
    case "closed":
      return line("ended", `Closed by ${view.by ?? "a reviewer"}`, view.reason)
  }
}

/** One of the bot's icons, the state in bold after it, and what it means under it in the smallest text. */
function line(glyph: string, head: string, detail?: string): string {
  return `${icon(glyph)} **${head}**${detail ? `\n-# ${detail}` : ""}`
}

/** A list as a sentence says it: "A", "A or B", "A, B, or C". */
function either(items: string[]): string {
  return list(items, "or")
}

/** A list as a sentence says it: "A", "A and B", "A, B, and C". */
function both(items: string[]): string {
  return list(items, "and")
}

function list(items: string[], word: string): string {
  if (items.length < 3) return items.join(` ${word} `)
  return `${items.slice(0, -1).join(", ")}, ${word} ${items.at(-1)}`
}

function actions(view: CardView): ButtonBuilder[] {
  const changes = new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Changes").setURL(view.changes)
  if (view.state !== "waiting" && view.state !== "stale") return [changes]
  const more = new ButtonBuilder().setStyle(ButtonStyle.Secondary).setCustomId(`more:${view.id}`)
  const ellipsis = buttonEmoji("more")
  if (ellipsis) more.setEmoji(ellipsis)
  else more.setLabel("…")
  return [
    new ButtonBuilder()
      .setStyle(ButtonStyle.Success)
      .setLabel("Approve")
      .setCustomId(`approve:${view.id}`)
      .setDisabled(view.state === "stale" || Boolean(view.modules?.length) || view.check !== "passed"),
    changes,
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Open in VS Code").setURL(view.open),
    more,
  ]
}
