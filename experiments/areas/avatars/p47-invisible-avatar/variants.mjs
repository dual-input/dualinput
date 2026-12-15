// p47, second part: which model makes an invisible outfit load in Customize Identity, save, and
// stand at its height on a walkaround? build.mjs's loose triangle saved and hid the avatar, but its
// preview loaded forever, and on a runway start the pilot sank into the ground. A model with one
// node and no mesh, as Asobo's "no glasses" part has, showed as a second "None" and never saved.
//
// The first run of this file found every variant blank, whatever its model: the sim gave the menu
// each with no name, no picture, and type 0. build.mjs's part had what these left out, a texture
// folder, and its catalog named the part by its path, so this run tells the two apart. V1 to V5 have
// the texture folder. V6 has none, and sits at the path build.mjs's catalog names, which installs
// beside this package. V7 has neither.
//
//   node variants.mjs build      compiles every variant, with the sim closed, and packs them into out/
//   node variants.mjs pack       packs the models the last build compiled, with the sim open or closed
//   node variants.mjs install    copies it into Community
//   node variants.mjs remove     takes it out again
//
// Each variant is an outfit of its own under Apparel > Uniforms, with its number on its tile.

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import sharp from "sharp"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const WORK = path.join(HERE, "work-variants")
const PACKAGE = "dualinput-p47-variants"
const OUT = path.join(HERE, "out", PACKAGE)
const COMMUNITY = path.join(process.env.APPDATA, "Microsoft Flight Simulator 2024", "Packages", "Community")
const FULL_BODY = "ProceduralAssets\\Characters\\ProceduralPart\\FullBody"
const CATALOG = "dualinput-p47-preset"

// The levels of detail the sim's own full-body parts have, as its skeleton does.
const SIX = [80, 9, 5, 3, 1, 0]
const VARIANTS = [
  { id: "V1", says: "skinned to 4 bones, 6 LODs", mesh: "skinned", bones: "trunk", lods: SIX, blend: 4 },
  { id: "V2", says: "skinned, 6 LODs, hips only", mesh: "skinned", bones: "hips", lods: SIX },
  { id: "V3", says: "skinned, 1 LOD, spine to head", mesh: "skinned", bones: "trunk", lods: [0] },
  { id: "V4", says: "loose, 6 LODs", mesh: "loose", lods: SIX },
  { id: "V5", says: "empty", mesh: "none", lods: [80] },
  { id: "V6", says: "no texture.cfg, in the catalog", model: "V4", folder: "DualInput", part: "DUALINPUT_P47_INVISIBLE" },
  { id: "V7", says: "no texture.cfg, not in it", model: "V4", folder: "DualInputC" },
]

const SECTIONS = [
  "Head", "Torso", "Shoulders", "Arms", "Forearms", "Hands", "Thighs", "Shins", "Ankle", "Feet", "Toes",
  "Hair", "Hat", "Glasses", "Mask", "Watch", "Backpack", "Collar", "Headset", "Helmet", "Earrings", "Beard", "EyeColor", "AttachObj",
]

// The bones' names are what the sim's skeleton calls them, and their heights are about where it has them, in meters.
const BONES = {
  hips: [["SOL", 0], ["RootMotion", 0], ["Hips", 0.92]],
  trunk: [["SOL", 0], ["RootMotion", 0], ["Hips", 0.92], ["Spine", 0.1], ["Spine1", 0.16], ["Neck", 0.28], ["Neck1", 0.05], ["Head", 0.06]],
}

const write = (file, content) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content)
}

