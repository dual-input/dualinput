// The room under the checklist settles however the engine rounds it, since a room that never does takes the whole EFB app
// off the screen.

import assert from "node:assert/strict"
import test from "node:test"

import { roomUnder } from "../src/session/fold-room.ts"

const RANGE = 260

/** Measures and renders as use-card-fold.ts does, until a render leaves the room as it was, where the page with room reads `off` pixels longer than without. */
function settle(natural: number, off: number): { room: number; renders: number } {
  let room = 0
  for (let renders = 0; renders < 50; renders++) {
    const next = roomUnder(natural + (room ? off : 0), RANGE, room)
    if (next === room) return { room, renders }
    room = next
  }
  throw new Error(`the room never settled for a page ${natural}px past its box, read ${off}px off with room`)
}

test("the room settles in two renders at every length, though the page reads a pixel off once it has room", () => {
  for (const off of [-1, 0, 1]) {
    for (let natural = -5; natural < RANGE + 20; natural++) assert.ok(settle(natural, off).renders <= 2, `${natural}px past, ${off}px off`)
  }
})

test("the room covers what the list lacks of the fold, and never more than a pixel over", () => {
  assert.equal(settle(60, 0).room, 200)
  // The two readings MSFS 2024 gave one list, which went between 252 and 251 for good.
  assert.equal(settle(8, 1).room, 252)
  assert.equal(settle(9, -1).room, 252)
})

test("a list that fits, or runs past by the whole fold, takes no room", () => {
  assert.equal(settle(0, 0).room, 0)
  assert.equal(settle(1, 0).room, 0)
  assert.equal(settle(RANGE, 0).room, 0)
  // One that came to fit, as its items went, gives its room back.
  assert.equal(roomUnder(-40, RANGE, 200), 0)
})
