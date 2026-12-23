// Runs the project memory, the notes on Dual Input in a repository of their own, dual-input/memory,
// which sits beside this one as `dualinput-memory`. A worktree uses the same folder as the main
// checkout, so a note written from any of them is there for all.
//
//   node tools/memory.ts <command>      (no command lists them)
//   node tools/memory.ts hook           (Claude Code and Antigravity run it, with the hook payload on stdin)

import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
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
const missingNote = `Dual Input's project memory isn't on this PC, so no notes will show as you open files. Tell the user, and offer to run this one command, which sets it up:\n\n${setup}`

interface Happened {
  // Claude Code payload fields (snake_case)
  hook_event_name?: string
  session_id?: string
  agent_id?: string
  source?: string
  tool_input?: { file_path?: string }
  // Antigravity payload fields (camelCase, .agents/hooks.json)
  hookEventName?: string
  conversationId?: string
  toolCall?: { name?: string; args?: Record<string, unknown> }
}

function pendingAt(conversationId: string): string {
  const safe = (conversationId || "none").replace(/[^\w-]/g, "")
  return path.join(os.tmpdir(), "dualinput-memory", `${safe}.pending.json`)
}

function queuePending(conversationId: string, context: string): void {
  const file = pendingAt(conversationId)
  const items: string[] = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as string[]) : []
  items.push(context)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(items))
}

function drainPending(conversationId: string): string | undefined {
  const file = pendingAt(conversationId)
  if (!existsSync(file)) return undefined
  const raw = readFileSync(file, "utf8")
  rmSync(file, { force: true })
  const items = (JSON.parse(raw) as string[]).filter(Boolean)
  return items.length ? items.join("\n\n") : undefined
}

function sayAntigravity(message?: string): void {
  if (!message) {
    process.stdout.write("{}")
    return
  }
  process.stdout.write(JSON.stringify({ injectSteps: [{ systemMessage: { systemMessage: message } }] }))
}

async function hookAntigravity(happened: Happened): Promise<void> {
  const event = happened.hookEventName ?? "PostToolUse"
  const id = happened.conversationId ?? "none"
  // Fast path: PreInvocation runs before every model call, so return immediately when nothing is queued.
  if (event === "PreInvocation") {
    sayAntigravity(drainPending(id))
    return
  }
  if (!existsSync(path.join(memory, "memory.ts"))) {
    sayAntigravity(event === "SessionStart" ? missingNote : undefined)
    return
  }
  if (event === "SessionStart") {
    sayAntigravity()
    return
  }
  if (event === "PostToolUse") {
    const rawPath = happened.toolCall?.args?.["Path"] ?? happened.toolCall?.args?.["path"]
    if (typeof rawPath === "string" && rawPath) {
      const { onFile } = await import(pathToFileURL(path.join(memory, "src/hook.ts")).href)
      const context: string | undefined = onFile({ session_id: id, tool_input: { file_path: rawPath } }, ROOT)
      // Antigravity's PostToolUse only replaces tool output; queue notes for the next PreInvocation instead.
      if (context) queuePending(id, context)
    }
  }
  sayAntigravity()
}

async function hookClaude(happened: Happened): Promise<void> {
  const event = happened.hook_event_name ?? "PostToolUse"
  const say = (context: string) => process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: context } }))
  if (!existsSync(path.join(memory, "memory.ts"))) {
    // Said once, as the session starts: an edit has nothing to show without the notes.
    if (event === "SessionStart") say(missingNote)
    return
  }
  const { onFile, onStart } = await import(pathToFileURL(path.join(memory, "src/hook.ts")).href)
  if (event === "SessionStart") return onStart(happened)
  const context: string | undefined = onFile(happened, ROOT)
  if (context) say(context)
}

const args = process.argv.slice(2)
if (args[0] === "hook") {
  let antigravityEvent: string | null = null
  try {
    const chunks: Buffer[] = []
    for await (const chunk of process.stdin) chunks.push(chunk as Buffer)
    const happened = JSON.parse(Buffer.concat(chunks).toString("utf8").replace(/^﻿/, "")) as Happened
    if (typeof happened.hookEventName === "string" || typeof happened.conversationId === "string") {
      antigravityEvent = happened.hookEventName ?? "PostToolUse"
      await hookAntigravity(happened)
    } else {
      await hookClaude(happened)
    }
  } catch (error) {
    // A broken note or a broken lookup must not get in the way of the work, but the agent should hear of it.
    const message = `The project memory's hook failed and showed nothing: ${String(error)}`
    if (antigravityEvent) {
      sayAntigravity(antigravityEvent === "PostToolUse" ? undefined : message)
    } else {
      process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: message } }))
    }
  }
} else if (!existsSync(path.join(memory, "memory.ts"))) {
  console.error(`The project memory isn't at ${memory}. This sets it up:\n\n  ${setup}`)
  process.exitCode = 1
} else {
  const { run } = await import(pathToFileURL(path.join(memory, "memory.ts")).href)
  process.exitCode = await run(args)
}
