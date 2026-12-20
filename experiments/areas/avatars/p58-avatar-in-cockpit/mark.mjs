/*
 * Where each picture of a p58 run should show the control and the parts of the hand that reaches for it, in pixels, so the
 * picture can be held against the sums. No sim.
 *
 *   node mark.mjs <a run's pictures folder> --pose <animation.gltf> --rig <rig.gltf>      writes marks.json beside them
 *
 * The camera's field of view is taken as the window's height, as our click rays take it, and shot.mjs cuts the top 100
 * pixels off and scales the rest to 1,200 across.
 */

import fs from "node:fs"
import path from "node:path"

import { inRig, placed, readSkeleton } from "../p56-real-avatar/skeleton.mjs"
import { legs, touch, turns } from "./body.mjs"
import { SOLVED } from "./build.mjs"

const folder = process.argv[2], arg = (n) => process.argv[process.argv.indexOf(`--${n}`) + 1]
const { bones } = inRig(readSkeleton(arg("pose")), arg("rig")), { origin, list } = JSON.parse(fs.readFileSync(SOLVED, "utf8"))
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a.reduce((t, x, k) => t + x * b[k], 0), unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l) }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** A spot in the aircraft's frame (x left, y up, z ahead) as a pixel of the saved picture. */
function pixel({ eye, target, fov, width, height }, spot) {
  // With x to the left, up cross ahead points left, so the picture's right is the other way round.
  const ahead = unit(sub(target, eye)), left = unit(cross([0, 1, 0], ahead)), up = cross(ahead, left), d = sub(spot, eye), far = dot(d, ahead)
  const half = height / 2 / Math.tan((fov * Math.PI) / 360), scale = 1200 / width
  return [(width / 2 - (dot(d, left) / far) * half) * scale, (height / 2 - (dot(d, up) / far) * half - 100) * scale, far]
}

const still = legs(bones, { Left: [0, 0, 0], Right: [0, 0, 0] }) // the legs change nothing above the hips
const marks = []
for (const v of JSON.parse(fs.readFileSync(path.join(folder, "views.json"), "utf8"))) {
  const p = v.pose && list.find((x) => x.name === v.pose)
  if (!p) continue
  const t = turns(bones, p.pose, still), s = p.hand === "L" ? "Left" : "Right", at = (b) => placed(bones, b, t).at.map((x, k) => x + origin[k])
  const spots = { control: p.spot, touches: touch(bones, s, p.grip, t).at.map((x, k) => x + origin[k]), index: at(`${s}HandIndex4`), thumb: at(`${s}HandThumb4`), wrist: at(`${s}Hand`), elbow: at(`${s}ForeArm`) }
  marks.push({ file: v.file, pose: v.pose, marks: Object.fromEntries(Object.entries(spots).map(([n, x]) => [n, pixel(v, x).map((y) => Math.round(y * 100) / 100)])) })
}
fs.writeFileSync(path.join(folder, "marks.json"), JSON.stringify(marks, null, 1))
for (const m of marks) console.log(`${m.file.padEnd(42)} ${Object.entries(m.marks).map(([n, [x, y]]) => `${n} ${x.toFixed(0)},${y.toFixed(0)}`).join("  ")}`)
