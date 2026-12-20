/*
 * Reads what build.mjs wrote and says where each person's right hand should be in each pose, so a screenshot can be held
 * against it, and stops at anything in the files that doesn't add up. No sim.
 *
 *   node check.mjs
 *
 * For two turns at once on one bone, what the sim does isn't known, so it gives the hand for both orders, and for the
 * last turn alone, which is what shows if the sim doesn't add them.
 */

import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { SLOT_BYTES, SLOT_FILES, LOOKS } from "./build.mjs"
import { armTurn, gridFrame, gridTurn, GRID_FRAMES, NAME, numbers, PACKAGE, PEOPLE, POSES, SIDE } from "./poses.mjs"
import { about, multiply, placed, readSkeleton, turn, X } from "./skeleton.mjs"

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "out", PACKAGE)
const HOME = path.join(OUT, "SimObjects", "Humans", NAME)

// Every file layout.json lists is there at the size it says, and nothing else is.
const listed = JSON.parse(fs.readFileSync(path.join(OUT, "layout.json"), "utf8")).content
for (const f of listed) assert.equal(fs.statSync(path.join(OUT, f.path)).size, f.size, f.path)
const there = fs.readdirSync(OUT, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).length
assert.equal(there, listed.length + 2, "files beside those in layout.json")

// Each frame of the grid holds the turn its number stands for.
for (const [yaw, pitch] of [[0, 0], [-90, -90], [90, 90], [60, 60], [-13, 41], [88, -89]]) assert.deepEqual(gridTurn(gridFrame(yaw, pitch)), { pitch, yaw })
assert.equal(gridFrame(SIDE, SIDE), GRID_FRAMES - 1)

const titles = [...fs.readFileSync(path.join(HOME, "sim.cfg"), "utf8").matchAll(/^title=(.+)$/gm)].map((m) => m[1])
for (const title of titles) {
  const { gltf, bones } = readSkeleton(path.join(HOME, `${title}.gltf`)), bin = fs.readFileSync(path.join(HOME, `${title}.bin`))
  assert.equal(gltf.buffers[1].byteLength, bin.length)
  const parents = new Map()
  gltf.nodes.forEach((n) => (n.children ?? []).forEach((c) => { assert(!parents.has(c), `${title}: ${gltf.nodes[c].name} has two parents`); parents.set(c, n) }))
  assert.equal(new Set(gltf.nodes.map((n) => n.extensions.ASOBO_unique_id.id)).size, gltf.nodes.length, `${title}: an ID twice`)
  const xml = fs.readFileSync(path.join(HOME, `model.${title}`, `${title}.xml`), "utf8") + (title.endsWith("LAYERS") ? fs.readFileSync(path.join(HOME, `animations_${title}.xml`), "utf8") : "")
  for (const a of gltf.animations) {
    assert(xml.includes(`name="${a.name}"`), `${title}: nothing plays ${a.name}`)
    for (const s of a.samplers) {
      const [i, o] = [gltf.accessors[s.input], gltf.accessors[s.output]], v = gltf.bufferViews[o.bufferView]
      assert.equal(i.count, o.count)
      assert(v.byteOffset + v.byteLength <= bin.length)
      for (const k of [0, o.count - 1]) { const q = [0, 1, 2, 3].map((n) => bin.readFloatLE(v.byteOffset + (k * 4 + n) * 4)); assert(Math.abs(Math.hypot(...q) - 1) < 1e-4, `${title}: ${a.name} isn't a turn at key ${k}`) }
    }
  }
  // With every number at 0, the animations give back the rest pose.
  if (title.endsWith("PLAIN") || title.endsWith("HELPERS")) {
    const key = (name, k) => { const a = gltf.animations.find((x) => x.name === `${NAME}_${name}`), v = gltf.bufferViews[gltf.accessors[a.samplers[0].output].bufferView]; return [0, 1, 2, 3].map((n) => bin.readFloatLE(v.byteOffset + (k * 4 + n) * 4)) }
    const still = placed(bones, "RightHand").at, moved = placed(bones, "RightHand", { RightArm: key("ARM_X", SIDE), RightForeArm: key("ELBOW", 0) }).at
    assert(Math.hypot(...still.map((x, k) => x - moved[k])) < 1e-3, `${title}: the hand moves at 0`)
  }
  console.log(`ok   ${title}: ${gltf.nodes.length} bones, ${gltf.animations.length} animations`)
}
for (const f of SLOT_FILES) if (fs.existsSync(path.join(OUT, f))) for (const root of [OUT, LOOKS]) assert.equal(fs.statSync(path.join(root, f)).size, SLOT_BYTES, f)

const { bones } = readSkeleton(path.join(HOME, `${titles[0]}.gltf`))
const rest = (b) => bones.get(b).rest
const hand = (p, arm) => {
  const at = placed(bones, "RightHand", { RightArm: arm, RightForeArm: multiply(rest("RightForeArm"), about(X, p.elbow ?? 0)) }), from = placed(bones, "RightArm").at
  const palm = turn(at.turn, [0, 1, 0])
  const side = (v, plus, minus) => `${(Math.abs(v) * 100).toFixed(0).padStart(3)}cm ${v >= 0 ? plus : minus}`
  const d = at.at.map((x, k) => x - from[k])
  return `${side(d[2], "ahead ", "behind")} ${side(-d[0], "to their right", "to their left ")} ${side(d[1], "above", "below")}, fingers ${palm[1] > 0.5 ? "up" : palm[1] < -0.5 ? "down" : palm[2] > 0.5 ? "ahead" : palm[2] < -0.5 ? "back" : "sideways"}`
}
console.log("\nWhere the right hand goes, from the shoulder:")
for (const p of POSES) {
  console.log(`  ${p.name.padEnd(12)} ${hand(p, armTurn(rest("RightArm"), p))}   (${numbers(p).join(", ")})`)
  const axes = ["x", "y", "z"].filter((a) => p[a])
  if (axes.length < 2) continue
  console.log(`  ${"other order".padStart(12)} ${hand(p, armTurn(rest("RightArm"), p, "zyx"))}`)
  for (const a of axes) console.log(`  ${`${a} alone`.padStart(12)} ${hand(p, armTurn(rest("RightArm"), { [a]: p[a] }))}`)
}
console.log(`\n${Object.keys(PEOPLE).length} people: ${Object.entries(PEOPLE).map(([k, v]) => `\n  ${k.padEnd(8)} ${v}`).join("")}`)
