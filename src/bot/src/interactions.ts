// What the bot does with an interaction: a press of a card's buttons or of a reply's, Close's form,
// and its commands (record/areas/profiles/09-getting-and-submitting.md, "Approving" and "A
// submission's card"). Discord waits 3s for an answer, so work that calls GitHub or edits a card
// runs after the answer, through `waitUntil`, and the reply its presser sees changes when it's done.

import {
  type APIApplicationCommandInteraction,
  type APIChatInputApplicationCommandInteractionData,
  type APIContainerComponent,
  type APIInteraction,
  type APIMessageComponentInteraction,
  type APIModalSubmitInteraction,
  ComponentType,
  InteractionResponseType,
  InteractionType,
  MessageFlags,
  TextInputStyle,
} from "discord-api-types/v10"

import { accountByDiscord } from "./accounts.ts"
import { github, repo } from "./github.ts"
import { randomId } from "./ids.ts"
import type { Env } from "./index.ts"
import { displayName, nameKey } from "./names.ts"
import { type CannotApprove, REPLIES } from "./profiles/replies.ts"
import { discord } from "./rest.ts"
import { signingLink } from "./signing.ts"
import { send } from "./steps.ts"
import { approvingContributors, CHANGEABLE, cardViewOf, editCard, end, type SubmissionRow, submissionOf } from "./submissions.ts"

/** Who pressed or typed: their Discord account and the server's roles they hold. */
type Presser = { id: string; roles: string[] }

/** The most a closer's reason may hold, which the card shows under "Closed by". */
const REASON_MAX = 500

export async function handle(env: Env, interaction: APIInteraction, ctx: ExecutionContext): Promise<Response> {
  const presser: Presser = { id: interaction.member?.user.id ?? interaction.user?.id ?? "", roles: interaction.member?.roles ?? [] }
  switch (interaction.type) {
    case InteractionType.Ping:
      return Response.json({ type: InteractionResponseType.Pong })
    case InteractionType.MessageComponent:
      return pressed(env, interaction, presser, ctx)
    case InteractionType.ModalSubmit:
      return submitted(env, interaction, presser, ctx)
    case InteractionType.ApplicationCommand:
      return command(env, interaction, presser, ctx)
  }
  return new Response("no such interaction", { status: 400 })
}

async function pressed(env: Env, interaction: APIMessageComponentInteraction, presser: Presser, ctx: ExecutionContext): Promise<Response> {
  const [what, id = "", version] = interaction.data.custom_id.split(":")
  if (what === "cancel") return afterwards(ctx, deleteReply(env, interaction.token))
  const row = await submissionOf(env, id)
  if (!row) return reply(REPLIES.changed())
  switch (what) {
    case "approve": {
      if (!(await approvable(env, row))) return reply(REPLIES.changed())
      const why = await cannotApprove(env, row, presser)
      return reply(why ? REPLIES.cannotApprove(why) : REPLIES.confirmApprove(row.id, row.version))
    }
    case "publish": {
      // Publish carries the version its question was asked for, so a version sent since waits for an approval of its own.
      if (row.version !== Number(version) || !(await approvable(env, row))) return update(REPLIES.changed())
      const why = await cannotApprove(env, row, presser)
      if (why) return update(REPLIES.cannotApprove(why))
      return afterwards(ctx, approve(env, row, presser.id, interaction.token))
    }
    case "more": {
      const open = CHANGEABLE.includes(row.state)
      const withdraw = open && (await accountByDiscord(env, presser.id))?.id === row.submitter
      return reply(REPLIES.otherOptions(row.id, { withdraw, close: open && mayClose(env, presser) }))
    }
    case "withdraw": {
      if (!CHANGEABLE.includes(row.state) || (await accountByDiscord(env, presser.id))?.id !== row.submitter) return update(REPLIES.changed())
      ctx.waitUntil(end(env, row, "withdrawn", presser.id).catch(() => editReply(env, interaction.token, REPLIES.wentWrong())))
      return update(REPLIES.withdrawn())
    }
    case "close": {
      if (!CHANGEABLE.includes(row.state) || !mayClose(env, presser)) return update(REPLIES.changed())
      return Response.json({
        type: InteractionResponseType.Modal,
        data: {
          custom_id: `closing:${row.id}`,
          title: "Close this submission",
          components: [
            {
              type: ComponentType.Label,
              label: "Why are you closing it?",
              description: "Its card shows your reason.",
              component: { type: ComponentType.TextInput, custom_id: "reason", style: TextInputStyle.Paragraph, required: true, max_length: REASON_MAX },
            },
          ],
        },
      })
    }
  }
  return reply(REPLIES.changed())
}

