// Signatures and changed names, against the Worker on a local D1 and stand-ins for Discord and GitHub: the link
// `/profiles signature` answers with, and what reaches people.yaml in the profiles' repository
// (record/areas/profiles/09-getting-and-submitting.md, "Credit" and "Signatures").

import assert from "node:assert/strict"
import { after, before, test } from "node:test"

import { type Hand, handOf } from "@dualinput/signature/hand"

import type { PageData, SignAnswer } from "../src/page-data.ts"
import { withPerson } from "../src/people.ts"
import { textOf } from "./fakes.ts"
import { type Bot, eventually, OWNER, REVIEWER, startBot } from "./harness.ts"

let bot: Bot

before(async () => {
  bot = await startBot()
  bot.github.commit({ "README.md": "The profiles.\n", "people.yaml": NOBODY }, "the profiles before the bot")
})

after(async () => {
  await bot?.stop()
})

/** people.yaml as the profiles' repository starts with it. */
const NOBODY = "# What each person picked since their commits.\n"
const PUBLISH = "Publish to profiles.dualinput.app"
const reviewer = { id: "5900", roles: [REVIEWER] }
const HAND: Hand = { handwriting: "zeyada", color: "blue", underline: "none", slant: -5, tilt: 4, spacing: 1, width: 95 }

const said = (answer: Record<string, unknown>) => textOf((answer as { data?: unknown }).data)
const people = () => bot.github.file("main", "people.yaml")
const rename = (id: string, name: string) => bot.command("profiles", [{ name: "name", type: 1, options: [{ name: "name", type: 3, value: name }] }], { id })

/** `/profiles signature` from the Discord account `id`, and the secret its link carries. */
async function signing(id: string): Promise<string> {
  const answer = await bot.command("profiles", [{ name: "signature", type: 1 }], { id })
  assert.equal(said(answer), "Pilots see your signature under the notes of every profile you contribute to. This link works for 30 minutes.")
  const key = /"https:\/\/bot\.example\/sign\/([\w-]{43})"/.exec(JSON.stringify(answer))?.[1]
  assert.ok(key, JSON.stringify(answer))
  return key
}

/** What the signature page opens on. */
async function opened(key: string) {
  const html = await (await fetch(`${bot.url}/sign/${key}`)).text()
  return (JSON.parse(/<script id="data" type="application\/json">(.*?)<\/script>/.exec(html)?.[1] ?? "") as Extract<PageData, { page: "sign" }>).step
}

const save = async (key: string, hand: unknown) => (await bot.send("POST", "/v1/signature", { signing: key, hand })).body as SignAnswer

/** Takes a first submission by `token`'s author live. */
async function live(token: string, name: string) {
  const file = `aircraft/${name.toLowerCase()}.yaml`
  const sent = await bot.send("POST", "/v1/submissions", { file, content: `maker: Maker\nname: ${name}\nstatus: complete\naircraft:\n  variants:\n    base: ${name.toLowerCase()}\n`, base: null, description: `${name}, new.` }, token)
  assert.equal(sent.status, 200, JSON.stringify(sent.body))
  bot.worker.execute(`UPDATE submissions SET checks = 'passed' WHERE id = '${sent.body.submission}'`)
  await bot.press(`publish:${sent.body.submission}:1`, reviewer)
  await eventually(() => bot.github.file("main", file) !== undefined, "the merge")
  const main = bot.github.refs.get("heads/main") ?? ""
  const author = bot.github.commits.get(main)?.author
  await bot.hook("workflow_job", { action: "completed", workflow_job: { name: PUBLISH, conclusion: "success", head_sha: main, head_branch: "main" } })
  return author
}

test("/profiles signature links a page that opens on the signature its person has, and saves another as often as they like for 30 minutes", async () => {
  assert.equal(said(await bot.command("profiles", [{ name: "signature", type: 1 }], { id: "5099" })), "You make a signature the first time you submit a profile from VS Code.")
  await bot.link("5001", "Mia")
  const key = await signing("5001")
  const first = await opened(key)
  assert.ok(first.at === "pick", JSON.stringify(first))
  assert.equal(first.name, "Mia")

  assert.deepEqual(await save(key, { ...HAND, width: 5000 }), { step: { at: "error" } })
  assert.deepEqual(await save(key, HAND), { step: { at: "saved" } })
  assert.deepEqual(await opened(key), { at: "pick", name: "Mia", hand: HAND })
  assert.deepEqual(await save(key, { ...HAND, color: "black" }), { step: { at: "saved" } })
  assert.deepEqual(await opened(await signing("5001")), { at: "pick", name: "Mia", hand: { ...HAND, color: "black" } })

  bot.worker.execute(`UPDATE signings SET created = created - ${31 * 60_000}`)
  assert.deepEqual(await opened(key), { at: "over" })
  assert.deepEqual(await save(key, HAND), { step: { at: "over" } })
  assert.deepEqual(await opened("no-such-link"), { at: "over" })
})

