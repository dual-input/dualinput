// A stand-in for a service the bot calls, Discord's REST API or GitHub's, which the bot's tests
// point the Worker at: an HTTP server on this PC that answers the routes a test gives it and
// records every call, so a test sets what the service says and checks what the bot asked of it.

import http from "node:http"
import type { AddressInfo } from "node:net"

/** A call the bot made, its body read as JSON when it is, or as a form when it's one, or as text. */
export type Call = { method: string; path: string; query: URLSearchParams; headers: http.IncomingHttpHeaders; body: unknown }

/** What a route answers: a status and a body, sent as JSON, or none for a 204. */
export type Reply = { status?: number; body?: unknown }

/**
 * A route's answer to a call, from its `:name` parts, as `/guilds/:server/members/:user` names two,
 * and a last `*name` part, which takes the rest of the path, slashes and all, as a file's path.
 */
export type Route = (call: Call, params: Record<string, string>) => Reply | Promise<Reply>

export type StandIn = {
  url: string
  calls: Call[]
  /** Answers `pattern`, as `GET /users/@me`, with `route`, in place of any route it had. */
  on(pattern: string, route: Route): void
  stop(): Promise<void>
}

export async function startStandIn(): Promise<StandIn> {
  const routes = new Map<string, Route>()
  const calls: Call[] = []
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://stand-in")
    const chunks: Buffer[] = []
    for await (const chunk of request) chunks.push(chunk as Buffer)
    const text = Buffer.concat(chunks).toString()
    const type = request.headers["content-type"] ?? ""
    const body = !text ? undefined : type.includes("json") ? JSON.parse(text) : type.includes("form") ? Object.fromEntries(new URLSearchParams(text)) : text
    const call: Call = { method: request.method ?? "GET", path: url.pathname, query: url.searchParams, headers: request.headers, body }
    calls.push(call)
    const found = match(routes, call)
    const reply = found ? await found.route(call, found.params) : { status: 404, body: { message: `the stand-in has no route for ${call.method} ${call.path}` } }
    if (reply.body === undefined) {
      response.writeHead(reply.status ?? 204).end()
      return
    }
    response.writeHead(reply.status ?? 200, { "Content-Type": "application/json" }).end(JSON.stringify(reply.body))
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}`,
    calls,
    on: (pattern, route) => routes.set(pattern, route),
    stop: () => new Promise((resolve) => server.close(() => resolve())),
  }
}

function match(routes: Map<string, Route>, call: Call): { route: Route; params: Record<string, string> } | null {
  for (const [pattern, route] of routes) {
    const [method, path] = pattern.split(" ")
    if (method !== call.method || !path) continue
    const want = path.split("/")
    const got = call.path.split("/")
    const rest = want.at(-1)?.startsWith("*")
    if (rest ? got.length < want.length : want.length !== got.length) continue
    const params: Record<string, string> = {}
    const matched = want.every((part, i) => {
      if (part.startsWith("*")) return (params[part.slice(1)] = got.slice(i).map(decodeURIComponent).join("/")), true
      if (part.startsWith(":")) return (params[part.slice(1)] = decodeURIComponent(got[i] ?? "")), true
      return part === got[i]
    })
    if (matched) return { route, params }
  }
  return null
}