/** Close's form, sent: the submission ends, closed, with the closer's reason on its card. */
async function submitted(env: Env, interaction: APIModalSubmitInteraction, presser: Presser, ctx: ExecutionContext): Promise<Response> {
  const [what, id = ""] = interaction.data.custom_id.split(":")
  const row = await submissionOf(env, id)
  if (what !== "closing" || !row || !CHANGEABLE.includes(row.state) || !mayClose(env, presser)) return update(REPLIES.changed())
  const reason = valueOf(interaction.data.components, "reason").trim().slice(0, REASON_MAX)
  return afterwards(ctx, end(env, row, "closed", presser.id, reason).then(() => deleteReply(env, interaction.token)))
}

async function command(env: Env, interaction: APIApplicationCommandInteraction, presser: Presser, ctx: ExecutionContext): Promise<Response> {
  const data = interaction.data as APIChatInputApplicationCommandInteractionData
  const option = (options: typeof data.options, name: string) => options?.find((o) => o.name === name)
  if (data.name === "profiles") {
    if (option(data.options, "signature")) {
      const account = await accountByDiscord(env, presser.id)
      if (!account) return reply(REPLIES.signatureBeforeLinking())
      return reply(account.blocked ? REPLIES.blockedFromPicking() : REPLIES.signatureLink(await signingLink(env, account.id)))
    }
    const sub = option(data.options, "name")
    const typed = sub && "options" in sub ? option(sub.options, "name") : undefined
    if (!typed || !("value" in typed)) return reply(REPLIES.changed())
    return reply(await rename(env, presser.id, String(typed.value)))
  }
  if (data.name !== "block" && data.name !== "unblock") return reply(REPLIES.changed())
  if (presser.id !== env.DISCORD_OWNER) return reply(REPLIES.ownerOnly())
  const user = option(data.options, "user")
  const person = user && "value" in user ? String(user.value) : ""
  if (data.name === "unblock") {
    await env.DB.prepare("UPDATE accounts SET blocked = 0 WHERE discord = ?").bind(person).run()
    return reply(REPLIES.unblocked(`<@${person}>`))
  }
  ctx.waitUntil(
    block(env, person, presser.id)
      .then((closed) => editReply(env, interaction.token, REPLIES.blocked(`<@${person}>`, closed)))
      .catch(() => editReply(env, interaction.token, REPLIES.wentWrong())),
  )
  return Response.json({ type: InteractionResponseType.DeferredChannelMessageWithSource, data: { flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2 } })
}

/**
 * `/profiles name`: the name taken for the presser's account, unless it breaks the rules or someone holds it, and written
 * into the profiles' repository, whose history has only the names they had.
 */
async function rename(env: Env, discordId: string, typed: string): Promise<APIContainerComponent> {
  const account = await accountByDiscord(env, discordId)
  if (!account) return REPLIES.nameBeforeLinking()
  if (account.blocked) return REPLIES.blockedFromPicking()
  const name = displayName(typed)
  if (name === null) return REPLIES.nameBroken()
  try {
    await env.DB.prepare("UPDATE accounts SET name = ?, name_key = ?, renamed = 1 WHERE id = ?").bind(name, nameKey(name), account.id).run()
  } catch (error) {
    if (String(error).includes("accounts.name_key")) return REPLIES.nameTaken(name)
    throw error
  }
  await send(env, [{ kind: "person", account: account.id }])
  return REPLIES.nameSet(name)
}

/**
 * `/block`: the person can't submit, approve, or change their name or signature, which every pilot
 * sees, and a closing step closes each of their waiting submissions. A person who never linked gets an account that's blocked from the start, so linking
 * later doesn't let them in; its name is one no display name can be, since display names hold no colon.
 */
async function block(env: Env, person: string, by: string): Promise<number> {
  const existing = await accountByDiscord(env, person)
  if (existing) await env.DB.prepare("UPDATE accounts SET blocked = 1 WHERE id = ?").bind(existing.id).run()
  else await env.DB.prepare("INSERT INTO accounts (id, discord, name, name_key, blocked, created) VALUES (?, ?, ?, ?, 1, ?)").bind(randomId(), person, "Blocked", `blocked:${person}`, Date.now()).run()
  const account = existing ?? (await accountByDiscord(env, person))
  const open = await env.DB.prepare(`SELECT * FROM submissions WHERE submitter = ? AND state IN (${CHANGEABLE.map((s) => `'${s}'`).join(", ")})`).bind(account?.id ?? "").all<SubmissionRow>()
  await send(
    env,
    open.results.map((row) => ({ kind: "closing", submission: row.id, by, reason: "Its submitter was blocked." })),
  )
  return open.results.length
}

/**
 * An approval: Approve's question goes at once, the card says "Approved", and the bot merges the
 * pull request by rebasing, so `main` gets the branch's one commit with its submitter as its
 * author. The question goes before the merge, which takes GitHub some seconds, so it doesn't
 * linger. A merge GitHub refuses, such as one that `main` moved under, puts the submission back to
 * waiting, and the presser hears so in a message of its own, since the question is gone.
 */
