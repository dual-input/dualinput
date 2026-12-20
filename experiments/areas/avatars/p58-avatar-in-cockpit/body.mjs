/*
 * p58's body: the bones a seated person moves, the numbers that move them, and how to reach a spot with a hand.
 *
 * Each bone that moves gets one animation holding every turn it can take about two of its own axes, and one number that
 * picks the frame. Between two frames of a row the sim turns the bone smoothly, so a row's can be 3 degrees apart, and rows
 * are a quarter of a degree apart, since a whole degree at the shoulder is a step of a centimeter at the hand. That's the way that worked in p56. A hand has five bones' worth of those between it and
 * the hips, and solve() finds the angles that put a fingertip on a spot, by trying small changes and keeping what helps.
 *
 * Everything is in the person's own space: meters, x to their left, y up, z ahead, from a point on the floor between
 * their feet as they stand. For a seat that faces ahead, that's the aircraft's frame moved, with no turn.
 */

import { about, multiply, placed, turn, X, Y, Z } from "../p56-real-avatar/skeleton.mjs"

const AXES = { x: X, y: Y, z: Z }
const side = (s) => ({
  [`SHOULDER_${s[0]}`]: { bone: `${s}Shoulder`, a: ["x", -24, 24], b: ["z", -25, 25] },
  [`ARM_${s[0]}`]: { bone: `${s}Arm`, a: ["x", -60, 120], b: ["z", -90, 90] },
  [`FORE_${s[0]}`]: { bone: `${s}ForeArm`, a: ["x", 0, 141], b: ["y", -90, 90] },
  [`HAND_${s[0]}`]: { bone: `${s}Hand`, a: ["x", -36, 36], b: ["z", -70, 70] },
})
const ACROSS = 3, DOWN = 0.25
/** The bones, and the two axes each turns about: the first runs along a row, and the second goes from row to row. */
export const GRIDS = {
  SPINE: { bone: "Spine", a: ["x", -21, 51], b: ["z", -30, 30] },
  CHEST: { bone: "Spine1", a: ["y", -45, 45], b: ["x", -15, 30] },
  HEAD: { bone: "Head", a: ["y", -81, 81], b: ["x", -50, 50] },
  ...side("Left"), ...side("Right"),
}
const across = (g) => (g.a[2] - g.a[1]) / ACROSS + 1
export const frames = (g) => across(g) * ((g.b[2] - g.b[1]) / DOWN + 1)
const clamp = (v, [, lo, hi]) => Math.min(hi, Math.max(lo, v))
/** The frame that holds these two angles. Every other row runs backward, so a step to the next row is a small one. */
export function frame(g, [a, b]) { const n = across(g), row = Math.round((clamp(b, g.b) - g.b[1]) / DOWN), col = (clamp(a, g.a) - g.a[1]) / ACROSS; return row * n + (row % 2 ? n - 1 - col : col) }
export function angles(g, f) { const n = across(g), row = Math.floor(f / n), col = f % n; return [(row % 2 ? n - 1 - col : col) * ACROSS + g.a[1], row * DOWN + g.b[1]] }
export const gridTurn = (rest, g, [a, b]) => multiply(multiply(rest, about(AXES[g.a[0]], a)), about(AXES[g.b[0]], b))

