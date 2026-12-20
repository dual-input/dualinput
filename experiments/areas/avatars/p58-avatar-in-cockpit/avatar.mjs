/*
 * The avatar this PC's pilot made in the sim's Customize Identity menu, as a person build.mjs can put in a seat.
 *
 *   node avatar.mjs --out <file> [--save <profile_00>]          with the sim running, at its menu or in a flight
 *
 * The sim's Steam version saves the avatar as a list of parts. This finds the sim's own files for each, through the sim's
 * inspector, and writes their paths to --out, which describes the pilot, so keep it out of the tree. From the save it reads
 * only the avatar's block.
 *
 * Three things aren't in that list:
 *
 *   Arms    A part says which sections of the body it covers. With no "Forearms" among them, the sim's long arms go in, and
 *           otherwise only its hands, unless something covers those too. The head says which skin they have.
 *   Colors  A part's model comes plain, and the sim multiplies it by a color from the part's description. A package can't
 *           ask for that, so a colored part is a changed copy of the model's short description, with its shape and textures
 *           still the sim's.
 *   How     the sim reads such a color isn't known, so there are two people: ME with it turned from sRGB to linear, as glTF
 *           has it, and ME_RAW with it as it stands.
 */

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { posix } from "node:path"

import { Inspector, listPages } from "../../../tools/inspector.mjs"

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined }
if (!arg("out")) throw new Error("say where to write it, with --out")
const ARMS = "ProceduralAssets/Characters/ProceduralPart/Asobo_BodyPart/Arms", COMMON = "SimObjects/ProceduralCharacters/Common", HOME = "SimObjects/Misc/DUALINPUT_P58/avatar"
const inside = (folder, file) => posix.normalize(`${folder}/${file.replaceAll("\\", "/")}`)

// ------------------------------------------------ the list

function newestSave() {
  const steam = /SteamPath\s+REG_SZ\s+(.+)/.exec(spawnSync("reg", ["query", "HKCU\\Software\\Valve\\Steam", "/v", "SteamPath"], { encoding: "utf8" }).stdout)?.[1].trim()
  if (!steam) throw new Error("Steam isn't on this PC")
  const users = path.join(steam, "userdata"), saves = fs.readdirSync(users).map((u) => path.join(users, u, "2537590", "remote", "profile_00")).filter((f) => fs.existsSync(f))
  if (!saves.length) throw new Error("the sim has saved nothing in Steam's folder")
  return saves.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0]
}
const save = fs.readFileSync(arg("save") ?? newestSave(), "latin1"), from = save.indexOf("<ProceduralGeneration.ProceduralInstance>")
if (from < 0) throw new Error("the save holds no avatar")
const block = save.slice(from, save.indexOf("</ProceduralGeneration.ProceduralInstance>", from))
const pilot = block.split("<ProceduralVariation>").find((v) => v.includes("<VariationName>DEFAULT</VariationName>"))
const base = /<RequiredBasePath>([^<]+)</.exec(pilot)[1].replaceAll("\\", "/")
const list = [...pilot.matchAll(/<RequiredPartPath>([^<]+)</g)].map((m) => { const [file, choice = ""] = m[1].split(";"), [kind, value] = choice.split(":"); return { file: file.replaceAll("\\", "/"), [kind.toLowerCase() || "plain"]: value ?? true } })

// ------------------------------------------------ the sim's files

