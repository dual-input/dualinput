/*
 * p56: can a figure of ours be one of the sim's own people, with its arm and fingers moved by our numbers, and its looks
 * given to it while the sim runs?
 *
 *   node build.mjs build --pose <animation.gltf> --people <parts.json> [--first Tom] [--second Priya] [--only PLAIN,GRID]
 *   node build.mjs install          copies it into Community, with the sim closed
 *   node build.mjs remove           takes it out again, with the sim closed
 *
 * --pose is a copy of one of the sim's own animations of its 323-bone person, such as FacialExpressions/Default_Idle.gltf.
 * Our animations go into a copy of it, since one made from nothing crashed the sim. --people lists, for each person, the
 * sim's files for their skeleton (rig), parts (models), and textures, by path. Both come out of a running sim, and hold
 * what's Asobo's, so neither is in the tree, and nor is what this writes to out/.
 *
 * The people and what each would show are in poses.mjs, and run.mjs brings them in.
 */

import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

import { communityDir } from "../../aircraft/lib/flights.mjs"
import { about, multiply, readSkeleton, X, Y, Z } from "./skeleton.mjs"
import { armTurn, ELBOW, GRID_FRAMES, gridTurn, NAME, PACKAGE, PEOPLE, SIDE } from "./poses.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(HERE, "out", PACKAGE)
const HOME = `SimObjects/Humans/${NAME}`
/** The size every file of the slot is filled up to, since layout.json lists each file's size and the sim reads it once. */
export const SLOT_BYTES = 16_384
export const SLOT_FILES = [`${HOME}/model.${NAME}_SLOT/${NAME}_SLOT.xml`, `${HOME}/texture.${NAME}_SLOT/texture.cfg`]
export const LOOKS = path.join(HERE, "out", "second-look")

const FINGERS = ["Thumb", "Index", "Middle", "Ring", "Pinky"].flatMap((f) => [1, 2, 3].map((k) => ({ bone: `RightHand${f}${k}`, degrees: f === "Thumb" ? 25 : 75 })))

const guid = (name) => { const h = crypto.createHash("sha1").update(`dualinput/p56/${name}`).digest("hex"); return `{${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}}` }
export const from = (folder, file) => path.posix.relative(folder, file).replaceAll("/", "\\")
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback }

/** A glTF of ours: the sim's own animation file with its movement left out and ours put in. Each of `animations` is
 * { name, channels: [{ bone, keys: [quaternion, ...] }] }, its keys a thirtieth of a second apart. Keys of three numbers are
 * places from the bone's parent, in meters, in place of turns. */
export function withAnimations(skeleton, bin, animations, change = () => {}) {
  const g = structuredClone(skeleton.gltf), chunks = []
  let size = 0
  g.buffers = [{ ...g.buffers[0], uri: bin.original }, { uri: bin.name, byteLength: 0 }]
  const add = (floats, type, extra) => {
    const b = Buffer.from(new Float32Array(floats).buffer)
    g.bufferViews.push({ buffer: 1, byteOffset: size, byteLength: b.length })
    g.accessors.push({ bufferView: g.bufferViews.length - 1, componentType: 5126, count: floats.length / { VEC4: 4, VEC3: 3, SCALAR: 1 }[type], type, ...extra })
    chunks.push(b)
    size += b.length
    return g.accessors.length - 1
  }
  change(g)
  const node = new Map(g.nodes.map((n, i) => [n.name, i])), times = new Map()
  const input = (n) => { if (!times.has(n)) times.set(n, add(Array.from({ length: n }, (_, k) => k / 30), "SCALAR", { min: [0], max: [Math.fround((n - 1) / 30)] })); return times.get(n) }
  g.animations = animations.map(({ name, channels }) => {
    const samplers = channels.map(({ keys }) => ({ input: input(keys.length), output: add(keys.flat(), `VEC${keys[0].length}`), interpolation: "LINEAR" }))
    return { name, samplers, channels: channels.map(({ bone, keys }, sampler) => { if (!node.has(bone)) throw new Error(`no bone ${bone}`); return { sampler, target: { node: node.get(bone), path: keys[0].length === 3 ? "translation" : "rotation" } } }) }
  })
  g.buffers[1].byteLength = size
  return { gltf: JSON.stringify(g), bin: Buffer.concat(chunks) }
}

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, k) => from + k)

