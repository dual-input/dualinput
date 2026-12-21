/*
 * p58: does one of the sim's own people look right in a cockpit, sitting in a seat and reaching for its controls?
 *
 *   node build.mjs build --pose <animation.gltf> --rig <rig.gltf> --people <parts.json> [--first Tom] [--second Priya] [--avatar <file>] [--guests <folders.json>] [--extra <kinds.json>]
 *   node build.mjs solve --pose <animation.gltf> --rig <rig.gltf>          works out the reaches again, for the package as it is
 *   node build.mjs install | remove          with the sim closed
 *
 * --pose and --people are p56's (p56-real-avatar/build.mjs says what they are), and --rig is a copy of the sim's own skeleton
 * for that person, the first file of their rig in --people. It makes three people:
 *
 *   SEATED   sits in the Baron 58P's right seat, its back, head, arms, and fingers moved by our numbers (body.mjs)
 *   SLOT     built as one person and written over with another before the sim first needs it, as in p56, with every
 *            texture folder of everyone in --people named from the start, so that list never changes
 *   SWAP     the same, with its own list of texture folders written over too, filled up with blank lines in place of p56's
 *            comment, which tells whether the list was read too early or the comment spoiled it
 *
 * With --avatar, the file avatar.mjs writes, everyone in it sits and moves as SEATED does, each by their own name. With
 * --guests, the folders avatar.mjs lists, there are four empty people too, each with room for an avatar that arrives while the
 * sim runs. guest.mjs fills them in, and says how they differ.
 *
 * For p60, the pilot's own avatar from --avatar, or else SEATED's person, is also each kind of object in KINDS, as
 * DUALINPUT_P58_KIND_<kind>, and an aircraft, as DUALINPUT_P58_KIND_Aircraft. With --extra <file>[,<file>...], each a JSON
 * list of { "name", "category", "sim_cfg", "files" }, it's also each of those, as DUALINPUT_P58_KIND_<name>, with sim_cfg added
 * to the end of its sim.cfg and files, named from its folder, beside it: a try whose settings can stay out of this tree until
 * the sim shows what they do. An entry with "aircraft": { "general", "borrow", "add" } is built as the aircraft is, in
 * SimObjects/Airplanes, with general's lines in its aircraft.cfg's [GENERAL] in place of the Category, the Baron's files that
 * borrow names, and add's text added to the end of each file it names.
 */

import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { communityDir } from "../../aircraft/lib/flights.mjs"
import { closed, from, SLOT_BYTES, withAnimations, write } from "../p56-real-avatar/build.mjs"
import { inRig, readSkeleton } from "../p56-real-avatar/skeleton.mjs"
import { angles, frames, GRIDS, GRIP_ORDER, gridTurn, gripTurns } from "./body.mjs"
import { COCKPIT, scene } from "./scene.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const NAME = "DUALINPUT_P58", PACKAGE = "dualinput-p58-cockpit"
export const GUESTS = ["PATHS_1", "PATHS_2", "LISTED_1", "LISTED_2"]
/** Room for each guest's copies of parts. The biggest of the sim's descriptions of one, a head's, is 138 KB. */
export const PART_SLOTS = 12, PART_BYTES = 262_144
export const OUT = path.join(HERE, "out", PACKAGE), LOOKS = path.join(HERE, "out", "second-look"), SOLVED = path.join(HERE, "out", "scene.json"), SKELETON = path.join(HERE, "out", "skeleton.json"), PLAYS = path.join(HERE, "out", "plays.json")
export const HOME = `SimObjects/Misc/${NAME}`
export const partFile = (w, k) => `${HOME}/guests/${w}_PART_${k}.gltf`
export const model = (w) => `${HOME}/model.${NAME}_${w}/${NAME}_${w}.xml`
const textures = (w) => `${HOME}/texture.${NAME}_${w}/texture.cfg`
/** What run.mjs writes over for each of the two that change. */
export const CHANGES = { SLOT: [model("SLOT")], SWAP: [model("SWAP"), textures("SWAP")] }

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback }
const guid = (name) => { const h = crypto.createHash("sha1").update(`dualinput/p58/${name}`).digest("hex"); return `{${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}}` }

