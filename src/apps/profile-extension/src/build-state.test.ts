// Tests what the status island says of a profile's build: whether the sim runs the bundle in the local folder,
// is loading it, or runs another, and why, and a failed or missing build.
//
//   node --test src/apps/profile-extension/src/build-state.test.ts

import assert from "node:assert/strict"
import { test } from "node:test"

import { buildState, builtTime, LOADING_MS } from "./build-state.ts"
import type { BuildView } from "../panel/src/view.ts"

const PINNED = "1a2b3c4".padEnd(64, "0")
const SAVED = "7c9e01f".padEnd(64, "0")
const BUILT = Date.parse("2026-11-27T13:32:05.000Z")
const build = (rest: Partial<BuildView>): BuildView => ({ hash: PINNED, errors: 0, builtAt: new Date(BUILT).toISOString(), building: false, sim: PINNED, why: null, ...rest })

test("the bundle the sim runs is in the sim, by its short hash", () => {
  assert.deepEqual(buildState(build({}), BUILT), { kind: "in-sim", hash: "1a2b3c4" })
})

test("a save's build is building until it's done, whatever the build before it left, and shows no time", () => {
  for (const before of [build({}), build({ errors: 2 }), build({ hash: null, builtAt: null }), build({ sim: null })]) {
    assert.deepEqual(buildState({ ...before, building: true }, BUILT + 60_000), { kind: "building" })
    assert.equal(builtTime({ ...before, building: true }), null)
  }
})

test("a save the sim doesn't run yet is loading for 10s from its build, with no hash as while it built, then not in the sim", () => {
  const saved = build({ hash: SAVED })
  assert.deepEqual(buildState(saved, BUILT + 3_000), { kind: "loading", until: BUILT + LOADING_MS })
  assert.deepEqual(buildState(saved, BUILT + LOADING_MS), { kind: "not-in-sim", hash: "7c9e01f", why: null })
})

test("a save the sim doesn't run says why once its 10s have passed, where Dual Input knows", () => {
  const why = { kind: "unreadable", error: "`O` isn't a name" } as const
  const refused = build({ hash: SAVED, why })
  assert.equal(buildState(refused, BUILT + 3_000).kind, "loading", "a Dual Input of another build may yet load it")
  assert.deepEqual(buildState(refused, BUILT + LOADING_MS), { kind: "not-in-sim", hash: "7c9e01f", why })
  const other = { kind: "other-build", version: "0.2.0" } as const
  assert.deepEqual(buildState(build({ hash: SAVED, why: other }), BUILT + LOADING_MS), { kind: "not-in-sim", hash: "7c9e01f", why: other })
})

test("between two loads, as through a save's reload, the sim runs no bundle, which reads as loading", () => {
  assert.equal(buildState(build({ hash: SAVED, sim: "" }), BUILT + 3_000).kind, "loading")
  assert.equal(buildState(build({ hash: SAVED, sim: "" }), BUILT + LOADING_MS).kind, "not-in-sim")
})

test("outside the session's flight a bundle is built, with no word of a sim", () => {
  assert.deepEqual(buildState(build({ sim: null }), BUILT), { kind: "built", hash: "1a2b3c4" })
})

test("a failed build says whether the sim runs the older bundle it left, and shows no time", () => {
  assert.deepEqual(buildState(build({ errors: 2 }), BUILT), { kind: "failed", errors: 2, older: true })
  assert.deepEqual(buildState(build({ errors: 1, hash: null, builtAt: null }), BUILT), { kind: "failed", errors: 1, older: false })
  assert.deepEqual(buildState(build({ errors: 2, sim: SAVED }), BUILT), { kind: "failed", errors: 2, older: false })
  assert.equal(builtTime(build({ errors: 2 })), null)
})

test("no bundle and no errors is not built yet", () => {
  assert.deepEqual(buildState(build({ hash: null, builtAt: null }), BUILT), { kind: "not-built" })
  assert.equal(builtTime(build({ hash: null, builtAt: null })), null)
})

test("a build's time reads as the author's local hours and minutes", () => {
  const local = new Date(BUILT)
  assert.equal(builtTime(build({})), `${String(local.getHours()).padStart(2, "0")}:${String(local.getMinutes()).padStart(2, "0")}`)
})
