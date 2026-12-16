// How a signature is rolled and read back. A person's hand comes from their account's ID alone until they make one, so
// anything that changes what an ID rolls changes how people sign on every profile they ever worked on.

import assert from "node:assert/strict"
import { test } from "node:test"

import { BENDS, COLORS, handFrom, handOf, HANDWRITINGS, roll } from "../src/hand.ts"
import type { Bend } from "../src/hand.ts"
import { stroke, UNDERLINES } from "../src/stroke.ts"

const IDS = Array.from({ length: 400 }, (_, at) => (at * 2654435761).toString(16))

test("an account's ID rolls the same hand each time, and these three roll the hands they always have", () => {
  for (const id of IDS) assert.deepEqual(handOf(id, "Marta"), handOf(id, "Marta"))
  // A change here means people who never made a signature sign differently from now on, on every profile. Ask before making one.
  assert.deepEqual(
    ["3f9c2a1b7d40e586", "a1a1a1a1a1a1a1a1", "0"].map((id) => handOf(id, "Marta")),
    [
      { handwriting: "homemade-apple", slant: -20, tilt: 6, width: 98, spacing: 5, underline: "line", color: "blue" },
      { handwriting: "nothing-you-could-do", slant: 21, tilt: 1, width: 102, spacing: 4, underline: "loop", color: "blue" },
      { handwriting: "herr-von-muellerhoff", slant: 4, tilt: 5, width: 105, spacing: 4, underline: "swoosh", color: "blue" },
    ],
  )
})

test("every roll is a hand the picker can show, and reads back as it was saved", () => {
  for (const name of ["Marta", "TOGA", "Ivan_II", "xX_Viper_Xx", "Аня"]) {
    for (const id of IDS) {
      const hand = handOf(id, name)
      for (const bend of Object.keys(BENDS) as Bend[]) assert.ok(hand[bend] >= BENDS[bend].min && hand[bend] <= BENDS[bend].max, `${bend} ${hand[bend]}`)
      assert.ok(hand.spacing >= HANDWRITINGS[hand.handwriting].tight)
      assert.deepEqual(handFrom(JSON.parse(JSON.stringify(hand))), hand)
    }
  }
})

test("a name is never rolled a handwriting that misreads it, and always has at least two", () => {
  const rolled = (name: string) => new Set(Array.from({ length: 400 }, () => roll(name).handwriting))
  for (const name of ["TOGA", "MD-11 Mike", "N737BW"]) assert.deepEqual([...rolled(name)].sort(), ["la-belle-aurore", "nothing-you-could-do", "reenie-beanie"])
  assert.ok(!rolled("Tomasz").has("homemade-apple"), "its T reads as a J")
  assert.equal(rolled("IVAN_99").size, 2)
  assert.equal(rolled("Leo").size, 8)
})

test("a new name changes a person's hand only when their handwriting misreads it", () => {
  for (const id of IDS) {
    const hand = handOf(id, "Leo")
    assert.deepEqual(handOf(id, "Emma"), hand)
    const loud = handOf(id, "LEO")
    if (loud.handwriting === hand.handwriting) assert.deepEqual(loud, hand)
    assert.equal(loud.color, hand.color)
  }
})

test("a saved hand with anything this version doesn't know reads as none", () => {
  const hand = handOf("3f9c", "Marta")
  for (const wrong of [null, "zeyada", {}, { ...hand, handwriting: "toString" }, { ...hand, color: "green" }, { ...hand, underline: "wave" }, { ...hand, slant: 90 }, { ...hand, width: 100.5 }, { ...hand, tilt: "5" }, { ...hand, spacing: undefined }]) {
    assert.equal(handFrom(wrong), undefined, JSON.stringify(wrong))
  }
  assert.deepEqual(handFrom({ ...hand, later: true }), hand, "a field a later version adds is left out")
})

test("each stroke is an outline that differs from name to name, and none draws nothing", () => {
  for (const underline of Object.keys(UNDERLINES) as (keyof typeof UNDERLINES)[]) {
    const drawn = stroke(underline, "Marta", 120, 30)
    assert.equal(drawn, stroke(underline, "Marta", 120, 30))
    if (underline === "none") assert.equal(drawn, "")
    else {
      assert.match(drawn, /^M[-\d. L]+Z$/)
      assert.notEqual(drawn, stroke(underline, "Theo", 120, 30))
    }
  }
})

test("each color has a version for a light page and one for a dark one", () => {
  for (const { onLight, onDark } of Object.values(COLORS)) for (const color of [onLight, onDark]) assert.match(color, /^#[0-9a-f]{6}$/)
})
