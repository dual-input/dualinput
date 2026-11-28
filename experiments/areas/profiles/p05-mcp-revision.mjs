// p05: which MCP revision Claude Code speaks to a stdio server it starts.
//
// A stub MCP server that writes every line Claude Code sends it to the file its first argument
// names, answers nothing, and exits after 8s, so Claude Code's first request shows whether it
// opens with 2025-11-25's `initialize` or sends 2026-07-28's requests with `_meta`.
//
//   node experiments/areas/profiles/p05-mcp-revision.mjs <log file>
//
// Claude Code runs it through a config such as
//   { "mcpServers": { "p05": { "command": "node", "args": ["<this file>", "<log file>"] } } }
// with `claude -p "Reply OK" --mcp-config <config> --strict-mcp-config`.

import fs from "node:fs"
import readline from "node:readline"

const log = process.argv[2]
if (!log) {
  process.stderr.write("usage: node p05-mcp-revision.mjs <log file>\n")
  process.exit(2)
}

fs.writeFileSync(log, `started ${new Date().toISOString()}\n`)
const lines = readline.createInterface({ input: process.stdin })
lines.on("line", (line) => fs.appendFileSync(log, `${new Date().toISOString()} ${line}\n`))
setTimeout(() => {
  fs.appendFileSync(log, `ended ${new Date().toISOString()}\n`)
  process.exit(0)
}, 8000)
