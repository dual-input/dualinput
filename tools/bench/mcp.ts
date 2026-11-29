// The bench's stand-in for an AI tool such as Claude Code: it lays out `mcp\` in a bench core's data folder as the
// Dual Input panel's Set up does, starts the launcher from there as an AI tool's config has it, opens with MCP
// 2025-11-25's `initialize`, as Claude Code does, and calls the MCP server's tools over stdio
// (record/areas/profiles/08-the-mcp-server.md, "Cases").

import { type ChildProcess, spawn } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import readline from "node:readline"

import { VERSION } from "../../src/engines/messages/ts/stamp.ts"

/** The programs' file names in `mcp\`, as tools/profile-builder/src/serve/mcp.rs names them, so change both together. */
const LAUNCHER = "dualinput-mcp-launcher.exe"
const SERVER = "dualinput-mcp-server.exe"
const BUILDER = "dualinput-profile-builder.exe"

/** How long a request waits for its answer: a build of the scenario's profile, or a Run held while the core loads an edit. */
const ANSWER_WITHIN_MS = 60_000

/** A tool's answer: its text, whether the tool said it failed, and how long the call took. */
export type Answer = { text: string; error: boolean; ms: number }

function program(variable: string): string {
  const file = process.env[variable]
  if (!file) throw new Error(`${variable} isn't set; run the bench with node tools/bench.ts`)
  return file
}

/**
 * Lays out `mcp\` in `data`, a core's data folder: the launcher at its top, `release.txt` naming this tree's release,
 * and that release's folder with the server and the bench's profile builder. Returns the launcher's path.
 */
export function layOutMcp(data: string): string {
  const root = path.join(data, "mcp")
  const release = path.join(root, VERSION)
  fs.mkdirSync(release, { recursive: true })
  fs.copyFileSync(program("DUALINPUT_BENCH_MCP_SERVER"), path.join(release, SERVER))
  fs.copyFileSync(program("DUALINPUT_BENCH_BUILDER"), path.join(release, BUILDER))
  fs.copyFileSync(program("DUALINPUT_BENCH_MCP_LAUNCHER"), path.join(root, LAUNCHER))
  fs.writeFileSync(path.join(root, "release.txt"), VERSION)
  return path.join(root, LAUNCHER)
}

type Message = { id?: number; result?: { content?: { type: string; text?: string }[]; isError?: boolean; [key: string]: unknown }; error?: { message: string } }

export class FakeAiTool {
  /** What the launcher and the server wrote on standard error, which a failed case prints. */
  readonly stderr: string[] = []
  private readonly child: ChildProcess
  private readonly waiting = new Map<number, (message: Message) => void>()
  private next = 1

  private constructor(child: ChildProcess) {
    this.child = child
    child.stderr!.setEncoding("utf8")
    child.stderr!.on("data", (text: string) => this.stderr.push(text))
    readline.createInterface({ input: child.stdout! }).on("line", (line) => {
      const message = JSON.parse(line) as Message
      if (message.id !== undefined) this.waiting.get(message.id)?.(message)
    })
  }

  /** Starts `launcher` and opens MCP with it, as an AI tool does at its start. */
  static async start(launcher: string): Promise<FakeAiTool> {
    const ai = new FakeAiTool(spawn(launcher, [], { stdio: ["pipe", "pipe", "pipe"] }))
    const opened = await ai.request("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "bench", version: VERSION } })
    if (opened.error) throw new Error(`the MCP server refused initialize: ${opened.error.message}`)
    ai.send({ jsonrpc: "2.0", method: "notifications/initialized" })
    return ai
  }

  /** The tools the server lists, by name. */
  async tools(): Promise<string[]> {
    const listed = await this.request("tools/list", {})
    return ((listed.result?.tools ?? []) as { name: string }[]).map((tool) => tool.name)
  }

  /** Calls the tool `name` with `args`, and gives its answer. */
  async call(name: string, args: Record<string, string | number> = {}): Promise<Answer> {
    const started = performance.now()
    const answer = await this.request("tools/call", { name, arguments: args })
    const ms = performance.now() - started
    if (answer.error) throw new Error(`${name} failed as a request: ${answer.error.message}\n${this.stderr.join("")}`)
    const text = (answer.result?.content ?? []).map((block) => block.text ?? "").join("\n")
    return { text, error: answer.result?.isError === true, ms }
  }

  /** Calls `name` until `ok` holds for its answer, which it gives. */
  async until(name: string, args: Record<string, string | number>, ok: (answer: Answer) => boolean, what: string, ms = 20_000): Promise<Answer> {
    let last: Answer | undefined
    for (const started = Date.now(); Date.now() - started < ms; await new Promise((r) => setTimeout(r, 200))) {
      last = await this.call(name, args)
      if (ok(last)) return last
    }
    throw new Error(`${what}: ${name} last gave ${last?.text}\n${this.stderr.join("")}`)
  }

  /** Ends the launcher, as an AI tool does when it quits, by closing its standard input. */
  close(): void {
    this.child.stdin!.end()
    setTimeout(() => this.child.kill(), 2_000).unref()
  }

  private request(method: string, params: unknown): Promise<Message> {
    const id = this.next++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id)
        reject(new Error(`the MCP server didn't answer ${method} within ${ANSWER_WITHIN_MS}ms\n${this.stderr.join("")}`))
      }, ANSWER_WITHIN_MS)
      this.waiting.set(id, (message) => {
        clearTimeout(timer)
        this.waiting.delete(id)
        resolve(message)
      })
      this.send({ jsonrpc: "2.0", id, method, params })
    })
  }

  private send(message: object): void {
    this.child.stdin!.write(`${JSON.stringify(message)}\n`)
  }
}
