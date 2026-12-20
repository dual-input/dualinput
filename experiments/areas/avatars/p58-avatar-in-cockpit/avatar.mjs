/*
 * The avatar this PC's pilot made in the sim's Customize Identity menu, as a person build.mjs or guest.mjs can put in a seat.
 *
 *   node avatar.mjs --out <file> [--save <profile_00>]          the pilot, for build.mjs's --avatar
 *   node avatar.mjs --folders <file>                            every texture folder an avatar could need, for its --guests
 *
 * Both need the sim running, at its menu or in a flight. --out describes the pilot, so keep it out of the tree.
 *
 * The sim's Steam version saves the avatar as a list of parts. This finds the sim's own files for each, through the sim's
 * inspector. From the save it reads only the avatar's block. Two things aren't in that list:
 *
 *   Arms    A part says which sections of the body it covers. With no "Forearms" among them, the sim's long arms go in, and
 *           otherwise only its hands, unless something covers those too. The head says which skin they have.
 *   Colors  A part's model comes plain, and the sim multiplies it by a color from the part's description. A package can't
 *           ask for that, so a colored part is a changed copy of the model's short description, with its shape and textures
 *           still the sim's. The numbers are sRGB, and a model's are linear: used as they stand, black hair came out grey.
 *
 * The sim's models say to look for a texture by its name alone, in the folders the person's texture.cfg lists. With `full`,
 * every part is a copy that says otherwise, and gives each texture the path it's at, which is looked up here.
 */

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { posix } from "node:path"
import { fileURLToPath } from "node:url"

import { Inspector, listPages } from "../../../tools/inspector.mjs"

const PARTS = "ProceduralAssets/Characters/ProceduralPart", ARMS = `${PARTS}/Asobo_BodyPart/Arms`, COMMON = "SimObjects/ProceduralCharacters/Common"
const inside = (folder, file) => posix.normalize(`${folder}/${file.replaceAll("\\", "/")}`)
const value = (cfg, key) => new RegExp(`^\\s*${key}\\s*=\\s*"([^"]*)"`, "im").exec(cfg)?.[1]

// ------------------------------------------------ the list

function newestSave() {
  const steam = /SteamPath\s+REG_SZ\s+(.+)/.exec(spawnSync("reg", ["query", "HKCU\\Software\\Valve\\Steam", "/v", "SteamPath"], { encoding: "utf8" }).stdout)?.[1].trim()
  if (!steam) throw new Error("Steam isn't on this PC")
  const users = path.join(steam, "userdata"), saves = fs.readdirSync(users).map((u) => path.join(users, u, "2537590", "remote", "profile_00")).filter((f) => fs.existsSync(f))
  if (!saves.length) throw new Error("the sim has saved nothing in Steam's folder")
  return saves.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0]
}
/** An avatar as the sim saved it, { base, parts }: the pilot's own, or with "COPILOTNONE", the copilot's. It's what a crew would be sent. */
export function saved(which = "DEFAULT", file = newestSave()) {
  const save = fs.readFileSync(file, "latin1"), from = save.indexOf("<ProceduralGeneration.ProceduralInstance>")
  if (from < 0) throw new Error("the save holds no avatar")
  const block = save.slice(from, save.indexOf("</ProceduralGeneration.ProceduralInstance>", from)), one = block.split("<ProceduralVariation>").find((v) => v.includes(`<VariationName>${which}</VariationName>`))
  if (!one) throw new Error(`the save has no ${which}`)
  return { base: /<RequiredBasePath>([^<]+)</.exec(one)[1].replaceAll("\\", "/"), parts: [...one.matchAll(/<RequiredPartPath>([^<]+)</g)].map((m) => m[1].replaceAll("\\", "/")) }
}

// ------------------------------------------------ the sim's files

/** The sim's packages, through a page of the sim's: read() gives a text file or undefined, and has() whether any file is there. */
export async function openSim() {
  const pages = await listPages(), insp = await new Inspector((pages.find((p) => p.title !== "mainUi" && /efb|toolbar/i.test(`${p.title} ${p.url}`)) ?? pages[0]).id).open(), known = new Map(), there = new Map()
  async function get(file, text) {
    await insp.evaluate(`(function(){var r=new XMLHttpRequest();window.DUALINPUT_P58_FILE=null;r.onreadystatechange=function(){if(r.readyState===4)window.DUALINPUT_P58_FILE=r.status+' '+(r.status===200&&${text}?r.responseText:'')};r.open('GET',${JSON.stringify(`coui://html_ui/VFS/${file}`)},true);${text ? "" : "r.responseType='arraybuffer';"}r.send()})();1`)
    for (let k = 0; k < 1500; k++) {
      const got = await insp.evaluate("window.DUALINPUT_P58_FILE")
      if (got) return got.startsWith("200 ") ? got.slice(4) : undefined
      await new Promise((ok) => setTimeout(ok, 8))
    }
    throw new Error(`the sim gave no answer about ${file}`)
  }
  const read = async (file) => { const k = file.toLowerCase(); if (!known.has(k)) known.set(k, await get(file, true)); return known.get(k) }
  return {
    read,
    need: async (file) => { const t = await read(file); if (t === undefined) throw new Error(`the sim has no ${file}`); return t },
    has: async (file) => { const k = file.toLowerCase(); if (!there.has(k)) there.set(k, (await get(file, false)) !== undefined); return there.get(k) },
    close: async () => { await insp.evaluate("delete window.DUALINPUT_P58_FILE;1"); insp.close() },
  }
}

/** Some texture folders, and then wherever each one's texture.cfg sends the sim next, which is often back to itself. */
async function chain(sim, folders) {
  const seen = new Set(), out = [], add = (t) => { const k = t.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(t) } }
  folders.forEach(add)
  for (let k = 0; k < out.length; k++) for (const [, next] of ((await sim.read(`${out[k]}/texture.cfg`)) ?? "").matchAll(/fallback\.\d+\s*=\s*(\S+)/gi)) add(inside(out[k], next).replace(/\/$/, ""))
  return out
}