/** Triangles 10 microns across at the corners of a standing person's box, so the model draws nothing and has a person's bounds. */
function gltf(variant, bin) {
  const asset = { version: "2.0", generator: "Dual Input p47" }
  if (variant.mesh === "none") {
    asset.extensions = { ASOBO_asset_optimized: { MajorVersion: 4, MinorVersion: 8, UseCheckerboardMaterialForMissingTextures: true, UseOnlyFilenameForImageURI: true } }
    return { json: { asset, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: "Dummy001", extensions: { ASOBO_unique_id: { id: "Dummy001" } } }], extensionsUsed: ["ASOBO_unique_id", "ASOBO_asset_optimized"] } }
  }
  const chunks = [], bufferViews = [], accessors = []
  let offset = 0
  const add = (typed, type, componentType, extra = {}, target = 34962) => {
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength)
    const pad = (4 - (bytes.length % 4)) % 4
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(target ? { target } : {}) })
    chunks.push(bytes, Buffer.alloc(pad))
    offset += bytes.length + pad
    accessors.push({ bufferView: bufferViews.length - 1, componentType, count: typed.length / { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type], type, ...extra })
    return accessors.length - 1
  }
  const e = 1e-5, pos = []
  for (const x of [-0.3, 0.3]) for (const y of [0, 1.75]) for (const z of [-0.15, 0.15]) pos.push(x, y, z, x + e, y, z, x, y + e, z)
  const positions = new Float32Array(pos), count = pos.length / 3
  const bound = (pick) => [0, 1, 2].map((axis) => pick(...positions.filter((_, i) => i % 3 === axis)))
  const attributes = {
    POSITION: add(positions, "VEC3", 5126, { min: bound(Math.min), max: bound(Math.max) }),
    NORMAL: add(new Float32Array(Array(count).fill([0, 0, 1]).flat()), "VEC3", 5126),
  }
  const indices = add(new Uint16Array(Array.from({ length: count }, (_, i) => i)), "SCALAR", 5123, {}, 34963)
  const nodes = [{ name: `${variant.id}_nothing`, mesh: 0, extensions: { ASOBO_unique_id: { id: `${variant.id}_nothing` } } }]
  const json = {
    asset, scene: 0, scenes: [{ nodes: [0] }], nodes,
    meshes: [{ name: "nothing", primitives: [{ attributes, indices, material: 0, mode: 4 }] }],
    materials: [{ name: "nothing", pbrMetallicRoughness: { baseColorFactor: [0, 0, 0, 1], metallicFactor: 0, roughnessFactor: 1 } }],
    accessors, bufferViews, extensionsUsed: ["ASOBO_unique_id"],
  }
  if (variant.mesh === "skinned") {
    const bones = BONES[variant.bones]
    const hips = bones.findIndex(([name]) => name === "Hips")
    // fspackagetool writes a vertex with one bone as BLEND1, where the sim's own parts are all BLEND4.
    const four = variant.blend === 4
    attributes.JOINTS_0 = add(new Uint8Array(Array(count).fill(four ? [hips, hips + 1, hips + 2, hips + 3] : [hips, 0, 0, 0]).flat()), "VEC4", 5121)
    attributes.WEIGHTS_0 = add(new Float32Array(Array(count).fill(four ? [0.4, 0.3, 0.2, 0.1] : [1, 0, 0, 0]).flat()), "VEC4", 5126)
    let height = 0
    const inverse = bones.flatMap(([, up]) => { height += up; return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -height, 0, 1] })
    bones.forEach(([name, up], i) => nodes.push({ name, translation: [0, up, 0], extensions: { ASOBO_unique_id: { id: name } }, ...(i + 1 < bones.length ? { children: [i + 2] } : {}) }))
    nodes[0].skin = 0
    json.scenes[0].nodes.push(1)
    json.skins = [{ name: "skeleton", skeleton: 1, joints: bones.map((_, i) => i + 1), inverseBindMatrices: add(new Float32Array(inverse), "MAT4", 5126, {}, 0) }]
  }
  json.buffers = [{ byteLength: offset, uri: bin }]
  return { json, buffer: Buffer.concat(chunks) }
}

const name = (variant) => `DUALINPUT_P47_${variant.model ?? variant.id}`
const object = (variant) => `SimObjects\\Misc\\${name(variant)}`
/** Where a variant's compiled model is. The empty one is never compiled, since it has no mesh. */
const compiledTo = (variant) => variant.mesh === "none" ? path.join(WORK, "plain", variant.id) : path.join(WORK, "Packages", "dualinput-p47", object(variant), "model")

