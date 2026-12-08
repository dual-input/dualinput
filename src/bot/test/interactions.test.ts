// The card's buttons, Close's form, and the commands, against the Worker on a local D1 and stand-ins
// for Discord and GitHub (record/areas/profiles/09-getting-and-submitting.md, "Approving", "A
// submission's card", and its cases).

import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { after, before, test } from "node:test"

import { textOf } from "./fakes.ts"
import { type Bot, eventually, OWNER, REVIEWER, startBot } from "./harness.ts"

let bot: Bot

before(async () => {
  bot = await startBot()
  bot.github.commit({ "aircraft/old-plane.yaml": profile("Old Plane") }, "the profiles before the bot")
})

after(async () => {
  await bot?.stop()
})

function profile(name: string, note = "") {
  return `maker: Maker\nname: ${name}\nstatus: partial\naircraft:\n  variants:\n    base: ${name.toLowerCase().replace(/ /g, "_")}\n${note}`
}

const reviewer = { id: "2001", roles: [REVIEWER] }
const stranger = { id: "2002" }

/** Each submission's card, by its message's ID, from the link Submit answers with. */
const cards = new Map<string, string>()

/** Submits `file`, starting from its live version if it has one, and marks its checks passed, as CI's would. */
async function submitted(token: string, file: string, content: string, { passed = true } = {}) {
  const live = bot.github.file("main", file)
  const sent = await bot.send("POST", "/v1/submissions", { file, content, base: live === undefined ? null : createHash("sha256").update(live).digest("hex"), description: `A change to ${file}.` }, token)
  assert.equal(sent.status, 200, JSON.stringify(sent.body))
  const id = String(sent.body.submission)
  cards.set(id, String(sent.body.card).split("/").at(-1) ?? "")
  if (passed) bot.worker.execute(`UPDATE submissions SET checks = 'passed' WHERE id = '${id}'`)
  return id
}

/** The text of a reply an interaction answered with. */
function said(answer: Record<string, unknown>) {
  return textOf((answer as { data?: unknown }).data)
}

/** The text of a submission's card, as its post holds it now. */
function card(id: string) {
  const message = cards.get(id) ?? ""
  for (const thread of bot.discord.threads.values()) if (thread.messages.has(message)) return textOf(thread.messages.get(message))
  return ""
}