/** Each person's own animations, the code that plays them, and how their skeleton differs. */
function recipes({ bones }) {
  const rest = (b) => bones.get(b).rest
  const one = (name, bone, axis, low, high, code) => ({ name, channels: [{ bone, keys: range(low, high).map((d) => multiply(rest(bone), about(axis, d))) }], length: high - low, code })
  const number = (v, shift, most) => `(L:${NAME}_${v}, number) ${shift} + 0 max ${most} min`
  const elbow = one("ELBOW", "RightForeArm", X, 0, ELBOW, number("ELBOW", 0, ELBOW))
  const fingers = { name: "FINGERS", length: 30, code: `(L:${NAME}_FINGERS, number) 30 * 0 max 30 min`, channels: FINGERS.map(({ bone, degrees }) => ({ bone, keys: range(0, 30).map((k) => multiply(rest(bone), about(X, (degrees * k) / 30))) })) }
  const axis = (a, v) => one(`ARM_${a}`, "RightArm", v, -SIDE, SIDE, number(`ARM_${a}`, SIDE, 2 * SIDE))
  const x = axis("X", X), y = axis("Y", Y), z = axis("Z", Z)
  const grid = { name: "GRID", length: GRID_FRAMES - 1, code: number("GRID", 0, GRID_FRAMES - 1), channels: [{ bone: "RightArm", keys: range(0, GRID_FRAMES - 1).map((f) => { const { yaw, pitch } = gridTurn(f); return armTurn(rest("RightArm"), { x: pitch, z: yaw }, "zx") }) }] }

  // HELPERS: Shoulder > turn z > turn y > Arm, which keeps its own rest pose and turns about x.
  const helper = (a, v) => ({ name: `ARM_${a}`, length: 2 * SIDE, code: number(`ARM_${a}`, SIDE, 2 * SIDE), channels: [{ bone: `${NAME}_TURN_${a}`, keys: range(-SIDE, SIDE).map((d) => about(v, d)) }] })
  const insert = (g) => {
    const arm = g.nodes.findIndex((n) => n.name === "RightArm"), shoulder = g.nodes.find((n) => n.name === "RightShoulder"), bone = g.nodes[arm]
    const joint = (a, children, more) => { g.nodes.push({ name: `${NAME}_TURN_${a}`, rotation: [0, 0, 0, 1], translation: [0, 0, 0], extensions: { ASOBO_unique_id: { id: `${NAME}_TURN_${a}` } }, children, ...more }); return g.nodes.length - 1 }
    const inner = joint("Y", [arm]), outer = joint("Z", [inner], { translation: bone.translation })
    bone.translation = [0, 0, 0]
    shoulder.children = shoulder.children.map((c) => (c === arm ? outer : c))
  }
  // LAYERS: each pose is a still animation of its own, and the graph blends between the two nearest.
  const steps = [-90, -45, 0, 45, 90]
  const still = (a, v) => steps.map((d) => ({ name: `ARM_${a}_${d < 0 ? "M" : "P"}${Math.abs(d)}`, threshold: d, channels: [{ bone: "RightArm", keys: [0, 1].map(() => multiply(rest("RightArm"), about(v, d))) }] }))
  return {
    PLAIN: { plays: [x, elbow, fingers] },
    STACK: { plays: [x, y, z, elbow, fingers] },
    LAYERS: { plays: [], layers: { X: still("X", X), Y: still("Y", Y), Z: still("Z", Z) } },
    RIG: { plays: [x, elbow, fingers], ownRig: true },
    HELPERS: { plays: [x, helper("Y", Y), helper("Z", Z), elbow, fingers], ownRig: true, change: insert },
    GRID: { plays: [grid, elbow, fingers] },
    SLOT: { plays: [x, elbow, fingers] },
  }
}

