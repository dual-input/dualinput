import assert from "node:assert/strict"
import { test } from "node:test"

import type { Spot } from "../../../../engines/messages/ts/go-to/Spot.ts"
import { saidWords, whereWords } from "../words.ts"

const PARKED: Spot = { lat: 37.620144, lon: -122.396131, on_ground: true, engines: false, livery: "N515MR" }

test("where the pilot flying is: on the ground with their engines off or running, or in the air", () => {
  assert.equal(whereWords(PARKED), "On the ground, engines off")
  assert.equal(whereWords({ ...PARKED, engines: true }), "On the ground, engines running")
  assert.equal(whereWords({ ...PARKED, on_ground: false, engines: true }), "In the air")
  assert.equal(whereWords(null), "Hasn't loaded a flight yet")
})

test("Join says where it starts the flight, or which step failed", () => {
  const said = (now: boolean, outcome: Parameters<typeof saidWords>[0]["outcome"]) => saidWords({ n: 1, now, aircraft: "Baron 58P", outcome }, "James")
  assert.deepEqual(said(true, { as: "set-up" }), { text: "Starting your flight where James is" })
  assert.deepEqual(said(false, { as: "set-up" }), { text: "Departure set. Start the flight when you're ready." })
  assert.deepEqual(said(true, { as: "failed", step: "spot" }), { text: "Join couldn't set your departure. Try again, or start the flight yourself.", level: "error" })
})
