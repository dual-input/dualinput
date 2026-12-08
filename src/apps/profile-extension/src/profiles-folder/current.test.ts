// Tests getting the profiles and staying current, in a folder of the test's own, against a fake profiles' site: an
// unchanged file moves to its newest version, a changed one stays and the panel shows its live version moved on, a newly
// published one appears, and one taken out of the repository goes (record/areas/profiles/09-getting-and-submitting.md,
// "Staying current" and its cases). A save during a check, a file that doesn't read, and a sources.json the extension
// can't read leave the author's files as they are.
//
//   node --test src/apps/profile-extension/src/profiles-folder/current.test.ts

import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"

import { changedFile } from "./changes.ts"
import { hashOfFile, plan, stayCurrent } from "./current.ts"
import { type Fetch, hashOf } from "./site.ts"
import { keepVersion, readState, readVersion, writeState } from "./state.ts"

/**
 * A fake profiles' site, holding the files `publish` gives it: sources.json, which answers a fetch that sends its ETag
 * with a 304 and no body, and every version it ever held, under its hash. `asked` lists each address fetched, and
 * `downloading` runs as each version's download does, as a save the author makes meanwhile.
 */
function fakeSite() {
  const versions = new Map<string, string>()
  let files: Record<string, string> = {}
  let published = 0
  const asked: string[] = []
  const site = {
    downloading: () => {},
    fetch: (async (url, init) => {
      asked.push(url)
      const route = new URL(url).pathname
      if (route === "/sources.json") {
        const etag = `"${published}"`
        if (new Headers(init?.headers).get("If-None-Match") === etag) return new Response(null, { status: 304 })
        return Response.json(Object.fromEntries(Object.entries(files).map(([file, text]) => [file, hashOf(text)])), { headers: { ETag: etag } })
      }
      const text = versions.get(/^\/sources\/([0-9a-f]{64})\.yaml$/.exec(route)?.[1] ?? "")
      site.downloading()
      return text === undefined ? new Response("no such version", { status: 404 }) : new Response(text)
    }) as Fetch,
    asked,
    publish(next: Record<string, string>) {
      files = next
      for (const text of Object.values(next)) versions.set(hashOf(text), text)
      published++
    },
  }
  return site
}

/** A profiles folder of the test's own, which goes when the test ends. */
function tempFolder(t: { after(fn: () => void): void }): string {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "dualinput-profiles-"))
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  return folder
}

const read = (folder: string, file: string) => fs.readFileSync(path.join(folder, file), "utf8")
const exists = (folder: string, file: string) => fs.existsSync(path.join(folder, file))
const write = (folder: string, file: string, text: string) => fs.writeFileSync(path.join(folder, file), text)

const profile = (name: string, extra = "") => `maker: Maker\nname: ${name}\nstatus: partial\n${extra}`

test("getting the profiles fills an empty folder with every file, and keeps each one's starting version", async (t) => {
  const folder = tempFolder(t)
  const site = fakeSite()
  site.publish({ "aircraft/one.yaml": profile("One"), "modules/fuel.yaml": "name: Fuel\nmaker: none\n" })
  const heard: [number, number][] = []
  const { state, failed } = await stayCurrent(folder, site.fetch, new Set(), (done, total) => heard.push([done, total]), "https://site.example")
  assert.deepEqual(failed, [])
  assert.equal(read(folder, "aircraft/one.yaml"), profile("One"))
  assert.equal(read(folder, "modules/fuel.yaml"), "name: Fuel\nmaker: none\n")
  assert.deepEqual(state.files, { "aircraft/one.yaml": { start: hashOf(profile("One")) }, "modules/fuel.yaml": { start: hashOf("name: Fuel\nmaker: none\n") } })
  assert.equal(readVersion(folder, hashOf(profile("One"))), profile("One"))
  assert.deepEqual(readState(folder), state)
  assert.deepEqual(heard.at(-1), [2, 2])
})