function modelXml(title, person, recipe, files) {
  const folder = `${HOME}/model.${title}`
  const merged = [...(recipe.ownRig ? [] : [files.animations]), ...Object.values(person.models).map((m) => m[0])]
  const all = recipe.plays.map((p) => p.name)
  const code = recipe.plays.map((p) => `\t\t<Component ID="${NAME}_${p.name}">\n\t\t\t<UseTemplate Name="ASOBO_GT_Anim_Code">\n\t\t\t\t<ANIM_LENGTH>${p.length}</ANIM_LENGTH>\n\t\t\t\t<ANIM_NAME>${NAME}_${p.name}</ANIM_NAME>\n\t\t\t\t<ANIM_CODE>${p.code}</ANIM_CODE>\n\t\t\t</UseTemplate>\n\t\t</Component>\n`).join("")
  return `<?xml version="1.0" encoding="utf-8"?>\n<ModelInfo guid="${guid(title)}" version="1.1">\n\t<LODS>\n\t\t<LOD ModelFile="${from(folder, recipe.ownRig ? files.animations : person.rig[0])}" MinSize="0">\n`
    + merged.map((m) => `\t\t\t<MergeModel>${from(folder, m)}</MergeModel>\n`).join("")
    + `\t\t</LOD>\n\t</LODS>\n`
    + (recipe.layers ? `\t<AnimationInclude>\n\t\t<Include File="${from(folder, files.graph)}"/>\n\t</AnimationInclude>\n` : "")
    + all.map((n) => `\t<Animation name="${NAME}_${n}" guid="${guid(`${title}/${n}`)}" type="Sim"/>\n`).join("")
    + (all.length ? `\t<Behaviors>\n\t\t<Include ModelBehaviorFile="Asobo\\Generic.xml"/>\n${code}\t</Behaviors>\n` : "")
    + `</ModelInfo>\n`
}

const textureCfg = (title, person) => `[fltsim]\n${person.textures.map((t, k) => `fallback.${k + 1}=${from(`${HOME}/texture.${title}`, t)}\\\n`).join("")}`

function graphXml(title, { layers }) {
  const all = Object.values(layers).flat()
  return `<?xml version="1.0" encoding="utf-8"?>\n<ModelInfo version="1.1" guid="${guid(`${title}/graph`)}">\n`
    + all.map((p) => `\t<Animation name="${NAME}_${p.name}" guid="${guid(`${title}/${p.name}`)}" type="Standard"/>\n`).join("")
    + `\t<AnimGraph>\n` + Object.entries(layers).map(([a, poses]) => `\t\t<Layer name="Arm${a}" weight="1">\n\t\t\t<DefaultState name="Turns${a}"/>\n\t\t\t<BlendTreeState name="Turns${a}"><Animations>${poses.map((p) => `<Animation guid="${guid(`${title}/${p.name}`)}" loop="True" speed="1" threshold="${p.threshold}.0"/>`).join("")}</Animations><Value>(L:${NAME}_ARM_${a}, number)</Value></BlendTreeState>\n\t\t</Layer>\n`).join("")
    + `\t</AnimGraph>\n</ModelInfo>\n`
}

/** Filled up with nothing the sim reads, to a size that never changes. */
export function filled(text, file) {
  const spare = SLOT_BYTES - Buffer.byteLength(text)
  if (spare < 10) throw new Error(`${file} needs more than ${SLOT_BYTES} bytes`)
  return file.endsWith(".xml") ? `${text}<!--${" ".repeat(spare - 8)}-->\n` : `${text};${" ".repeat(spare - 2)}\n`
}

export function write(root, files) {
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), content)
  }
}