async function approve(env: Env, row: SubmissionRow, by: string, token: string): Promise<void> {
  const taken = await env.DB.prepare("UPDATE submissions SET state = 'approved', approved_version = version, by = ? WHERE id = ? AND state = 'waiting' AND version = ?").bind(by, row.id, row.version).run()
  await deleteReply(env, token)
  if (!taken.meta.changes) return
  // The row says approved, which holds the file against everyone, so a card that fails to redraw
  // mustn't stop the merge; the merge's webhook draws the card again.
  await editCard(env, row.id).catch((error) => console.error(`couldn't draw ${row.id}'s card as approved:`, error))
  try {
    const merged = await github<{ sha: string }>(env, "PUT", `${repo(env)}/pulls/${row.pull}/merge`, { merge_method: "rebase", sha: row.head })
    await env.DB.prepare("UPDATE submissions SET merge = ? WHERE id = ?").bind(merged.sha, row.id).run()
  } catch {
    await env.DB.prepare("UPDATE submissions SET state = 'waiting', approved_version = NULL, by = NULL WHERE id = ?").bind(row.id).run()
    await editCard(env, row.id)
    await followUp(env, token, REPLIES.wentWrong())
  }
}

/**
 * Whether a submission can be approved now: it waits, its checks passed, and no module it imports
 * waits, as its card's Approve shows; a press can come from a card that changed since it was drawn.
 */
async function approvable(env: Env, row: SubmissionRow): Promise<boolean> {
  return row.state === "waiting" && row.checks === "passed" && !(await cardViewOf(env, row)).modules
}

/**
 * Why the presser may not approve the submission, or none when they may: reviewers approve
 * anything, a new profile or module needs a reviewer, and a change needs one of
 * `approvingContributors`. A blocked person approves nothing.
 */
async function cannotApprove(env: Env, row: SubmissionRow, presser: Presser): Promise<CannotApprove | null> {
  const account = await accountByDiscord(env, presser.id)
  if (account?.blocked) return row.adds ? "new" : "other"
  if (presser.roles.includes(env.DISCORD_REVIEWER_ROLE)) return null
  if (row.adds) return "new"
  if (account && (await approvingContributors(env, row)).some((c) => c.account === account.id)) return null
  return account?.id === row.submitter ? "own" : "other"
}

/** Reviewers and the user may close a waiting submission. */
function mayClose(env: Env, presser: Presser): boolean {
  return presser.roles.includes(env.DISCORD_REVIEWER_ROLE) || presser.id === env.DISCORD_OWNER
}

/** A form's answer to its text input `id`, wherever in the form's parts it sits. */
function valueOf(parts: unknown, id: string): string {
  for (const part of Array.isArray(parts) ? parts : [parts]) {
    if (!part || typeof part !== "object") continue
    const { custom_id, value, component, components } = part as { custom_id?: string; value?: unknown; component?: unknown; components?: unknown }
    if (custom_id === id && typeof value === "string") return value
    const inner = valueOf(component ?? components, id)
    if (inner) return inner
  }
  return ""
}

/** A new reply only the presser sees. */
function reply(card: APIContainerComponent): Response {
  return Response.json({ type: InteractionResponseType.ChannelMessageWithSource, data: { flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2, components: [card], allowed_mentions: { parse: [] } } })
}

/** The reply whose button was pressed, changed to `card`. */
function update(card: APIContainerComponent): Response {
  return Response.json({ type: InteractionResponseType.UpdateMessage, data: { flags: MessageFlags.IsComponentsV2, components: [card], allowed_mentions: { parse: [] } } })
}

/** An answer that changes nothing yet, with `work` left to run after it, which changes or removes the reply. */
function afterwards(ctx: ExecutionContext, work: Promise<void>): Response {
  ctx.waitUntil(work)
  return Response.json({ type: InteractionResponseType.DeferredMessageUpdate })
}

/** Changes the reply an interaction's answer made, through the interaction's own address, which needs no token of the bot's. */
async function editReply(env: Env, token: string, card: APIContainerComponent): Promise<void> {
  await discord(env, "PATCH", `/webhooks/${env.DISCORD_APPLICATION_ID}/${token}/messages/@original`, { flags: MessageFlags.IsComponentsV2, components: [card], allowed_mentions: { parse: [] } })
}

/** Removes the reply an interaction answered, such as Approve's question once Publish or Cancel ends it. */
async function deleteReply(env: Env, token: string): Promise<void> {
  await discord(env, "DELETE", `/webhooks/${env.DISCORD_APPLICATION_ID}/${token}/messages/@original`)
}

/** A new reply only the presser sees, after the interaction's answer, through the interaction's own address. */
async function followUp(env: Env, token: string, card: APIContainerComponent): Promise<void> {
  await discord(env, "POST", `/webhooks/${env.DISCORD_APPLICATION_ID}/${token}`, { flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2, components: [card], allowed_mentions: { parse: [] } })
}
