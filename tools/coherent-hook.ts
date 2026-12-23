// Checks code that runs in the sim against what Coherent GT runs: experiment panel scripts on
// their own, and product code by rebuilding its esbuild bundles and checking them at our
// TypeScript's line (record/areas/build/01-the-build.md, "The Coherent GT check").
//
//   node tools/coherent-hook.ts <file>...   checks the files; exits 1 if a check fails
//   node tools/coherent-hook.ts             Claude Code runs it, with the edit on stdin

import path from "node:path"

import { isInSimCode } from "./lib/in-sim.ts"
import { fromRoot } from "./lib/repo.ts"
import { Failed } from "./lib/run.ts"

async function checkTargets(files: string[], cli: boolean): Promise<string[]> {
  const findings: string[] = []
  let checkProductPages = false
  for (const file of files) {
    const abs = path.resolve(file)
    const rel = fromRoot(abs)
    // An experiment's panel files are JavaScript as written, so each gets the check alone; its
    // Node probes are .mjs, which the check skips (record/areas/build/01-the-build.md, "The
    // Coherent GT check").
    if (rel.startsWith("experiments/") && rel.endsWith(".js")) {
      const { checkFile, format } = await import("coherent-checks")
      findings.push(...checkFile(abs).map((f) => format(rel, f)))
    } else if (isInSimCode(rel)) {
      checkProductPages = true
    } else if (cli && abs.endsWith(".js")) {
      // Explicit CLI invocation on any other panel .js file checks it directly.
      const { checkFile, format } = await import("coherent-checks")
      findings.push(...checkFile(abs).map((f) => format(rel, f)))
    }
  }
  if (checkProductPages) {
    // Loaded only for an edit in the sim's code, so every other edit's hook stays quick.
    const { buildPages, checkPages } = await import("./lib/pages.ts")
    checkPages(await buildPages())
  }
  return findings
}

async function runCli(files: string[]): Promise<void> {
  try {
    const findings = await checkTargets(files, true)
    if (findings.length) {
      console.log(findings.join("\n"))
      process.exitCode = 1
    }
  } catch (error) {
    console.error(error instanceof Failed ? error.message : String(error))
    process.exitCode = 1
  }
}

async function runHook(): Promise<void> {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer)
  // Windows PowerShell puts a byte order mark in front of what it pipes.
  const payload = JSON.parse(Buffer.concat(chunks).toString("utf8").replace(/^﻿/, "")) as { tool_input?: { file_path?: string } }
  const file = payload.tool_input?.file_path
  if (!file) return
  let context: string | null = null
  try {
    const findings = await checkTargets([file], false)
    if (findings.length) context = `Coherent GT check:\n${findings.join("\n")}`
  } catch (error) {
    // A broken build must not stop edits, but the agent should hear about it.
    context = error instanceof Failed ? `Coherent GT check: ${error.message}` : `the Coherent GT check failed and checked nothing: ${String(error)}`
  }
  if (context) say(context)
}

function say(context: string): void {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: context } }))
}

const cliFiles = process.argv.slice(2).filter((a) => a !== "--hook")
if (cliFiles.length > 0) await runCli(cliFiles)
else await runHook()