function build() {
  const skeleton = readSkeleton(arg("pose")), people = JSON.parse(fs.readFileSync(arg("people"), "utf8"))
  const first = people[arg("first", "Tom")], second = people[arg("second", "Priya")]
  if (!first || !second) throw new Error(`--people has only ${Object.keys(people).join(", ")}`)
  const only = arg("only")?.split(",") ?? Object.keys(PEOPLE), all = recipes(skeleton), files = {}
  // The sim's file names its own data, which the copy goes on naming where it is in the sim.
  const original = from(HOME, "ProceduralAssets/Characters/Animation/FacialExpressions/Default_Idle.bin")
  for (const who of only) {
    const title = `${NAME}_${who}`, recipe = all[who]
    const animations = [...recipe.plays, ...Object.values(recipe.layers ?? {}).flat()].map((a) => ({ name: `${NAME}_${a.name}`, channels: a.channels }))
    const made = withAnimations(skeleton, { original, name: `${title}.bin` }, animations, recipe.change)
    const named = { animations: `${HOME}/${title}.gltf`, graph: `${HOME}/animations_${title}.xml` }
    files[named.animations] = made.gltf
    files[`${HOME}/${title}.bin`] = made.bin
    if (recipe.layers) files[named.graph] = graphXml(title, recipe)
    files[`${HOME}/model.${title}/model.cfg`] = `[models]\nnormal=${title}.xml\n`
    files[`${HOME}/model.${title}/${title}.xml`] = modelXml(title, first, recipe, named)
    files[`${HOME}/texture.${title}/texture.cfg`] = textureCfg(title, first)
    if (who === "SLOT") {
      const looks = [modelXml(title, second, recipe, named), textureCfg(title, second)]
      SLOT_FILES.forEach((f, k) => { files[f] = filled(files[f], f); write(LOOKS, { [f]: filled(looks[k], f) }) })
    }
  }
  files[`${HOME}/sim.cfg`] = "[VERSION]\nMajor=1\nMinor=0\n\n" + only.map((w, k) => `[fltsim.${k}]\ntitle=${NAME}_${w}\nmodel=${NAME}_${w}\ntexture=${NAME}_${w}\nanimation=\n\n`).join("")
    + "[General]\ncategory=Human\nconvention=AsoboConvention\nDistanceToNotAnimate=250\n\n[contact_points]\nwheel_radius=1\nstatic_pitch=0.0\nstatic_cg_height=0\n\n[DesignSpecs]\nmax_speed_mph=3.2\nacceleration_constants=5, 1\ndeceleration_constants=5, 1\n"
  fs.rmSync(OUT, { recursive: true, force: true })
  write(OUT, files)
  const date = (BigInt(Date.now()) + 11_644_473_600_000n) * 10_000n
  const list = Object.keys(files).map((f) => ({ path: f, size: fs.statSync(path.join(OUT, f)).size }))
  fs.writeFileSync(path.join(OUT, "layout.json"), `{\n  "content": [\n${list.map((f) => `    { "path": ${JSON.stringify(f.path)}, "size": ${f.size}, "date": ${date} }`).join(",\n")}\n  ]\n}\n`)
  fs.writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify({
    dependencies: [], content_type: "MISC", title: "Dual Input p56", manufacturer: "", creator: "Dual Input", package_version: "0.1.0", minimum_game_version: "1.8.14",
    export_type: "Community", builder: "Microsoft Flight Simulator 2024", package_order_hint: "CUSTOM_SIMOBJECTS", release_notes: { neutral: { LastUpdate: "", OlderHistory: "" } },
  }, null, 2) + "\n")
  console.log(`${only.length} people, ${list.length} files, ${(list.reduce((n, f) => n + f.size, 0) / 1e6).toFixed(1)} MB, in out/${PACKAGE}`)
}

export function closed() {
  const tasks = spawnSync("tasklist", ["/fi", "imagename eq FlightSimulator2024.exe"], { encoding: "utf8" }).stdout
  if (/FlightSimulator2024/i.test(tasks)) throw new Error("the sim is running, and reads packages as it starts: close it first")
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const to = path.join(communityDir(), PACKAGE)
  if (process.argv[2] === "build") build()
  else if (process.argv[2] === "install") { closed(); fs.rmSync(to, { recursive: true, force: true }); fs.cpSync(OUT, to, { recursive: true }); console.log(`${PACKAGE} is in Community`) }
  else if (process.argv[2] === "remove") { closed(); fs.rmSync(to, { recursive: true, force: true }); console.log(`${PACKAGE} is out of Community`) }
  else throw new Error("say build, install, or remove")
}