/** The head comes before any animation file, since each of those holds a whole face of its own, and the first one merged is taken
 * to say where a face's bones sit. With ours first, 257 of the 259 in Tom's sat up to 2.6cm off, and his mouth and eyes broke (p59). */
export function modelXml(who, person, plays, animations, folder = `${HOME}/model.${NAME}_${who}`) {
  return `<?xml version="1.0" encoding="utf-8"?>\n<ModelInfo guid="${guid(who)}" version="1.1">\n\t<LODS>\n\t\t<LOD ModelFile="${from(folder, person.rig[0])}" MinSize="0">\n`
    + [...Object.values(person.models).map((m) => m[0]), ...(animations ? [animations] : []), ...plays.filter((p) => p.file).map((p) => p.file)].map((m) => `\t\t\t<MergeModel>${from(folder, m)}</MergeModel>\n`).join("")
    + `\t\t</LOD>\n\t</LODS>\n` + plays.map((p) => `\t<Animation name="${p.own ?? `${NAME}_${p.name}`}" guid="${guid(p.name)}" type="Sim"/>\n`).join("")
    + (plays.length ? `\t<Behaviors>\n\t\t<Include ModelBehaviorFile="Asobo\\Generic.xml"/>\n${plays.map((p) => `\t\t<Component ID="${NAME}_${p.name}">\n\t\t\t<UseTemplate Name="ASOBO_GT_Anim_Code">\n\t\t\t\t<ANIM_LENGTH>${p.length}</ANIM_LENGTH>\n\t\t\t\t<ANIM_NAME>${p.own ?? `${NAME}_${p.name}`}</ANIM_NAME>\n\t\t\t\t<ANIM_CODE>${p.code}</ANIM_CODE>\n\t\t\t</UseTemplate>\n\t\t</Component>\n`).join("")}\t</Behaviors>\n` : "")
    + `</ModelInfo>\n`
}
const textureCfg = (who, folders, base = `${HOME}/texture.${NAME}_${who}`) => `[fltsim]\n${folders.map((t, k) => `fallback.${k + 1}=${from(base, t)}\\\n`).join("")}`
/** For p60: SEATED's person as each kind of object the sim knows, from the SDK's list of sim.cfg categories, the ones most
 * likely to crash it last. Each needs a container of its own, since a container has one category. */
export const KINDS = ["StaticObject", "SimpleObject", "SimpleObjectSim", "Container", "GroundVehicle", "Boat", "Animal", "FlyingAnimal", "Human", "Parachute", "AircraftPilot", "ProceduralCharacter", "CharacterSim"]
export const kindTitle = (kind) => `${NAME}_KIND_${kind}`
/** And as an aircraft, the one kind the sim may move by its velocity, with the flight model, engines, and systems of the Baron
 * 58P the scene is in, copied from its package as the package is built, so nothing of the Baron's is in the tree. It has no
 * panel and no sound. */
export const AIRCRAFT = kindTitle("Aircraft")
const BORROWED = ["flight_model.cfg", "engines.cfg", "systems.cfg"]
/** A file's text filled up to a size with nothing the sim reads. */
export const fitted = (text, size, file) => { const spare = size - Buffer.byteLength(text); if (spare < 10) throw new Error(`${file} is over ${size} bytes`); return file.endsWith(".xml") ? `${text}<!--${" ".repeat(spare - 8)}-->\n` : text + "\n".repeat(spare) }
const filled = (text, file) => fitted(text, SLOT_BYTES, file)

/** A person as an aircraft of their own, in SimObjects/Airplanes: general's lines in [GENERAL], the Baron's files that borrow
 * names, and add's text at the end of each file it names. */
