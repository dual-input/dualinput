/*
 * p58's scene: someone in the Baron 58P's right seat, and what they reach for, one after another.
 *
 *   node scene.mjs <one of the sim's animation .gltf files> <the sim's rig .gltf> [draw.json]      solves every reach, with no sim
 *
 * Spots are the middles of the controls' boxes in the cockpit's model, whose frame is the aircraft's within 3mm in the
 * Baron (figure/cockpit.mjs). The seat is our 58P profile's (tools/test-profiles/aircraft/bksq-baronpro.yaml).
 */

import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

import { communityDir } from "../../aircraft/lib/flights.mjs"
import { inRig, placed, readSkeleton } from "../p56-real-avatar/skeleton.mjs"
import { readGltf, triangles } from "../lib/gltf.mjs"
import { angles, frame, frames, GRIDS, length, legs, look, SITTING, solve, touch, turns, unit } from "./body.mjs"

export const COCKPIT = path.join(communityDir(), "bksq-aircraft-baronpro/SimObjects/Airplanes/bksq-aircraft-baronpropress/model.press/BaronProfessional_Pressurized_INT.gltf")
const HIP = [-0.282, 0.212, -0.09], FEET = [-0.198, 0.51]
/** A person's hips sit lower in a cushion than the middle of a stick figure's hip, and this puts their eyes at the seat's. */
const SINK = 0.05
/** How far the back leans ahead with a hand on the yoke, in degrees. */
const UPRIGHT = Number(process.env.P58_UPRIGHT ?? 4)
export const ORIGIN = (bones) => { const h = placed(bones, "Hips").at; return [HIP[0] - h[0], HIP[1] - SINK - h[1], HIP[2] - h[2]] }

const AHEAD = unit([0, -0.1, 1])
/** What they do: a hand, how it takes the control, and the control's name in the model. */
export const REACHES = [
  { name: "press-ap-heading", hand: "L", grip: "point", part: "AP_HeadingButton", along: AHEAD, palm: unit([0, -1, 0]) },
  { name: "turn-com-knob", hand: "L", grip: "pinch", part: "COM_Knob_Mhz_1_SOUND_REPLACEMENT", along: AHEAD, palm: unit([-0.4, -1, 0]) },
  { name: "flip-elt", hand: "R", grip: "point", part: "EltSwitch", along: AHEAD, palm: unit([0, -1, 0]) },
  { name: "hold-throttle", hand: "L", grip: "grab", part: "ENGINE_Lever_Throttle_2", along: unit([0.2, 0.1, 1]), palm: unit([0, -1, 0.5]) },
  { name: "gear-lever", hand: "L", grip: "pinch", part: "LANDING_GEAR_Lever_Gear", along: unit([0.35, -0.2, 1]), palm: unit([-0.3, -1, 0]) },
]

/** The middle of every named part, in the aircraft's frame. */
function middles(names) {
  const model = readGltf(COCKPIT), boxes = new Map()
  for (const t of triangles(model)) for (let n = t.node; n !== -1; n = model.parent[n]) {
    const name = model.nodes[n].name
    if (!names.includes(name)) continue
    const b = boxes.get(name) ?? { lo: t.lo.slice(), hi: t.hi.slice() }
    for (let k = 0; k < 3; k++) { b.lo[k] = Math.min(b.lo[k], t.lo[k]); b.hi[k] = Math.max(b.hi[k], t.hi[k]) }
    boxes.set(name, b)
  }
  const grip = model.nodes.findIndex((n) => n.name === "HANDLING_Yoke_1_Hand_Left"), g = model.world[grip].slice(12, 15)
  return { spots: Object.fromEntries([...boxes].map(([n, b]) => [n, b.lo.map((x, k) => (x + b.hi[k]) / 2)])), yoke: [-g[0], g[1], g[2]] }
}

