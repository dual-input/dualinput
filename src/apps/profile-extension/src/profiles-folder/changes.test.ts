// Tests what the Dual Input panel shows of each changed file: where it stands, in its order of what holds first, the
// lines it changes against the version it started from, its clashes, and its name and maker
// (record/areas/profiles/09-getting-and-submitting.md, "Staying current", "Submitting", and "When a profile changed while
// you worked"). The people, Mia and Kai, and every address are made up.
//
//   node --test src/apps/profile-extension/src/profiles-folder/changes.test.ts

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Waiting } from "./bot.ts"
import { changedFile, clashesIn, type Facts, nameAndMaker, standing } from "./changes.ts"
import { lineChanges } from "./lines.ts"
import { hashOf } from "./site.ts"

const STARTED = "maker: Black Square\nname: Baron 58P Professional\nstatus: partial\nentries:\n  fuel:\n    name: Fuel selector\n"
const EDITED = `${STARTED}  battery:\n    name: Battery\n`
const LIVE = hashOf(STARTED)
const CARD = "https://discord.com/channels/0/1/2"
const PULL = "https://github.com/dual-input/profiles/pull/7"

/** The Baron's profile, edited since it started from the live version, unless `rest` says otherwise. */
function facts(rest: Partial<Facts> = {}): Facts {
  const text = rest.text ?? EDITED
  return { path: "aircraft/bksq-baronpro.yaml", text, hash: hashOf(text), start: { hash: LIVE, text: STARTED }, live: LIVE, errors: 0, record: { start: LIVE }, ...rest }
}

/** A submission of the Baron's profile on the Waiting list, someone else's unless `rest` says otherwise. */
function waiting(rest: Partial<Waiting> = {}): Waiting {
  return { submission: "s1", file: "aircraft/bksq-baronpro.yaml", paths: [], submitter: "Mia", card: CARD, stage: "waiting", pullRequest: PULL, mine: false, ...rest }
}

const CLASH = "<<<<<<< Yours\n    name: Main battery\n=======\n    name: Battery 1\n>>>>>>> Live version (Mia's changes)\n"

test("an unchanged file isn't listed, and an edited one shows its lines, its name and maker, and that it's ready", () => {
  assert.equal(changedFile(facts({ text: STARTED }), [], []), null)
  assert.deepEqual(changedFile(facts(), [], []), {
    path: "aircraft/bksq-baronpro.yaml",
    kind: "profile",
    name: "Baron 58P Professional",
    maker: "Black Square",
    fresh: false,
    added: 2,
    removed: 0,
    stands: { kind: "changed" },
  })
})

test("a new file is fresh, and counts every line as added", () => {
  const file = changedFile(facts({ path: "modules/new_radio.yaml", text: "name: New Radio\nmaker: none\n", start: null, live: null, record: undefined }), [], [])
  assert.deepEqual([file?.kind, file?.name, file?.maker, file?.fresh, file?.added, file?.removed], ["module", "New Radio", null, true, 2, 0])
})

test("a file stands where the first that holds says: clashes, errors, someone else's submission, the author's own, a live version that moved on", () => {
  const movedOn = facts({ live: hashOf("a newer version") })
  const clashing = facts({ text: `${STARTED}  battery:\n${CLASH}` })
  assert.deepEqual(standing({ ...clashing, errors: 1 }, [waiting()], []), { kind: "clashes", count: 1 })
  assert.deepEqual(standing({ ...movedOn, errors: 2 }, [waiting()], []), { kind: "errors", count: 2 })
  assert.deepEqual(standing(movedOn, [waiting()], ["Kai"]), { kind: "taken", submitter: "Mia", card: CARD, opened: false })
  assert.deepEqual(standing(facts({ record: { start: LIVE, opened: { submission: "s1", hash: hashOf(EDITED) } } }), [waiting()], []), { kind: "taken", submitter: "Mia", card: CARD, opened: true })
  assert.deepEqual(standing(movedOn, [waiting({ submission: "s2", file: "aircraft/asobo-c172sp.yaml" })], ["Kai"]), { kind: "moved-on", by: ["Kai"] })
  assert.deepEqual(standing(movedOn, [], []), { kind: "moved-on", by: [] })
})