test("an unchanged file moves to its newest version, a changed one stays, a new one appears, and one taken out goes", async (t) => {
  const folder = tempFolder(t)
  const site = fakeSite()
  site.publish({
    "aircraft/one.yaml": profile("One"),
    "aircraft/two.yaml": profile("Two"),
    "modules/gone.yaml": "name: Gone\n",
    "aircraft/kept.yaml": profile("Kept"),
  })
  await stayCurrent(folder, site.fetch, new Set(), undefined, "https://site.example")
  // The author changes two of them: one that the next publish changes too, and one it takes out.
  write(folder, "aircraft/two.yaml", profile("Two", "# the author's note\n"))
  write(folder, "aircraft/kept.yaml", profile("Kept", "# the author's note\n"))
  site.publish({
    "aircraft/one.yaml": profile("One", "# Mia's fix\n"),
    "aircraft/two.yaml": profile("Two", "# Mia's fix\n"),
    "aircraft/new.yaml": profile("New"),
  })
  const { state } = await stayCurrent(folder, site.fetch, new Set(), undefined, "https://site.example")

  assert.equal(read(folder, "aircraft/one.yaml"), profile("One", "# Mia's fix\n"))
  assert.equal(state.files["aircraft/one.yaml"]?.start, hashOf(profile("One", "# Mia's fix\n")))
  assert.equal(read(folder, "aircraft/two.yaml"), profile("Two", "# the author's note\n"))
  assert.equal(state.files["aircraft/two.yaml"]?.start, hashOf(profile("Two")))
  assert.equal(read(folder, "aircraft/new.yaml"), profile("New"))
  assert.equal(exists(folder, "modules/gone.yaml"), false)
  assert.equal(state.files["modules/gone.yaml"], undefined)
  // A changed file taken out of the repository stays, as a new file of the author's.
  assert.equal(read(folder, "aircraft/kept.yaml"), profile("Kept", "# the author's note\n"))
  assert.equal(state.files["aircraft/kept.yaml"], undefined)
  // The copy of a version no file starts from goes.
  assert.equal(readVersion(folder, hashOf(profile("One"))), null)

  // The changed file shows that its live version moved on, through Mia's submission, as the bot names it.
  const text = read(folder, "aircraft/two.yaml")
  const start = hashOf(profile("Two"))
  const facts = { path: "aircraft/two.yaml", text, hash: hashOf(text), start: { hash: start, text: readVersion(folder, start) ?? "" }, live: state.live["aircraft/two.yaml"] ?? null, errors: 0, record: state.files["aircraft/two.yaml"] }
  assert.deepEqual(changedFile(facts, [], ["Mia"])?.stands, { kind: "moved-on", by: ["Mia"] })
  // And the file kept from the repository shows as a new one.
  const kept = read(folder, "aircraft/kept.yaml")
  assert.equal(changedFile({ path: "aircraft/kept.yaml", text: kept, hash: hashOf(kept), start: null, live: null, errors: 0, record: undefined }, [], [])?.fresh, true)
})

test("a check that finds nothing new costs one answer with no body", async (t) => {
  const folder = tempFolder(t)
  const site = fakeSite()
  site.publish({ "aircraft/one.yaml": profile("One") })
  await stayCurrent(folder, site.fetch, new Set(), undefined, "https://site.example")
  site.asked.length = 0
  const { state } = await stayCurrent(folder, site.fetch, new Set(), undefined, "https://site.example")
  assert.deepEqual(site.asked, ["https://site.example/sources.json"])
  assert.equal(state.files["aircraft/one.yaml"]?.start, hashOf(profile("One")))
})

test("a file with edits not yet saved is left alone, and a deleted live file comes back", async (t) => {
  const folder = tempFolder(t)
  const site = fakeSite()
  site.publish({ "aircraft/one.yaml": profile("One"), "aircraft/two.yaml": profile("Two") })
  await stayCurrent(folder, site.fetch, new Set(), undefined, "https://site.example")
  fs.rmSync(path.join(folder, "aircraft/two.yaml"))
  site.publish({ "aircraft/one.yaml": profile("One", "# Mia's fix\n"), "aircraft/two.yaml": profile("Two") })
  const { state } = await stayCurrent(folder, site.fetch, new Set(["aircraft/one.yaml"]), undefined, "https://site.example")
  assert.equal(read(folder, "aircraft/one.yaml"), profile("One"))
  assert.equal(state.files["aircraft/one.yaml"]?.start, hashOf(profile("One")))
  assert.equal(read(folder, "aircraft/two.yaml"), profile("Two"))
})

test("a file the author saves while a download runs keeps their save, and its record its start, for the next check", async (t) => {
  const folder = tempFolder(t)
  const site = fakeSite()
  site.publish({ "aircraft/one.yaml": profile("One"), "aircraft/two.yaml": profile("Two") })
  await stayCurrent(folder, site.fetch, new Set(), undefined, "https://site.example")
  site.publish({ "aircraft/one.yaml": profile("One", "# Mia's fix\n"), "aircraft/two.yaml": profile("Two") })
  fs.rmSync(path.join(folder, "aircraft/two.yaml"))
  site.downloading = () => {
    write(folder, "aircraft/one.yaml", profile("One", "# the author's save\n"))
    write(folder, "aircraft/two.yaml", profile("Two", "# a file the author made again\n"))
  }
  const { state, failed } = await stayCurrent(folder, site.fetch, new Set(), undefined, "https://site.example")
  assert.deepEqual(failed, [])
  assert.equal(read(folder, "aircraft/one.yaml"), profile("One", "# the author's save\n"))
  assert.equal(state.files["aircraft/one.yaml"]?.start, hashOf(profile("One")))
  assert.equal(read(folder, "aircraft/two.yaml"), profile("Two", "# a file the author made again\n"))
})