/** A model's files, most detailed first. The sim takes whichever XML is in the folder, and a page of its can't list one, so this
 * tries the names seen so far, and then the usual name of the most detailed file. */
async function levels(sim, home, model) {
  const folder = `${home}/model.${model}`, sex = posix.basename(home)
  for (const name of [model, sex, `${sex}_${model}`, sex.replace(/adult/i, "Senior")]) {
    const xml = await sim.read(`${folder}/${name}.xml`)
    if (xml) return [...xml.matchAll(/ModelFile="([^"]+)"/gi)].map((m) => inside(folder, m[1]))
  }
  if (await sim.read(`${folder}/_LOD0_autoGenerated.gltf`)) return [`${folder}/_LOD0_autoGenerated.gltf`]
  throw new Error(`no model ${model} in ${home}`)
}

/** The color of each material a part lets a pilot choose: { material: [r, g, b] }, from 0 to 255. */
function colors(cfg, choice, file) {
  const out = {}, blocks = new Map([...cfg.matchAll(/^\[Material\.(\d+)\]([\s\S]*?)(?=^\[|(?![\s\S]))/gm)].map((m) => [m[1], m[2]]))
  const variation = choice.var && [...cfg.matchAll(/^\[PartVariation\.\d+\]([\s\S]*?)(?=^\[|(?![\s\S]))/gm)].map((m) => m[1]).find((v) => value(v, "variation_name")?.toLowerCase() === choice.var.toLowerCase())
  if (choice.var && !variation) throw new Error(`${file} doesn't come in ${choice.var}`)
  for (const [k, text] of blocks) {
    const color = (variation && new RegExp(`Material\\.${k}\\s*#\\s*color\\.0\\s*#\\s*([\\d, ]+)`).exec(variation)?.[1]) ?? new RegExp(`^\\s*color\\.${choice.color ?? 0}\\s*=\\s*([\\d, ]+)`, "m").exec(text)?.[1]
    if (!color) throw new Error(`${file} has no color ${choice.color ?? 0}`)
    for (const name of value(text, "material_name").split(",")) out[name.trim()] = color.split(",").map((x) => Number.parseInt(x, 10))
  }
  return out
}

/** A model's description with those colors in it, naming the sim's shape and textures from `home`, where the copy will be. */
async function copied(sim, file, home, chosen, textures) {
  const g = JSON.parse(await sim.need(file)), folder = posix.dirname(file), from = (at) => posix.relative(home, at).replaceAll("/", "\\"), lost = []
  const linear = (c) => Number((c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4).toFixed(5))
  const dyed = (g.materials ?? []).filter((m) => chosen[m.name])
  if (Object.keys(chosen).length && !dyed.length) throw new Error(`none of ${Object.keys(chosen).join(", ")} in ${file}`)
  for (const m of dyed) (m.pbrMetallicRoughness ??= {}).baseColorFactor = [...chosen[m.name].map(linear), 1]
  for (const b of g.buffers ?? []) if (b.uri) b.uri = from(inside(folder, b.uri)) // one with none is a stand-in, for a reader that can't unpack the real one
  if (textures) g.asset.extensions.ASOBO_asset_optimized.UseOnlyFilenameForImageURI = false
  for (const i of g.images ?? []) {
    if (!i.uri) continue
    const at = inside(folder, i.uri), name = posix.basename(at)
    if (!textures) { i.uri = from(/^ProceduralAssets\//i.test(at) ? at : `${folder}/${name}`); continue } // only its name counts
    let found
    for (const c of [at, ...textures.map((t) => `${t}/${name}`)]) if (/^ProceduralAssets\//i.test(c) && (await sim.has(c))) { found = c; break }
    if (found) i.uri = from(found)
    else lost.push(name)
  }
  return { text: JSON.stringify(g), lost }
}

// ------------------------------------------------ the person

/**
 * An avatar as { rig, models, textures, files }: the sim's files for each part, by path, the texture folders to list, and the
 * text of each copy of ours by its own path, which goes in `home` and starts with `name`. `say` hears what each part is.
 */
export async function person({ base, parts }, sim, { home, name, full = false, say = () => {} }) {
  const body = await sim.need(base), sex = value(body, "Gender"), build = { heavyweight: "_Heavy", thinweight: "_Thin" }[value(body, "BodyMass")?.toLowerCase()] ?? ""
  const rigXml = `${COMMON}/model.Rig_${sex}${build}/Rig_${sex}${build}.xml`, rig = [...(await sim.need(rigXml)).matchAll(/<LOD ModelFile="([^"]+)"/gi)].map((m) => inside(posix.dirname(rigXml), m[1]))
  const one = { rig, models: {}, textures: [], files: {} }, covered = new Set(), folders = []
  let skin
  async function add(part, files, texture, chosen) {
    const dyed = Object.keys(chosen).length > 0
    one.models[part] = files
    folders.push(texture)
    if (!dyed && !full) return sim.need(files[0])
    const own = `${home}/${name}_${part}.gltf`, { text, lost } = await copied(sim, files[0], home, chosen, full ? await chain(sim, [texture]) : undefined)
    if (lost.length) say(`  ${part}: nothing in the sim called ${lost.join(", ")}`)
    one.files[own] = text
    one.models[part] = [own]
    if (!full) folders.push(posix.dirname(files[0]))
  }
  for (const entry of parts) {
    const [file, choice = ""] = entry.split(";"), [kind, picked] = choice.split(":"), cfg = await sim.need(file), at = posix.dirname(file), part = value(cfg, "partgroup").toLowerCase(), variant = value(cfg, "texture")
    for (const m of cfg.matchAll(/SectionId\.\d+\s*=\s*"([^"]+)"/g)) covered.add(m[1].toLowerCase())
    skin ??= /\[EnforceBiometrics\][\s\S]*?SkinColor\s*=\s*"(\d+)"/i.exec(cfg)?.[1]
    const chosen = colors(cfg, { [kind.toLowerCase() || "plain"]: picked }, file)
    await add(part, await levels(sim, at, value(cfg, "model")), `${at}/texture${variant ? `.${variant}` : ""}`, chosen)
    say(`${part}: ${value(cfg, "title")}${Object.keys(chosen).length ? `, colored ${[...new Set(Object.values(chosen).map((c) => c.join(" ")))].join(" and ")}` : ""}`)
  }
  if (!covered.has("hands")) {
    if (!skin) throw new Error("the head doesn't say which skin the arms have")
    const kind = covered.has("forearms") ? "Arms_Hand" : "Arms_Long"
    await add("arms", await levels(sim, `${ARMS}/${kind}`, `Adult_${sex}`), `${ARMS}/${kind}/texture.${skin}`, {})
    say(`arms: ${kind}, skin ${skin}`)
  }
  await sim.need(rig[0])
  if (!full) one.textures = await chain(sim, folders)
  say(`body: ${sex}${build.replace("_", ", ")}, on ${posix.basename(rig[0])}; ${Object.keys(one.models).length} parts, ${Object.keys(one.files).length} of them copies, ${one.textures.length} texture folders`)
  return one
}

/** Every texture folder a part in the sim's packages could need, from the list of files at the head of each package, which is plain text. */
async function everyFolder(sim) {
  const root = path.join(process.env.APPDATA, "Microsoft Flight Simulator 2024/Packages/StreamedPackages"), found = []
  for (const d of fs.readdirSync(root).filter((d) => /proceduralgeneration-character/i.test(d))) {
    const raw = fs.readFileSync(path.join(root, d, "content/minimal.fsarchive")), from = raw.indexOf("{")
    let depth = 0, to = from, quoted = false
    for (; to < raw.length; to++) { const c = raw[to]; if (quoted) { if (c === 92) to++; else if (c === 34) quoted = false } else if (c === 34) quoted = true; else if (c === 123) depth++; else if (c === 125 && --depth === 0) break }
    for (const { path: p } of JSON.parse(raw.subarray(from, to + 1).toString("utf8")).fileInfoList) found.push(p.replaceAll("\\", "/").replace(/\.fsc$/i, ""))
  }
  const parts = found.filter((f) => /proceduralpart\/.*\.part\.cfg$/i.test(f)).map((f) => `${posix.dirname(f)}/texture`), listed = found.filter((f) => /\/texture(\.[^/]+)?\/texture\.cfg$/i.test(f)).map((f) => posix.dirname(f))
  return chain(sim, [...parts, ...listed])
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined }
  if (!arg("out") && !arg("folders")) throw new Error("say where to write it, with --out or --folders")
  const sim = await openSim()
  if (arg("out")) fs.writeFileSync(arg("out"), JSON.stringify({ ME: await person(saved("DEFAULT", arg("save")), sim, { home: "SimObjects/Misc/DUALINPUT_P58/avatar", name: "ME", say: console.log }) }, null, 1))
  if (arg("folders")) { const all = await everyFolder(sim); fs.writeFileSync(arg("folders"), JSON.stringify(all, null, 1)); console.log(`${all.length} texture folders`) }
  await sim.close()
}
