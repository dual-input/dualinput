// The daily check and the contributors request, against the Worker on a local D1 and stand-ins for
// Discord and GitHub (record/areas/profiles/09-getting-and-submitting.md, "A profile's post", "The
// bot's requests", and its cases).

import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { after, before, test } from "node:test"

import { textOf } from "./fakes.ts"
import { AIRCRAFT_CLOSED_TAG, type Bot, eventually, OWNER, REVIEWER, startBot } from "./harness.ts"

let bot: Bot

before(async () => {
  bot = await startBot()
  bot.github.commit(
    {
      "aircraft/older.yaml": profile("Older"),
      "aircraft/importer.yaml": `${profile("Importer")}import:\n  - asobo_mpa_gns530\n`,
      "modules/asobo_mpa_gns530.yaml": "maker: Asobo\nname: GNS 530\n",
      "modules/fuel.yaml": "maker: none\nname: Fuel\n",
      "modules/unnamed.yaml": "displays: AS530\n",
      "README.md": "The profiles.\n",
    },
    "the profiles before the bot",
  )
})

after(async () => {
  await bot?.stop()
})

function profile(name: string) {
  return `maker: Maker\nname: ${name}\nstatus: complete\naircraft:\n  variants:\n    base: ${name.toLowerCase()}\n`
}

const postNamed = (name: string) => [...bot.discord.threads.entries()].find(([, t]) => t.name === name)

test("the daily check makes each live file's post, titled by its name and maker, credited to the user, and opens each post Discord closed but no ended one", async () => {
  await bot.link(OWNER, "xip")
  const ava = await bot.link("4001", "Ava")
  const ended = await bot.send("POST", "/v1/submissions", { file: "aircraft/ended.yaml", content: profile("Ended"), base: null, description: "Brief." }, ava.token)
  await bot.send("POST", `/v1/submissions/${ended.body.submission}/withdraw`, {}, ava.token)

  await bot.worker.scheduled()
  await eventually(() => postNamed("Older · Maker")?.[1].reactions.has("🔔") === true && postNamed("Fuel") !== undefined, "the posts from before the bot")
  const older = postNamed("Older · Maker")
  assert.ok(older)
  assert.match(textOf(older[1].messages.get(older[0])), /Contributors: <@70>/)
  // A module's title names its maker as a profile's does, `maker: none` names none, and a module
  // that names neither, as a live one before the field did, goes by its file's name.
  await eventually(() => postNamed("GNS 530 · Asobo") !== undefined && postNamed("unnamed") !== undefined, "the modules' posts")
  const gns = postNamed("GNS 530 · Asobo")
  assert.match(textOf(gns?.[1].messages.get(gns[0])), /^## GNS 530\n### Asobo\n/)
  const fuel = postNamed("Fuel")
  assert.match(textOf(fuel?.[1].messages.get(fuel[0])), /^## Fuel\nNot used by any profile yet\./)
  assert.equal(postNamed("README.md"), undefined)

  // Discord closes a quiet post after a week; the next daily check opens it, leaves an ended one
  // closed, and draws each live summary again, as after its badges are redrawn, and each title,
  // as after a module gains its name and maker.
  older[1].archived = true
  older[1].messages.set(older[0], { components: [] })
  bot.github.commit({ "modules/unnamed.yaml": "maker: Maker\nname: Named\ndisplays: AS530\n" })
  await bot.worker.scheduled()
  await eventually(() => !older[1].archived && /Contributors: <@70>/.test(textOf(older[1].messages.get(older[0]))), "the post's opening and its summary")
  await eventually(() => postNamed("Named · Maker") !== undefined, "the module's new title")
  assert.equal(postNamed("unnamed"), undefined)
  // A profile from before the bot, which no submission names, is listed under the modules it
  // imports, once a daily check has read its file.
  const importer = postNamed("Importer · Maker")?.[0]
  await eventually(() => textOf(gns?.[1].messages.get(gns[0])).includes(`Used by <#${importer}>`), "the module's Used by")
  const endedPost = postNamed("Ended · Maker")?.[1]
  assert.deepEqual([endedPost?.archived, endedPost?.tags], [true, [AIRCRAFT_CLOSED_TAG]])
  assert.equal([...bot.discord.threads.values()].filter((t) => t.name === "Older · Maker").length, 1)
})

test("a change to a profile from before the bot makes its post first, and its approvers include the user as its first submitter", async () => {
  bot.github.commit({ "aircraft/untouched.yaml": profile("Untouched") })
  const kai = await bot.link("4002", "Kai")
  const live = bot.github.file("main", "aircraft/untouched.yaml") ?? ""
  const sent = await bot.send("POST", "/v1/submissions", { file: "aircraft/untouched.yaml", content: `${live}# a fix\n`, base: createHash("sha256").update(live).digest("hex"), description: "A fix." }, kai.token)
  assert.equal(sent.status, 200, JSON.stringify(sent.body))
  const post = postNamed("Untouched · Maker")
  assert.ok(post)
  const card = textOf([...post[1].messages.values()].at(-1))
  assert.match(card, new RegExp(`<@&${REVIEWER}> or <@${OWNER}> can approve it`))
})

test("a post credits everyone the published index counts lines for, most first, and by name whoever has no account", async () => {
  const bea = await bot.link("4003", "Bea")
  const sent = await bot.send("POST", "/v1/submissions", { file: "aircraft/x.yaml", content: profile("X"), base: null, description: "X." }, bea.token)
  const id = (bot.github.commits.get(bot.github.refs.get(`heads/submission/${sent.body.submission}`) ?? "")?.author?.email ?? "").split("@")[0] ?? ""
  assert.match(id, /^[0-9a-f]{32}$/)
  const written = [{ person: "someone-else", lines: 90 }, { person: id, lines: 12 }]
  bot.github.publish({
    profiles: [{ path: "aircraft/older", bundles: [], contributors: written }],
    modules: [{ path: "modules/fuel", contributors: [{ person: id, lines: 3 }] }],
    people: { [id]: { name: "Bea" }, "someone-else": { name: "Noor" } },
  })
  await bot.worker.scheduled()
  const summary = (name: string) => {
    const [thread, post] = postNamed(name) ?? []
    return textOf(post?.messages.get(thread ?? ""))
  }
  await eventually(() => /Contributors: Noor <@4003>/.test(summary("Older · Maker")) && /Contributors: <@4003>/.test(summary("Fuel")), "the summaries' contributors")
  // A file the index credits nobody for keeps who submitted it.
  assert.match(summary("Importer · Maker"), /Contributors: <@70>/)
})

test("the contributors request lists each file's contributors by display name, most first", async () => {
  bot.worker.execute(
    "INSERT INTO contributions (submission, file, account, merged) SELECT 'c-1', 'aircraft/counted.yaml', id, 10 FROM accounts WHERE discord = '4001'; " +
      "INSERT INTO contributions (submission, file, account, merged) SELECT 'c-2', 'aircraft/counted.yaml', id, 20 FROM accounts WHERE discord = '4002'; " +
      "INSERT INTO contributions (submission, file, account, merged) SELECT 'c-3', 'aircraft/counted.yaml', id, 30 FROM accounts WHERE discord = '4002'",
  )
  const answer = await bot.send("GET", "/v1/contributors")
  assert.deepEqual((answer.body.files as Record<string, string[]>)["aircraft/counted.yaml"], ["Kai", "Ava"])
  assert.deepEqual((answer.body.files as Record<string, string[]>)["aircraft/older.yaml"], ["xip"])
})