test("a file that's there but doesn't read is left as it is, and one that isn't there reads as gone", async (t) => {
  const folder = tempFolder(t)
  const site = fakeSite()
  site.publish({ "aircraft/one.yaml": profile("One"), "aircraft/two.yaml": profile("Two") })
  await stayCurrent(folder, site.fetch, new Set(), undefined, "https://site.example")
  // A folder where the file was reads with an error that isn't "no such file".
  fs.rmSync(path.join(folder, "aircraft/one.yaml"))
  fs.mkdirSync(path.join(folder, "aircraft/one.yaml"))
  assert.throws(() => hashOfFile(folder, "aircraft/one.yaml"))
  assert.equal(hashOfFile(folder, "aircraft/three.yaml"), null)
  site.publish({ "aircraft/one.yaml": profile("One", "# Mia's fix\n"), "aircraft/two.yaml": profile("Two") })
  const { state, failed } = await stayCurrent(folder, site.fetch, new Set(), undefined, "https://site.example")
  assert.deepEqual(failed.map(({ path: file }) => file), ["aircraft/one.yaml"])
  assert.equal(fs.statSync(path.join(folder, "aircraft/one.yaml")).isDirectory(), true)
  assert.equal(state.files["aircraft/one.yaml"]?.start, hashOf(profile("One")))
})

test("a sources.json with no entry the extension reads, as one of a new shape, throws, and the folder stays as it was", async (t) => {
  const folder = tempFolder(t)
  const site = fakeSite()
  site.publish({ "aircraft/one.yaml": profile("One") })
  await stayCurrent(folder, site.fetch, new Set(), undefined, "https://site.example")
  for (const body of [[{ path: "aircraft/one.yaml", hash: hashOf(profile("One")) }], {}, { "../outside.yaml": hashOf("x") }]) {
    const listed: Fetch = async () => Response.json(body)
    await assert.rejects(stayCurrent(folder, listed, new Set(), undefined, "https://site.example"), /names no file/)
  }
  assert.equal(read(folder, "aircraft/one.yaml"), profile("One"))
  assert.deepEqual(Object.keys(readState(folder)?.files ?? {}), ["aircraft/one.yaml"])
})

test("the start a file had before Bring in keeps its copy, until a new start ends the note", async (t) => {
  const folder = tempFolder(t)
  const site = fakeSite()
  site.publish({ "aircraft/one.yaml": profile("One") })
  await stayCurrent(folder, site.fetch, new Set(), undefined, "https://site.example")
  const before = hashOf(profile("One", "# before Bring in\n"))
  keepVersion(folder, before, profile("One", "# before Bring in\n"))
  const state = readState(folder)!
  state.files["aircraft/one.yaml"] = { start: hashOf(profile("One")), merged: { from: hashOf("the author's text"), start: before } }
  writeState(folder, state)
  await stayCurrent(folder, site.fetch, new Set(), undefined, "https://site.example")
  assert.equal(readVersion(folder, before), profile("One", "# before Bring in\n"))
  // The author's own submission goes live, and its version becomes the start, which ends the note.
  write(folder, "aircraft/one.yaml", profile("One", "# the author's fix\n"))
  site.publish({ "aircraft/one.yaml": profile("One", "# the author's fix\n") })
  const { state: after } = await stayCurrent(folder, site.fetch, new Set(), undefined, "https://site.example")
  assert.deepEqual(after.files["aircraft/one.yaml"], { start: hashOf(profile("One", "# the author's fix\n")) })
  assert.equal(readVersion(folder, before), null)
})

test("the version the author's own submission put live, or the one they opened, becomes the start of a file they changed since", () => {
  const sent = hashOf(profile("One", "# the author's fix\n"))
  const opened = hashOf(profile("Two", "# Kai's fix\n"))
  const moves = plan(
    { "aircraft/one.yaml": sent, "aircraft/two.yaml": opened, "aircraft/three.yaml": hashOf("newest") },
    {
      "aircraft/one.yaml": { start: hashOf(profile("One")), sent },
      "aircraft/two.yaml": { start: hashOf(profile("Two")), opened: { submission: "abc", hash: opened } },
      "aircraft/three.yaml": { start: hashOf("started"), sent: hashOf("sent") },
    },
    { "aircraft/one.yaml": hashOf("edited since"), "aircraft/two.yaml": hashOf("edited since too"), "aircraft/three.yaml": hashOf("edited") },
    new Set(),
  )
  assert.deepEqual(moves, [
    { kind: "adopt", path: "aircraft/one.yaml", hash: sent },
    { kind: "adopt", path: "aircraft/two.yaml", hash: opened },
  ])
})
