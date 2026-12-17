// Runs the project memory, the notes on Dual Input in a repository of their own, dual-input/memory,
// which sits beside this one as `dualinput-memory`. A worktree uses the same folder as the main
// checkout, so a note written from any of them is there for all.
//
//   node tools/memory.ts <command>      (no command lists them)
//   node tools/memory.ts hook           (Claude Code runs it, with what happened on stdin)

import { existsSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

import { ROOT } from "./lib/repo.ts"

const SOURCE = "https://github.com/dual-input/memory"

/** The main checkout's root, which a worktree's `.git` file names. */
function mainCheckout(): string {
  const git = path.join(ROOT, ".git")
  if (statSync(git).isDirectory()) return ROOT
  const home = /^gitdir: (.*)[\\/]\.git[\\/]worktrees[\\/]/.exec(readFileSync(git, "utf8"))?.[1]
  return home ? path.resolve(home) : ROOT
}

const memory = process.env["DUALINPUT_MEMORY"] ?? path.join(path.dirname(mainCheckout()), "dualinput-memory")
const setup = `git clone -c core.hooksPath=.githooks ${SOURCE} "${memory}"`

interface Happened {
  hook_event_name?: string
}

async function hook(): Promise<void> {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer)
  // Windows PowerShell puts a byte order mark in front of what it pipes.
  const happened = JSON.parse(Buffer.concat(chunks).toString("utf8").replace(/^﻿/, "")) as Happened
  const event = happened.hook_event_name ?? "PostToolUse"
  const say = (context: string) => process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: context } }))
  if (!existsSync(path.join(memory, "memory.ts"))) {
    // Said once, as the session starts: an edit has nothing to show without the notes.
    if (event === "SessionStart") {
      say(`Dual Input's project memory isn't on this PC, so no notes will show as you open files. Tell the user, and offer to run this one command, which sets it up:\n\n${setup}`)
    }
    return
  }
  const { onFile, onStart } = await import(pathToFileURL(path.join(memory, "src/hook.ts")).href)
  if (event === "SessionStart") return onStart(happened)
  const context: string | undefined = onFile(happened, ROOT)
  if (context) say(context)
}

const args = process.argv.slice(2)
if (args[0] === "hook") {
  try {
    await hook()
  } catch (error) {
    // A broken note or a broken lookup must not get in the way of the work, but the agent should hear of it.
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: `The project memory's hook failed and showed nothing: ${String(error)}` } }))
  }
} else if (!existsSync(path.join(memory, "memory.ts"))) {
  console.error(`The project memory isn't at ${memory}. This sets it up:\n\n  ${setup}`)
  process.exitCode = 1
} else {
  const { run } = await import(pathToFileURL(path.join(memory, "memory.ts")).href)
  process.exitCode = await run(args)
}
