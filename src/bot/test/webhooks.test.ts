// GitHub's webhooks, against the Worker on a local D1 and stand-ins for Discord and GitHub
// (record/areas/profiles/09-getting-and-submitting.md, "Going live" and its cases).

import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { after, before, test } from "node:test"

import { textOf } from "./fakes.ts"
import { AIRCRAFT_CLOSED_TAG, AIRCRAFT_FORUM, type Bot, DEVELOPER, eventually, REVIEWER, startBot } from "./harness.ts"

let bot: Bot

before(async () => {
  bot = await startBot()
  bot.github.commit({ "aircraft/gone.yaml": profile("Gone") }, "the profiles before the bot")
})

after(async () => {
  await bot?.stop()
})

const CHECK = "Build and check every profile"
const PUBLISH = "Publish to profiles.dualinput.app"
const reviewer = { id: "3900", roles: [REVIEWER] }

function profile(name: string) {
  return `maker: Maker\nname: ${name}\nstatus: complete\naircraft:\n  variants:\n    base: ${name.toLowerCase().replace(/ /g, "_")}\n`
}

const cards = new Map<string, string>()

/** Submits a new profile, and returns its submission's ID and branch. */
async function submitted(token: string, name: string) {
  const file = `aircraft/${name.toLowerCase().replace(/ /g, "-")}.yaml`
  const sent = await bot.send("POST", "/v1/submissions", { file, content: profile(name), base: null, description: `${name}, new.` }, token)
  assert.equal(sent.status, 200, JSON.stringify(sent.body))
  const id = String(sent.body.submission)
  cards.set(id, String(sent.body.card).split("/").at(-1) ?? "")
  return { id, branch: `submission/${id}`, file }
}

function card(id: string) {
  for (const thread of bot.discord.threads.values()) if (thread.messages.has(cards.get(id) ?? "")) return textOf(thread.messages.get(cards.get(id) ?? ""))
  return ""
}

function postOf(name: string) {
  const found = [...bot.discord.threads.entries()].find(([, t]) => t.name === `${name} · Maker`)
  assert.ok(found, `no post is named ${name}`)
  return { id: found[0], thread: found[1], messages: [...found[1].messages.values()] }
}

const job = (name: string, conclusion: string, head_sha: string, head_branch: string) => bot.hook("workflow_job", { action: "completed", workflow_job: { name, conclusion, head_sha, head_branch } })

/** Approves and publishes a submission whose checks passed, and waits for its merge on main. */
async function merged(id: string, file: string) {
  bot.worker.execute(`UPDATE submissions SET checks = 'passed' WHERE id = '${id}'`)
  await bot.press(`approve:${id}`, reviewer)
  await bot.press(`publish:${id}:1`, reviewer)
  await eventually(() => bot.github.file("main", file) !== undefined, "the merge")
}

test("CI's check of a submission's newest commit marks its card, and a check of an older one changes nothing", async () => {
  const sam = await bot.link("3001", "Sam")
  const { id, branch } = await submitted(sam.token, "Checked")
  await job(CHECK, "failure", "0".repeat(40), branch)
  await job(CHECK, "success", bot.github.refs.get(`heads/${branch}`) ?? "", branch)
  await eventually(() => /Waiting for approval/.test(card(id)), "the card's passed checks")
  await job(CHECK, "failure", bot.github.refs.get(`heads/${branch}`) ?? "", branch)
  await eventually(() => /Automated checks failed/.test(card(id)), "the card's failed checks")
})

test("a merge goes live once a publish of a commit that holds it succeeds, after a failed one marks it so", async () => {
  const mia = await bot.link("3002", "Mia")
  const { id, file } = await submitted(mia.token, "Published")
  const { id: thread } = postOf("Published")
  // More followers than one ping step gives the role to, so the ping sends itself again before it
  // pings, and one who left the server since they reacted, whom Discord gives no role.
  const followers = Array.from({ length: 45 }, (_, i) => String(3101 + i))
  bot.discord.bells.set(thread, [...followers, "3199"])
  bot.discord.left.add("3199")
  await merged(id, file)

  await job(PUBLISH, "failure", bot.github.refs.get("heads/main") ?? "", "main")
  await eventually(() => /Publishing failed/.test(card(id)), "the card's failed publish")

  // A later merge's publish publishes this one too.
  const later = bot.github.commit({ "aircraft/later.yaml": profile("Later") })
  await job(PUBLISH, "success", later, "main")
  await eventually(() => /\*\*Live\*\*/.test(card(id)), "the card's Live")
  await eventually(() => /Submission is live\./.test(textOf(postOf("Published").messages.at(-1))), "the ping")
  const post = postOf("Published")
  assert.match(textOf(post.messages[0]), /Contributors: <@3002>/)
  const role = [...bot.discord.roles.entries()].find(([, name]) => name === "Published · Maker")?.[0] ?? ""
  // Anyone who reacts gets the role, so it carries no permissions, and only the bot pings it.
  assert.deepEqual(bot.discord.rolesMade.get(role), { name: "Published · Maker", permissions: "0", mentionable: false })
  assert.match(textOf(post.messages.at(-1)), new RegExp(`Submission is live\\..*\\n-# <@&${role}>`))
  assert.equal(post.messages.filter((message) => /Submission is live\./.test(textOf(message))).length, 1)
  assert.deepEqual(
    followers.filter((person) => !bot.discord.held.get(person)?.has(role)),
    [],
  )
  assert.ok(bot.discord.held.get("3002")?.has(DEVELOPER))

  // Its submitter is a contributor now, so a change by someone else names them among who can approve.
  const kai = await bot.link("3003", "Kai")
  const change = await bot.send("POST", "/v1/submissions", { file, content: `${profile("Published")}# a fix\n`, base: hashOf(profile("Published")), description: "A fix." }, kai.token)
  assert.equal(change.status, 200, JSON.stringify(change.body))
  assert.match(textOf([...post.thread.messages.values()].at(-1)), /<@&50> or <@3002> can approve it|Once they pass, <@&50> or <@3002> can approve it/)
})