const pages = await listPages(), insp = await new Inspector((pages.find((p) => p.title !== "mainUi" && /efb|toolbar/i.test(`${p.title} ${p.url}`)) ?? pages[0]).id).open()
const known = new Map()
/** A text file of the sim's packages, or undefined when there's none there. */
async function read(file) {
  if (known.has(file)) return known.get(file)
  await insp.evaluate(`(function(){var r=new XMLHttpRequest();window.DUALINPUT_P58_FILE=null;r.onreadystatechange=function(){if(r.readyState===4)window.DUALINPUT_P58_FILE=r.status+' '+(r.status===200?r.responseText:'')};r.open('GET',${JSON.stringify(`coui://html_ui/VFS/${file}`)},true);r.send()})();1`)
  for (let k = 0; k < 600; k++) {
    const got = await insp.evaluate("window.DUALINPUT_P58_FILE")
    if (got) { known.set(file, got.startsWith("200 ") ? got.slice(4) : undefined); return known.get(file) }
    await new Promise((ok) => setTimeout(ok, 20))
  }
  throw new Error(`the sim gave no answer about ${file}`)
}
const need = async (file) => { const t = await read(file); if (t === undefined) throw new Error(`the sim has no ${file}`); return t }

/** A model's files, most detailed first. Its XML isn't named after the model everywhere: a hairstyle's is named after its folder. */
async function levels(home, model) {
  for (const name of [model, posix.basename(home)]) {
    const folder = `${home}/model.${model}`, xml = await read(`${folder}/${name}.xml`)
    if (xml) return [...xml.matchAll(/ModelFile="([^"]+)"/gi)].map((m) => inside(folder, m[1]))
  }
  throw new Error(`no model ${model} in ${home}`)
}
const value = (cfg, key) => new RegExp(`^\\s*${key}\\s*=\\s*"([^"]*)"`, "im").exec(cfg)?.[1]
const rgb = (text) => text.split(",").map((x) => Number.parseInt(x, 10))

/** The color of each material a part lets a pilot choose: { material: [r, g, b] }, from 0 to 255. */
function colors(cfg, choice, file) {
  const out = {}, blocks = new Map([...cfg.matchAll(/^\[Material\.(\d+)\]([\s\S]*?)(?=^\[|(?![\s\S]))/gm)].map((m) => [m[1], m[2]]))
  const variation = choice.var && [...cfg.matchAll(/^\[PartVariation\.\d+\]([\s\S]*?)(?=^\[|(?![\s\S]))/gm)].map((m) => m[1]).find((v) => value(v, "variation_name")?.toLowerCase() === choice.var.toLowerCase())
  if (choice.var && !variation) throw new Error(`${file} doesn't come in ${choice.var}`)
  for (const [k, text] of blocks) {
    const color = (variation && new RegExp(`Material\\.${k}\\s*#\\s*color\\.0\\s*#\\s*([\\d, ]+)`).exec(variation)?.[1]) ?? new RegExp(`^\\s*color\\.${choice.color ?? 0}\\s*=\\s*([\\d, ]+)`, "m").exec(text)?.[1]
    if (!color) throw new Error(`${file} has no color ${choice.color ?? 0}`)
    for (const name of value(text, "material_name").split(",")) out[name.trim()] = rgb(color)
  }
  return out
}

/** A model's description with those colors in it, naming the sim's shape and textures from where the copy will be. */
function colored(text, folder, chosen, linear) {
  const g = JSON.parse(text), to = (c) => (!linear ? c / 255 : c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4), done = []
  for (const m of g.materials ?? []) if (chosen[m.name]) { (m.pbrMetallicRoughness ??= {}).baseColorFactor = [...chosen[m.name].map((c) => Number(to(c).toFixed(5))), 1]; done.push(m.name) }
  if (!done.length) throw new Error(`none of ${Object.keys(chosen).join(", ")} in ${folder}`)
  for (const f of [...(g.images ?? []), ...(g.buffers ?? [])]) {
    if (!f.uri) continue // a stand-in, for a reader that can't unpack the real one
    // Some name a folder of the sim makers' that never shipped, and the sim finds those textures by name.
    const at = inside(folder, f.uri)
    f.uri = posix.relative(HOME, /^ProceduralAssets\//i.test(at) ? at : `${folder}/${posix.basename(at)}`).replaceAll("/", "\\")
  }
  return JSON.stringify(g)
}

// ------------------------------------------------ the person

const bodyCfg = await need(base), sex = value(bodyCfg, "Gender"), build = { heavyweight: "_Heavy", thinweight: "_Thin" }[value(bodyCfg, "BodyMass")?.toLowerCase()] ?? ""
const rigXml = `${COMMON}/model.Rig_${sex}${build}/Rig_${sex}${build}.xml`
const rig = [...(await need(rigXml)).matchAll(/<LOD ModelFile="([^"]+)"/gi)].map((m) => inside(posix.dirname(rigXml), m[1]))
const people = { ME: { linear: true }, ME_RAW: { linear: false } }
for (const p of Object.values(people)) Object.assign(p, { rig, models: {}, textures: [], files: {} })
const everyone = Object.values(people), covered = new Set()
let skin
for (const part of list) {
  const cfg = await need(part.file), home = posix.dirname(part.file), model = value(cfg, "model"), name = value(cfg, "partgroup").toLowerCase(), files = await levels(home, model), shape = await need(files[0])
  for (const m of cfg.matchAll(/SectionId\.\d+\s*=\s*"([^"]+)"/g)) covered.add(m[1].toLowerCase())
  skin ??= /\[EnforceBiometrics\][\s\S]*?SkinColor\s*=\s*"(\d+)"/i.exec(cfg)?.[1]
  const chosen = colors(cfg, part, part.file), dyed = Object.keys(chosen).length > 0
  for (const p of everyone) {
    p.textures.push(`${home}/texture`)
    if (!dyed) { p.models[name] = files; continue }
    const own = `${HOME}/${p.linear ? "ME" : "ME_RAW"}_${name}.gltf`
    p.files[own] = colored(shape, posix.dirname(files[0]), chosen, p.linear)
    p.models[name] = [own]
    p.textures.push(posix.dirname(files[0]))
  }
  console.log(`${name}: ${value(cfg, "title")}${dyed ? `, colored ${[...new Set(Object.values(chosen).map((c) => c.join(" ")))].join(" and ")}` : ""}`)
}
if (!covered.has("hands")) {
  if (!skin) throw new Error("the head doesn't say which skin the arms have")
  const kind = covered.has("forearms") ? "Arms_Hand" : "Arms_Long", files = await levels(`${ARMS}/${kind}`, `Adult_${sex}`)
  for (const p of everyone) { p.models.arms = files; p.textures.push(`${ARMS}/${kind}/texture.${skin}`) }
  console.log(`arms: ${kind}, skin ${skin}`)
}
// A part's own textures come first, and then wherever its texture.cfg sends the sim next, which is often back to itself.
for (const p of everyone) {
  const seen = new Set(), fresh = (t) => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase())
  p.textures = p.textures.filter(fresh)
  for (let k = 0; k < p.textures.length; k++) for (const [, next] of ((await read(`${p.textures[k]}/texture.cfg`)) ?? "").matchAll(/fallback\.\d+\s*=\s*(\S+)/gi)) p.textures.push(...[inside(p.textures[k], next).replace(/\/$/, "")].filter(fresh))
  for (const m of Object.values(p.models)) if (!p.files[m[0]]) await need(m[0])
}
await need(rig[0])
await insp.evaluate("delete window.DUALINPUT_P58_FILE;1")
insp.close()
fs.writeFileSync(arg("out"), JSON.stringify(people, null, 1))
console.log(`body: ${sex}${build.replace("_", ", ")}, on ${posix.basename(rig[0])}; ${Object.keys(people.ME.models).length} parts, ${Object.keys(people.ME.files).length} of them colored copies, ${people.ME.textures.length} texture folders`)