/** How the fingers are held, as degrees of curl at each joint. A curl turns about z, the other way round on the other hand. */
const finger = (first, second = first, third = second) => [first, second, third]
export const GRIPS = {
  rest: { Index: finger(12), Middle: finger(16), Ring: finger(18), Pinky: finger(20) },
  point: { Index: finger(2, 4, 2), Middle: finger(55, 75, 45), Ring: finger(60, 80, 45), Pinky: finger(60, 80, 45), thumb: { to: "Middle2", off: 0.02 } },
  pinch: { Index: finger(38, 42, 22), Middle: finger(45, 45, 25), Ring: finger(52, 50, 30), Pinky: finger(58, 52, 30), thumb: { to: "Index4", off: 0.016 } },
  grab: { Index: finger(42, 55, 30), Middle: finger(45, 58, 32), Ring: finger(48, 60, 34), Pinky: finger(52, 60, 34), thumb: { to: "Index4", off: 0.035 } },
}
export const GRIP_ORDER = ["rest", "point", "pinch", "grab"]
const held = new WeakMap()
/** A hand's turns for a grip. The thumb finds its own way to the spot the grip gives it, worked out once for each. */
export function gripTurns(bones, s, name) {
  if (!held.has(bones)) held.set(bones, new Map())
  const known = held.get(bones), key = `${s}/${name}`
  if (known.has(key)) return known.get(key)
  const { thumb, ...fingers } = GRIPS[name], way = s === "Left" ? -1 : 1, out = {}
  for (const [f, g] of Object.entries(fingers)) for (const k of [1, 2, 3]) out[`${s}Hand${f}${k}`] = multiply(bones.get(`${s}Hand${f}${k}`).rest, about(Z, way * g[k - 1]))
  const bent = (v) => Object.fromEntries([1, 2, 3].map((k) => [`${s}HandThumb${k}`, [X, Y, Z].reduce((q, a, i) => multiply(q, about(a, v[3 * (k - 1) + i])), bones.get(`${s}HandThumb${k}`).rest)]))
  let v = new Array(9).fill(0)
  if (thumb) {
    const goal = placed(bones, `${s}Hand${thumb.to}`, out).at
    const cost = (w) => { const t = placed(bones, `${s}HandThumb4`, { ...out, ...bent(w) }).at; return (Math.hypot(...t.map((x, k) => x - goal[k])) - thumb.off) ** 2 * 4e5 + w.reduce((n, x) => n + (x / 30) ** 2, 0) }
    for (let step = 8, best = cost(v); step > 0.2; ) {
      let better = false
      for (let i = 0; i < 9; i++) for (const d of [-step, step]) { const w = v.slice(); w[i] = Math.max(-45, Math.min(45, w[i] + d)); const c = cost(w); if (c < best) { best = c; v = w; better = true } }
      if (!better) step /= 2
    }
  }
  known.set(key, { ...out, ...bent(v) })
  return known.get(key)
}

const sub = (a, b) => a.map((x, k) => x - b[k]), add = (a, b) => a.map((x, k) => x + b[k]), times = (a, s) => a.map((x) => x * s)
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const length = (a) => Math.hypot(...a)
export const unit = (a) => times(a, 1 / (length(a) || 1))
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** Every bone's turn for a whole pose: angles for each grid, and a grip for each hand. */
export function turns(bones, pose, still = {}) {
  const out = { ...still }
  for (const [name, g] of Object.entries(GRIDS)) if (pose[name]) out[g.bone] = gridTurn(bones.get(g.bone).rest, g, pose[name])
  return { ...out, ...gripTurns(bones, "Left", pose.GRIP_L ?? "rest"), ...gripTurns(bones, "Right", pose.GRIP_R ?? "rest") }
}

/** What of a hand touches the control, where the hand points, and where its palm faces, for a set of turns. */
export function touch(bones, s, grip, t) {
  const at = (b) => placed(bones, `${s}Hand${b}`, t).at, wrist = at("")
  const index = at("Index1"), pinky = at("Pinky1"), palm = unit(times(cross(sub(index, wrist), sub(pinky, wrist)), s === "Left" ? -1 : 1))
  const knuckles = times(add(index, pinky), 0.5)
  if (grip === "point") return { at: at("Index4"), along: unit(sub(at("Index4"), index)), palm }
  if (grip === "pinch") { const m = times(add(at("Index4"), at("Thumb4")), 0.5); return { at: m, along: unit(sub(m, wrist)), palm } }
  const middle = add(times(add(wrist, times(knuckles, 2)), 1 / 3), times(palm, 0.035))
  return { at: middle, along: unit(sub(knuckles, wrist)), palm }
}

