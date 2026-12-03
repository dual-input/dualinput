// Tests Run following the cursor in the extension: a move tells the server where the cursor is once it has rested
// `SETTLE`, only while the panel shows Run, and a move still settling is dropped when told to stop
// (record/areas/profiles/04-the-extension-in-the-sim.md, "Run"). The server decides what Run shows, which
// tools/profile-builder/src/serve/tests/sim.rs tests.
//
//   node --test src/apps/profile-extension/src/follow.test.ts

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Command } from "./bridge.ts"
import { type Cursor, FOLLOW, Follow, SETTLE, type Timer } from "./follow.ts"

/** A timer that runs what's due as a test moves its clock on. */
class FakeTimer implements Timer {
  now = 0
  private due: { at: number; run: () => void }[] = []

  after(ms: number, run: () => void): () => void {
    const timer = { at: this.now + ms, run }
    this.due.push(timer)
    return () => {
      this.due = this.due.filter((t) => t !== timer)
    }
  }

  pass(ms: number): void {
    this.now += ms
    const ran = this.due.filter((t) => t.at <= this.now)
    this.due = this.due.filter((t) => t.at > this.now)
    for (const timer of ran) timer.run()
  }
}

/** A follow over a panel that shows Run while `run.shows` is true, and the commands it sent. */
function following() {
  const timer = new FakeTimer()
  const sent: Command[] = []
  const run = { shows: true }
  const follow = new Follow({ showsRun: () => run.shows, execute: (command) => sent.push(command) }, timer)
  return { follow, timer, sent, run }
}

const URI = "file:///c%3A/profiles/aircraft/bksq-baronpro.yaml"
const at = (line: number, character = 4): Cursor => ({ uri: URI, line, character })
const told = (line: number, character = 4): Command => ({ command: FOLLOW, arguments: [URI, { line, character }] })

test("a cursor that rests tells the server where it is once, after it settles", () => {
  const { follow, timer, sent } = following()
  follow.moved(at(12))
  timer.pass(SETTLE - 1)
  assert.deepEqual(sent, [])
  timer.pass(1)
  assert.deepEqual(sent, [told(12)])
  timer.pass(SETTLE * 5)
  assert.deepEqual(sent, [told(12)])
})

test("arrowing through a file tells the server only where the cursor stops", () => {
  const { follow, timer, sent } = following()
  for (const line of [12, 13, 14, 15]) {
    follow.moved(at(line))
    timer.pass(SETTLE / 2)
  }
  assert.deepEqual(sent, [])
  timer.pass(SETTLE / 2)
  assert.deepEqual(sent, [told(15)])
})

test("while the panel shows anything but Run, a move tells the server nothing", () => {
  const { follow, timer, sent, run } = following()
  run.shows = false
  follow.moved(at(12))
  timer.pass(SETTLE)
  assert.deepEqual(sent, [])
})

test("a panel that leaves Run while the cursor settles tells the server nothing", () => {
  const { follow, timer, sent, run } = following()
  follow.moved(at(12))
  run.shows = false
  timer.pass(SETTLE)
  assert.deepEqual(sent, [])
})

test("a lens or a command that opens the panel, or another editor becoming active, drops a move still settling", () => {
  const { follow, timer, sent } = following()
  follow.moved(at(12))
  timer.pass(SETTLE / 2)
  follow.stop()
  timer.pass(SETTLE)
  assert.deepEqual(sent, [])
  follow.moved(at(20, 0))
  timer.pass(SETTLE)
  assert.deepEqual(sent, [told(20, 0)])
})