test("a change on main moves each waiting submission onto it, and one whose file it touched goes outdated", async () => {
  const ivy = await bot.link("3004", "Ivy")
  const moved = await submitted(ivy.token, "Moved")
  const touched = await submitted(ivy.token, "Touched")
  const before = bot.github.refs.get("heads/main") ?? ""
  const after = bot.github.commit({ [touched.file]: profile("Touched by the core team") })
  assert.equal(await bot.hook("push", { ref: "refs/heads/main", before, after, commits: [{ added: [touched.file], removed: [], modified: [] }] }), 202)
  await eventually(() => bot.github.commits.get(bot.github.refs.get(`heads/${moved.branch}`) ?? "")?.parent === after, "the rebase")
  assert.equal(bot.github.file(moved.branch, moved.file), profile("Moved"))
  await eventually(() => /Outdated/.test(card(touched.id)), "the card's Outdated")
  await eventually(() => /Running automated checks/.test(card(moved.id)), "the moved card's checks")
})

test("a pull request merged on GitHub counts as approved", async () => {
  const lee = await bot.link("3005", "Lee")
  const { id, branch } = await submitted(lee.token, "Merged There")
  const number = [...bot.github.pulls.entries()].find(([, p]) => p.head === branch)?.[0]
  await bot.hook("pull_request", { action: "closed", number, pull_request: { merged: true, merge_commit_sha: "f".repeat(40), head: { ref: branch }, user: { type: "Bot" }, author_association: "NONE" } })
  await eventually(() => /Approved by a reviewer/.test(card(id)), "the card's Approved")
})

