/*
 * p54: can the way a control moves in its model tell how a hand would take it?
 *
 *   node p54-grips.mjs        reads installed aircraft's files, with no sim
 *
 * Each animated part of six cockpits is sorted into press, flip, pinch, or grab by its motion and size alone, and
 * then compared with the kind its developer's name says, where the name says one. Motion is read off the glTF's
 * animations at rest pose: how far a part turns and slides, how far its middle sits from the axis it turns about, and
 * how far its farthest point does. The first run had no size rule, and read big throttles and trim wheels as knobs:
 * 1,078 of 1,249 agreed. The rule at the top of grip() was added after seeing that, on the same aircraft.
 */

import fs from "node:fs"
import path from "node:path"

import { readGltf, triangles } from "./lib/gltf.mjs"

const lines = []
const say = (line) => { lines.push(line); console.log(line) }
const planes = path.join(process.env.APPDATA, "Microsoft Flight Simulator 2024/Packages/Community")
const FILES = {
  "Baron 58": ["bksq-aircraft-baronpro/SimObjects/Airplanes/bksq-aircraft-baronpro/model.base/BaronProfessional_Base_INT.gltf"],
  "Aerostar 600": ["a2a-aircraft-aerostar600/SimObjects/Airplanes/aerostar600/common/model/INTERIOR_LOD00.gltf"],
  "Fenix A320": ["fnx-aircraft-320/SimObjects/Airplanes/FNX_32X/attachments/fnx/Part_Interior_Cockpit_CEO/model/FNX_32X_Interior_Cockpit_LOD00.gltf"],
  "iniBuilds A350": ["A350_Cockpit_LOD00", "A350_Cockpit_SST_LOD00"].map((f) => `inibuilds-aircraft-a350/SimObjects/Airplanes/A350/attachments/inibuilds/Part_Interior_A350_Cockpit/model/${f}.gltf`),
  "iniBuilds A380": ["inibuilds-aircraft-a380/SimObjects/Airplanes/inibuilds-a380/attachments/inibuilds/Part_Interior_A388_Cockpit/model/A380_Cockpit_LOD00.gltf"],
  "Synaptic A220": ["synaptic-aircraft-a220/SimObjects/Airplanes/Synaptic_A220/attachments/inibuilds/Part_Interior_A223_Cockpit/model/A220_Cockpit_LOD00.gltf"],
}

// What the name says. A name that says two kinds, or none, isn't counted.
const KINDS = {
  pinch: /knob|rotary|encoder|(^|_)(rot|knb)(_|$)/i,
  flip: /toggle|tgl|(^|_)(switch|sw)(_|\d|$)|guard|cover/i,
  press: /button|btn|(^|_)(push|pb|pbsw|key)(_|\d|$)/i,
  grab: /lever|throttle|handle|mixture/i,
}
const said = (name) => { const k = Object.keys(KINDS).filter((k) => KINDS[k].test(name)); return k.length === 1 ? k[0] : null }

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

function controls(file) {
  const model = readGltf(file), read = reader(model), { g, nodes, parent, world } = model
  const moves = new Map()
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
  const out = []
  for (const [n, m] of moves) {
    if (!points.has(n) || (m.degrees < 2 && m.travel < 0.0005)) continue
    const own = said(nodes[n].name ?? ""), byAnim = said([...m.anims].join(" "))
    const all = points.get(n), up = parent[n] === -1 ? null : world[parent[n]]
    const at = world[n].slice(12, 15)
    let axis = m.axis
    if (axis && up) { axis = turn(up, axis); const l = len(axis); axis = axis.map((x) => x / l) }
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
    let far = 0
    for (const pos of all) for (let i = 0; i < pos.length; i += 3) {
      const p = [pos[i], pos[i + 1], pos[i + 2]], d = sub(p, at)
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]) }
      if (axis) { const a = dot(d, axis); far = Math.max(far, Math.sqrt(Math.max(0, dot(d, d) - a * a))) }
    }
    const middle = lo.map((x, k) => (x + hi[k]) / 2)
    let off = 0
    if (axis) { const d = sub(middle, at), a = dot(d, axis); off = Math.sqrt(Math.max(0, dot(d, d) - a * a)) }
    out.push({ name: nodes[n].name, says: own ?? byAnim, degrees: m.degrees, travel: m.travel, off, far, size: len(sub(hi, lo)) })
  }
  return out
}

/** By motion and size alone. */
function grip({ degrees, travel, off, far }) {
  if (degrees < 3) return travel < 0.015 ? "press" : "grab"     // slides: a short way in, or a long way along
  if (far > 0.1) return "grab"                                    // too big for two fingers, however it turns
  const centered = off < 0.35 * far
  if (centered && degrees >= 25) return "pinch"                   // spins in place
  if (centered) return "press"                                    // rocks a little about its own middle
  return far > 0.06 ? "grab" : "flip"                             // tips about its foot: long, or short
}

const ORDER = ["press", "flip", "pinch", "grab"], all = [], wrong = []
for (const [plane, files] of Object.entries(FILES)) {
  let list = []
  for (const f of files) try { list.push(...controls(path.join(planes, f))) } catch (e) { say(`${plane}: ${path.basename(f)}: ${e.message}`) }
  const named = list.filter((c) => c.says)
  const right = named.filter((c) => grip(c) === c.says)
  say(`${plane}: ${list.length} moving parts, ${named.length} with a telling name, ${right.length} agree (${((100 * right.length) / Math.max(1, named.length)).toFixed(0)}%)`)
  all.push(...named.map((c) => ({ plane, ...c, gets: grip(c) })))
}
say(`\nname says \\ motion says   ${ORDER.map((k) => k.padStart(6)).join("")}`)
for (const s of ORDER) say(`${s.padEnd(24)}   ${ORDER.map((k) => String(all.filter((c) => c.says === s && c.gets === k).length).padStart(6)).join("")}`)
say(`together ${all.filter((c) => c.gets === c.says).length} of ${all.length}`)
for (const s of ORDER) for (const k of ORDER) if (s !== k) {
  const w = all.filter((c) => c.says === s && c.gets === k)
  if (w.length) { say(`\n${s} seen as ${k}: ${w.length}`); for (const c of w.filter((_, i) => i % Math.ceil(w.length / 7) === 0)) say(`  ${c.plane}  ${c.name}  ${c.degrees.toFixed(0)}°  ${(c.travel * 1000).toFixed(1)}mm  off ${(c.off * 1000).toFixed(0)}  far ${(c.far * 1000).toFixed(0)}  size ${(c.size * 1000).toFixed(0)}mm`) }
}

const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")
fs.writeFileSync(new URL(`results/p54-grips-${stamp}.txt`, import.meta.url), lines.join("\n") + "\n")