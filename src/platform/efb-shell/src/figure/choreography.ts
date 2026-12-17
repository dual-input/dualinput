// The pilot's figure in stop motion, with Reduce motion on: its poses and how long each holds, for standing-figure.tsx,
// and for portrait.tsx at the end. They're posed by hand rather than taken from the eased motion, whose in-betweens and even
// timing read as a low frame rate, but the acting is the eased motion's, so it's the same character in both
// (record/areas/interface/decisions.md, "Reduce motion stops every transition, and the figures move in held poses"). It
// follows the cursor and answers Host, the code field, and Join, and has none of the eased motion's impatience, whose small
// gestures read as jitter in stop motion.
//
// A motion is one clear shape, or a few, that snap in and out. No shape sits halfway to another, and none takes the figure
// far: its feet stay planted, since a head that goes much past its own width in one step reads as a cut to another picture.
// Getting up after a refusal is that far, and reads as a cut on purpose, since the pilot has moved on (user, 2026-12-16).

import { add, scale, SPEC, unit } from "@dualinput/crew/trace"
import type { V } from "@dualinput/crew/trace"

import { CHEST_UP, FEET, FOOT, HANDS_ON_HIPS, HEAD_UP, HIPS_UP } from "./standing-pose.ts"
import type { Pose } from "./standing-pose.ts"

/**
 * A pose, in the figure's own frame: x out to the viewer's right, y up, and z the way it faces, in meters, with angles in
 * radians. Its feet are on the floor.
 */
export type Stance = {
  /** The hips, from where they stand. */
  hips?: V
  /** The upper body about the hips, forward. */
  bend?: number
  /** How far the chest and the head rise off the hips. */
  lift?: number
  /** The head about the chest, forward, on top of the upper body's. */
  neck?: number
  /** Each hand from its shoulder, x outward, or both on the hips. */
  arms: V | "on-hips"
  /** How far the knees push forward. */
  knees?: number
  /** Where it looks, in its own frame, or at what it attends to with none. */
  look?: V
}

/** A pose and how long it holds, in milliseconds. With none, it freezes as it is. */
export type Beat = { stance?: Stance; hold: number }
export type Motion = Beat[]

export const STANDING: Stance = { arms: "on-hips" }
const CROUCHED: Stance = { hips: [0, -0.1, 0], bend: 0.3, knees: 0.13, arms: [0.12, -0.28, -0.34] }

export type Act = "stands" | "leans" | "crouches" | "cheers" | "slumps"
export const MOTIONS: Record<Act, Motion> = {
  stands: [{ stance: STANDING, hold: Infinity }],
  /** Toward Host, the code field, or Join. */
  leans: [{ stance: { hips: [0.02, 0.05, 0], bend: 0.42, neck: -0.12, arms: [0.17, -0.27, -0.16] }, hold: Infinity }],
  /** From the press, through the wait on our servers, so it's wound up by the time they answer. */
  crouches: [{ stance: CROUCHED, hold: Infinity }],
  /** Our servers took it. It holds until the page turns under it. */
  cheers: [{ stance: { hips: [0, 0.07, 0], lift: 0.034, bend: -0.1, neck: -0.12, arms: [0.21, 0.41, 0.04], look: [-0.2, 0.8, 0.55] }, hold: Infinity }],
  /** Our servers refused it: it freezes in its crouch, its head drops, and it folds, then it's straight back to rest. */
  slumps: [
    { hold: 600 },
    { stance: { ...CROUCHED, neck: 0.7, look: [0, -0.9, 0.45] }, hold: 267 },
    { stance: { hips: [0, -0.07, 0], bend: 0.85, knees: 0.07, neck: 0.75, arms: [0, -0.42, 0.03], look: [-0.05, -0.95, 0.3] }, hold: 1000 },
  ],
}

/** In milliseconds. */
export const TIMING = {
  /** The least any pose holds, under two of the EFB's 67ms frames, so it shows for two. */
  pose: 100,
  /** The least the head looks one way, so a cursor swept past doesn't run it through every direction. */
  look: 250,
  /** The least the crouch holds before the cheer, so a quick click that's answered at once still shows it. Held longer, by the press or the wait, the cheer follows at once. */
  crouch: 120,
}
/** The directions its head looks in. */
export const LOOKS = { step: 25, slack: 0.2 }

/** The beat a motion is at, `t` milliseconds in, or none once it's over. */
export function beatAt(motion: Motion, t: number): Beat | undefined {
  let left = t
  for (const beat of motion) {
    if (left < beat.hold) return beat
    left -= beat.hold
  }
  return undefined
}

/** A direction up, turned forward. */
const tilted = (bend: number): V => [0, Math.cos(bend), Math.sin(bend)]
/** A point given with x outward, on the viewer's left and on their right. */
const bothSides = ([x, y, z]: V): [V, V] => [
  [-x, y, z],
  [x, y, z],
]

/** The pose a stance draws, with its eyes on `aim`, the page's direction to what it attends to, unless it looks somewhere of its own. */
export function strike({ hips: shift = [0, 0, 0], bend = 0, lift = 0, neck = 0, arms, knees = 0, look }: Stance, aim: V): Pose {
  const hips = add([0, HIPS_UP, 0], shift)
  const chest = add(hips, add(scale(tilted(bend), CHEST_UP), [0, lift, 0]))
  const head = add(chest, scale(tilted(bend + neck), HEAD_UP - CHEST_UP))
  const [from, hand]: [V, V] = arms === "on-hips" ? [hips, [HANDS_ON_HIPS.out, HANDS_ON_HIPS.up, HANDS_ON_HIPS.fwd]] : [chest, add([SPEC.shoulders.width / 2, -SPEC.shoulders.down, 0], arms)]
  return {
    hips,
    chest,
    head,
    look: aim,
    lean: [0, 0, 0],
    hands: bothSides(hand).map((at) => add(from, at)) as [V, V],
    feet: bothSides([FEET.out, FOOT, FEET.fwd]),
    knees: [knees, knees],
    // A pose that looks somewhere of its own says so in its tip, whose look is in the figure's own frame.
    tip: look && { angle: 0, pivot: hips, shift: [0, 0, 0], lookOwn: unit(look) },
  }
}

/**
 * The portrait's startle at another color: up, its hands off the edge, as the eased one is `at` seconds in, held for `hold`
 * milliseconds. Held for two of the EFB's frames it's a jolt, and for three it reads as a jump (user, 2026-12-17).
 */
export const STARTLED = { at: 0.08, hold: TIMING.pose }