function aircraftFiles(title, sitter, plays, animations, baron, { general, borrow = [], add = {} }) {
  const plane = `SimObjects/Airplanes/${title}`, out = {
    [`${plane}/model.person/${title}.xml`]: modelXml(title.slice(NAME.length + 1), sitter, plays, animations, `${plane}/model.person`), [`${plane}/model.person/model.cfg`]: `[models]\nnormal=${title}.xml\n`,
    [`${plane}/texture.person/texture.cfg`]: textureCfg(null, sitter.textures, `${plane}/texture.person`),
    [`${plane}/aircraft.cfg`]: `[VERSION]\nmajor = 1\nminor = 0\n\n[GENERAL]\natc_type = "DUALINPUT"\natc_model = "P58"\n${general.trim()}\n\n[FLTSIM.0]\ntitle = "${title}"\nmodel = "person"\ntexture = "person"\nui_manufacturer = "Dual Input"\nui_type = "p58 person"\nui_variation = "person"\natc_id = "DI58"\natc_id_enable = 0\nisAirTraffic = 0\nisUserSelectable = 0\n`,
    ...Object.fromEntries(borrow.map((f) => [`${plane}/${f}`, fs.readFileSync(path.join(baron, f), "utf8")])),
  }
  for (const [f, text] of Object.entries(add)) out[`${plane}/${f}`] = `${out[`${plane}/${f}`] ?? ""}\n${text.trim()}\n`
  return out
}