/** Sitting back with hands down, which every reach stays as near to as it can. */
export const SITTING = { SPINE: [-10, 0], CHEST: [0, 0], HEAD: [0, 8], SHOULDER_L: [0, 0], ARM_L: [30, 0], FORE_L: [50, 0], HAND_L: [0, 0], SHOULDER_R: [0, 0], ARM_R: [30, 0], FORE_R: [50, 0], HAND_R: [0, 0], GRIP_L: "rest", GRIP_R: "rest" }
/** How hard each bone is to move: a back leans only once the arm can't do it alone. */
const EFFORT = { SPINE: 3, CHEST: 3, SHOULDER: 1.6, ARM: 0.7, FORE: 0.6, HAND: 1.1 }

/**
 * The pose that puts a hand on a spot: `want` is { hand: "L" or "R", grip, at, along, palm }, with the way the hand points
 * and the palm faces as directions, each optional. Starts from `from`, and changes only what that hand hangs from, with the
 * back left alone when `back` is false. With `quick`, it starts only from where the hand is, for a hand that's on its way.
 */
export function solve(bones, want, from = SITTING, still = {}, back = true, quick = false) {
  const s = want.hand === "L" ? "Left" : "Right", names = [...(back ? ["SPINE", "CHEST"] : []), ...["SHOULDER", "ARM", "FORE", "HAND"].map((n) => `${n}_${want.hand}`)]
  const base = { ...from, [`GRIP_${want.hand}`]: want.grip }
  const limits = names.flatMap((n) => [GRIDS[n].a, GRIDS[n].b]), ease = names.flatMap((n) => [1, 1].map(() => EFFORT[n.split("_")[0]])), rest = names.flatMap((n) => SITTING[n])
  const fingers = gripTurns(bones, s, want.grip)
  const posed = (v) => ({ ...base, ...Object.fromEntries(names.map((n, k) => [n, [v[2 * k], v[2 * k + 1]]])) })
  const misses = (v) => {
    const t = { ...still, ...fingers }
    for (const n of back ? names : ["SPINE", "CHEST", ...names]) { const g = GRIDS[n], k = names.indexOf(n); t[g.bone] = gridTurn(bones.get(g.bone).rest, g, k < 0 ? from[n] : [v[2 * k], v[2 * k + 1]]) }
    const h = touch(bones, s, want.grip, t)
    return [
      ...sub(h.at, want.at).map((x) => x * 300),
      ...(want.along ? sub(h.along, want.along).map((x) => x * 4) : []),
      ...(want.palm ? sub(h.palm, want.palm).map((x) => x * 3) : []),
      ...v.map((x, k) => ((x - rest[k]) / 45) * ease[k]),
    ]
  }
  const cost = (r) => r.reduce((n, x) => n + x * x, 0)
  const descend = (start) => {
    let v = start.slice(), r = misses(v), c = cost(r), damp = 1
    for (let round = 0; round < 80; round++) {
      const J = v.map((x, k) => { const w = v.slice(); w[k] += 0.5; return misses(w).map((y, i) => (y - r[i]) / 0.5) }), n = v.length
      const A = J.map((a, i) => J.map((b, j) => a.reduce((t, x, k) => t + x * b[k], 0) + (i === j ? damp * 0.01 : 0))), g = J.map((a) => -a.reduce((t, x, k) => t + x * r[k], 0))
      for (let i = 0; i < n; i++) { for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; g[j] -= f * g[i] } }
      const step = new Array(n).fill(0)
      for (let i = n - 1; i >= 0; i--) step[i] = (g[i] - A[i].reduce((t, x, k) => (k > i ? t + x * step[k] : t), 0)) / A[i][i]
      const next = v.map((x, k) => clamp(x + Math.max(-15, Math.min(15, step[k])), limits[k])), q = misses(next), d = cost(q)
      if (d < c) { const done = c - d < 1e-5; v = next; r = q; c = d; damp = Math.max(damp / 3, 1e-4); if (done) break } else { damp *= 4; if (damp > 1e8) break }
    }
    return { v, c }
  }
  const start = names.flatMap((n) => from[n]), arm = names.indexOf(`ARM_${want.hand}`) * 2
  const starts = [[0, 0, 0, 0], [40, 0, 0, 0], [60, 30, 0, 40], [60, -30, 0, -40], [20, 0, 40, 60], [20, 0, 40, -60]].map(([x, z, flex, twist]) => start.map((a, k) => a + ([x, z, flex, twist][k - arm] ?? 0)).map((a, k) => clamp(a, limits[k])))
  const best = (quick ? starts.slice(0, 1) : starts).map(descend).sort((a, b) => a.c - b.c)[0]
  const pose = posed(best.v), h = touch(bones, s, want.grip, turns(bones, pose, still))
  return { pose, cost: best.c, off: length(sub(h.at, want.at)), aside: want.along ? (Math.acos(Math.min(1, dot(h.along, want.along))) * 180) / Math.PI : 0 }
}

