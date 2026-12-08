// The author's changed files as the Dual Input panel shows them: each file of the profiles folder that differs from the
// version it started from, or that's new, with the lines it changes and where it stands
// (record/areas/profiles/09-getting-and-submitting.md, "Staying current" and "Submitting"). The extension gathers the
// facts, the files' text, their starting versions, VS Code's diagnostics, and the bot's Waiting list, and this decides
// what each file shows. It imports nothing of VS Code's, so Node's test runner tests it alone.

import type { ChangedFile, Standing } from "../../panel/src/view.ts"
import type { Waiting } from "./bot.ts"
import { lineChanges } from "./lines.ts"
import type { FileRecord } from "./state.ts"

/** What the extension knows of one file of the profiles folder. */
export type Facts = {
  /** Its path in the folder, as `aircraft/asobo-c172sp.yaml`. */
  path: string
  /** Its text, as an editor holds it while it's open, and as the folder does otherwise. */
  text: string
  /** The hash of `text`. */
  hash: string
  /** The version it started from, as `startOf` in ./state.ts gives it, or null for a file the author started from nothing. */
  start: { hash: string; text: string } | null
  /** The hash of its newest live version, or null for a file that isn't live. */
  live: string | null
  /** Its errors in VS Code's diagnostics. */
  errors: number
  record: FileRecord | undefined
}

/**
 * The file as the panel shows it, or null for one the author hasn't changed and hasn't a submission of. Their own
 * submission is listed whatever the file holds, since on another PC than the one they sent it from, the file still
 * holds the version it started from, and the bot's Waiting request promises its progress on any PC they linked. `by`
 * is whose submissions moved its live version on since its start, which the bot's Changes request names, for "Bring in
 * Mia's changes". `count` counts the lines: the extension passes one that keeps each file's counts, since it builds the
 * view again as the author types, and only the file they type in changes.
 */
export function changedFile(facts: Facts, waiting: readonly Waiting[], by: string[], count = lineChanges): ChangedFile | null {
  if (facts.start?.hash === facts.hash && !ownSubmission(facts.path, waiting)) return null
  const { name, maker } = nameAndMaker(facts.text)
  return {
    path: facts.path,
    kind: facts.path.startsWith("modules/") ? "module" : "profile",
    name,
    maker,
    fresh: facts.live === null,
    ...count(facts.start?.text ?? "", facts.text),
    stands: standing(facts, waiting, by),
  }
}

/**
 * Where a changed file stands, the first of these that holds: clashes left by bringing in the live version's changes,
 * someone else's submission, the author's own submission, a live version that moved on, errors, or ready to submit.
 * Errors come late, since a file mid-edit often has one, and it would hide a newer live version, or a submission's
 * progress, which the panel shows its errors beside.
 *
 * An outdated submission whose changes the author brought in is ready to send again, so it reads as a file ready to
 * submit, whose Submit sends the bot a new version of it. The bot can mark a submission outdated before the profiles'
 * site publishes the version that outdated it, so it's brought in once the file's start moved off the one it was sent
 * from, and by the live version moving on only for a submission this PC didn't send.
 */
export function standing(facts: Facts, waiting: readonly Waiting[], by: string[]): Standing {
  const clashes = clashesIn(facts.text)
  if (clashes.count > 0) return { kind: "clashes", count: clashes.count }
  const submission = waiting.find((one) => one.file === facts.path)
  const start = facts.start?.hash ?? null
  const movedOn = facts.live !== start
  if (submission && !submission.mine) return { kind: "taken", submitter: submission.submitter, card: submission.card ?? "", opened: facts.record?.opened?.submission === submission.submission }
  const sentFrom = facts.record?.sentFrom
  const broughtIn = sentFrom === undefined ? !movedOn : start !== sentFrom
  // A file that holds its start is listed for its submission alone, so it's never ready to send in its place.
  if (submission && (facts.hash === start || submission.stage !== "outdated" || !broughtIn)) {
    const since = facts.hash !== start && facts.hash !== facts.record?.sent
    return { kind: "submitted", card: submission.card ?? "", pullRequest: submission.pullRequest ?? "", stage: submission.stage, since, errors: facts.errors }
  }
  if (movedOn) return { kind: "moved-on", by }
  if (facts.errors > 0) return { kind: "errors", count: facts.errors }
  return { kind: "changed" }
}

/** Whether the author has a submission of the file waiting. */
export function ownSubmission(file: string, waiting: readonly Waiting[]): boolean {
  return waiting.some((one) => one.file === file && one.mine)
}

/**
 * The clashes a merge left in a text, and the line, counted from 0, where the first starts, or null when there's none. A
 * clash is a `<<<<<<<` line, then `=======`, then `>>>>>>>`, each marker 7 signs at its line's start with a label or
 * nothing after, as `<<<<<<< Yours`, and git's `|||||||` may come between the first two. That's how `clashes` in
 * src/engines/profile-engine/src/conflict.rs finds them for the build's `conflict` errors, so change both together.
 */
export function clashesIn(text: string): { count: number; first: number | null } {
  let count = 0
  let first: number | null = null
  // The open clash's `<<<<<<<` line, and whether its `=======` came.
  let open: { start: number; middle: boolean } | null = null
  text.split("\n").forEach((line, at) => {
    if (marker(line, "<")) open = { start: at, middle: false }
    else if (open && !open.middle && marker(line, "=")) open.middle = true
    else if (open?.middle && marker(line, ">")) {
      count++
      first ??= open.start
      open = null
    }
  })
  return { count, first }
}

function marker(line: string, sign: string): boolean {
  return new RegExp(`^\\${sign}{7}(?: |\\r?$)`).test(line)
}

/** A file's `name:` and `maker:`, the fields its post's title shows, or null for one it lacks; `maker: none` names no maker. */
export function nameAndMaker(text: string): { name: string | null; maker: string | null } {
  const maker = field(text, "maker")
  return { name: field(text, "name"), maker: maker === "none" ? null : maker }
}

/** A top-level field's value, unquoted and without a comment after it, which is all a name or a maker ever needs. */
function field(text: string, key: string): string | null {
  const line = new RegExp(`^${key}:[ \\t]*(.*)$`, "m").exec(text)?.[1] ?? ""
  let value = line.replace(/\s+#.*$/, "").trim()
  if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1).trim()
  return value || null
}