/** Every pose of the scene, solved: sitting with a hand on the yoke, then each reach from there. */
export function scene(bones) {
  const o = ORIGIN(bones), here = (p) => p.map((x, k) => x - o[k]), { spots, yoke } = middles(REACHES.map((r) => r.part))
  const ankle = (x) => here([HIP[0] + x, HIP[1] + FEET[0] + 0.02, HIP[2] + FEET[1]])
  const still = legs(bones, { Left: ankle(0.1), Right: ankle(-0.1) })
  const thigh = (s) => { const a = placed(bones, `${s}UpLeg`, still).at, b = placed(bones, `${s}Leg`, still).at; return a.map((x, k) => x + (b[k] - x) * 0.6 + (k === 1 ? 0.085 : 0)) }
  // Someone flying sits up to the yoke rather than back, and doesn't twist to it.
  const flying = { ...SITTING, SPINE: [UPRIGHT, 0], CHEST: [0, 6] }
  const right = solve(bones, { hand: "R", grip: "grab", at: here(yoke), palm: unit([1, -0.2, 0.2]) }, flying, still, false)
  const left = solve(bones, { hand: "L", grip: "rest", at: thigh("Left"), palm: unit([0, -1, -0.2]) }, right.pose, still, false)
  const sitting = look(bones, left.pose, [0, 1.2, 8], still)
  const list = [{ name: "sitting", held_L: thigh("Left"), held_R: here(yoke), pose: sitting, off: Math.max(left.off, right.off), aside: 0, spot: yoke }]
  for (const r of REACHES) {
    const at = here(spots[r.part]), other = r.hand === "L" ? "R" : "L"
    let got = solve(bones, { ...r, at }, sitting, still)
    // The back leaned, so the other hand goes back to where it was: the yoke, or the thigh.
    const keep = other === "R" ? { hand: "R", grip: "grab", at: here(yoke), along: unit([0.1, 0.3, 1]), palm: unit([1, -0.2, 0.2]) } : { hand: "L", grip: "rest", at: thigh("Left"), palm: unit([0, -1, -0.2]) }
    const held = solve(bones, keep, got.pose, still, false)
    list.push({ name: r.name, hand: r.hand, grip: r.grip, pose: look(bones, held.pose, at, still), off: got.off, aside: got.aside, other: held.off, spot: spots[r.part] })
  }
  return { still, list, origin: o }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { bones } = inRig(readSkeleton(process.argv[2]), process.argv[3])
  for (const [n, g] of Object.entries(GRIDS)) for (const v of [[g.a[1], g.b[1]], [g.a[2], g.b[2]], [7, -3]]) { const f = frame(g, v), back = angles(g, f); if (n !== "FORE_L" && Math.hypot(back[0] - v[0], back[1] - v[1]) > 1e-9) throw new Error(`${n}: frame ${f} holds ${back}, not ${v}`) }
  console.log(`${Object.keys(GRIDS).length} bones that move, ${(Object.values(GRIDS).reduce((n, g) => n + frames(g), 0) / 1000).toFixed(0)} thousand frames`)
  const started = performance.now(), { list, still, origin } = scene(bones)
  console.log(`solved in ${((performance.now() - started) / 1000).toFixed(1)}s; the person's origin at ${origin.map((x) => x.toFixed(3)).join(", ")}`)
  const at = (b, t) => placed(bones, b, t).at.map((x, k) => x + origin[k])
  for (const p of list) {
    const t = turns(bones, p.pose, still), eye = at("LeftEye", t), knee = at("LeftLeg", t)
    console.log(`${p.name.padEnd(17)} ${(p.off * 100).toFixed(1).padStart(5)}cm off${p.hand ? `, ${p.aside.toFixed(0).padStart(3)}° aside, the other hand ${(p.other * 100).toFixed(1)}cm off` : ""}; leans ${p.pose.SPINE.map((x) => x.toFixed(0)).join("/")}, chest ${p.pose.CHEST.map((x) => x.toFixed(0)).join("/")}, eyes at ${eye.map((x) => x.toFixed(2)).join(", ")}, knee at ${knee.map((x) => x.toFixed(2)).join(", ")}`)
    if (p.hand) console.log(`${"".padEnd(17)} ${["SHOULDER", "ARM", "FORE", "HAND"].map((n) => `${n.toLowerCase()} ${p.pose[`${n}_${p.hand}`].map((x) => x.toFixed(0)).join("/")}`).join(", ")}`)
  }
  if (process.argv[4]) {
    const lines = [["Hips", "Spine"], ["Spine", "Spine1"], ["Spine1", "Neck"], ["Neck", "Head"], ...["Left", "Right"].flatMap((s) => [["Spine1", `${s}Shoulder`], [`${s}Shoulder`, `${s}Arm`], [`${s}Arm`, `${s}ForeArm`], [`${s}ForeArm`, `${s}Hand`], ["Hips", `${s}UpLeg`], [`${s}UpLeg`, `${s}Leg`], [`${s}Leg`, `${s}Foot`], [`${s}Foot`, `${s}ToeBase`], ...["Thumb", "Index", "Middle", "Ring", "Pinky"].flatMap((f) => [[`${s}Hand`, `${s}Hand${f}1`], ...[1, 2, 3].map((k) => [`${s}Hand${f}${k}`, `${s}Hand${f}${k + 1}`])])])].filter(([a, b]) => bones.has(a) && bones.has(b))
    fs.writeFileSync(process.argv[4], JSON.stringify(list.map((p) => { const t = turns(bones, p.pose, still); return { name: p.name, spot: p.spot, eyes: [at("LeftEye", t), at("RightEye", t)], lines: lines.map(([a, b]) => [...at(a, t), ...at(b, t)]) } })))
  }
}
export { length, touch }
