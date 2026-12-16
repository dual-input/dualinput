// Submitting, against the Worker on a local D1 and stand-ins for Discord and GitHub
// (record/areas/profiles/09-getting-and-submitting.md, "Submitting" and its cases).

import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { after, before, test } from "node:test"

import { AIRCRAFT_CLOSED_TAG, AIRCRAFT_FORUM, type Bot, MODULES_FORUM, startBot } from "./harness.ts"
import { textOf } from "./fakes.ts"

let bot: Bot

before(async () => {
  bot = await startBot()
  bot.github.commit({ "modules/fuel.yaml": "name: Fuel\n", "aircraft/live-plane.yaml": profile("Live Plane", ["fuel"]) }, "the profiles before the bot")
})

after(async () => {
  await bot?.stop()
})

function profile(name: string, imports: string[] = [], maker = "Maker") {
  return `maker: ${maker}\nname: ${name}\nstatus: partial\naircraft:\n  variants:\n    base: ${name.toLowerCase().replace(/ /g, "_")}\nimport:\n${imports.map((m) => `  - ${m}\n`).join("")}`
}

const hash = (text: string) => createHash("sha256").update(text).digest("hex")

/** The bot's thread for a post named `name`, and its messages in order. */
function post(name: string) {
  const found = [...bot.discord.threads.entries()].find(([, t]) => t.name === name)
  assert.ok(found, `no post is named ${name}`)
  const [id, thread] = found
  return { id, thread, messages: [...thread.messages.values()] }
}

test("a new profile's submission opens a post with its summary and card, on a branch of one commit with a pull request", async () => {
  const mia = await bot.link("1001", "Mia")
  const sent = await bot.send("POST", "/v1/submissions", { file: "aircraft/new-plane.yaml", content: profile("New Plane"), base: null, description: "A first profile for the New Plane." }, mia.token)
  assert.equal(sent.status, 200, JSON.stringify(sent.body))
  const id = String(sent.body.submission)

  const branch = `submission/${id}`
  const tip = bot.github.refs.get(`heads/${branch}`) ?? ""
  const commit = bot.github.commits.get(tip)
  assert.equal(commit?.parent, bot.github.refs.get("heads/main"))
  assert.equal(commit?.author?.name, "Mia")
  assert.equal(commit?.message, "A first profile for the New Plane.")
  assert.equal(bot.github.file(branch, "aircraft/new-plane.yaml"), profile("New Plane"))
  const pull = [...bot.github.pulls.values()].find((p) => p.head === branch)
  assert.equal(pull?.title, "New Plane · Maker: A first profile for the New Plane.")

  const { id: thread, thread: found, messages } = post("New Plane · Maker")
  assert.equal(found.forum, AIRCRAFT_FORUM)
  assert.ok(found.reactions.has("🔔"))
  assert.match(textOf(messages[0]), /Not live yet/)
  assert.match(textOf(messages[1]), /New profile by <@1001>/)
  assert.match(textOf(messages[1]), /Running automated checks/)
  // The card's first posting is silent: Discord's flag for it is 1 << 12.
  assert.ok(((messages[1] as { flags: number }).flags & (1 << 12)) !== 0)
  assert.equal(sent.body.card, `https://discord.com/channels/3/${thread}/${[...found.messages.keys()][1]}`)
  assert.equal(pull?.body, `Submitted by **Mia** on Dual Input's Discord, where it's talked over and approved: ${String(sent.body.card)}.\n\n> A first profile for the New Plane.`)
})

