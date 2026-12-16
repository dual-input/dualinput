// The bot's steps: work a run would do for each of many posts, submissions, or people, sent to a
// Cloudflare Queue one item at a time, and taken back one a run (record/areas/profiles/
// 09-getting-and-submitting.md, "The bot's steps"). The Workers Free plan lets one run make 50
// calls to GitHub and Discord, and the 51st fails, so a run that looped over a list that grows
// with use would fail once the list did. A step makes a few calls, except a ping, whose list of
// people can be long, so it does part of the list and sends itself again.

import { ping } from "./followers.ts"
import type { Env } from "./index.ts"
import { personStep } from "./people.ts"
import { postStep } from "./posts.ts"
import { CHANGEABLE, editCard, end, submissionOf } from "./submissions.ts"
import { published, rebase, renamed, takenOut } from "./webhooks.ts"

export type Step =
  | { kind: "post"; file: string; live: boolean }
  | { kind: "rebase"; submission: string }
  | { kind: "publish"; submission: string; commit: string; passed: boolean }
  | { kind: "card"; submission: string }
  | { kind: "removal"; file: string; before: string }
  | { kind: "rename"; from: string; to: string }
  | { kind: "ping"; file: string; title: string; update: "live" | "removed" }
  | { kind: "closing"; submission: string; by: string; reason: string }
  | { kind: "person"; account: string }

export type PingStep = Extract<Step, { kind: "ping" }>

/** The most messages a queue takes in one call. */
const BATCH = 100

export async function send(env: Env, steps: Step[]): Promise<void> {
  for (let at = 0; at < steps.length; at += BATCH) await env.STEPS.sendBatch(steps.slice(at, at + BATCH).map((body) => ({ body })))
}

/** Runs one step. Steps run in no set order, so each reads what it acts on now, and does nothing if that has moved on. */
export async function runStep(env: Env, step: Step): Promise<void> {
  switch (step.kind) {
    case "post":
      return postStep(env, step.file, step.live)
    case "rebase":
      return rebase(env, step.submission)
    case "publish":
      return published(env, step.submission, step.commit, step.passed)
    case "card":
      return editCard(env, step.submission)
    case "removal":
      return takenOut(env, step.file, step.before)
    case "rename":
      return renamed(env, step.from, step.to)
    case "ping":
      return ping(env, step)
    case "closing": {
      const row = await submissionOf(env, step.submission)
      if (row && CHANGEABLE.includes(row.state)) await end(env, row, "closed", step.by, step.reason)
      return
    }
    case "person":
      return personStep(env, step.account)
  }
}
