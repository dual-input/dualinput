// The invisible outfit's model, which hides the sim's own avatar. A pilot picks the outfit in the
// sim's Customize Identity, and its .part.cfg, in src/features/avatars/outfit/, covers every section
// of the body, so the sim draws this model and no part of its own. It imports nothing, and
// tools/figure.ts writes and compiles it beside the figure's.
//
// The avatar has to stay, since a pilot on foot walks as it, and the core reads its place for the
// crew's figures. So the model is a real one, attached to the sim's skeleton, that's too small to
// see. A model with no mesh loaded forever in Customize Identity, and so did a lone triangle with no
// skeleton, which also sank the pilot into the runway on a walkaround (measured on MSFS 2024,
// 2026-12-15, record/areas/avatars/log.md, "An outfit with a tiny mesh on the sim's skeleton hides
// the sim's avatar").

/** The outfit's part, its picture, and its model all take this name, which src/features/avatars/outfit/ spells too, so change them together. */
export const OUTFIT_TITLE = "DUALINPUT_FIGURE_INVISIBLE"

/** The bones from the ground to the head, by the sim's own names for them, each with its height over the one before, about where the sim's skeleton has it. */
const BONES: [name: string, up: number][] = [
  ["SOL", 0],
  ["RootMotion", 0],
  ["Hips", 0.92],
  ["Spine", 0.1],
  ["Spine1", 0.16],
  ["Neck", 0.28],
  ["Neck1", 0.05],
  ["Head", 0.06],
]

/** How wide each triangle is, in meters: 10 microns, far under a pixel from any camera. */
const SIZE = 1e-5

/** A triangle at each corner of a standing person's box, so the model has a person's bounds, each held by the hips. */
export function outfitGltf(bin: string): { json: object; bin: Uint8Array } {
  const positions: number[] = []
  for (const x of [-0.3, 0.3]) for (const y of [0, 1.75]) for (const z of [-0.15, 0.15]) positions.push(x, y, z, x + SIZE, y, z, x, y + SIZE, z)
  const count = positions.length / 3
  const each = (value: number[]) => Array.from({ length: count }, () => value).flat()
  const hips = BONES.findIndex(([name]) => name === "Hips")
  let height = 0
  const inverseBinds = BONES.flatMap(([, up]) => {
    height += up
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -height, 0, 1]
  })

  const chunks: Uint8Array[] = []
  const bufferViews: object[] = []
  const accessors: object[] = []
  let length = 0
  const add = (data: Float32Array | Uint16Array | Uint8Array, type: "SCALAR" | "VEC3" | "VEC4" | "MAT4", componentType: number, rest: object = {}, target?: number) => {
    const padded = new Uint8Array(Math.ceil(data.byteLength / 4) * 4)
    padded.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength))
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: data.byteLength, ...(target ? { target } : {}) })
    accessors.push({ bufferView: bufferViews.length - 1, componentType, count: data.length / { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type], type, ...rest })
    chunks.push(padded)
    length += padded.length
    return accessors.length - 1
  }
  const VERTICES = 34962
  const INDICES = 34963
  const points = new Float32Array(positions)
  const bound = (pick: (...values: number[]) => number) => [0, 1, 2].map((axis) => pick(...points.filter((_, i) => i % 3 === axis)))
  const attributes = {
    POSITION: add(points, "VEC3", 5126, { min: bound(Math.min), max: bound(Math.max) }, VERTICES),
    NORMAL: add(new Float32Array(each([0, 0, 1])), "VEC3", 5126, {}, VERTICES),
    JOINTS_0: add(new Uint8Array(each([hips, 0, 0, 0])), "VEC4", 5121, {}, VERTICES),
    WEIGHTS_0: add(new Float32Array(each([1, 0, 0, 0])), "VEC4", 5126, {}, VERTICES),
  }
  const indices = add(Uint16Array.from({ length: count }, (_, i) => i), "SCALAR", 5123, {}, INDICES)
  const inverseBindMatrices = add(new Float32Array(inverseBinds), "MAT4", 5126)

  // The sim matches a part's bones to its skeleton's by this ID.
  const id = (name: string) => ({ name, extensions: { ASOBO_unique_id: { id: name } } })
  const json = {
    asset: { version: "2.0", generator: "Dual Input src/features/avatars/figure/outfit.ts" },
    scene: 0,
    scenes: [{ nodes: [0, 1] }],
    nodes: [
      { ...id(OUTFIT_TITLE), mesh: 0, skin: 0 },
      ...BONES.map(([name, up], i) => ({ ...id(name), translation: [0, up, 0], ...(i + 1 < BONES.length ? { children: [i + 2] } : {}) })),
    ],
    skins: [{ name: "skeleton", skeleton: 1, joints: BONES.map((_, i) => i + 1), inverseBindMatrices }],
    meshes: [{ name: OUTFIT_TITLE, primitives: [{ attributes, indices, material: 0, mode: 4 }] }],
    materials: [{ name: OUTFIT_TITLE, pbrMetallicRoughness: { baseColorFactor: [0, 0, 0, 1], metallicFactor: 0, roughnessFactor: 1 } }],
    accessors,
    bufferViews,
    buffers: [{ byteLength: length, uri: bin }],
    extensionsUsed: ["ASOBO_unique_id"],
  }
  const all = new Uint8Array(length)
  let at = 0
  for (const chunk of chunks) {
    all.set(chunk, at)
    at += chunk.length
  }
  return { json, bin: all }
}
