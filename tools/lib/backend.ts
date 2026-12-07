// A Worker of ours run on this PC, under `wrangler dev --local`, on a local D1 in a folder of
// its own with the Worker's migrations applied: the backend, for its tests and the bench
// (record/areas/network/02-units.md, "Cases for the bench"), and the submission bot, for its
// tests (record/areas/profiles/09-getting-and-submitting.md, "Cases").

import { spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import net from "node:net"
import path from "node:path"

import { ROOT } from "./repo.ts"
import { Failed } from "./run.ts"

export const WRANGLER = path.join(ROOT, "node_modules", "wrangler", "bin", "wrangler.js")
export const CONFIG = path.join(ROOT, "src", "backend", "wrangler.jsonc")

/** wrangler asks no question with CI set, and sends Cloudflare no usage data with the other. */
export const QUIET = { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" }

/** How long `wrangler dev` may take to bundle the Worker and start workerd. */
const READY_WITHIN_MS = 60_000

export type LocalBackend = {
  url: string
  /** What wrangler printed, the Worker's own errors among it. */
  printed(): string
  /** Runs SQL on the local D1, as the tests do to age a row. */
  execute(sql: string): void
  /** Runs the Worker's Cron Trigger now. wrangler's `/__scheduled` runs it at the real time, so a
   * test ages rows with `execute` first. */
  scheduled(): Promise<void>
  stop(): Promise<void>
}

export function startBackend(): Promise<LocalBackend> {
  return startWorker({ config: CONFIG, cron: "0 * * * *" })
}

/**
 * The Worker that `config` names, with its D1 bound as `DB`, its Cron Trigger `cron`, and `vars`
 * given in place of the config's, as a test points the Worker at stand-ins for the services it calls.
 */
export async function startWorker({ config, cron, vars = {} }: { config: string; cron: string; vars?: Record<string, string> }): Promise<LocalBackend> {
  // In target/, the build's output, so a folder that stays behind is gone with the next
  // `cargo clean`.
  fs.mkdirSync(path.join(ROOT, "target", "backend"), { recursive: true })
  const persist = fs.mkdtempSync(path.join(ROOT, "target", "backend", "d1-"))
  wrangler(["d1", "migrations", "apply", "DB", "--local", "--persist-to", persist, "--config", config])
  const port = await freePort()
  const given = Object.entries(vars).flatMap(([name, value]) => ["--var", `${name}:${value}`])
  const child = spawn(
    process.execPath,
    [WRANGLER, "dev", "--local", "--persist-to", persist, "--config", config, "--ip", "127.0.0.1", "--port", String(port), "--test-scheduled", ...given],
    { cwd: ROOT, env: QUIET, stdio: ["ignore", "pipe", "pipe"] },
  )
  let printed = ""
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Failed(`wrangler dev didn't start within ${READY_WITHIN_MS / 1000}s:\n${printed}`)), READY_WITHIN_MS)
    const read = (chunk: Buffer) => {
      printed += chunk.toString()
      if (printed.includes("Ready on")) {
        clearTimeout(timer)
        resolve()
      }
    }
    child.stdout.on("data", read)
    child.stderr.on("data", read)
    child.on("exit", (code) => {
      clearTimeout(timer)
      reject(new Failed(`wrangler dev exited with ${code}:\n${printed}`))
    })
  })
  const url = `http://127.0.0.1:${port}`
  return {
    url,
    printed: () => printed,
    execute: (sql) => wrangler(["d1", "execute", "DB", "--local", "--persist-to", persist, "--config", config, "--command", sql]),
    async scheduled() {
      const answer = await fetch(`${url}/__scheduled?cron=${encodeURIComponent(cron)}`)
      if (!answer.ok) throw new Failed(`the Cron Trigger answered ${answer.status}`)
    },
    async stop() {
      child.removeAllListeners("exit")
      const exited = new Promise((resolve) => child.on("exit", resolve))
      // wrangler runs the Worker in workerd, a process of its own, which outlives a wrangler
      // that Windows ends at once, so the whole tree goes.
      if (process.platform === "win32" && child.pid) spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"])
      else child.kill()
      await exited
      // workerd lets go of the database's file a moment after it exits.
      try {
        fs.rmSync(persist, { recursive: true, force: true, maxRetries: 50, retryDelay: 100 })
      } catch {
        // It stays behind in target/backend/.
      }
    },
  }
}

function wrangler(args: string[]): void {
  const result = spawnSync(process.execPath, [WRANGLER, ...args], { cwd: ROOT, env: QUIET, encoding: "utf8" })
  if (result.status !== 0) throw new Failed(`wrangler ${args.slice(0, 3).join(" ")} exited with ${result.status}:\n${result.stdout}${result.stderr}`)
}

/** A TCP port nothing listens on, which the OS picks. */
export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.listen(0, "127.0.0.1", () => {
      const address = server.address()
      server.close(() => (typeof address === "object" && address ? resolve(address.port) : reject(new Failed("no port"))))
    })
  })
}