const partCfg = (variant, gender) => `[ConfigInfo]
title="Dual Input ${variant.id}"
model="${name(variant)}"
texture=""
thumbnail="DUALINPUT_P47_${variant.id}.png"

[ProceduralPart]
type="Merge"
partgroup="FullBody"
model_entry=0
node_to_attach=""
attach_offset=""
material_name=""
material_to_alter=""
simpropcontainer_guid=""

[Biometrics]
Ethnicity=""
Culture=""
Gender="${gender}"
Age=""
Height=""
BodyMass="Thinweight, Averageweight, Heavyweight"
DressCode=""
Season=""
HairColor=""
SkinColor=""

[Sections]
${SECTIONS.map((s, i) => `SectionId.${i + 1}="${s}"`).join("\n")}
`

const tile = (variant) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 320">
<rect width="420" height="320" fill="#1d6b45"/><text x="210" y="200" font-family="Segoe UI" font-weight="700" font-size="150" fill="#fff" text-anchor="middle">${variant.id}</text>
<text x="210" y="270" font-family="Segoe UI" font-size="26" fill="#fff" text-anchor="middle">${variant.says}</text></svg>`)).png().toBuffer()

function build() {
  const tasks = spawnSync("tasklist", ["/fi", "imagename eq FlightSimulator2024.exe"], { encoding: "utf8" }).stdout
  if (/FlightSimulator2024/i.test(tasks)) throw new Error("the sim is running, and fspackagetool hangs while it runs: close it and run this again")
  fs.rmSync(WORK, { recursive: true, force: true })

  // Each model compiles as a SimObject's, and moves into its part's folder afterwards. The empty one is copied as it is.
  const groups = []
  for (const variant of VARIANTS.filter((v) => v.mesh)) {
    const compiled = variant.mesh !== "none"
    const source = compiled ? path.join(WORK, "PackageSources", object(variant), "model") : compiledTo(variant)
    variant.lods.forEach((_, k) => {
      const file = `${name(variant)}_LOD${k}`
      const { json, buffer } = gltf(variant, `${file}.bin`)
      write(path.join(source, `${file}.gltf`), JSON.stringify(json, null, 1))
      if (buffer) write(path.join(source, `${file}.bin`), buffer)
    })
    const digit = variant.id.slice(1)
    write(path.join(source, `${name(variant)}.xml`), `<?xml version="1.0" encoding="utf-8"?>\n<ModelInfo version="1.1" guid="{6b1f0f0e-8f0c-4c59-9a41-47d1a7c0b05${digit}}">\n\t<LODS>\n${variant.lods.map((size, k) => `\t\t<LOD minSize="${size}" ModelFile="${name(variant)}_LOD${k}.gltf"/>`).join("\n")}\n\t</LODS>\n</ModelInfo>\n`)
    if (!compiled) continue
    write(path.join(source, "model.cfg"), `[models]\nnormal=${name(variant)}.xml\n`)
    write(path.join(source, "..", "sim.cfg"), `[VERSION]\nmajor=1\nminor=0\n\n[fltsim.0]\ntitle=${name(variant)}\nmodel=\ntexture=\n\n[General]\ncategory=StaticObject\n`)
    groups.push(`		<AssetGroup Name="${name(variant)}">
			<Type Version="1">SimObject</Type>
			<Flags>
				<FSXCompatibility>false</FSXCompatibility>
			</Flags>
			<AssetDir>PackageSources\\${object(variant)}\\</AssetDir>
			<OutputDir>${object(variant)}\\</OutputDir>
		</AssetGroup>
`)
  }
  write(path.join(WORK, "PackageDefinitions", "dualinput-p47.xml"), `<?xml version="1.0" encoding="utf-8"?>
