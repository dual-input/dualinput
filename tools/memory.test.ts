import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"

import { ROOT } from "./lib/repo.ts"

/** Runs `node tools/memory.ts hook` from `cwd`, piping `payload` on stdin, and parses JSON stdout. */
function runHook(payload: object, env: NodeJS.ProcessEnv, cwd = ROOT): unknown {
  const script = path.relative(cwd, path.join(ROOT, "tools", "memory.ts"))
  const result = spawnSync(process.execPath, [script, "hook"], {
    cwd,
    env: { ...process.env, ...env },
    input: JSON.stringify(payload),
    encoding: "utf8",
  })
  assert.equal(result.status, 0, `hook exited ${result.status}: ${result.stderr}`)
  return result.stdout.trim() ? JSON.parse(result.stdout) : null
}

/** A tiny fake memory repo so the hook tests run in CI too, where dualinput-memory isn't cloned. */
function fakeMemory(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dualinput-memory-test-"))
  fs.mkdirSync(path.join(dir, "src"), { recursive: true })
  fs.writeFileSync(path.join(dir, "memory.ts"), "export async function run() { return 0 }\n")
  fs.writeFileSync(
    path.join(dir, "src", "hook.ts"),
    [
      "export function onStart() {}",
      "export function onFile(payload, root) {",
      "  const file = payload.tool_input?.file_path",
      "  if (!file) return undefined",
      "  return `Note for ${file} in ${payload.session_id} (${root ? 'ok' : 'no-root'})`",
      "}",
      "",
    ].join("\n"),
  )
  return dir
}

test("Antigravity hooks run from .agents/, queue notes on PostToolUse, and drain once on PreInvocation", () => {
  const mem = fakeMemory()
  const id = `test-agy-${Date.now()}-${Math.random().toString(36).slice(2)}`
  const agentsDir = path.join(ROOT, ".agents")
  const pending = path.join(os.tmpdir(), "dualinput-memory", `${id}.pending.json`)
  try {
    // SessionStart with memory present returns empty protojson object.
    assert.deepEqual(runHook({ hookEventName: "SessionStart", conversationId: id }, { DUALINPUT_MEMORY: mem }, agentsDir), {})

    // PreInvocation with nothing queued returns empty object immediately.
    assert.deepEqual(runHook({ hookEventName: "PreInvocation", conversationId: id, invocationNum: 0 }, { DUALINPUT_MEMORY: mem }, agentsDir), {})

    // PostToolUse never overwrites tool output; it queues the note for PreInvocation.
    const target = path.join(ROOT, "tools", "memory.ts")
    assert.deepEqual(
      runHook({ hookEventName: "PostToolUse", conversationId: id, toolCall: { id: "1", name: "read_file", args: { Path: target } } }, { DUALINPUT_MEMORY: mem }, agentsDir),
      {},
    )

    // Next PreInvocation injects the queued note as a systemMessage step.
    const injected = runHook({ hookEventName: "PreInvocation", conversationId: id, invocationNum: 1 }, { DUALINPUT_MEMORY: mem }, agentsDir) as {
      injectSteps?: { systemMessage?: { systemMessage?: string } }[]
    }
    assert.equal(injected.injectSteps?.length, 1)
    assert.match(injected.injectSteps?.[0]?.systemMessage?.systemMessage ?? "", new RegExp(`Note for .*memory\\.ts in ${id}`))

    // Following PreInvocation has nothing left to inject.
    assert.deepEqual(runHook({ hookEventName: "PreInvocation", conversationId: id, invocationNum: 2 }, { DUALINPUT_MEMORY: mem }, agentsDir), {})
  } finally {
    fs.rmSync(mem, { recursive: true, force: true })
    fs.rmSync(pending, { force: true })
  }
})

test("Antigravity SessionStart warns via injectSteps when project memory is missing", () => {
  const missing = path.join(os.tmpdir(), `dualinput-no-memory-${Date.now()}`)
  const out = runHook({ hookEventName: "SessionStart", conversationId: "missing-test" }, { DUALINPUT_MEMORY: missing }, path.join(ROOT, ".agents")) as {
    injectSteps?: { systemMessage?: { systemMessage?: string } }[]
  }
  assert.match(out.injectSteps?.[0]?.systemMessage?.systemMessage ?? "", /git clone -c core\.hooksPath=\.githooks/)
})

test("Claude Code PostToolUse still returns hookSpecificOutput.additionalContext", () => {
  const mem = fakeMemory()
  const id = `test-claude-${Date.now()}`
  try {
    const target = path.join(ROOT, "tools", "memory.ts")
    const out = runHook({ hook_event_name: "PostToolUse", session_id: id, tool_input: { file_path: target } }, { DUALINPUT_MEMORY: mem }) as {
      hookSpecificOutput?: { hookEventName?: string; additionalContext?: string }
    }
    assert.equal(out.hookSpecificOutput?.hookEventName, "PostToolUse")
    assert.match(out.hookSpecificOutput?.additionalContext ?? "", new RegExp(`Note for .*memory\\.ts in ${id}`))
  } finally {
    fs.rmSync(mem, { recursive: true, force: true })
  }
})
