// p47: can a Community package add an avatar with nothing to show to MSFS 2024's Customize
// Identity, and does picking it hide the pilot's avatar on a walkaround?
//
//   node build.mjs build [list.xml]      compiles both packages into out/, with the sim closed
//   node build.mjs install               copies them into Community
//   node build.mjs remove                takes them out of Community again
//
// MSFS 2024 puts an avatar together from parts, each a .part.cfg that names a model and the body
// sections it covers. Two packages try two ways in:
//
//   dualinput-p47-outfit   a full-body part that covers every section with an invisible model, in
//                          ProceduralPart\FullBody\. It replaces no file of the sim's.
//   dualinput-p47-preset   DefaultAvatar\defaultavatar.spb, the list of ready-made avatars, with
//                          two entries added: a green one that names only our part, and a red one
//                          that names no parts at all. It replaces the sim's own list, so the list
//                          holds only ours unless an XML list of other entries is passed.

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import zlib from "node:zlib"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const WORK = path.join(HERE, "work")
const OUT = path.join(HERE, "out")
const COMMUNITY = path.join(process.env.APPDATA, "Microsoft Flight Simulator 2024", "Packages", "Community")
const OUTFIT = "dualinput-p47-outfit"
const PRESET = "dualinput-p47-preset"
const MODEL = "DUALINPUT_P47_INVISIBLE"
const PARTS = "ProceduralAssets\\Characters\\ProceduralPart\\FullBody\\DualInput"
const AVATARS = "ProceduralAssets\\Characters\\DefaultAvatar"

// Every section of the body a part can name, so no other part has one left to fill.
const SECTIONS = [
  "Head", "Torso", "Shoulders", "Arms", "Forearms", "Hands", "Thighs", "Shins", "Ankle", "Feet", "Toes",
  "Hair", "Hat", "Glasses", "Mask", "Watch", "Backpack", "Collar", "Headset", "Helmet", "Earrings", "Beard", "EyeColor", "AttachObj",
]

const write = (file, content) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content)
}

/** One triangle a micron across, in the sim's invisible material, since a model has to hold a mesh. */
function gltf(bin) {
  const e = 1e-6
  const buffer = Buffer.concat([
    Buffer.from(new Float32Array([0, 0, 0, e, 0, 0, 0, e, 0]).buffer),
    Buffer.from(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]).buffer),
    Buffer.from(new Uint16Array([0, 1, 2, 0]).buffer),
  ])
  const json = {
    asset: { version: "2.0", generator: "Dual Input p47" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: "nothing", mesh: 0 }],
    meshes: [{ name: "nothing", primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0, mode: 4 }] }],
    materials: [{ name: "nothing", pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 }, extensions: { ASOBO_material_invisible: {} } }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [Math.fround(e), Math.fround(e), 0] },
      { bufferView: 1, componentType: 5126, count: 3, type: "VEC3" },
      { bufferView: 2, componentType: 5123, count: 3, type: "SCALAR" },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36, target: 34962 },
      { buffer: 0, byteOffset: 36, byteLength: 36, target: 34962 },
      { buffer: 0, byteOffset: 72, byteLength: 6, target: 34963 },
    ],
    buffers: [{ byteLength: buffer.length, uri: bin }],
    extensionsUsed: ["ASOBO_material_invisible"],
  }
  return { json: JSON.stringify(json, null, 1), buffer }
}

/** A square of one color, so the picker's entries tell themselves apart. */
function png([r, g, b], size = 512) {
  const crc = (buf) => zlib.crc32(buf)
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(crc(body), body.length + 4)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(size, 0)
  head.writeUInt32BE(size, 4)
  head.set([8, 2, 0, 0, 0], 8)
  const row = Buffer.concat([Buffer.from([0]), Buffer.concat(Array(size).fill(Buffer.from([r, g, b])))])
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(Array(size).fill(row)))),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

const partCfg = (gender) => `[ConfigInfo]
title="Dual Input invisible"
model="${MODEL}"
texture=""
thumbnail="${MODEL}.png"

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

const variation = (name, thumbnail, parts) => `  <ProceduralVariation>
    <VariationName>${name}</VariationName>
    <ThumbnailPath>${AVATARS}\\thumbnails\\${thumbnail}</ThumbnailPath>
    <RequiredBasePath>PROCEDURALASSETS\\CHARACTERS\\PROCEDURALBASE\\AVATAR\\AdultTall_Average_AvatarMale.BASE.CFG</RequiredBasePath>
    <NeuralVoice>AndrewMultilingual</NeuralVoice>
    <RequiredPartList>
${parts.map((p) => `      <RequiredPartPath>${p}</RequiredPartPath>\n`).join("")}    </RequiredPartList>
  </ProceduralVariation>
`

function catalog(decoded) {
  const theirs = decoded ? fs.readFileSync(decoded, "utf8").match(/  <ProceduralVariation>[\s\S]*?<\/ProceduralVariation>\r?\n/g) : []
  const ours = [
    variation("DualInputInvisible", "DUALINPUT_P47_GREEN.png", [`${PARTS}\\Adult_Male\\${MODEL}.part.cfg`]),
    variation("DualInputNoParts", "DUALINPUT_P47_RED.png", []),
  ]
  console.log(`catalog: ${theirs.length} of the sim's entries and ${ours.length} of ours`)
  // The sim's Default stays first, since a new pilot starts as it. The root is ProceduralInstance, as in
  // the sim's own file, rather than the SimBase.Document most SPBs have.
  return `<?xml version="1.0" encoding="Windows-1252"?>
<ProceduralGeneration.ProceduralInstance>
  <SimContain.ProfileName>AVATAR</SimContain.ProfileName>
  <SeekOptionalCompletion>false</SeekOptionalCompletion>
  <SimBase.Filename>DefaultAvatar.spb</SimBase.Filename>
${[...theirs.slice(0, 1), ...ours, ...theirs.slice(1)].join("")}</ProceduralGeneration.ProceduralInstance>
`
}

