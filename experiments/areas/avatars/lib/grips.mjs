/*
 * How a hand would take each moving part of an aircraft's model, from how the part moves and how big it is (p54).
 *
 *   const parts = movingParts(readGltf(file))      a Map from node to { degrees, travel, off, far, size }
 *   grip(parts.get(node))                          "press", "flip", "pinch", or "grab"
 *   partOf(model, parts, node)                     the moving part a node belongs to, or -1
 *
 * A part is measured at rest, off the glTF's own animations: how far it turns and slides, how far its middle sits from
 * what it turns about, and how far its farthest point does, in meters and degrees.
 */

import fs from "node:fs"
import path from "node:path"

import { triangles } from "./gltf.mjs"

const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a) => Math.hypot(...a)
const turn = (m, v) => [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2])

// The turn from a to b, as an axis in the parent's frame and degrees.
function between(a, b) {
  const [x, y, z, w] = b, [p, q, r, s] = [-a[0], -a[1], -a[2], a[3]]
  let o = [w * p + x * s + y * r - z * q, w * q - x * r + y * s + z * p, w * r + x * q - y * p + z * s, w * s - x * p - y * q - z * r]
  if (o[3] < 0) o = o.map((v) => -v)
  const l = len(o.slice(0, 3))
  return { axis: l > 1e-6 ? o.slice(0, 3).map((v) => v / l) : [0, 0, 1], degrees: (2 * Math.atan2(l, o[3]) * 180) / Math.PI }
}

function reader(model) {
  const bins = {}
  return (i) => {
    const a = model.g.accessors[i], v = model.g.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type]
    const bin = (bins[v.buffer] ??= fs.readFileSync(path.join(path.dirname(model.file), model.g.buffers[v.buffer].uri)))
    const size = { 5126: 4, 5122: 2, 5120: 1 }[a.componentType]
    if (!size) throw new Error(`componentType ${a.componentType}`)
    const base = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? n * size
    const get = (o) => (size === 4 ? bin.readFloatLE(o) : size === 2 ? Math.max(bin.readInt16LE(o) / 32767, -1) : Math.max(bin.readInt8(o) / 127, -1))
    return Array.from({ length: a.count }, (_, k) => Array.from({ length: n }, (_, j) => get(base + k * stride + j * size)))
  }
}

/** Each part that moves and is drawn, and the names of the animations that move it. */
export function movingParts(model) {
  const read = reader(model), { g, parent, world } = model, moves = new Map()
  for (const anim of g.animations ?? []) for (const c of anim.channels) {
    if (c.target.node === undefined || !["rotation", "translation"].includes(c.target.path)) continue
    const keys = read(anim.samplers[c.sampler].output), m = moves.get(c.target.node) ?? { degrees: 0, axis: null, travel: 0, anims: new Set() }
    m.anims.add(anim.name ?? "")
    if (c.target.path === "translation") m.travel = Math.max(m.travel, ...keys.map((k) => len(sub(k, keys[0]))))
    else {
      let total = 0, best = { degrees: 0 }
      for (let k = 1; k < keys.length; k++) { const t = between(keys[k - 1], keys[k]); total += t.degrees; if (t.degrees > best.degrees) best = t }
      if (total > m.degrees) { m.degrees = total; m.axis = best.axis }
    }
    moves.set(c.target.node, m)
  }
  // Each drawn mesh belongs to the nearest part above it that moves.
  const points = new Map()
  for (const t of triangles(model)) {
    if (t.invisible) continue
    let n = t.node
    while (n !== -1 && !moves.has(n)) n = parent[n]
    if (n === -1) continue
    if (!points.has(n)) points.set(n, [])
    points.get(n).push(t.pos)
  }
  const out = new Map()
  for (const [n, m] of moves) {
    if (!points.has(n) || (m.degrees < 2 && m.travel < 0.0005)) continue
    const up = parent[n] === -1 ? null : world[parent[n]], at = world[n].slice(12, 15)
    let axis = m.axis
    if (axis && up) { axis = turn(up, axis); const l = len(axis); axis = axis.map((x) => x / l) }
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
    let far = 0
    for (const pos of points.get(n)) for (let i = 0; i < pos.length; i += 3) {
      const p = [pos[i], pos[i + 1], pos[i + 2]], d = sub(p, at)
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]) }
      if (axis) { const a = dot(d, axis); far = Math.max(far, Math.sqrt(Math.max(0, dot(d, d) - a * a))) }
    }
    const middle = lo.map((x, k) => (x + hi[k]) / 2)
    let off = 0
    if (axis) { const d = sub(middle, at), a = dot(d, axis); off = Math.sqrt(Math.max(0, dot(d, d) - a * a)) }
    out.set(n, { degrees: m.degrees, travel: m.travel, off, far, size: len(sub(hi, lo)), middle, anims: m.anims })
  }
  return out
}

/** By motion and size alone. */
export function grip({ degrees, travel, off, far }) {
  if (degrees < 3) return travel < 0.015 ? "press" : "grab"     // slides: a short way in, or a long way along
  if (far > 0.1) return "grab"                                    // too big for two fingers, however it turns
  const centered = off < 0.35 * far
  if (centered && degrees >= 25) return "pinch"                   // spins in place
  if (centered) return "press"                                    // rocks a little about its own middle
  return far > 0.06 ? "grab" : "flip"                             // tips about its foot: long, or short
}

export function partOf(model, parts, node) {
  let n = node
  while (n !== -1 && !parts.has(n)) n = model.parent[n]
  return n
}