test("a name and a signature reach people.yaml once their person's first change is live, under the ID its commit's address holds", async () => {
  const kai = await bot.link("5002", "Kai")
  await save(await signing("5002"), HAND)
  await rename("5002", "Kai Flies")
  const author = await live(kai.token, "First")
  assert.equal(author?.name, "Kai Flies")
  const id = /^([0-9a-f]{32})@profiles\.dualinput\.app$/.exec(author?.email ?? "")?.[1] ?? ""
  assert.ok(id, author?.email)
  await eventually(() => people() !== NOBODY, "people.yaml")
  assert.equal(people(), withPerson(NOBODY, { id, name: "Kai Flies", renamed: 1, signature: JSON.stringify(HAND) }))
  // Mia, who saved a signature and has nothing live, stays out of the repository.
  assert.doesNotMatch(people() ?? "", /color: black/)
  const commit = bot.github.commits.get(bot.github.refs.get("heads/main") ?? "")
  assert.deepEqual([commit?.message, commit?.author], ["chore: write what Kai Flies goes by and signs with", { name: "Kai Flies", email: `${id}@profiles.dualinput.app` }])
})

test("someone who kept the signature their ID rolls, and their name, gets no entry", async () => {
  const before = people()
  const lee = await bot.link("5003", "Lee")
  const author = await live(lee.token, "Plain")
  // A later change of someone else's, whose write comes after Lee's step ran.
  await rename("5002", "Kai Again")
  await eventually(() => people()?.includes("Kai Again") === true, "Kai's new name")
  assert.equal(people(), before?.replace("Kai Flies", "Kai Again"))
  assert.ok(author && !people()?.includes(author.email.slice(0, 32)))
})

test("a write that another commit lands under starts again from that commit, and keeps both", async () => {
  bot.github.meanwhile(() => bot.github.commit({ "modules/landed.yaml": "name: Landed\n" }))
  await rename("5002", "Kai Third")
  await eventually(() => people()?.includes("Kai Third") === true, "Kai's new name")
  assert.equal(bot.github.file("main", "modules/landed.yaml"), "name: Landed\n")
})

test("a step that starts again writes what its person picked last, not what it first read", async () => {
  bot.github.meanwhile(() => {
    bot.worker.execute("UPDATE accounts SET name = 'Kai Last' WHERE discord = '5002'")
    bot.github.commit({ "modules/landed.yaml": "name: Landed again\n" })
  })
  await rename("5002", "Kai Fourth")
  await eventually(() => people()?.includes("Kai Last") === true, "Kai's last name")
  assert.doesNotMatch(people() ?? "", /Kai Fourth/)
})

test("the daily check writes a pick whose own step never did, and a repository without people.yaml gets none", async () => {
  bot.worker.execute("UPDATE accounts SET name = 'Kai Daily' WHERE discord = '5002'")
  const held = people() ?? ""
  bot.github.commit({ "people.yaml": null })
  await bot.worker.scheduled()
  await eventually(() => bot.worker.printed().includes("GitHub has no people.yaml"), "the step's failure")
  assert.equal(people(), undefined)
  bot.github.commit({ "people.yaml": held })
  await bot.worker.scheduled()
  await eventually(() => people()?.includes("Kai Daily") === true, "Kai's name")
})

test("someone blocked can't change their name or signature, by command or by a link made before", async () => {
  await bot.link("5006", "Max")
  const key = await signing("5006")
  const user = [{ name: "user", type: 6, value: "5006" }]
  await bot.command("block", user, { id: OWNER })
  await eventually(async () => (await opened(key)).at === "over", "the block")
  assert.deepEqual(await save(key, HAND), { step: { at: "over" } })
  for (const answer of [await rename("5006", "Max Again"), await bot.command("profiles", [{ name: "signature", type: 1 }], { id: "5006" })]) {
    assert.equal(said(answer), "This account can't change its name or signature.")
  }
  await bot.command("unblock", user, { id: OWNER })
  assert.equal(said(await rename("5006", "Max Again")), "Your name on profiles is now **Max Again**.")
})

test("people.yaml holds one entry a person, quotes a name and an ID that read as numbers, and changes nothing for a signature saved again", () => {
  const one = withPerson(NOBODY, { id: "12345678123456781234567812345678", name: "007", renamed: 1, signature: null })
  assert.ok(one.startsWith(NOBODY.trimEnd()), one)
  // The builder's parser reads 0x-1F as a number, though this one doesn't.
  assert.match(withPerson(NOBODY, { id: "a1a1a1a1", name: "0x-1F", renamed: 1, signature: null }), /name: "0x-1F"/)
  assert.ok(one.endsWith('\n"12345678123456781234567812345678":\n  name: "007"\n'), one)
  const two = withPerson(one, { id: "a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1", name: "Mia", renamed: 0, signature: JSON.stringify(HAND) })
  assert.equal(
    two,
    `${one}a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1:\n  signature:\n    handwriting: zeyada\n    color: blue\n    underline: none\n    slant: -5\n    tilt: 4\n    spacing: 1\n    width: 95\n`,
  )
  assert.equal(withPerson(two, { id: "a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1", name: "Mia", renamed: 0, signature: `{"width":95,${JSON.stringify(HAND).slice(1)}` }), two)
  // A rename leaves the signature, and the other way round.
  assert.equal(withPerson(two, { id: "12345678123456781234567812345678", name: "Bond", renamed: 1, signature: null }), two.replace("007", "Bond"))
})

test("a saved signature this version doesn't know opens the page on the one the person's ID rolls", async () => {
  await bot.link("5004", "Ivo")
  bot.worker.execute(`UPDATE accounts SET id = 'ivo', signature = '{"handwriting":"one a later version adds"}' WHERE discord = '5004'`)
  assert.deepEqual(await opened(await signing("5004")), { at: "pick", name: "Ivo", hand: handOf("ivo", "Ivo") })
})
