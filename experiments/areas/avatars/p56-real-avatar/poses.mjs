/*
 * What p56's people are told to do, and the numbers that tell them: build.mjs writes these names into the package, and
 * run.mjs sets them in the sim.
 */

import { about, multiply, X, Y, Z } from "./skeleton.mjs"

export const PACKAGE = "dualinput-p56-avatars"
export const NAME = "DUALINPUT_P56"

/** Every person hears the same numbers, so a row of them shows which ways of turning a bone work. */
export const VARIABLES = ["ARM_X", "ARM_Y", "ARM_Z", "ELBOW", "FINGERS", "GRID"].map((v) => `L:${NAME}_${v}`)

/** Each a person in the row, left to right as you look at them, and what it would show. */
export const PEOPLE = {
  PLAIN: "one animation for each bone, as our stick figure has: can one of the sim's bones follow a number at all?",
  STACK: "three animations on the upper arm, one for each axis: does the sim add them up?",
  LAYERS: "three layers of the sim's own animation graph on the upper arm: does it add those up?",
  RIG: "our own copy of the skeleton in place of the sim's: do the clothes still find it?",
  HELPERS: "that copy with two more joints above the upper arm, one for each axis: does the sim take them?",
  GRID: "one long animation that holds every direction of the upper arm: is that exact enough?",
  SLOT: "built as one person, and written over with another before the sim first needs it: who shows up?",
}

export const SIDE = 90 // degrees the upper arm goes either way about each axis
export const ELBOW = 130
const SPAN = 2 * SIDE + 1

/** The frame of GRID's animation that points the arm this way. Every other row runs backward, so neighbors stay neighbors. */
export const gridFrame = (yaw, pitch) => { const row = Math.round(pitch) + SIDE, col = Math.round(yaw) + SIDE; return row * SPAN + (row % 2 ? SPAN - 1 - col : col) }
export const GRID_FRAMES = SPAN * SPAN
/** And the other way round: what a frame holds. */
export const gridTurn = (frame) => { const row = Math.floor(frame / SPAN), col = frame % SPAN; return { pitch: row - SIDE, yaw: (row % 2 ? SPAN - 1 - col : col) - SIDE } }

/** The upper arm's turn from its parent, with the three axes in either order, about the bone's own axes. */
export const armTurn = (rest, { x = 0, y = 0, z = 0 }, order = "xyz") => [...order].reduce((q, a) => multiply(q, about({ x: X, y: Y, z: Z }[a], { x, y, z }[a])), rest)

/** What they do, one after another. Two axes at once tell whether turns add up, and in which order. */
export const POSES = [
  { name: "rest" },
  { name: "elbow", elbow: 90 },
  { name: "arm-x", x: 60 },
  { name: "arm-y", y: 60 },
  { name: "arm-z", z: 60 },
  { name: "arm-x-and-z", x: 60, z: 60 },
  { name: "arm-x-and-y", x: 60, y: 60 },
  { name: "fist", elbow: 90, fingers: 1 },
]
export const numbers = ({ x = 0, y = 0, z = 0, elbow = 0, fingers = 0 }) => [x, y, z, elbow, fingers, gridFrame(z, x)]
