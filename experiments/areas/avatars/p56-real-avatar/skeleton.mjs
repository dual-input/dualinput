/*
 * The sim's human skeleton, as one of its own animation files holds it: where each bone sits in the person's space, in
 * meters, with y up, z the way they face, and x to their left.
 *
 *   node skeleton.mjs <one of the sim's animation .gltf files>      checks the maths on it, with no sim
 *
 * Rotations are quaternions [x, y, z, w], as glTF has them.
 */

import fs from "node:fs"
import { pathToFileURL } from "node:url"

export const RAD = Math.PI / 180

export const multiply = ([a, b, c, d], [x, y, z, w]) => [d * x + a * w + b * z - c * y, d * y - a * z + b * w + c * x, d * z + a * y - b * x + c * w, d * w - a * x - b * y - c * z]
export const about = (axis, degrees) => { const s = Math.sin((degrees * RAD) / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos((degrees * RAD) / 2)] }
export const normalize = (q) => { const l = Math.hypot(...q); return q.map((x) => x / l) }
export const turn = (q, v) => multiply(multiply(q, [...v, 0]), [-q[0], -q[1], -q[2], q[3]]).slice(0, 3)
export const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1]

/** The bones by name: each one's node, parent, and place and turn from its parent at rest. */
export function readSkeleton(file) {
  const gltf = JSON.parse(fs.readFileSync(file, "utf8"))
  const bones = new Map()
  gltf.nodes.forEach((n, i) => bones.set(n.name, { name: n.name, node: i, parent: null, at: n.translation ?? [0, 0, 0], rest: normalize(n.rotation ?? [0, 0, 0, 1]) }))
  for (const n of gltf.nodes) for (const c of n.children ?? []) bones.get(gltf.nodes[c].name).parent = n.name
  return { gltf, bones }
}

/** Where a bone ends up, and how it's turned, with some bones' turns from their parents replaced. */
export function placed(bones, name, turns = {}) {
  const b = bones.get(name), own = turns[name] ?? b.rest
  if (!b.parent) return { at: b.at, turn: own }
  const p = placed(bones, b.parent, turns), d = turn(p.turn, b.at)
  return { at: p.at.map((x, k) => x + d[k]), turn: multiply(p.turn, own) }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { bones } = readSkeleton(process.argv[2])
  const show = (v) => v.map((x) => x.toFixed(3)).join(", ")
  const near = (what, a, b, within = 1e-6) => { if (Math.hypot(...a.map((x, k) => x - b[k])) > within) throw new Error(`${what}: ${show(a)}, not ${show(b)}`); console.log(`ok   ${what}`) }
  near("a quarter turn about y takes z to x", turn(about(Y, 90), Z), X)
  near("turns add up from the right", turn(multiply(about(Y, 90), about(X, 90)), Y), turn(about(Y, 90), turn(about(X, 90), Y)))
  near("no turns is the rest pose", placed(bones, "RightHand", {}).at, placed(bones, "RightHand").at)
  const length = (a, b) => Math.hypot(...placed(bones, a).at.map((x, k) => x - placed(bones, b).at[k]))
  const bent = { RightForeArm: multiply(bones.get("RightForeArm").rest, about(X, 90)) }
  const kept = Math.hypot(...placed(bones, "RightHand", bent).at.map((x, k) => x - placed(bones, "RightForeArm", bent).at[k]))
  near("a bent elbow keeps the forearm's length", [kept], [length("RightForeArm", "RightHand")])
  console.log(`${bones.size} bones; upper arm ${length("RightArm", "RightForeArm").toFixed(3)}m, forearm ${length("RightForeArm", "RightHand").toFixed(3)}m, hand to index tip ${length("RightHand", "RightHandIndex4").toFixed(3)}m`)
  for (const b of ["Hips", "Head", "RightShoulder", "RightArm", "RightForeArm", "RightHand", "RightHandIndex4", "LeftHand"]) console.log(`  ${b.padEnd(16)} ${show(placed(bones, b).at)}`)
}