test("a pull request closed on GitHub ends its submission as a reviewer's Close does, and the bot's own close of an ended one changes nothing", async () => {
  const kim = await bot.link("3007", "Kim")
  const { id, branch } = await submitted(kim.token, "Closed There")
  const number = [...bot.github.pulls.entries()].find(([, p]) => p.head === branch)?.[0]
  const closed = { action: "closed", number, pull_request: { merged: false, merge_commit_sha: null, head: { ref: branch }, user: { type: "Bot" }, author_association: "NONE" }, sender: { login: "octo" } }
  await bot.hook("pull_request", closed)
  await eventually(() => /Closed by a reviewer\*\*\n-# Closed on GitHub by octo\./.test(card(id)), "the card's Closed")
  assert.equal(bot.github.refs.has(`heads/${branch}`), false)
  const ended = postOf("Closed There")
  await eventually(() => ended.thread.tags.includes(AIRCRAFT_CLOSED_TAG), "the post's Closed tag")
  // GitHub sends the same event for the bot's own closes, which come after the submission ended.
  await bot.hook("pull_request", { ...closed, sender: { login: "dual-input[bot]" } })
  assert.match(card(id), /Closed on GitHub by octo\./)
})

test("a pull request from a fork whose branch has a submission's name ends nothing as it closes", async () => {
  const wren = await bot.link("3011", "Wren")
  const { id, branch } = await submitted(wren.token, "Not Theirs")
  bot.github.outside(903, ["aircraft/not-theirs.yaml"])
  const fork = { number: 903, pull_request: { merged: false, merge_commit_sha: null, head: { ref: branch }, user: { type: "User" }, author_association: "NONE" }, sender: { login: "mallory" } }
  await bot.hook("pull_request", { ...fork, action: "opened" })
  await eventually(() => bot.github.pulls.get(903)?.state === "closed", "the fork's close")
  await bot.hook("pull_request", { ...fork, action: "closed" })
  assert.equal(bot.github.refs.has(`heads/${branch}`), true)
  assert.doesNotMatch(card(id), /Closed/)
})

test("a pull request from outside that changes a profile is closed with a comment, and one that changes none isn't", async () => {
  const opened = (number: number) => ({ action: "opened", number, pull_request: { merged: false, merge_commit_sha: null, head: { ref: `someone:${number}` }, user: { type: "User" }, author_association: "NONE" } })
  bot.github.outside(901, ["aircraft/sneaky.yaml"])
  bot.github.outside(902, ["README.md"])
  await bot.hook("pull_request", opened(901))
  await bot.hook("pull_request", opened(902))
  await eventually(() => bot.github.pulls.get(901)?.state === "closed", "the close")
  assert.match(bot.github.comments.get(901)?.[0] ?? "", /profile extension/)
  assert.equal(bot.github.pulls.get(902)?.state, "open")
})

test("a comment on GitHub comes into the post with the lines it's on", async () => {
  const zoe = await bot.link("3006", "Zoe")
  const { branch } = await submitted(zoe.token, "Commented")
  const number = [...bot.github.pulls.entries()].find(([, p]) => p.head === branch)?.[0]
  await bot.hook("pull_request_review_comment", {
    action: "created",
    pull_request: { number },
    comment: { body: "This should step by 100.", user: { login: "octo", type: "User" }, path: "aircraft/commented.yaml", line: 42, start_line: 41, diff_hunk: "@@ -40,3 +40,3 @@\n context\n-    step: 10\n+    step: 100" },
  })
  await eventually(() => /octo\*\* on aircraft\/commented\.yaml, lines 41–42/.test(textOf(postOf("Commented").messages.at(-1))), "the comment's update")
  assert.match(textOf(postOf("Commented").messages.at(-1)), /octo\*\* on aircraft\/commented\.yaml, lines 41–42\n```diff\n-    step: 10\n\+    step: 100\n```\nThis should step by 100\./)
})

test("a review's own words on GitHub come into the post, and a review with none brings nothing", async () => {
  const ada = await bot.link("3008", "Ada")
  const { branch } = await submitted(ada.token, "Reviewed")
  const number = [...bot.github.pulls.entries()].find(([, p]) => p.head === branch)?.[0]
  const before = postOf("Reviewed").messages.length
  await bot.hook("pull_request_review", { action: "submitted", pull_request: { number }, review: { body: null, state: "approved", user: { login: "octo", type: "User" } } })
  await bot.hook("pull_request_review", { action: "submitted", pull_request: { number }, review: { body: "Rename the variant first.", state: "changes_requested", user: { login: "octo", type: "User" } } })
  await eventually(() => postOf("Reviewed").messages.length > before, "the review's update")
  assert.equal(postOf("Reviewed").messages.length, before + 1)
  assert.match(textOf(postOf("Reviewed").messages.at(-1)), /octo\*\* asked for changes on GitHub\nRename the variant first\./)
})

test("a live profile renamed on GitHub keeps its post, followers, and contributors, and a submission waiting on its old path closes saying where it went", async () => {
  bot.github.commit({ "aircraft/old-name.yaml": profile("Renamed") }, "Renamed goes live")
  const thread = bot.discord.add(AIRCRAFT_FORUM, "Renamed · Maker")
  bot.worker.execute(`INSERT INTO posts (file, thread) VALUES ('aircraft/old-name.yaml', '${thread}')`)
  bot.discord.threads.get(thread)?.reactions.add("🔔")
  await bot.link("3009", "Ren")
  bot.worker.execute("INSERT INTO contributions (submission, file, account, merged) SELECT 'renamed-first', 'aircraft/old-name.yaml', id, 1 FROM accounts WHERE discord = '3009'")
  const bo = await bot.link("3010", "Bo")
  const sent = await bot.send("POST", "/v1/submissions", { file: "aircraft/old-name.yaml", content: `${profile("Renamed")}# a change\n`, base: hashOf(profile("Renamed")), description: "A change." }, bo.token)
  assert.equal(sent.status, 200, JSON.stringify(sent.body))
  const id = String(sent.body.submission)
  cards.set(id, String(sent.body.card).split("/").at(-1) ?? "")

  const before = bot.github.refs.get("heads/main") ?? ""
  const after = bot.github.commit({ "aircraft/old-name.yaml": null, "aircraft/new-name.yaml": profile("Renamed") }, "rename Renamed's file")
  await bot.hook("push", { ref: "refs/heads/main", before, after, commits: [{ added: ["aircraft/new-name.yaml"], removed: ["aircraft/old-name.yaml"], modified: [] }] })
  await eventually(() => /Its file was renamed to aircraft\/new-name\.yaml, so send the changes again from there\./.test(card(id)), "the waiting submission's close")
  await eventually(async () => {
    const files = (await bot.send("GET", "/v1/contributors")).body.files as Record<string, string[]>
    return files["aircraft/new-name.yaml"]?.includes("Ren") === true && !files["aircraft/old-name.yaml"]
  }, "the contributors' move")
  await eventually(() => JSON.stringify(bot.discord.threads.get(thread)?.messages.get(thread) ?? "").includes("blob/main/aircraft/new-name.yaml"), "the summary's new file")
  const post = bot.discord.threads.get(thread)
  assert.deepEqual(post?.tags ?? [], [])
  assert.ok(post?.reactions.has("🔔"))
  assert.ok(![...(post?.messages.values() ?? [])].some((m) => /taken out/i.test(textOf(m))))
})

test("a live profile taken out of main says so, pings its followers, and ends its post", async () => {
  const thread = bot.discord.add(AIRCRAFT_FORUM, "Gone · Maker")
  bot.worker.execute(`INSERT INTO posts (file, thread) VALUES ('aircraft/gone.yaml', '${thread}')`)
  bot.discord.threads.get(thread)?.reactions.add("🔔")
  const before = bot.github.refs.get("heads/main") ?? ""
  const after = bot.github.commit({ "aircraft/gone.yaml": null }, "take out Gone")
  await bot.hook("push", { ref: "refs/heads/main", before, after, commits: [{ added: [], removed: ["aircraft/gone.yaml"], modified: [] }] })
  await eventually(() => bot.discord.threads.get(thread)?.archived === true, "the post's end")
  const post = bot.discord.threads.get(thread)
  assert.deepEqual(post?.tags, [AIRCRAFT_CLOSED_TAG])
  assert.ok(!post?.reactions.has("🔔"))
  const messages = [...(post?.messages.values() ?? [])]
  assert.match(textOf(messages[0]), /No longer live\. It was taken out of the profiles\./)
  assert.match(JSON.stringify(messages[0]), new RegExp(`blob/${before}/aircraft/gone\\.yaml`))
  assert.match(textOf(messages.at(-1)), /Profile taken out\./)
})

test("a push of people.yaml alone leaves the waiting submissions where they are", async () => {
  const una = await bot.link("3012", "Una")
  const waits = await submitted(una.token, "Undisturbed")
  const tip = bot.github.refs.get(`heads/${waits.branch}`)
  const before = bot.github.refs.get("heads/main") ?? ""
  const after = bot.github.commit({ "people.yaml": "someone:\n  name: Someone\n" })
  await bot.hook("push", { ref: "refs/heads/main", before, after, commits: [{ added: ["people.yaml"], removed: [], modified: [] }] })
  // A later push that does change something moves it once, past both.
  const then = bot.github.commit({ "README.md": "Changed.\n" })
  await bot.hook("push", { ref: "refs/heads/main", before: after, after: then, commits: [{ added: [], removed: [], modified: ["README.md"] }] })
  await eventually(() => bot.github.refs.get(`heads/${waits.branch}`) !== tip, "the rebase")
  assert.equal(bot.github.commits.get(bot.github.refs.get(`heads/${waits.branch}`) ?? "")?.parent, then)
  const made = [...bot.github.commits.values()].filter((commit) => commit.message === "Undisturbed, new." && commit.parent === after)
  assert.equal(made.length, 0)
})

test("a push that rewrote main's history tells followers nothing, and moves each waiting submission onto it", async () => {
  bot.github.commit({ "aircraft/kept.yaml": profile("Kept") })
  const thread = bot.discord.add(AIRCRAFT_FORUM, "Kept · Maker")
  bot.worker.execute(`INSERT INTO posts (file, thread) VALUES ('aircraft/kept.yaml', '${thread}')`)
  const ola = await bot.link("3013", "Ola")
  const waits = await submitted(ola.token, "Across")
  const before = bot.github.refs.get("heads/main") ?? ""
  const after = bot.github.rewrite()
  // GitHub lists every commit of the new history, down to one that once took out a file under another name.
  await bot.hook("push", { ref: "refs/heads/main", before, after, commits: [{ added: ["aircraft/kept-once.yaml"], removed: [], modified: [] }, { added: ["aircraft/kept.yaml"], removed: ["aircraft/kept-once.yaml"], modified: [] }] })
  await eventually(() => bot.github.commits.get(bot.github.refs.get(`heads/${waits.branch}`) ?? "")?.parent === after, "the rebase")
  assert.equal(bot.github.file(waits.branch, waits.file), profile("Across"))
  const post = bot.discord.threads.get(thread)
  assert.deepEqual([post?.messages.size, post?.archived], [1, false])
})

test("a webhook signed with another secret is refused", async () => {
  assert.equal(await bot.hook("push", { ref: "refs/heads/main" }, "another-secret"), 401)
})

function hashOf(text: string) {
  return createHash("sha256").update(text).digest("hex")
}
