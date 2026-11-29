// p22: whether Claude Code reads a stdio MCP server's tools again when the server says they changed.
//
// A stub MCP server. With `flag` or `noflag` it speaks the 2025-11-25 revision, refusing
// 2026-07-28's `server/discover`, and answers `initialize` with `tools.listChanged` set or left
// out. With `discover` it speaks 2026-07-28: it answers `server/discover` with
// `tools.listChanged` set, and acknowledges a `subscriptions/listen`. With `drop` it does as
// `discover` does, but answers the first `subscriptions/listen` with an error 500ms after its
// acknowledgment, as the launcher answers each waiting request once a server stops, and changes
// its tools 3s after the first `tools/list`, so the log shows whether the client listens again.
// With `reack` it does as `discover` does, but acknowledges the subscription a second time just
// before the change, as a new server does with the `subscriptions/listen` the launcher gives it.
// It lists one tool, `first`.
// 1s after the first `tools/list` it adds a tool, `second`, and sends
// `notifications/tools/list_changed`, on the subscription if a client opened one, and `first`
// waits 3s before it answers, so a session that calls it lasts past the change. It writes every
// line both ways, with its time, to the file its first argument names, so the log shows whether
// a second `tools/list` follows the notification.
//
//   node experiments/areas/profiles/p22-tool-list-changed.mjs <log file> <flag|noflag|discover|drop|reack>
//
// Claude Code runs it through a config such as
//   { "mcpServers": { "p22": { "command": "node", "args": ["<this file>", "<log file>", "flag"] } } }
// with `claude -p "<prompt>" --mcp-config <config> --strict-mcp-config --allowedTools mcp__p22`.

import fs from "node:fs"
import readline from "node:readline"

const [log, mode] = process.argv.slice(2)
if (!log || !["flag", "noflag", "discover", "drop", "reack"].includes(mode)) {
  process.stderr.write("usage: node p22-tool-list-changed.mjs <log file> <flag|noflag|discover|drop|reack>\n")
  process.exit(2)
}

const at = () => new Date().toISOString()
const note = (line) => fs.appendFileSync(log, `${at()} ${line}\n`)
const send = (message) => {
  const line = JSON.stringify(message)
  note(`out ${line}`)
  process.stdout.write(`${line}\n`)
}
const tool = (name) => ({
  name,
  description: `p22's ${name} tool, which takes nothing and answers "${name} ran".`,
  inputSchema: { type: "object", properties: {} },
})

fs.writeFileSync(log, `started ${at()} ${mode}\n`)
let tools = [tool("first")]
let changing = false
// The ID of a client's `subscriptions/listen`, which 2026-07-28 makes the subscription's ID.
let listening
let dropped = false
const SUBSCRIPTION = "io.modelcontextprotocol/subscriptionId"

readline.createInterface({ input: process.stdin }).on("line", (line) => {
  note(`in  ${line}`)
  let message
  try {
    message = JSON.parse(line)
  } catch {
    return
  }
  const { id, method, params } = message
  // A notification has no ID, and an answer no method, and neither gets an answer.
  if (id === undefined || !method) return
  const latest = mode === "discover" || mode === "drop" || mode === "reack"
  const cache = latest ? { resultType: "complete", ttlMs: 0, cacheScope: "private" } : {}
  if (method === "server/discover" && latest) {
    send({
      jsonrpc: "2.0",
      id,
      result: { ...cache, supportedVersions: ["2026-07-28"], capabilities: { tools: { listChanged: true } } },
    })
  } else if (method === "subscriptions/listen" && latest) {
    const notifications = { toolsListChanged: params.notifications?.toolsListChanged === true || undefined }
    send({ jsonrpc: "2.0", method: "notifications/subscriptions/acknowledged", params: { _meta: { [SUBSCRIPTION]: id }, notifications } })
    if (mode === "drop" && !dropped) {
      dropped = true
      const error = { code: -32603, message: "Dual Input's MCP server stopped" }
      setTimeout(() => send({ jsonrpc: "2.0", id, error }), 500)
    } else {
      listening = id
    }
  } else if (method === "initialize") {
    const capabilities = { tools: mode === "flag" ? { listChanged: true } : {} }
    send({
      jsonrpc: "2.0",
      id,
      result: { protocolVersion: params.protocolVersion, capabilities, serverInfo: { name: "p22", version: "0.0.0" } },
    })
  } else if (method === "tools/list") {
    send({ jsonrpc: "2.0", id, result: { ...cache, tools } })
    if (!changing) {
      changing = true
      setTimeout(() => {
        tools = [tool("first"), tool("second")]
        if (mode === "reack" && listening !== undefined) {
          const notifications = { toolsListChanged: true }
          send({ jsonrpc: "2.0", method: "notifications/subscriptions/acknowledged", params: { _meta: { [SUBSCRIPTION]: listening }, notifications } })
        }
        const notification = { jsonrpc: "2.0", method: "notifications/tools/list_changed" }
        if (listening !== undefined) notification.params = { _meta: { [SUBSCRIPTION]: listening } }
        send(notification)
      }, mode === "drop" ? 3000 : 1000)
    }
  } else if (method === "tools/call") {
    const name = params.name
    const answer = () =>
      send({ jsonrpc: "2.0", id, result: { ...cache, content: [{ type: "text", text: `${name} ran` }] } })
    setTimeout(answer, name === "first" ? 3000 : 0)
  } else if (method === "ping") {
    send({ jsonrpc: "2.0", id, result: {} })
  } else {
    send({ jsonrpc: "2.0", id, error: { code: -32601, message: `p22 has no method ${method}` } })
  }
})

setTimeout(() => {
  note("ended")
  process.exit(0)
}, 90000)
