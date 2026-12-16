// How a drawn figure's look moves in stop motion, with Reduce motion on: it snaps to one of a few directions and holds it,
// so the figure still follows the cursor where an eased turn would drop most of its frames, as at the EFB's 15 a second
// (record/areas/interface/decisions.md, "Reduce motion stops every transition, and the figures move in held poses").

import type { V } from "./trace.ts"

/** The directions a look snaps to: a grid `step` degrees apart, across and up. One holds until the aim is `slack` of a step past halfway to the next, so a cursor resting on the line between two doesn't flip it back and forth. */
type LookGrid = { step: number; slack: number }

const DEG = Math.PI / 180

/** The nearest multiple of `step` to `value`, or `was` until the value is `slack` of a step past halfway to another. */
const snap = (value: number, was: number, { step, slack }: LookGrid) => (Math.abs(value - was) <= step * (0.5 + slack) ? was : Math.round(value / step) * step)

/** `aim` snapped to the grid, or `was`, the look it has, until the aim is far enough from it. */
export function snapLook(aim: V, was: V, grid: LookGrid): V {
  const across = (look: V) => Math.atan2(look[0], look[2]) / DEG
  const up = (look: V) => Math.asin(Math.max(-1, Math.min(1, look[1]))) / DEG
  const [a, b] = [across(was), up(was)]
  const [x, y] = [snap(across(aim), a, grid), snap(up(aim), b, grid)]
  if (x === a && y === b) return was
  return [Math.sin(x * DEG) * Math.cos(y * DEG), Math.sin(y * DEG), Math.cos(x * DEG) * Math.cos(y * DEG)]
}
