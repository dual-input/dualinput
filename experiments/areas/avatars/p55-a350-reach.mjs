/*
 * p55: how much of the iniBuilds A350's cockpit is within reach of its two pilots, at each level of detail?
 *
 *   node p55-a350-reach.mjs        reads the aircraft's files, with no sim
 *
 * Counts the triangles of the cockpit's three models, and those whose middle is within a distance of either pilot's
 * eye, from cameras.cfg, the copilot's mirrored across the centerline as in p27. The size is what our built model
 * would take, at the Baron 58P's 36.4 bytes a triangle (29.2 MB for 802,277, record/areas/avatars/log.md, 2026-11-04).
 */

import fs from "node:fs"
import path from "node:path"

import { eyes } from "./figure/cockpit.mjs"
import { apply, readGltf, triangles } from "./lib/gltf.mjs"

const lines = []
const say = (line) => { lines.push(line); console.log(line) }
const base = path.join(process.env.APPDATA, "Microsoft Flight Simulator 2024/Packages/Community/inibuilds-aircraft-a350/SimObjects/Airplanes/A350")
const e = eyes(path.join(base, "presets/inibuilds/A350-900_No_Cabin/config/cameras.CFG"), { pilot: "Pilot" })
const root = readGltf(path.join(base, "attachments/inibuilds/Function_Interior_A350/model/ROOT.gltf"))
const at = apply(root.world[root.nodes.findIndex((n) => (n.name ?? "").toLowerCase() === "ap_a359_cockpit")], [0, 0, 0])
const eye = [-e.pilot.right, e.pilot.up, e.pilot.fwd].map((x, k) => x - at[k])
const both = [eye, [-eye[0], eye[1], eye[2]]]
say("pilot's eye in the cockpit model: " + eye.map((x) => x.toFixed(2)).join(", "))

const RADII = [1, 1.5, 2]
const box = (lo, hi, c) => Math.hypot(...[0, 1, 2].map((k) => Math.max(lo[k] - c[k], 0, c[k] - hi[k])))
for (const lod of [0, 1, 2, 3]) {
  const sum = { vertices: 0, triangles: 0, meshes: 0, near: RADII.map(() => ({ meshes: 0, meshTriangles: 0, triangles: 0 })) }
  for (const part of ["", "_Static", "_SST"]) {
    const model = readGltf(path.join(base, `attachments/inibuilds/Part_Interior_A350_Cockpit/model/A350_Cockpit${part}_LOD0${lod}.gltf`))
    for (const t of triangles(model)) {
      if (t.invisible) continue
      const n = t.idx.length / 3
      sum.vertices += t.pos.length / 3
      sum.triangles += n
      sum.meshes++
      const d = Math.min(...both.map((c) => box(t.lo, t.hi, c)))
      RADII.forEach((r, i) => {
        if (d > r) return
        sum.near[i].meshes++
        sum.near[i].meshTriangles += n
        for (let k = 0; k < t.idx.length; k += 3) {
          const c = [0, 1, 2].map((a) => (t.pos[t.idx[k] * 3 + a] + t.pos[t.idx[k + 1] * 3 + a] + t.pos[t.idx[k + 2] * 3 + a]) / 3)
          if (both.some((b) => Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) <= r)) sum.near[i].triangles++
        }
      })
    }
  }
  const raw = (sum.vertices * 12 + sum.triangles * 6) / 1e6
  say(`LOD${lod}: ${sum.meshes} meshes, ${sum.triangles} triangles, ${sum.vertices} vertices, positions and indices ${raw.toFixed(1)} MB, our built model at the 58P's bytes a triangle ${(sum.triangles * 36.4 / 1e6).toFixed(1)} MB`)
  RADII.forEach((r, i) => { const s = sum.near[i]; say(`   within ${r} m: ${s.triangles} triangles (${(100 * s.triangles / sum.triangles).toFixed(0)}%), in ${s.meshes} meshes that hold ${s.meshTriangles}; built ${(s.triangles * 36.4 / 1e6).toFixed(1)} MB`) })
}

const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")
fs.writeFileSync(new URL(`results/p55-a350-reach-${stamp}.txt`, import.meta.url), lines.join("\n") + "\n")