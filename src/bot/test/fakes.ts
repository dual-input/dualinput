// Small stand-ins for the two services the bot works on, kept on stand-in servers, so the bot's
// tests check what it leaves behind rather than each call it made: the profiles' repository on
// GitHub, as commits of whole files, refs, and pull requests, and Discord's posts, as each one's
// messages and the reactions the bot added.

import type { StandIn } from "./stand-ins.ts"

/** A commit: every file of the repository as it stands at it, the commit before it, and what the bot gave it. */
type Commit = { files: Map<string, string>; parent?: string; message?: string; author?: { name: string; email: string } }

export type FakeGitHub = ReturnType<typeof fakeGitHub>

export function fakeGitHub(standIn: StandIn, repository: string) {
  const commits = new Map<string, Commit>()
  const trees = new Map<string, Map<string, string>>()
  const refs = new Map<string, string>()
  const pulls = new Map<number, { title: string; head: string; base: string; body: string; state: string }>()
  let made = 0
  const sha = () => (++made).toString(16).padStart(40, "0")
  const repo = `/repos/${repository}`
  const head = (ref: string) => refs.get(`heads/${ref}`) ?? ref

  standIn.on("POST /app/installations/:id/access_tokens", () => ({ status: 201, body: { token: "installation-token", expires_at: new Date(Date.now() + 3_600_000).toISOString() } }))
  standIn.on(`GET ${repo}/git/ref/heads/main`, () => ({ body: { object: { sha: head("main") } } }))
  standIn.on(`GET ${repo}/contents/*path`, (call, { path }) => {
    const content = commits.get(head(call.query.get("ref") ?? "main"))?.files.get(path ?? "")
    return content === undefined ? { status: 404, body: { message: "Not Found" } } : { body: { content: Buffer.from(content).toString("base64"), encoding: "base64" } }
  })
  standIn.on(`GET ${repo}/git/trees/:ref`, (_call, { ref }) => ({ body: { tree: [...(commits.get(head(ref ?? ""))?.files.keys() ?? [])].map((path) => ({ path, type: "blob" })) } }))
  standIn.on(`GET ${repo}/git/commits/:sha`, (_call, { sha: id }) => {
    const commit = commits.get(id ?? "")
    if (!commit) return { status: 404, body: { message: "Not Found" } }
    trees.set(`tree-${id}`, commit.files)
    return { body: { tree: { sha: `tree-${id}` } } }
  })
  standIn.on(`POST ${repo}/git/trees`, (call) => {
    const { base_tree, tree } = call.body as { base_tree: string; tree: { path: string; content: string }[] }
    const files = new Map(trees.get(base_tree))
    for (const entry of tree) files.set(entry.path, entry.content)
    const id = `tree-${sha()}`
    trees.set(id, files)
    return { status: 201, body: { sha: id } }
  })
  standIn.on(`POST ${repo}/git/commits`, (call) => {
    const { tree, parents, message, author } = call.body as { tree: string; parents: string[]; message: string; author: Commit["author"] }
    const id = sha()
    commits.set(id, { files: new Map(trees.get(tree)), parent: parents[0], message, author })
    return { status: 201, body: { sha: id } }
  })
  standIn.on(`POST ${repo}/git/refs`, (call) => {
    const { ref, sha: id } = call.body as { ref: string; sha: string }
    if (refs.has(ref.replace("refs/", ""))) return { status: 422, body: { message: "Reference already exists" } }
    refs.set(ref.replace("refs/", ""), id)
    return { status: 201, body: {} }
  })
  /** Each commit `sha` holds: itself and every one before it. */
  const held = (sha: string | undefined) => {
    const all: string[] = []
    for (let at = sha; at; at = commits.get(at)?.parent) all.push(at)
    return all
  }
  /** What a test runs once, right before the bot next moves `main`, as someone else's push that lands under it. */
  let meanwhile: (() => void) | null = null
  standIn.on(`PATCH ${repo}/git/refs/heads/*branch`, (call, { branch }) => {
    const { sha: to, force } = call.body as { sha: string; force?: boolean }
    if (branch === "main") {
      meanwhile?.()
      meanwhile = null
    }
    if (!force && !held(to).includes(refs.get(`heads/${branch}`) ?? "")) return { status: 422, body: { message: "Update is not a fast forward" } }
    refs.set(`heads/${branch}`, to)
    return { body: {} }
  })
  standIn.on(`DELETE ${repo}/git/refs/heads/*branch`, (_call, { branch }) => (refs.delete(`heads/${branch}`) ? {} : { status: 422, body: { message: "Reference does not exist" } }))
  standIn.on(`POST ${repo}/pulls`, (call) => {
    const number = pulls.size + 1
    pulls.set(number, { ...(call.body as { title: string; head: string; base: string; body: string }), state: "open" })
    return { status: 201, body: { number } }
  })
  standIn.on(`PATCH ${repo}/pulls/:number`, (call, { number }) => {
    const pull = pulls.get(Number(number))
    if (!pull) return { status: 404, body: { message: "Not Found" } }
    Object.assign(pull, call.body)
    return { body: {} }
  })
  const files = new Map<number, string[]>()
  const comments = new Map<number, string[]>()
  standIn.on(`GET ${repo}/pulls/:number/files`, (_call, { number }) => ({ body: (files.get(Number(number)) ?? []).map((filename) => ({ filename })) }))
  standIn.on(`POST ${repo}/issues/:number/comments`, (call, { number }) => {
    comments.set(Number(number), [...(comments.get(Number(number)) ?? []), (call.body as { body: string }).body])
    return { status: 201, body: {} }
  })
  // Whether the second commit holds the first, by walking its parents, and the files between them, where a file gone
  // from one path with its content at a new one is a rename, as GitHub marks one whose content is mostly the same.
  standIn.on(`GET ${repo}/compare/:range`, (_call, { range }) => {
    const [base = "", tip = ""] = (range ?? "").split("...")
    if (!held(tip).some((one) => held(base).includes(one))) return { status: 404, body: { message: `No common ancestor between ${base} and ${tip}.` } }
    const before = commits.get(base)?.files ?? new Map<string, string>()
    const now = commits.get(tip)?.files ?? new Map<string, string>()
    const gone = [...before.keys()].filter((path) => !now.has(path))
    const files: { filename: string; status: string; previous_filename?: string }[] = []
    for (const [path, content] of now) {
      if (before.get(path) === content) continue
      const from = before.has(path) ? undefined : gone.find((old) => before.get(old) === content)
      if (from) gone.splice(gone.indexOf(from), 1)
      files.push(from ? { filename: path, status: "renamed", previous_filename: from } : { filename: path, status: before.has(path) ? "modified" : "added" })
    }
    for (const path of gone) files.push({ filename: path, status: "removed" })
    return { body: { status: base === tip ? "identical" : held(tip).includes(base) ? "ahead" : "diverged", files } }
  })
  // A rebase merge puts the branch's one change on main's newest commit, keeping its author.
  standIn.on(`PUT ${repo}/pulls/:number/merge`, (call, { number }) => {
    const pull = pulls.get(Number(number))
    const tip = commits.get(head(pull?.head ?? ""))
    if (!pull || pull.state !== "open" || !tip) return { status: 405, body: { message: "Pull Request is not mergeable" } }
    if ((call.body as { sha?: string }).sha !== head(pull.head)) return { status: 409, body: { message: "Head branch was modified" } }
    const before = commits.get(tip.parent ?? "")?.files ?? new Map<string, string>()
    const files = new Map(commits.get(head("main"))?.files)
    for (const [path, content] of tip.files) if (before.get(path) !== content) files.set(path, content)
    const id = sha()
    commits.set(id, { files, parent: head("main"), message: tip.message, author: tip.author })
    refs.set("heads/main", id)
    pull.state = "merged"
    return { body: { sha: id, merged: true } }
  })

  return {
    refs,
    commits,
    pulls,
    /** The files each pull request changes, as a test sets them for one opened from outside. */
    files,
    /** The comments the bot left on each pull request. */
    comments,
    /** A pull request opened outside the bot, as GitHub's webhook names it. */
    outside(number: number, changed: string[]) {
      pulls.set(number, { title: "outside", head: `someone:${number}`, base: "main", body: "", state: "open" })
      files.set(number, changed)
    },
    /** Makes `main` a commit holding `files` after whatever it held, a file given as null taken out. */
    commit(files: Record<string, string | null>, message = "a change from outside the submissions") {
      const parent = refs.get("heads/main")
      const all = new Map(parent ? commits.get(parent)?.files : undefined)
      for (const [path, content] of Object.entries(files)) {
        if (content === null) all.delete(path)
        else all.set(path, content)
      }
      const id = sha()
      commits.set(id, { files: all, parent, message })
      refs.set("heads/main", id)
      return id
    },
    /** Makes `main` a first commit with the files it held, as a push that rewrote its history does, and answers it. */
    rewrite() {
      const files = new Map(commits.get(refs.get("heads/main") ?? "")?.files)
      const id = sha()
      commits.set(id, { files, message: "the history, rewritten" })
      refs.set("heads/main", id)
      return id
    },
    /** Puts `index` on the `pages` branch as its index.json, as the profiles' publish does. */
    publish(index: unknown) {
      const id = sha()
      commits.set(id, { files: new Map([["index.json", JSON.stringify(index)]]) })
      refs.set("heads/pages", id)
    },
    /** Runs `work` once, right before the bot next moves `main`. */
    meanwhile(work: () => void) {
      meanwhile = work
    },
    /** The file at `path` on `ref`, a branch or a commit, or none. */
    file(ref: string, path: string) {
      return commits.get(head(ref))?.files.get(path)
    },
  }
}

