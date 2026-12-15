// A release's notes, which Claude drafts from the commits since the last release by the guide in
// .claude/skills/release-notes/, and the user edits in the release pull request's description
// (record/areas/build/01-the-build.md, "A release").

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { commitsSince } from "./changes.ts"
import { fromRoot, ROOT } from "./repo.ts"
import { Failed, output, run } from "./run.ts"

/**
 * Claude Code at a pinned version, so a release of it can't change how the notes are drafted.
 * It's installed into target/claude when it's first needed, rather than by every `npm ci`.
 */
const CLAUDE = "2.1.347"

/** The guide the writer follows, and what the reader who sees only the notes is told. */
const GUIDE = ".claude/skills/release-notes/SKILL.md"
const READER = path.join(ROOT, ".claude", "skills", "release-notes", "reader.md")

/** The commits a draft is written from, which `writeCommits` lays out for the writer. */
const COMMITS = path.join(ROOT, "target", "release-notes")

/** What the writer hands back, as the guide's "Handing it back" says. */
export type Draft = {
  /** The notes, in Markdown, or empty when nothing changed that a reader would notice. */
  notes: string
  /** For the user alone: what the notes leave out that someone could miss, and why. */
  leftOut: string[]
  /** For the user alone: what the writer couldn't confirm. */
  unsure: string[]
  /** For the user alone: each line of the notes already written that a new commit made wrong. */
  changed: string[]
}

const list = { type: "array", items: { type: "string" } }
const SCHEMA = JSON.stringify({
  type: "object",
  properties: { notes: { type: "string" }, leftOut: list, unsure: list, changed: list },
  required: ["notes", "leftOut", "unsure", "changed"],
  additionalProperties: false,
})

/**
 * Drafts the notes for the commits after `since`, adding to `current` when notes are already
 * written. A second Claude then reads the notes with nothing else to go on, as a pilot or a
 * profile author will, and the writer, who knows the commits too well to see what's unclear,
 * goes over them once more with that report.
 */
export function draftNotes(since: string, current: string, recent: string): Draft {
  writeCommits(since)
  const first = claude(writerPrompt(since, current, recent), WRITER)
  const draft = first.structured_output as Draft
  if (!draft.notes.trim()) return draft
  // It runs outside the repository, so it can't know more than a reader would.
  const reader = claude(`${fs.readFileSync(READER, "utf8")}\n\n${draft.notes}`, ["--tools", ""], os.tmpdir())
  const final = claude(revisePrompt(reader.result), [...WRITER, "--resume", first.session_id]).structured_output as Draft
  // With no notes written before, the only lines it can have changed are its own first draft's.
  return current ? final : { ...final, changed: [] }
}

/**
 * The writer has no shell, since git can write a file too, through `git log --output`, and a
 * commit message could talk it into one. Without a rule that allows more, it reads this
 * repository's folder and nothing else.
 */
const WRITER = ["--tools", "Read,Grep,Glob", "--json-schema", SCHEMA]

/** Writes every commit after `since` where the writer reads them: the messages in one file, and each commit's diff in its own. */
function writeCommits(since: string): void {
  fs.rmSync(COMMITS, { recursive: true, force: true })
  fs.mkdirSync(COMMITS, { recursive: true })
  const messages = commitsSince(since).map(({ sha }) => {
    const diff = path.join(COMMITS, `${sha.slice(0, 8)}.diff`)
    fs.writeFileSync(diff, output("git", ["show", "--format=", "--patch", sha]))
    return `${output("git", ["show", "--format=## %h %cs %s%n%n%b", "--stat", sha]).trim()}\n\nDiff: ${fromRoot(diff)}\n`
  })
  fs.writeFileSync(path.join(COMMITS, "commits.md"), messages.join("\n"))
}
export function writerPrompt(since: string, current: string, recent: string): string {
  const parts = [
    `Read ${GUIDE} and follow it to write the release notes for the commits in ${since}..HEAD.`,
    `You have no shell here. ${fromRoot(path.join(COMMITS, "commits.md"))} holds every one of those commits' messages, oldest first, so read it to its end, and it names the file that holds each one's diff. The repository's files are as they stand after the last of them.`,
  ]
  if (current) parts.push(`Notes are already written for this release's earlier commits, so follow the guide's "Adding to notes already written". Here they are:\n\n<notes>\n${current}\n</notes>`)
  if (recent) parts.push(`The newest releases' notes, as published:\n\n${recent}`)
  return parts.join("\n\n")
}

function revisePrompt(report: string): string {
  return `Someone who saw only your notes read them line by line, and reported this:\n\n<report>\n${report}\n</report>\n\nJudge each finding yourself, since the reader can be wrong, and fixing a line can mean cutting it. Leave alone any line that was in the notes before you started. Check any new claim against the commits or the code. Then read ${GUIDE} once more, hold each line you wrote against it, its words included, and hand everything back again, whole.`
}

/** The comment that tells the user what a draft leaves out, beside the notes in the description. */
export function draftComment(draft: Draft): string {
  const section = (heading: string, items: string[]) => (items.length ? [`**${heading}**\n\n${items.map((i) => `- ${i}`).join("\n")}`] : [])
  return `${[
    ...section("Lines I changed, since a new commit made them wrong", draft.changed),
    ...section("Left out of the notes", draft.leftOut),
    ...section("Not confirmed", draft.unsure),
    "The description is what gets published as the release's notes when this merges, so edit it there.",
  ].join("\n\n")}\n`
}

type Answer = { result: string; session_id: string; is_error: boolean; structured_output?: unknown }

/**
 * Runs Claude once and returns its answer. It signs in with CLAUDE_CODE_OAUTH_TOKEN in the
 * workflow, and as the developer on their PC. It never gets GitHub's token, since it reads
 * commit messages, which anyone whose pull request we merge can write.
 */
function claude(prompt: string, args: string[], cwd = ROOT): Answer {
  const { GH_TOKEN: _, GITHUB_TOKEN: __, ...env } = process.env
  const result = spawnSync(
    claudeProgram(env),
    ["--print", "--model", "opus", "--effort", "high", "--output-format", "json", "--permission-mode", "dontAsk", "--setting-sources", "project", ...args],
    { cwd, env, input: prompt, encoding: "utf8", maxBuffer: 1 << 28 },
  )
  if (result.error) throw new Failed(`Claude didn't start: ${result.error.message}`)
  let answer: Answer
  try {
    answer = JSON.parse(result.stdout) as Answer
  } catch {
    throw new Failed(`Claude exited with ${result.status} and no answer:\n${result.stdout}\n${result.stderr}`)
  }
  if (result.status !== 0 || answer.is_error) throw new Failed(`Claude couldn't draft the notes: ${answer.result}`)
  if (args.includes("--json-schema") && !answer.structured_output) throw new Failed(`Claude answered in no form we can read:\n${answer.result}`)
  return answer
}

function claudeProgram(env: NodeJS.ProcessEnv): string {
  const folder = path.join(ROOT, "target", "claude", CLAUDE)
  // The package names its program claude.exe on every system.
  const program = path.join(folder, "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe")
  if (!fs.existsSync(program)) {
    fs.mkdirSync(folder, { recursive: true })
    // npm runs from Node's own install, since Node refuses to start the `npm.cmd` shim without a shell.
    const npm = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js")
    run(process.execPath, [npm, "install", "--prefix", folder, "--no-save", "--no-audit", "--no-fund", `@anthropic-ai/claude-code@${CLAUDE}`], { env })
  }
  return program
}
