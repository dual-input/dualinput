// The bot's replies that only their presser sees: to a card's buttons, to Close's form, and to the
// commands (record/areas/profiles/09-getting-and-submitting.md, "A submission's card"). Each is a
// small card, as the bot's other messages are. Their words were settled by eye in Discord, through
// `node tools/bot.ts preview`, which posts each of these.

import { ActionRowBuilder, ButtonBuilder, ContainerBuilder, TextDisplayBuilder } from "@discordjs/builders"
import { type APIContainerComponent, ButtonStyle } from "discord-api-types/v10"

import { NAME_LENGTH } from "../names.ts"

/** A reply's card: its words, and the buttons under them, if any. */
export function replyCard(content: string, buttons: ButtonBuilder[] = []): APIContainerComponent {
  const container = new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(content))
  if (buttons.length) container.addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(buttons))
  return container.toJSON()
}

const button = (label: string, style: ButtonStyle, id: string) => new ButtonBuilder().setStyle(style).setLabel(label).setCustomId(id)

/** Who may approve, as the refusal to someone who may not names them. */
export type CannotApprove = "new" | "own" | "other"

export const REPLIES = {
  /** Approve's question, whose Publish carries the version it was asked for, since an approval holds for that version alone. */
  confirmApprove: (submission: string, version: number) =>
    replyCard("Publish this submission to every pilot?", [button("Publish", ButtonStyle.Success, `publish:${submission}:${version}`), button("Cancel", ButtonStyle.Secondary, "cancel")]),
  cannotApprove: (why: CannotApprove) =>
    replyCard(
      {
        new: "Only a reviewer can approve a new profile.",
        own: "Only a reviewer or another of this profile's contributors can approve your own change.",
        other: "Only a reviewer or one of this profile's contributors can approve it.",
      }[why],
    ),
  /** ⋯'s options: Withdraw for its submitter, and Close for reviewers and the user. */
  otherOptions: (submission: string, { withdraw, close }: { withdraw: boolean; close: boolean }) =>
    withdraw || close
      ? replyCard("**Other options**", [
          ...(withdraw ? [button("Withdraw", ButtonStyle.Danger, `withdraw:${submission}`)] : []),
          ...(close ? [button("Close", ButtonStyle.Danger, `close:${submission}`)] : []),
        ])
      : replyCard("No other options available."),
  /** For a press on a card that changed after its presser saw it, such as Publish on a version its submitter has since replaced. */
  changed: () => replyCard("This submission changed. Check its card again."),
  withdrawn: () => replyCard("Withdrawn. To send it again, select Submit in VS Code."),
  /** For `/block` and `/unblock` from anyone but the user, though Discord shows the two to the server's admins alone. */
  ownerOnly: () => replyCard("Only the server's owner can block or unblock someone."),
  nameSet: (name: string) => replyCard(`Your name on profiles is now **${name}**.`),
  nameTaken: (name: string) => replyCard(`Someone already uses **${name}**. Pick another with \`/profiles name\`.`),
  nameBroken: () => replyCard(`Use ${NAME_LENGTH.min} to ${NAME_LENGTH.max} letters, digits, spaces, or . - _ '`),
  nameBeforeLinking: () => replyCard("You pick a name the first time you submit a profile from VS Code."),
  /** `/profiles signature`'s answer, whose link works for `SIGNING_LASTS_MS` in src/bot/src/signing.ts, so change both together. */
  signatureLink: (link: string) =>
    replyCard("Pilots see your signature under the notes of every profile you contribute to. This link works for 30 minutes.", [new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Change your signature").setURL(link)]),
  signatureBeforeLinking: () => replyCard("You make a signature the first time you submit a profile from VS Code."),
  /** `/profiles name` and `/profiles signature` from someone blocked. */
  blockedFromPicking: () => replyCard("This account can't change its name or signature."),
  blocked: (person: string, closed: number) =>
    replyCard(`Blocked ${person}. They can't submit or approve${closed ? `, and their ${closed === 1 ? "waiting submission is" : `${closed} waiting submissions are`} closed` : ""}.`),
  unblocked: (person: string) => replyCard(`Unblocked ${person}. They can submit and approve again.`),
  wentWrong: () => replyCard("Something went wrong on our side. Try again in a minute."),
}