const group = (name, type, dir) => `		<AssetGroup Name="${name}">
			<Type>${type}</Type>
			<Flags>
				<FSXCompatibility>false</FSXCompatibility>
			</Flags>
			<AssetDir>PackageSources\\${dir}\\</AssetDir>
			<OutputDir>${dir}\\</OutputDir>
		</AssetGroup>
`

function layOut(name) {
  const dir = path.join(OUT, name)
  const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name))
  const content = files.map((f) => {
    const stat = fs.statSync(f)
    const date = (BigInt(Math.floor(stat.mtimeMs)) + 11_644_473_600_000n) * 10_000n
    return `    { "path": ${JSON.stringify(path.relative(dir, f).replaceAll("\\", "/"))}, "size": ${stat.size}, "date": ${date} }`
  })
  fs.writeFileSync(path.join(dir, "layout.json"), `{\n  "content": [\n${content.join(",\n")}\n  ]\n}\n`)
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({
    dependencies: [], content_type: "MISC", title: name, manufacturer: "", creator: "Dual Input", package_version: "0.1.0",
    minimum_game_version: "1.8.14", export_type: "Community", builder: "Microsoft Flight Simulator 2024",
    release_notes: { neutral: { LastUpdate: "", OlderHistory: "" } },
  }, null, 2) + "\n")
  console.log(`${name}:\n  ${files.map((f) => path.relative(dir, f)).join("\n  ")}`)
}

function build(decoded) {
  const tasks = spawnSync("tasklist", ["/fi", "imagename eq FlightSimulator2024.exe"], { encoding: "utf8" }).stdout
  if (/FlightSimulator2024/i.test(tasks)) throw new Error("the sim is running, and fspackagetool hangs while it runs: close it and run this again")
  fs.rmSync(WORK, { recursive: true, force: true })
  fs.rmSync(OUT, { recursive: true, force: true })

  // The model compiles as a SimObject's, and moves into the part's folder afterwards.
  const object = `SimObjects\\Misc\\${MODEL}`
  const source = path.join(WORK, "PackageSources", object)
  const { json, buffer } = gltf(`${MODEL}.bin`)
  write(path.join(source, "sim.cfg"), `[VERSION]\nmajor=1\nminor=0\n\n[fltsim.0]\ntitle=${MODEL}\nmodel=\ntexture=\n\n[General]\ncategory=StaticObject\n`)
  write(path.join(source, "model", "model.cfg"), `[models]\nnormal=${MODEL}.xml\n`)
  write(path.join(source, "model", `${MODEL}.xml`), `<?xml version="1.0" encoding="utf-8" ?>\n<ModelInfo version="1.1" guid="{6b1f0f0e-8f0c-4c59-9a41-47d1a7c0b047}">\n\t<LODS>\n\t\t<LOD minSize="0" ModelFile="${MODEL}.gltf"/>\n\t</LODS>\n</ModelInfo>\n`)
  write(path.join(source, "model", `${MODEL}.gltf`), json)
  write(path.join(source, "model", `${MODEL}.bin`), buffer)
  write(path.join(WORK, "PackageSources", AVATARS, "defaultavatar.xml"), catalog(decoded))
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
${group("Model", "SimObject", object).replace("<Type>", '<Type Version="1">')}${group("Catalog", "SPB", AVATARS)}	</AssetGroups>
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
  const run = spawnSync(tool, [path.join(WORK, "project.xml"), "-nopause"], { stdio: "inherit", cwd: WORK })
  const built = path.join(WORK, "Packages", "dualinput-p47")
  const model = path.join(built, object, "model")
  const spb = path.join(built, AVATARS, "defaultavatar.spb")
  for (const file of [model, spb]) if (!fs.existsSync(file)) throw new Error(`fspackagetool (exit ${run.status}) wrote no ${file}`)

  for (const gender of ["Male", "Female"]) {
    const dir = path.join(OUT, OUTFIT, PARTS, `Adult_${gender}`)
    write(path.join(dir, `${MODEL}.part.cfg`), partCfg(gender))
    write(path.join(dir, `${MODEL}.png`), png([40, 180, 90]))
    write(path.join(dir, "thumbnail", `${MODEL}.png`), png([40, 180, 90]))
    write(path.join(dir, "texture", "texture.cfg"), "[fltsim]\nfallback.1=..\\texture\\\n")
    fs.cpSync(model, path.join(dir, `model.${MODEL}`), { recursive: true })
  }
  write(path.join(OUT, PRESET, AVATARS, "defaultavatar.spb"), fs.readFileSync(spb))
  write(path.join(OUT, PRESET, AVATARS, "thumbnails", "DUALINPUT_P47_GREEN.png"), png([40, 180, 90]))
  write(path.join(OUT, PRESET, AVATARS, "thumbnails", "DUALINPUT_P47_RED.png"), png([210, 60, 50]))
  layOut(OUTFIT)
  layOut(PRESET)
}

const [command, argument] = process.argv.slice(2)
if (command === "build") build(argument)
else if (command === "install" || command === "remove") {
  for (const name of [OUTFIT, PRESET]) {
    const to = path.join(COMMUNITY, name)
    fs.rmSync(to, { recursive: true, force: true })
    if (command === "install") fs.cpSync(path.join(OUT, name), to, { recursive: true })
    console.log(`${command}: ${name}`)
  }
} else throw new Error("say build, install, or remove")