test("the author's own submission shows its stage, card, and pull request, and whether they changed the file since they sent it", () => {
  const own = waiting({ mine: true, stage: "checking" })
  assert.deepEqual(standing(facts({ record: { start: LIVE, sent: hashOf(EDITED) } }), [own], []), { kind: "submitted", card: CARD, pullRequest: PULL, stage: "checking", since: false })
  assert.deepEqual(standing(facts({ record: { start: LIVE, sent: hashOf("what they sent before") } }), [own], []), { kind: "submitted", card: CARD, pullRequest: PULL, stage: "checking", since: true })
})

test("an outdated submission shows so until the author brings in the live version's changes, then reads as ready to send again", () => {
  const outdated = waiting({ mine: true, stage: "outdated" })
  const before = facts({ live: hashOf("the core team's change"), record: { start: LIVE, sent: hashOf(EDITED) } })
  assert.deepEqual(standing(before, [outdated], []), { kind: "submitted", card: CARD, pullRequest: PULL, stage: "outdated", since: false })
  const brought = facts({ text: `${EDITED}# the core team's change\n`, record: { start: LIVE, sent: hashOf(EDITED) } })
  assert.deepEqual(standing(brought, [outdated], []), { kind: "changed" })
})

test("a clash counts once its three markers close, as the build's `conflict` errors count them, and the first's line is where it opens", () => {
  assert.deepEqual(clashesIn(`a: 1\n${CLASH}b: 2\n${CLASH}`), { count: 2, first: 1 })
  assert.deepEqual(clashesIn(CLASH.replaceAll("\n", "\r\n")), { count: 1, first: 0 })
  // A lone marker, or one of 8 signs, is no clash, and the build reports it as YAML's error.
  assert.deepEqual(clashesIn("<<<<<<< Yours\nname: x\n"), { count: 0, first: null })
  assert.deepEqual(clashesIn("<<<<<<<< Yours\n=======\n>>>>>>>\n"), { count: 0, first: null })
})

test("a line changed in place counts as one out and one in, against either line ending", () => {
  assert.deepEqual(lineChanges("a\nb\nc\n", "a\nb\nc\n"), { added: 0, removed: 0 })
  assert.deepEqual(lineChanges("a\nb\nc\n", "a\nB\nc\n"), { added: 1, removed: 1 })
  assert.deepEqual(lineChanges("a\nb\nc\n", "a\nc\n"), { added: 0, removed: 1 })
  assert.deepEqual(lineChanges("a\nc\n", "a\nb\nb2\nc\nd\n"), { added: 3, removed: 0 })
  assert.deepEqual(lineChanges("", "a\nb\n"), { added: 2, removed: 0 })
  assert.deepEqual(lineChanges("a\r\nb\r\n", "a\nb\n"), { added: 0, removed: 0 })
  assert.deepEqual(lineChanges("x\na\ny\nb\nz\n", "a\nq\nb\nr\n"), { added: 2, removed: 3 })
})

test("a name and a maker read with their quotes and comments left off, and `maker: none` names no maker", () => {
  assert.deepEqual(nameAndMaker("maker: 'Asobo' # the sim's own\nname: \"Cessna 172 Skyhawk\"\n"), { name: "Cessna 172 Skyhawk", maker: "Asobo" })
  assert.deepEqual(nameAndMaker("name: Fuel\nmaker: none\nentries:\n  pump:\n    name: Pump\n"), { name: "Fuel", maker: null })
  assert.deepEqual(nameAndMaker("entries:\n  pump:\n    name: Pump\n"), { name: null, maker: null })
})