function build() {
  const skeleton = inRig(readSkeleton(arg("pose")), arg("rig")), { bones } = skeleton, people = JSON.parse(fs.readFileSync(arg("people"), "utf8"))
  const first = people[arg("first", "Tom")], second = people[arg("second", "Priya")], solved = scene(bones)
  const own = arg("avatar") ? JSON.parse(fs.readFileSync(arg("avatar"), "utf8")) : {}
  const number = (n, most) => `(L:${NAME}_${n}, number) 0 max ${most} min`
  const plays = Object.entries(GRIDS).map(([name, g]) => ({ name, length: frames(g) - 1, code: number(name, frames(g) - 1), channels: [{ bone: g.bone, keys: Array.from({ length: frames(g) }, (_, f) => gridTurn(bones.get(g.bone).rest, g, angles(g, f))) }] }))
  for (const s of ["Left", "Right"]) {
    const held = GRIP_ORDER.map((n) => gripTurns(bones, s, n))
    plays.push({ name: `GRIP_${s[0]}`, length: GRIP_ORDER.length - 1, code: number(`GRIP_${s[0]}`, GRIP_ORDER.length - 1), channels: Object.keys(held[0]).map((bone) => ({ bone, keys: held.map((h) => h[bone]) })) })
  }
  // In flight, crosscheck-p12-follow puts the person where the seat will be a frame later, as if every frame took as long as the
  // last. One that's 1ms longer leaves them 8cm off at 160kt, ahead or behind. By the frame that shows it, the module has read
  // how far off they are, too late to move them, so this has the hips make up for it, and all the rest hangs from the hips. It
  // doesn't work in flight, and stays off (STEADY): a pose shows a frame late too, so the hips make up for the frame before, and
  // the shake grows. Parked, where the error holds still, it put them right. The module gives the person's place turned by
  // heading only, so the pitch is taken out here.
  const hips = bones.get("Hips").at, pitch = "(A:PLANE PITCH DEGREES, radians)", from12 = (n) => `(L:CROSSCHECK_P12_${n}, number)`
  plays.push({
    name: "HIPS", length: 100, channels: [{ bone: "Hips", keys: Array.from({ length: 101 }, (_, k) => [hips[0], hips[1], hips[2] + (k - 50) / 100]) }],
    code: `(L:${NAME}_STEADY, number) ${from12("MODE")} 1 == * ${solved.origin[2]} ${from12("SEAT_FWD")} ${pitch} cos * ${from12("SEAT_UP")} ${pitch} sin * - - * 0.5 + 100 * 0 max 100 min`,
  })
  // The sim's own blink, which moves only the face. An animation goes by the name in its file, so it keeps the sim's.
  const blink = { name: "BLINK", own: "Default_Blink_01", file: "ProceduralAssets/Characters/Animation/FacialExpressions/Default_Blink_01.gltf", length: 100, code: number("BLINK", 100) }
  plays.push({ name: "LEGS", length: 1, code: "0", channels: Object.entries(solved.still).map(([bone, q]) => ({ bone, keys: [q, q] })) })
  const made = withAnimations(skeleton, { original: from(HOME, "ProceduralAssets/Characters/Animation/FacialExpressions/Default_Idle.bin"), name: `${NAME}_SEATED.bin` }, plays.map((p) => ({ name: `${NAME}_${p.name}`, channels: p.channels })))
  const everywhere = [...new Set([first, second, ...Object.values(people)].flatMap((p) => p.textures))], animations = `${HOME}/${NAME}_SEATED.gltf`
  const files = {
    [animations]: made.gltf, [`${HOME}/${NAME}_SEATED.bin`]: made.bin,
    [model("SEATED")]: modelXml("SEATED", first, [...plays, blink], animations), [textures("SEATED")]: textureCfg("SEATED", first.textures),
    [model("SLOT")]: filled(modelXml("SLOT", first, []), model("SLOT")), [textures("SLOT")]: textureCfg("SLOT", everywhere),
    [model("SWAP")]: filled(modelXml("SWAP", first, []), model("SWAP")), [textures("SWAP")]: filled(textureCfg("SWAP", first.textures), textures("SWAP")),
  }
  for (const [w, p] of Object.entries(own)) Object.assign(files, p.files, { [model(w)]: modelXml(w, p, [...plays, blink], animations), [textures(w)]: textureCfg(w, p.textures) })
  const folders = arg("guests") && JSON.parse(fs.readFileSync(arg("guests"), "utf8")), guests = folders ? GUESTS : []
  for (const w of guests) {
    files[model(w)] = filled(modelXml(w, { rig: first.rig, models: {} }, []), model(w))
    files[textures(w)] = textureCfg(w, w.startsWith("LISTED") ? folders : [])
    for (let k = 0; k < PART_SLOTS; k++) files[partFile(w, k)] = fitted('{"asset":{"version":"2.0"}}', PART_BYTES, partFile(w, k))
  }
  // The pilot's own avatar where there is one, so p60's pictures compare with p59's.
  const sitter = own.ME ?? first
  const extra = (arg("extra")?.split(",") ?? []).flatMap((f) => JSON.parse(fs.readFileSync(f, "utf8")))
  const baron = path.dirname(path.dirname(COCKPIT))
  for (const { name: kind, aircraft } of extra.filter((e) => e.aircraft)) Object.assign(files, aircraftFiles(kindTitle(kind), sitter, [...plays, blink], animations, baron, aircraft))
  for (const { name: kind, category = kind, sim_cfg = "", files: beside = {} } of [...KINDS.map((name) => ({ name })), ...extra.filter((e) => !e.aircraft)]) {
    const home = `SimObjects/Misc/${kindTitle(kind)}`, folder = `${home}/model.${kind}`
    Object.assign(files, {
      [`${folder}/${kindTitle(kind)}.xml`]: modelXml(`KIND_${kind}`, sitter, [...plays, blink], animations, folder), [`${folder}/model.cfg`]: `[models]\nnormal=${kindTitle(kind)}.xml\n`,
      [`${home}/texture.${kind}/texture.cfg`]: textureCfg(null, sitter.textures, `${home}/texture.${kind}`),
      [`${home}/sim.cfg`]: `[VERSION]\nmajor=1\nminor=0\n\n[fltsim.0]\ntitle=${kindTitle(kind)}\nmodel=${kind}\ntexture=${kind}\n\n[General]\ncategory=${category}\n${sim_cfg ? `\n${sim_cfg.trim()}\n` : ""}`,
      ...Object.fromEntries(Object.entries(beside).map(([f, text]) => [`${home}/${f}`, text])),
    })
  }
  Object.assign(files, aircraftFiles(AIRCRAFT, sitter, [...plays, blink], animations, baron, { general: 'Category = "airplane"', borrow: BORROWED }))
  const titles = ["SEATED", "SLOT", "SWAP", ...Object.keys(own), ...guests]
  for (const w of titles) files[`${HOME}/model.${NAME}_${w}/model.cfg`] = `[models]\nnormal=${NAME}_${w}.xml\n`
  files[`${HOME}/sim.cfg`] = "[VERSION]\nmajor=1\nminor=0\n\n" + titles.map((w, k) => `[fltsim.${k}]\ntitle=${NAME}_${w}\nmodel=${NAME}_${w}\ntexture=${NAME}_${w}\n\n`).join("") + "[General]\ncategory=StaticObject\n"
  fs.rmSync(path.join(HERE, "out"), { recursive: true, force: true })
  write(OUT, files)
  write(LOOKS, { [model("SLOT")]: filled(modelXml("SLOT", second, []), model("SLOT")), [model("SWAP")]: filled(modelXml("SWAP", second, []), model("SWAP")), [textures("SWAP")]: filled(textureCfg("SWAP", second.textures), textures("SWAP")) })
  fs.writeFileSync(SOLVED, JSON.stringify({ origin: solved.origin, list: solved.list }, null, 1))
  fs.writeFileSync(SKELETON, JSON.stringify([...bones]))
  fs.writeFileSync(PLAYS, JSON.stringify({ plays: [...plays, blink].map(({ channels, ...p }) => p), animations }))
  const date = (BigInt(Date.now()) + 11_644_473_600_000n) * 10_000n, list = Object.keys(files).map((f) => ({ path: f, size: fs.statSync(path.join(OUT, f)).size }))
  fs.writeFileSync(path.join(OUT, "layout.json"), `{\n  "content": [\n${list.map((f) => `    { "path": ${JSON.stringify(f.path)}, "size": ${f.size}, "date": ${date} }`).join(",\n")}\n  ]\n}\n`)
  fs.writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify({
    dependencies: [], content_type: "MISC", title: "Dual Input p58", manufacturer: "", creator: "Dual Input", package_version: "0.1.0", minimum_game_version: "1.8.14",
    export_type: "Community", builder: "Microsoft Flight Simulator 2024", package_order_hint: "CUSTOM_SIMOBJECTS", release_notes: { neutral: { LastUpdate: "", OlderHistory: "" } },
  }, null, 2) + "\n")
  console.log(`${titles.length} people, ${plays.length} animations, ${everywhere.length} texture folders, ${(list.reduce((n, f) => n + f.size, 0) / 1e6).toFixed(1)} MB, in out/${PACKAGE}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const to = path.join(communityDir(), PACKAGE)
  if (process.argv[2] === "build") build()
  else if (process.argv[2] === "install") { closed(); fs.rmSync(to, { recursive: true, force: true }); fs.cpSync(OUT, to, { recursive: true }); console.log(`${PACKAGE} is in Community`) }
  else if (process.argv[2] === "remove") { closed(); fs.rmSync(to, { recursive: true, force: true }); console.log(`${PACKAGE} is out of Community`) }
  else if (process.argv[2] === "solve") { const { origin, list } = scene(inRig(readSkeleton(arg("pose")), arg("rig")).bones); fs.writeFileSync(SOLVED, JSON.stringify({ origin, list }, null, 1)); console.log(list.map((p) => `${p.name} ${(p.off * 100).toFixed(1)}cm`).join(", ")) }
  else throw new Error("say build, solve, install, or remove")
}
