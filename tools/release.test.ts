import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"

import { type Commit, nextVersion, parseCommit, setVersion } from "./lib/changes.ts"
import { draftComment, writerPrompt } from "./lib/notes.ts"
import { ROOT } from "./lib/repo.ts"

const commit = (title: string, body = ""): Commit => parseCommit("0".repeat(40), title, body)

test("a conventional title gives its type, and a non-conventional one none", () => {
  assert.equal(commit("feat(go-to): let the pilot monitoring pick the spot").type, "feat")
  assert.equal(commit("fix: hold a pending write").type, "fix")
  assert.equal(commit("The build log: CI's first run").type, null)
  assert.equal(commit("feat(sync)!: drop level 1").breaking, true)
  assert.equal(commit("refactor(core): split the edge", "BREAKING CHANGE: the bench socket moved").breaking, true)
})

test("the next version follows the most a commit since the last release calls for", () => {
  assert.equal(nextVersion("0.1.0", [commit("docs(build): a log entry")]), null)
  assert.equal(nextVersion("0.1.0", [commit("fix(sync): x"), commit("chore: y")]), "0.1.1")
  assert.equal(nextVersion("0.1.3", [commit("fix(sync): x"), commit("feat(go-to): y")]), "0.2.0")
  assert.equal(nextVersion("0.2.1", [commit("feat(core)!: x")]), "0.3.0")
  assert.equal(nextVersion("1.2.3", [commit("feat(core)!: x")]), "2.0.0")
  assert.equal(nextVersion("1.2.3", [commit("perf(core): x")]), "1.2.4")
})

test("the writer gets the notes already written only when there are some", () => {
  assert.doesNotMatch(writerPrompt("0.4.0", "", ""), /<notes>/)
  assert.match(writerPrompt("abc", "## Pilots\n\n- Fixed x.", ""), /commits in abc\.\.HEAD[^]*<notes>\n## Pilots\n\n- Fixed x\.\n<\/notes>/)
})

test("a draft's comment lists what it left out and couldn't confirm, and always says where to edit the notes", () => {
  const draft = { readCommits: true, notes: "", leftOut: ["The tray icon is sharper."], unsure: [], changed: [] }
  assert.match(draftComment(draft), /^\*\*Left out of the notes\*\*\n\n- The tray icon is sharper\.\n\nThe description is what gets published/)
  assert.match(draftComment({ ...draft, leftOut: [] }), /^The description is what gets published/)
})
test("a bump writes the version into the three Cargo.toml files, our crates in the three Cargo.lock files, and stamp.ts", () => {
  const files = ["Cargo.toml", "src/apps/desktop/Cargo.toml", "src/apps/mcp-server/Cargo.toml", "Cargo.lock", "src/apps/desktop/Cargo.lock", "src/apps/mcp-server/Cargo.lock", "src/engines/messages/ts/stamp.ts"]
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "dualinput-version-"))
  try {
    for (const f of files) {
      fs.mkdirSync(path.dirname(path.join(copy, f)), { recursive: true })
      fs.copyFileSync(path.join(ROOT, f), path.join(copy, f))
    }
    const before = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(copy, f), "utf8")]))
    setVersion(/^version = "([^"]+)"/m.exec(before["src/apps/desktop/Cargo.toml"]!)![1]!, "9.8.7", copy)
    const after = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(copy, f), "utf8")]))
    assert.match(after["Cargo.toml"]!, /\[workspace\.package\]\nversion = "9\.8\.7"/)
    assert.match(after["src/apps/desktop/Cargo.toml"]!, /\nversion = "9\.8\.7"/)
    assert.match(after["src/apps/mcp-server/Cargo.toml"]!, /\nversion = "9\.8\.7"/)
    assert.match(after["src/engines/messages/ts/stamp.ts"]!, /VERSION = "9\.8\.7"/)
    // A crate from crates.io keeps its version, whatever it is, and each of ours takes the new one.
    for (const lock of ["Cargo.lock", "src/apps/desktop/Cargo.lock", "src/apps/mcp-server/Cargo.lock"]) {
      const entries = (text: string) => text.split(/(?=\n\[\[package\]\]\n)/).slice(1)
      const was = entries(before[lock]!)
      const now = entries(after[lock]!)
      assert.equal(now.length, was.length)
      for (const [i, entry] of now.entries()) {
        if (/\nsource = /.test(entry)) assert.equal(entry, was[i])
        else assert.match(entry, /\nversion = "9\.8\.7"\n/)
      }
    }
  } finally {
    fs.rmSync(copy, { recursive: true, force: true })
  }
})