test("someone else's Submit of a waiting file is refused with its card, and its submitter's own sends a new version", async () => {
  const sam = await bot.link("1002", "Sam")
  const kai = await bot.link("1003", "Kai")
  const first = await bot.send("POST", "/v1/submissions", { file: "aircraft/shared.yaml", content: profile("Shared"), base: null, description: "First version." }, sam.token)
  assert.equal(first.status, 200)
  const refused = await bot.send("POST", "/v1/submissions", { file: "aircraft/shared.yaml", content: profile("Shared"), base: null, description: "Mine." }, kai.token)
  assert.equal(refused.status, 409)
  assert.equal(refused.body.error, "waiting")
  assert.equal(refused.body.card, first.body.card)

  const branch = `submission/${first.body.submission}`
  const before = bot.github.refs.get(`heads/${branch}`)
  const again = await bot.send("POST", "/v1/submissions", { file: "aircraft/shared.yaml", content: profile("Shared", ["fuel"]), base: null, description: "Now with fuel.\n\nThanks @Kai." }, sam.token)
  assert.equal(again.status, 200, JSON.stringify(again.body))
  assert.equal(again.body.submission, first.body.submission)
  const after = bot.github.refs.get(`heads/${branch}`) ?? ""
  assert.notEqual(after, before)
  assert.equal(bot.github.commits.get(after)?.parent, bot.github.refs.get("heads/main"))
  const { messages } = post("Shared · Maker")
  assert.match(textOf(messages[1]), /Now with fuel\./)
  assert.match(textOf(messages.at(-1)), /<@1002> added changes\*\*\n-# Now with fuel\./)
  // The pull request's description quotes the newest words, with an "@" GitHub won't read as a mention.
  const pull = [...bot.github.pulls.values()].find((p) => p.head === branch)
  assert.match(pull?.body ?? "", /^Submitted by \*\*Sam\*\* on Dual Input's Discord/)
  assert.ok(pull?.body.endsWith("\n\n> Now with fuel.\n>\n> Thanks @​Kai."), pull?.body)
})

test("the words sent with a submission reach its commit with no control character but a line break", async () => {
  const eve = await bot.link("1091", "Eve")
  const sent = await bot.send("POST", "/v1/submissions", { file: "aircraft/words.yaml", content: profile("Words"), base: null, description: "Fixed flaps.\r\n\nCredit: x\u0001c0ffee\u001fsomeone\u0000" }, eve.token)
  assert.equal(sent.status, 200, JSON.stringify(sent.body))
  const commit = bot.github.commits.get(bot.github.refs.get(`heads/submission/${sent.body.submission}`) ?? "")
  assert.equal(commit?.message, "Fixed flaps.\n\nCredit: xc0ffeesomeone")
})

test("someone no longer in the server can't submit with the token they hold", async () => {
  const gil = await bot.link("1090", "Gil")
  bot.discord.left.add("1090")
  const sent = await bot.send("POST", "/v1/submissions", { file: "aircraft/after-ban.yaml", content: profile("After Ban"), base: null, description: "Sent after a ban." }, gil.token)
  assert.equal(sent.status, 403)
  assert.deepEqual([sent.body.error, sent.body.message], ["left", "Rejoin Dual Input's Discord to submit."])
})

test("a starting version that isn't the newest is refused, with the newest's hash", async () => {
  const lee = await bot.link("1004", "Lee")
  // The live profile's post, as the bot made it before.
  const thread = bot.discord.add(AIRCRAFT_FORUM, "Live Plane · Maker")
  bot.worker.execute(`INSERT INTO posts (file, thread) VALUES ('aircraft/live-plane.yaml', '${thread}')`)
  const newest = hash(profile("Live Plane", ["fuel"]))
  const stale = await bot.send("POST", "/v1/submissions", { file: "aircraft/live-plane.yaml", content: profile("Live Plane"), base: hash("an older version"), description: "Drop fuel." }, lee.token)
  assert.equal(stale.status, 409)
  assert.deepEqual([stale.body.error, stale.body.newest], ["outdated", newest])
  const fresh = await bot.send("POST", "/v1/submissions", { file: "aircraft/live-plane.yaml", content: profile("Live Plane"), base: newest, description: "Drop fuel." }, lee.token)
  assert.equal(fresh.status, 200, JSON.stringify(fresh.body))
  const card = textOf([...(bot.discord.threads.get(thread)?.messages.values() ?? [])].at(-1))
  assert.match(card, /New submission by <@1004>/)
})

test("withdrawing a first submission ends its post with the Closed tag, and submitting it again opens the same post", async () => {
  const ava = await bot.link("1005", "Ava")
  const sent = await bot.send("POST", "/v1/submissions", { file: "aircraft/brief.yaml", content: profile("Brief"), base: null, description: "Short-lived." }, ava.token)
  const withdrawn = await bot.send("POST", `/v1/submissions/${sent.body.submission}/withdraw`, {}, ava.token)
  assert.equal(withdrawn.status, 200, JSON.stringify(withdrawn.body))
  const ended = post("Brief · Maker")
  assert.deepEqual(ended.thread.tags, [AIRCRAFT_CLOSED_TAG])
  assert.equal(ended.thread.archived, true)
  assert.ok(!ended.thread.reactions.has("🔔"))
  assert.match(textOf(ended.messages[0]), /Never went live\. Its first submission was withdrawn\./)
  assert.match(textOf(ended.messages[1]), /Withdrawn by <@1005>/)
  assert.equal(bot.github.refs.has(`heads/submission/${sent.body.submission}`), false)
  assert.equal([...bot.github.pulls.values()].find((p) => p.head === `submission/${sent.body.submission}`)?.state, "closed")

  const again = await bot.send("POST", "/v1/submissions", { file: "aircraft/brief.yaml", content: profile("Brief"), base: null, description: "Back again." }, ava.token)
  assert.equal(again.status, 200, JSON.stringify(again.body))
  const reopened = post("Brief · Maker")
  assert.equal(reopened.id, ended.id)
  assert.deepEqual(reopened.thread.tags, [])
  assert.equal(reopened.thread.archived, false)
  assert.match(textOf(reopened.messages[0]), /Not live yet/)
  assert.match(textOf(reopened.messages.at(-1)), /Back again\./)
})

test("a profile that imports a waiting module waits for it, and its card links the module's post", async () => {
  const ivy = await bot.link("1006", "Ivy")
  const module = await bot.send("POST", "/v1/submissions", { file: "modules/new_radio.yaml", content: "name: New Radio\n", base: null, description: "A radio." }, ivy.token)
  assert.equal(module.status, 200)
  const { id: radio, thread: radioPost } = post("New Radio")
  assert.equal(radioPost.forum, MODULES_FORUM)
  const plane = await bot.send("POST", "/v1/submissions", { file: "aircraft/radio-plane.yaml", content: profile("Radio Plane", ["new_radio"]), base: null, description: "Uses the radio." }, ivy.token)
  assert.equal(plane.status, 200)
  const card = textOf(post("Radio Plane · Maker").messages[1])
  assert.match(card, /Waiting for modules/)
  assert.match(card, new RegExp(`Checks run once <#${radio}> is live`))
  const listed = ((await bot.send("GET", "/v1/waiting")).body.waiting as Listed[]).find((w) => w.submission === plane.body.submission)
  assert.equal(listed?.stage, "modules")
})

/** A submission as the Waiting request lists it. */
type Listed = { submission: string; paths: string[]; submitter: string; stage: string; pullRequest: string | null; mine: boolean }

test("Waiting lists each open submission with its paths, stage, and pull request, marks the asker's own, and Version gives its newest file until it ends", async () => {
  const zoe = await bot.link("1007", "Zoe")
  const sent = await bot.send("POST", "/v1/submissions", { file: "aircraft/listed.yaml", content: profile("Listed"), base: null, description: "Listed." }, zoe.token)
  const listed = async (token?: string) => ((await bot.send("GET", "/v1/waiting", undefined, token)).body.waiting as Listed[]).find((w) => w.submission === sent.body.submission)
  const own = await listed(zoe.token)
  assert.deepEqual([own?.paths, own?.submitter, own?.stage, own?.mine], [["listed"], "Zoe", "checking", true])
  const pull = [...bot.github.pulls.entries()].find(([, p]) => p.head === `submission/${sent.body.submission}`)?.[0]
  assert.equal(own?.pullRequest, `https://github.com/dual-input/profiles/pull/${pull}`)
  assert.equal((await listed())?.mine, false)
  bot.worker.execute(`UPDATE submissions SET checks = 'failed' WHERE id = '${sent.body.submission}'`)
  assert.equal((await listed())?.stage, "checks-failed")
  bot.worker.execute(`UPDATE submissions SET state = 'stale' WHERE id = '${sent.body.submission}'`)
  assert.equal((await listed())?.stage, "outdated")
  const got = await bot.send("GET", `/v1/submissions/${sent.body.submission}`)
  assert.deepEqual([got.status, got.body.content, got.body.file], [200, profile("Listed"), "aircraft/listed.yaml"])

  const page = await fetch(`${bot.url}/open/${sent.body.submission}`).then((a) => a.text())
  assert.match(page, /"at":"opening","submission":\{"name":"Listed","maker":"Maker","submitter":"Zoe"/)
  assert.match(page, new RegExp(`vscode://dual-input\\.dualinput-profiles/open\\?submission=${sent.body.submission}`))

  await bot.send("POST", `/v1/submissions/${sent.body.submission}/withdraw`, {}, zoe.token)
  assert.equal(((await bot.send("GET", "/v1/waiting")).body.waiting as { submission: string }[]).some((w) => w.submission === sent.body.submission), false)
  assert.equal((await bot.send("GET", `/v1/submissions/${sent.body.submission}`)).status, 410)
  assert.match(await fetch(`${bot.url}/open/${sent.body.submission}`).then((a) => a.text()), /"step":\{"at":"withdrawn"\}/)
})

test("Version gives a file that starts with a byte-order mark with its mark, so it hashes as the file on its branch", async () => {
  const una = await bot.link("1012", "Una")
  const content = `﻿${profile("Marked")}`
  const sent = await bot.send("POST", "/v1/submissions", { file: "aircraft/marked.yaml", content, base: null, description: "Marked." }, una.token)
  assert.equal(sent.status, 200, JSON.stringify(sent.body))
  assert.equal((await bot.send("GET", `/v1/submissions/${sent.body.submission}`)).body.content, content)
})

test("Changes names whose submissions to a file went live from the version an author started from, oldest first", async () => {
  await bot.link("1010", "Nia")
  await bot.link("1011", "Rex")
  const file = "aircraft/changed.yaml"
  // Three live submissions to one file, as the bot's records hold them: Nia's first, from nothing, then Rex's from the
  // version hers made, then Nia's again from the one his made.
  const live = (id: string, discord: string, base: string | null, merged: number) =>
    `INSERT INTO submissions (id, file, name, submitter, state, checks, description, base, adds, branch, version, created) SELECT '${id}', '${file}', 'Changed', id, 'live', 'passed', 'A change.', ${base ? `'${base}'` : "NULL"}, ${base ? 0 : 1}, 'submission/${id}', 1, ${merged} FROM accounts WHERE discord = '${discord}';` +
    `INSERT INTO contributions (submission, file, account, merged) SELECT '${id}', '${file}', id, ${merged} FROM accounts WHERE discord = '${discord}';`
  bot.worker.execute(live("changed1", "1010", null, 1000) + live("changed2", "1011", hash("one"), 2000) + live("changed3", "1010", hash("two"), 3000))
  const by = async (since?: string) => (await bot.send("GET", `/v1/changes?file=${file}${since ? `&since=${since}` : ""}`)).body.by
  assert.deepEqual(await by(), ["Nia", "Rex"])
  assert.deepEqual(await by(hash("one")), ["Rex", "Nia"])
  assert.deepEqual(await by(hash("two")), ["Nia"])
  // A version no submission started from, as one an outside change made, names nobody.
  assert.deepEqual(await by(hash("an outside change")), [])
  assert.equal((await bot.send("GET", "/v1/changes?file=README.md")).status, 400)
})

test("an unlinked, blocked, or other author is refused, and so is a file outside the profiles", async () => {
  const body = { file: "aircraft/x.yaml", content: profile("X"), base: null, description: "X." }
  assert.equal((await bot.send("POST", "/v1/submissions", body)).status, 401)
  const max = await bot.link("1008", "Max")
  assert.equal((await bot.send("POST", "/v1/submissions", { ...body, file: "README.md" }, max.token)).status, 400)
  assert.equal((await bot.send("POST", "/v1/submissions", { ...body, content: "name: [" }, max.token)).status, 422)
  const sent = await bot.send("POST", "/v1/submissions", body, max.token)
  const other = await bot.link("1009", "Other")
  assert.equal((await bot.send("POST", `/v1/submissions/${sent.body.submission}/withdraw`, {}, other.token)).status, 403)
  bot.worker.execute("UPDATE accounts SET blocked = 1 WHERE discord = '1008'")
  assert.equal((await bot.send("POST", "/v1/submissions", { ...body, file: "aircraft/y.yaml" }, max.token)).status, 403)
})
