/*
 * p54: can the way a control moves in its model tell how a hand would take it?
 *
 *   node p54-grips.mjs [--no-save]        reads installed aircraft's files, with no sim
 *
 * Each animated part of six cockpits is sorted into press, flip, pinch, or grab by its motion and size alone, and
 * then compared with the kind its developer's name says, where the name says one. Motion is read off the glTF's
 * animations at rest pose: how far a part turns and slides, how far its middle sits from the axis it turns about, and
 * how far its farthest point does. The first run had no size rule, and read big throttles and trim wheels as knobs:
 * 1,078 of 1,249 agreed. The size rule in grip(), in lib/grips.mjs, was added after seeing that, on the same aircraft.
 */

import fs from "node:fs"
import path from "node:path"

import { readGltf } from "./lib/gltf.mjs"
import { grip, movingParts } from "./lib/grips.mjs"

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

/** The parts of one model that move, each with the kind its own name says, or its animations' names. */
function controls(file) {
  const model = readGltf(file)
  return [...movingParts(model)].map(([n, p]) => ({ name: model.nodes[n].name, says: said(model.nodes[n].name ?? "") ?? said([...p.anims].join(" ")), ...p }))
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

if (process.argv.includes("--no-save")) process.exit(0)
const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")
fs.writeFileSync(new URL(`results/p54-grips-${stamp}.txt`, import.meta.url), lines.join("\n") + "\n")