/** The head turned toward a spot, as far as a neck goes. */
export function look(bones, pose, spot, still = {}) {
  const t = turns(bones, { ...pose, HEAD: [0, 0] }, still), head = placed(bones, "Head", t), rest = placed(bones, "Head")
  const back = [-head.turn[0], -head.turn[1], -head.turn[2], head.turn[3]], d = turn(rest.turn, turn(back, sub(spot, add(head.at, [0, 0.07, 0.06]))))
  return { ...pose, HEAD: [clamp((Math.atan2(d[0], d[2]) * 180) / Math.PI * 0.8, GRIDS.HEAD.a), clamp((-Math.atan2(d[1], Math.hypot(d[0], d[2])) * 180) / Math.PI * 0.7, GRIDS.HEAD.b)] }
}

/** Both legs bent so the ankles come to rest at these spots, knees up and a little apart: a turn for each leg bone. */
export function legs(bones, ankles) {
  const out = {}
  for (const s of ["Left", "Right"]) {
    const hip = placed(bones, `${s}UpLeg`), knee = placed(bones, `${s}Leg`), ankle = placed(bones, `${s}Foot`), goal = ankles[s]
    const thigh = length(sub(knee.at, hip.at)), shin = length(sub(ankle.at, knee.at)), to = sub(goal, hip.at), d = Math.min(length(to), thigh + shin - 1e-3)
    const ahead = unit(to), apart = s === "Left" ? 0.12 : -0.12, up = unit(sub([apart, 1, 0], times(ahead, dot([apart, 1, 0], ahead))))
    const along = (thigh * thigh - shin * shin + d * d) / (2 * d), high = Math.sqrt(Math.max(0, thigh * thigh - along * along))
    const bend = add(hip.at, add(times(ahead, along), times(up, high)))
    const swing = (was, now) => { const a = unit(was), b = unit(now), c = cross(a, b), w = 1 + dot(a, b); const l = Math.hypot(...c, w); return [...c, w].map((x) => x / l) }
    const inverse = (q) => [-q[0], -q[1], -q[2], q[3]]
    const upper = multiply(swing(sub(knee.at, hip.at), sub(bend, hip.at)), hip.turn), parent = placed(bones, bones.get(`${s}UpLeg`).parent).turn
    const lower = multiply(swing(sub(ankle.at, knee.at), sub(goal, bend)), knee.turn), foot = multiply(about(X, -25), ankle.turn)
    out[`${s}UpLeg`] = multiply(inverse(parent), upper)
    out[`${s}Leg`] = multiply(inverse(upper), lower)
    out[`${s}Foot`] = multiply(inverse(lower), foot)
  }
  return out
}