<AssetPackage Version="0.1.0">
	<ItemSettings>
		<ContentType>MISC</ContentType>
		<Title>Dual Input p47</Title>
		<Manufacturer/>
		<Creator>Dual Input</Creator>
	</ItemSettings>
	<Flags>
		<VisibleInStore>false</VisibleInStore>
		<CanBeReferenced>false</CanBeReferenced>
	</Flags>
	<AssetGroups>
${groups.join("")}	</AssetGroups>
</AssetPackage>
`)
  write(path.join(WORK, "project.xml"), `<?xml version="1.0" encoding="utf-8"?>
<Project Version="2" Name="DualInputP47" FolderName="Packages" MetadataFolderName="PackagesMetadata">
	<OutputDirectory>.</OutputDirectory>
	<TemporaryOutputDirectory>_PackageInt</TemporaryOutputDirectory>
	<Packages>
		<Package>PackageDefinitions\\dualinput-p47.xml</Package>
	</Packages>
	<PublishingGroups/>
</Project>
`)
  const tool = path.join(process.env.MSFS2024_SDK ?? "C:/MSFS 2024 SDK", "Tools", "bin", "fspackagetool.exe")
  spawnSync(tool, [path.join(WORK, "project.xml"), "-nopause"], { stdio: "inherit", cwd: WORK })
}

async function pack() {
  fs.rmSync(OUT, { recursive: true, force: true })
  for (const variant of VARIANTS) {
    const model = compiledTo(variant)
    const lods = (VARIANTS.find((v) => v.id === variant.model) ?? variant).lods
    const built = lods.filter((_, k) => fs.existsSync(path.join(model, `${name(variant)}_LOD${k}.gltf`))).length
    console.log(`${variant.id} (${variant.says}): ${built} of ${lods.length} LODs${built < lods.length ? ", so it's left out" : ""}`)
    if (built < lods.length) continue
    for (const gender of ["Male", "Female"]) {
      const dir = path.join(OUT, FULL_BODY, variant.folder ?? "DualInputA", `Adult_${gender}`)
      write(path.join(dir, `${variant.part ?? `DUALINPUT_P47_${variant.id}`}.part.cfg`), partCfg(variant, gender))
      write(path.join(dir, `DUALINPUT_P47_${variant.id}.png`), await tile(variant))
      if (!variant.folder) write(path.join(dir, "texture", "texture.cfg"), "[fltsim]\nfallback.1=..\\texture\\\n")
      fs.cpSync(model, path.join(dir, `model.${name(variant)}`), { recursive: true, filter: (f) => !/model\.cfg$/i.test(f) })
    }
  }
  const files = fs.readdirSync(OUT, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name))
  const content = files.map((f) => {
    const stat = fs.statSync(f)
    const date = (BigInt(Math.floor(stat.mtimeMs)) + 11_644_473_600_000n) * 10_000n
    return `    { "path": ${JSON.stringify(path.relative(OUT, f).replaceAll("\\", "/"))}, "size": ${stat.size}, "date": ${date} }`
  })
  write(path.join(OUT, "layout.json"), `{\n  "content": [\n${content.join(",\n")}\n  ]\n}\n`)
  write(path.join(OUT, "manifest.json"), JSON.stringify({
    dependencies: [], content_type: "MISC", title: PACKAGE, manufacturer: "", creator: "Dual Input", package_version: "0.1.0",
    minimum_game_version: "1.8.14", export_type: "Community", builder: "Microsoft Flight Simulator 2024",
    release_notes: { neutral: { LastUpdate: "", OlderHistory: "" } },
  }, null, 2) + "\n")
  console.log(`${PACKAGE}: ${files.length} files`)
}

const command = process.argv[2]
if (command === "build" || command === "pack") {
  if (command === "build") build()
  await pack()
} else if (command === "install" || command === "remove") {
  for (const each of [PACKAGE, CATALOG]) {
    const to = path.join(COMMUNITY, each)
    fs.rmSync(to, { recursive: true, force: true })
    if (command === "install") fs.cpSync(path.join(HERE, "out", each), to, { recursive: true })
    console.log(`${command}: ${each}`)
  }
} else throw new Error("say build, pack, install, or remove")