test("a reviewer's Approve asks to publish, and Publish merges the pull request by rebasing and marks the card approved", async () => {
  const mia = await bot.link("2101", "Mia")
  const id = await submitted(mia.token, "aircraft/approved.yaml", profile("Approved"))
  const asked = await bot.press(`approve:${id}`, reviewer)
  assert.equal(said(asked), "Publish this submission to every pilot?")
  assert.match(JSON.stringify(asked), new RegExp(`"publish:${id}:1"`))

  const published = await bot.press(`publish:${id}:1`, reviewer, "publish-token")
  assert.equal(published.type, 6)
  await eventually(() => bot.github.file("main", "aircraft/approved.yaml") === profile("Approved"), "the merge")
  const merged = bot.github.commits.get(bot.github.refs.get("heads/main") ?? "")
  assert.equal(merged?.author?.name, "Mia")
  await eventually(() => bot.discord.replies.get("publish-token") === "deleted", "the question's removal")
  assert.match(card(id), /Approved by <@2001>\*\*\n-# Publishing…/)
})

test("Publish removes Approve's question at once, and a merge GitHub refuses puts the card back to waiting and says so in a message of its own", async () => {
  const rae = await bot.link("2102", "Rae")
  const id = await submitted(rae.token, "aircraft/refused.yaml", profile("Refused"))
  // `main` moved under the branch's commit, so GitHub refuses the merge Publish asks for.
  bot.github.refs.set(`heads/submission/${id}`, bot.github.commit({ "README.md": "Moved.\n" }))
  await bot.press(`approve:${id}`, reviewer)
  await bot.press(`publish:${id}:1`, reviewer, "refused-token")
  await eventually(() => bot.discord.replies.get("refused-token") === "deleted", "the question's removal")
  await eventually(() => textOf(bot.discord.followUps.get("refused-token")) === "Something went wrong on our side. Try again in a minute.", "the message that it failed")
  assert.doesNotMatch(card(id), /Approved by/)
})

test("each row of the approval table holds, and a presser who may not approve hears who may", async () => {
  const first = await bot.link("2201", "First")
  const later = await bot.link("2202", "Later")
  bot.worker.execute(
    "INSERT INTO contributions (submission, file, account, merged) SELECT 'past-1', 'aircraft/old-plane.yaml', id, 1 FROM accounts WHERE discord = '2201'; INSERT INTO contributions (submission, file, account, merged) SELECT 'past-2', 'aircraft/old-plane.yaml', id, 2 FROM accounts WHERE discord = '2202'",
  )
  const thread = bot.discord.add("40", "Old Plane · Maker")
  bot.worker.execute(`INSERT INTO posts (file, thread) VALUES ('aircraft/old-plane.yaml', '${thread}')`)

  const fresh = await submitted(first.token, "aircraft/fresh.yaml", profile("Fresh"))
  assert.equal(said(await bot.press(`approve:${fresh}`, { id: "2201" })), "Only a reviewer can approve a new profile.")

  const byLater = await submitted(later.token, "aircraft/old-plane.yaml", profile("Old Plane", "# a fix\n"))
  assert.equal(said(await bot.press(`approve:${byLater}`, { id: "2202" })), "Only a reviewer or another of this profile's contributors can approve your own change.")
  assert.equal(said(await bot.press(`approve:${byLater}`, stranger)), "Only a reviewer or one of this profile's contributors can approve it.")
  assert.equal(said(await bot.press(`approve:${byLater}`, { id: "2201" })), "Publish this submission to every pilot?")
  assert.equal(said(await bot.press(`approve:${byLater}`, reviewer)), "Publish this submission to every pilot?")

  await bot.send("POST", `/v1/submissions/${byLater}/withdraw`, {}, later.token)
  const byFirst = await submitted(first.token, "aircraft/old-plane.yaml", profile("Old Plane", "# another fix\n"))
  assert.equal(said(await bot.press(`approve:${byFirst}`, { id: "2201" })), "Publish this submission to every pilot?")
})

test("a version sent after Approve's question waits for an approval of its own", async () => {
  const kai = await bot.link("2301", "Kai")
  const id = await submitted(kai.token, "aircraft/twice.yaml", profile("Twice"))
  assert.equal(said(await bot.press(`approve:${id}`, reviewer)), "Publish this submission to every pilot?")
  await bot.send("POST", "/v1/submissions", { file: "aircraft/twice.yaml", content: profile("Twice", "# v2\n"), base: null, description: "Version two." }, kai.token)
  assert.equal(said(await bot.press(`publish:${id}:1`, reviewer)), "This submission changed. Check its card again.")
  assert.equal(bot.github.file("main", "aircraft/twice.yaml"), undefined)
})

test("⋯ offers Withdraw to the submitter and Close to a reviewer, and Withdraw ends the submission", async () => {
  const ava = await bot.link("2401", "Ava")
  const id = await submitted(ava.token, "aircraft/options.yaml", profile("Options"))
  assert.match(JSON.stringify(await bot.press(`more:${id}`, { id: "2401" })), new RegExp(`"withdraw:${id}"`))
  const toReviewer = JSON.stringify(await bot.press(`more:${id}`, reviewer))
  assert.match(toReviewer, new RegExp(`"close:${id}"`))
  assert.doesNotMatch(toReviewer, /withdraw:/)
  assert.equal(said(await bot.press(`more:${id}`, stranger)), "No other options available.")
  assert.equal(said(await bot.press(`withdraw:${id}`, stranger)), "This submission changed. Check its card again.")

  assert.equal(said(await bot.press(`withdraw:${id}`, { id: "2401" })), "Withdrawn. To send it again, select Submit in VS Code.")
  await eventually(() => /Withdrawn by <@2401>/.test(card(id)), "the card's Withdrawn")
})

test("Close asks why, and the card shows the closer and their reason", async () => {
  const lee = await bot.link("2501", "Lee")
  const id = await submitted(lee.token, "aircraft/closing.yaml", profile("Closing"))
  const form = await bot.press(`close:${id}`, reviewer)
  assert.equal(form.type, 9)
  assert.match(JSON.stringify(form), new RegExp(`"closing:${id}"`))
  assert.equal((await bot.closeForm(id, "It copies another profile.", stranger)).type, 7)
  const closed = await bot.closeForm(id, "It copies another profile.", reviewer, "close-token")
  assert.equal(closed.type, 6)
  await eventually(() => /Closed by <@2001>\*\*\n-# It copies another profile\./.test(card(id)), "the card's Closed")
  await eventually(() => bot.discord.replies.get("close-token") === "deleted", "the options' removal")
})

test("/profiles name changes the name, which the extension's Me request then answers, refuses one someone holds or that breaks the rules, and asks an unlinked person to link", async () => {
  await bot.link("2601", "Holder")
  const renamer = await bot.link("2602", "Renamer")
  const rename = (name: string, presser = { id: "2602" }) => bot.command("profiles", [{ name: "name", type: 1, options: [{ name: "name", type: 3, value: name }] }], presser)
  assert.equal(said(await rename("holder")), "Someone already uses **holder**. Pick another with `/profiles name`.")
  assert.equal(said(await rename("x")), "Use 2 to 32 letters, digits, spaces, or . - _ '")
  assert.deepEqual((await bot.send("GET", "/v1/me", undefined, renamer.token)).body, { name: "Renamer" })
  assert.equal(said(await rename("Renamed")), "Your name on profiles is now **Renamed**.")
  assert.deepEqual((await bot.send("GET", "/v1/me", undefined, renamer.token)).body, { name: "Renamed" })
  assert.equal(said(await rename("Anyone", { id: "2699" })), "You pick a name the first time you submit a profile from VS Code.")
})

test("/block stops submitting and approving and closes the person's submissions, and /unblock lets them again", async () => {
  const max = await bot.link("2701", "Max")
  const id = await submitted(max.token, "aircraft/blocked.yaml", profile("Blocked"))
  const user = (person: string) => [{ name: "user", type: 6, value: person }]
  assert.equal(said(await bot.command("block", user("2701"), { id: "2702" })), "Only the server's owner can block or unblock someone.")
  const blocked = await bot.command("block", user("2701"), { id: OWNER }, "block-token")
  assert.equal(blocked.type, 5)
  await eventually(() => textOf(bot.discord.replies.get("block-token")) !== "", "the block's reply")
  assert.equal(textOf(bot.discord.replies.get("block-token")), "Blocked <@2701>. They can't submit or approve, and their waiting submission is closed.")
  await eventually(() => /Closed by <@70>\*\*\n-# Its submitter was blocked\./.test(card(id)), "the card's Closed")
  assert.equal((await bot.send("POST", "/v1/submissions", { file: "aircraft/again.yaml", content: profile("Again"), base: null, description: "Again." }, max.token)).status, 403)

  assert.equal(said(await bot.command("unblock", user("2701"), { id: OWNER })), "Unblocked <@2701>. They can submit and approve again.")
  assert.equal((await bot.send("POST", "/v1/submissions", { file: "aircraft/again.yaml", content: profile("Again"), base: null, description: "Again." }, max.token)).status, 200)
})
