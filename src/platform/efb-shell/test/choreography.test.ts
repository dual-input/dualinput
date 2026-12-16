// The figure's stop motion: the directions its head snaps to, and the beats a motion goes through.

import assert from "node:assert/strict"
import { test } from "node:test"

import { snapLook } from "../../../packages/crew/src/heads/held.ts"
import type { V } from "../../../packages/crew/src/heads/trace.ts"
import { beatAt, MOTIONS } from "../src/figure/choreography.ts"

const GRID = { step: 20, slack: 0.2 }
const FRONT: V = [0, 0, 1]
/** The direction so many degrees to the viewer's right and up. */
const toward = (right: number, up: number): V => {
  const [x, y] = [(right * Math.PI) / 180, (up * Math.PI) / 180]
  return [Math.sin(x) * Math.cos(y), Math.sin(y), Math.cos(x) * Math.cos(y)]
}
const near = (a: V, b: V) => a.every((part, at) => Math.abs(part - b[at]!) < 1e-9)

test("a look holds until the cursor has gone well past halfway to the next direction, then snaps onto it", () => {
  assert.equal(snapLook(toward(13, 0), FRONT, GRID), FRONT)
  assert.ok(near(snapLook(toward(15, 0), FRONT, GRID), toward(20, 0)))
  assert.ok(near(snapLook(toward(-33, 18), FRONT, GRID), toward(-40, 20)))
})

test("a cursor resting between two directions doesn't flip a look back and forth", () => {
  const right = snapLook(toward(15, 0), FRONT, GRID)
  assert.equal(snapLook(toward(9, 0), right, GRID), right)
  assert.equal(snapLook(toward(11, 0), right, GRID), right)
})

test("a refusal goes through its beats and is then over, and a held pose never is", () => {
  const [freezes, drops, folds] = MOTIONS.slumps
  assert.equal(beatAt(MOTIONS.slumps, 0), freezes)
  assert.equal(beatAt(MOTIONS.slumps, freezes!.hold), drops)
  assert.equal(beatAt(MOTIONS.slumps, freezes!.hold + drops!.hold), folds)
  assert.equal(beatAt(MOTIONS.slumps, freezes!.hold + drops!.hold + folds!.hold), undefined)
  assert.equal(beatAt(MOTIONS.crouches, 60_000), MOTIONS.crouches[0])
})
