/*
 * p57: how many of a cockpit's controls can a pilot with arms of the sim's own length touch from their seat?
 *
 *   node p57-arm-reach.mjs        reads installed aircraft's files, with no sim
 *
 * A control is any drawn part of the cockpit's model whose name says it's one, as in p54, at the middle of its box. The
 * arm is the sim's skeleton's, measured from one of its animation files by p56-real-avatar/skeleton.mjs: 27.8cm, 23.8cm,
 * and 18.5cm from wrist to fingertip. The shoulders hang from the pilot's eye in the aircraft's cameras.cfg as they do
 * from the skeleton's, with its eyes taken to be 8cm above and 8cm ahead of its Head bone, which is a guess. Leaning
 * turns the body about the hips, toward the control. Nothing here knows what's in the way.
 */

import fs from "node:fs"
import path from "node:path"

import { eyes } from "./figure/cockpit.mjs"
import { apply, readGltf, triangles } from "./lib/gltf.mjs"
import { communityDir } from "../aircraft/lib/flights.mjs"

const lines = []
const say = (line) => { lines.push(line); console.log(line) }
const NAMED = /knob|rotary|encoder|toggle|tgl|(^|_)(switch|sw|rot|knb|push|pb|key|btn)(_|\d|$)|button|lever|throttle|mixture/i
const NOT = /yoke|seat|door|tray|visor|window|passenger|brush/i

const ARM = 0.278 + 0.238 + 0.185
const EYE = [0, 1.648, 0.109], SHOULDER = [0.165, 1.37, -0.026], HIPS = [0, 0.921, 0.024]
const LEANS = [0, 15, 30, 45]

const at = (p) => path.join(communityDir(), p)
const a350 = "inibuilds-aircraft-a350/SimObjects/Airplanes/A350"
const baron = "bksq-aircraft-baronpro/SimObjects/Airplanes/bksq-aircraft-baronpro"
const cameras = (folder) => fs.readdirSync(at(folder), { recursive: true }).map(String).find((f) => /(^|[\\/])cameras\.cfg$/i.test(f))

const PLANES = {
  "Baron 58": () => ({ eye: eyes(path.join(at(baron), cameras(baron)), { pilot: "Pilot" }), models: [`${baron}/model.base/BaronProfessional_Base_INT.gltf`], hangs: [0, 0, 0] }),
  "iniBuilds A350": () => {
    const root = readGltf(at(`${a350}/attachments/inibuilds/Function_Interior_A350/model/ROOT.gltf`))
    const hangs = apply(root.world[root.nodes.findIndex((n) => (n.name ?? "").toLowerCase() === "ap_a359_cockpit")], [0, 0, 0])
    return { eye: eyes(at(`${a350}/presets/inibuilds/A350-900_No_Cabin/config/cameras.CFG`), { pilot: "Pilot" }), models: ["", "_SST"].map((p) => `${a350}/attachments/inibuilds/Part_Interior_A350_Cockpit/model/A350_Cockpit${p}_LOD00.gltf`), hangs }
  },
}

const sub = (a, b) => a.map((x, k) => x - b[k]), add = (a, b) => a.map((x, k) => x + b[k]), len = (a) => Math.hypot(...a)

/** How far the fingertip still is from a point, with the body leaning this many degrees toward it. 0 when it touches. */
function short(eye, point, lean) {
  const hips = add(eye, sub(HIPS, EYE)), flat = [point[0] - hips[0], 0, point[2] - hips[2]], l = len(flat) || 1, to = flat.map((x) => x / l)
  const s = Math.sin((lean * Math.PI) / 180), c = Math.cos((lean * Math.PI) / 180)
  return Math.min(...[1, -1].map((side) => {
    const r = sub([SHOULDER[0] * side, SHOULDER[1], SHOULDER[2]], HIPS)
    const along = r[0] * to[0] + r[2] * to[2], ahead = along * c + r[1] * s, up = r[1] * c - along * s
    const shoulder = add(hips, [r[0] + to[0] * (ahead - along), up, r[2] + to[2] * (ahead - along)])
    return Math.max(0, len(sub(point, shoulder)) - ARM)
  }))
}

for (const [plane, read] of Object.entries(PLANES)) {
  const { eye: e, models, hangs } = read()
  const pilot = [-e.pilot.right, e.pilot.up, e.pilot.fwd], seats = { left: pilot, right: [-pilot[0], pilot[1], pilot[2]] }
  const controls = new Map()
  for (const file of models) {
    const model = readGltf(at(file))
    for (const t of triangles(model)) {
      let n = t.node
      while (n !== -1 && !NAMED.test(model.nodes[n].name ?? "")) n = model.parent[n]
      if (n === -1 || NOT.test(model.nodes[n].name) || t.invisible) continue
      const c = controls.get(`${file}/${n}`) ?? { name: model.nodes[n].name, lo: t.lo.slice(), hi: t.hi.slice() }
      for (let k = 0; k < 3; k++) { c.lo[k] = Math.min(c.lo[k], t.lo[k]); c.hi[k] = Math.max(c.hi[k], t.hi[k]) }
      controls.set(`${file}/${n}`, c)
    }
  }
  const all = [...controls.values()].map((c) => ({ ...c, middle: add(c.lo.map((x, k) => (x + c.hi[k]) / 2), hangs) })).filter((c) => len(sub(c.middle, pilot)) < 2.5)
  say(`${plane}: ${all.length} named controls; the pilot's eye at ${pilot.map((x) => x.toFixed(2)).join(", ")}`)
  for (const [seat, eye] of Object.entries(seats)) {
    const reach = LEANS.map((d) => `${Math.round((100 * all.filter((c) => short(eye, c.middle, d) === 0).length) / all.length)}% leaning ${d}°`)
    say(`  from the ${seat} seat: ${reach.join(", ")}`)
    const far = all.map((c) => ({ ...c, by: Math.min(...LEANS.map((d) => short(eye, c.middle, d))) })).filter((c) => c.by > 0).sort((a, b) => b.by - a.by)
    say(`    out of reach: ${far.length}, the farthest by ${((far[0]?.by ?? 0) * 100).toFixed(0)}cm, half of them by under ${((far[far.length >> 1]?.by ?? 0) * 100).toFixed(0)}cm, such as ${far.filter((_, i) => i % Math.ceil(far.length / 4) === 0).map((c) => `${c.name} (${(c.by * 100).toFixed(0)}cm)`).join(", ")}`)
  }
}

const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")
fs.writeFileSync(new URL(`results/p57-arm-reach-${stamp}.txt`, import.meta.url), lines.join("\n") + "\n")