/** A post as the fake Discord holds it: its forum, name, tags, whether it's closed, its messages by ID, and the bot's reactions on its first. */
export type Thread = { forum: string; name: string; tags: string[]; archived: boolean; messages: Map<string, unknown>; reactions: Set<string> }

export type FakeDiscord = ReturnType<typeof fakeDiscord>

export function fakeDiscord(standIn: StandIn) {
  const threads = new Map<string, Thread>()
  /** Who reacted to each post's summary with the bell, by the post, as a test sets them. */
  const bells = new Map<string, string[]>()
  /** The server's roles by ID, with their names, and the roles each member holds. */
  const roles = new Map<string, string>()
  const held = new Map<string, Set<string>>()
  standIn.on("GET /channels/:channel/messages/:message/reactions/:emoji", (call, { channel }) => {
    const people = (bells.get(channel ?? "") ?? []).map((id) => ({ id }))
    const bot = thread(channel)?.reactions.has("🔔") ? [{ id: "bot", bot: true }] : []
    return { body: call.query.get("after") ? [] : [...bot, ...people] }
  })
  /** What the bot made each role with, by the role's ID. */
  const rolesMade = new Map<string, unknown>()
  standIn.on("POST /guilds/:server/roles", (call) => {
    const id = `role-${next++}`
    roles.set(id, (call.body as { name: string }).name)
    rolesMade.set(id, call.body)
    return { body: { id } }
  })
  standIn.on("DELETE /guilds/:server/roles/:role", (_call, { role }) => (roles.delete(role ?? "") ? {} : { status: 404, body: { message: "Unknown Role", code: 10011 } }))
  /** Who left the server, whom Discord answers as no member, and whose role it neither gives nor takes. */
  const left = new Set<string>()
  standIn.on("GET /guilds/:server/members/:user", (_call, { user }) => (left.has(user ?? "") ? { status: 404, body: { message: "Unknown Member", code: 10007 } } : { body: { user: { id: user } } }))
  standIn.on("PUT /guilds/:server/members/:user/roles/:role", (_call, { user, role }) => {
    if (left.has(user ?? "")) return { status: 404, body: { message: "Unknown Member", code: 10007 } }
    held.set(user ?? "", new Set([...(held.get(user ?? "") ?? []), role ?? ""]))
    return {}
  })
  standIn.on("DELETE /guilds/:server/members/:user/roles/:role", (_call, { user, role }) => {
    held.get(user ?? "")?.delete(role ?? "")
    return {}
  })
  /** Each interaction's reply as the bot last changed it afterward, by the interaction's token, or `"deleted"`. */
  const replies = new Map<string, unknown>()
  let next = 9_000
  standIn.on("PATCH /webhooks/:app/:token/messages/@original", (call, { token }) => {
    replies.set(token ?? "", call.body)
    return { body: {} }
  })
  standIn.on("DELETE /webhooks/:app/:token/messages/@original", (_call, { token }) => {
    replies.set(token ?? "", "deleted")
    return {}
  })
  /** Each message the bot sent after an interaction's answer, by the interaction's token. */
  const followUps = new Map<string, unknown>()
  standIn.on("POST /webhooks/:app/:token", (call, { token }) => {
    followUps.set(token ?? "", call.body)
    return { body: { id: String(next++) } }
  })
  const thread = (id: string | undefined) => threads.get(id ?? "")
  const missing = { status: 404, body: { message: "Unknown Channel", code: 10003 } }

  standIn.on("POST /channels/:forum/threads", (call, { forum }) => {
    const { name, message, applied_tags } = call.body as { name: string; message: unknown; applied_tags?: string[] }
    const id = String(next++)
    threads.set(id, { forum: forum ?? "", name, tags: applied_tags ?? [], archived: false, messages: new Map([[id, message]]), reactions: new Set() })
    return { status: 201, body: { id } }
  })
  standIn.on("PATCH /channels/:channel", (call, { channel }) => {
    const found = thread(channel)
    if (!found) return missing
    const { name, applied_tags, archived } = call.body as { name?: string; applied_tags?: string[]; archived?: boolean }
    if (name !== undefined) found.name = name
    if (applied_tags !== undefined) found.tags = applied_tags
    if (archived !== undefined) found.archived = archived
    return { body: { id: channel } }
  })
  standIn.on("DELETE /channels/:channel", (_call, { channel }) => (threads.delete(channel ?? "") ? { body: { id: channel } } : missing))
  standIn.on("POST /channels/:channel/messages", (call, { channel }) => {
    const found = thread(channel)
    if (!found) return missing
    // Discord refuses a message in a closed post, which the bot opens first.
    if (found.archived) return { status: 400, body: { message: "Thread is archived", code: 50083 } }
    const id = String(next++)
    found.messages.set(id, call.body)
    return { body: { id } }
  })
  standIn.on("PATCH /channels/:channel/messages/:message", (call, { channel, message }) => {
    const found = thread(channel)
    if (!found?.messages.has(message ?? "")) return missing
    if (found.archived) return { status: 400, body: { message: "Thread is archived", code: 50083 } }
    found.messages.set(message ?? "", call.body)
    return { body: { id: message } }
  })
  standIn.on("PUT /channels/:channel/messages/:message/reactions/:emoji/@me", (_call, { channel, emoji }) => {
    thread(channel)?.reactions.add(emoji ?? "")
    return {}
  })
  standIn.on("DELETE /channels/:channel/messages/:message/reactions/:emoji/@me", (_call, { channel, emoji }) => {
    thread(channel)?.reactions.delete(emoji ?? "")
    return {}
  })

  return {
    threads,
    replies,
    followUps,
    bells,
    roles,
    rolesMade,
    held,
    left,
    /** A post the bot made before a test, such as a live profile's, with a summary as its first message. */
    add(forum: string, name: string): string {
      const id = String(next++)
      threads.set(id, { forum, name, tags: [], archived: false, messages: new Map([[id, { components: [] }]]), reactions: new Set() })
      return id
    },
  }
}

/** A message's text: every text in its components, one after another, as a test reads what it says. */
export function textOf(message: unknown): string {
  const texts: string[] = []
  const walk = (part: unknown) => {
    if (!part || typeof part !== "object") return
    const { content, components, accessory } = part as { content?: unknown; components?: unknown[]; accessory?: unknown }
    if (typeof content === "string") texts.push(content)
    for (const child of components ?? []) walk(child)
    walk(accessory)
  }
  walk(message)
  return texts.join("\n")
}
