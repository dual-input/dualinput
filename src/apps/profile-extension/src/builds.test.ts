// Tests which of a module's importers "Remove local bundle" offers, and which files the extension takes for profiles
// and modules (record/areas/profiles/03-the-extension.md, "Building on save").
//
//   node --test src/apps/profile-extension/src/builds.test.ts

import assert from "node:assert/strict"
import { test } from "node:test"

import { type Build, Builds, kindOf } from "./builds.ts"

const BARON = "file:///c%3A/dualinput/profiles/aircraft/bksq-baronpro.yaml"
const BONANZA = "file:///c%3A/dualinput/profiles/aircraft/bksq-bonanzapro.yaml"
const KFC = "file:///c%3A/dualinput/profiles/modules/kfc-150.yaml"
const HASH = "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f809"
const BUILT = new Date(2026, 10, 22, 14, 32, 5).toISOString()

function build(fields: Partial<Build>): Build {
  return { profile: BARON, trigger: BARON, hash: null, errors: 0, builtAt: null, bundle: null, ...fields }
}

function builds(...list: Build[]): Builds {
  const all = new Builds()
  for (const one of list) all.record(one)
  return all
}

test("of a module's importers, only those with a bundle in the local folder are offered for removal", () => {
  const all = builds(build({ profile: BONANZA, trigger: KFC, errors: 3 }), build({ hash: HASH, builtAt: BUILT }))
  assert.deepEqual(
    all.bundled([BARON, BONANZA, "file:///c%3A/dualinput/profiles/aircraft/bksq-staging.yaml"]).map((one) => one.profile),
    [BARON],
  )
})

test("a profile's latest build decides, so one whose bundle was removed is offered no more", () => {
  const all = builds(build({ hash: HASH, builtAt: BUILT }), build({}))
  assert.deepEqual(all.bundled([BARON]), [])
})

test("a file is a profile or a module by its folder, as the language's patterns take it", () => {
  assert.equal(kindOf("/c:/dualinput/profiles/aircraft/bksq-baronpro.yaml"), "profile")
  assert.equal(kindOf("/c:/dualinput/Profiles/Modules/kfc-150.YAML"), "module")
  assert.equal(kindOf("C:\\dualinput\\profiles\\aircraft\\bksq-baronpro.yaml"), "profile")
  assert.equal(kindOf("/c:/dualinput/profiles/aircraft/nested/bksq-baronpro.yaml"), null)
  assert.equal(kindOf("/c:/dualinput/profiles/modules/garmin/gns-430.yaml"), "module")
  assert.equal(kindOf("/c:/dualinput/profiles/modules/garmin/old/gns-430.yaml"), "module")
  assert.equal(kindOf("/c:/dualinput/.github/workflows/ci.yaml"), null)
})
