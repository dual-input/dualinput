/*
 * p58's run in the sim: seats someone in the Baron 58P's right seat, has them reach for each control, and takes pictures
 * from the left seat, from in front of them, and close to the hand. Then it looks at the two people whose looks change.
 *
 *   node run.mjs [--seated-only]
 *
 * Needs the package in Community since before the sim started (build.mjs), and a flight in the 58P on the ground, in the
 * cockpit, under way for ten seconds. It sets the parking brake, and holds the sim's camera until it's done. Nobody has to
 * press anything. About a minute and a half.
 */

import { CameraData, CameraDataMask, InitPosition, PositionReferential } from "node-simconnect"
import fs from "node:fs"
import path from "node:path"

import { communityDir } from "../../aircraft/lib/flights.mjs"
import { Recorder, sleep } from "../../aircraft/lib/out.mjs"
import { Sim } from "../../aircraft/lib/sim.mjs"
import { startShooter } from "../../../tools/shot.mjs"
import { frameToNed } from "../lib/frames.mjs"
import { GRIDS, GRIP_ORDER, frame } from "./body.mjs"
import { CHANGES, LOOKS, NAME, OUT, PACKAGE, SOLVED } from "./build.mjs"

const PLACE = [["PLANE LATITUDE", "degrees"], ["PLANE LONGITUDE", "degrees"], ["PLANE ALTITUDE", "feet"], ["PLANE HEADING DEGREES TRUE", "degrees"], ["PLANE PITCH DEGREES", "degrees"], ["PLANE BANK DEGREES", "degrees"]]
const FREEZES = ["FREEZE_LATITUDE_LONGITUDE_SET", "FREEZE_ALTITUDE_SET", "FREEZE_ATTITUDE_SET"]
const NUMBERS = [...Object.keys(GRIDS), "GRIP_L", "GRIP_R"].map((n) => [`L:${NAME}_${n}`, "number"])
const INSTALLED = path.join(communityDir(), PACKAGE), EARTH_M = 6_371_000, RAD = Math.PI / 180
if (!fs.existsSync(INSTALLED)) throw new Error(`${PACKAGE} isn't in Community: run build.mjs install, with the sim closed`)
const { origin, list } = JSON.parse(fs.readFileSync(SOLVED, "utf8"))

const rec = new Recorder("p58-avatar-in-cockpit", { area: "avatars" })
const sim = await Sim.connect(rec, { name: "DUALINPUT_P58 avatar in cockpit" })
rec.open()
const pictures = path.join(path.dirname(rec.files.txt), path.basename(rec.files.txt, ".txt")), shooter = startShooter(pictures)
const refused = [], lines = [], people = new Map()
rec.onRecord((x) => { if (x.kind === "exception") refused.push(x.text) })
const line = (text) => { lines.push(text); rec.log("result", text) }
const views = []
let view = null
const picture = async (name, pose = null) => { const s = await shooter.shot(name); if (s.error) return line(`no picture of ${name}: ${s.error}`); views.push({ file: path.basename(s.file), ...view, width: s.width, height: s.height, pose }) }

const numbers = (p) => [...Object.entries(GRIDS).map(([n, g]) => frame(g, p[n])), p.GRIP_L, p.GRIP_R]
const tell = (p) => sim.set(NUMBERS, numbers(p), { quiet: true, record: false })
const plain = (p) => ({ ...p, GRIP_L: GRIP_ORDER.indexOf(p.GRIP_L), GRIP_R: GRIP_ORDER.indexOf(p.GRIP_R) })
/** From one pose to another in half a second, slow at both ends. */
async function ease(from, to, ms = 500) {
  for (const t0 = Date.now(); ; await sleep(16)) {
    const u = Math.min(1, (Date.now() - t0) / ms), s = u * u * (3 - 2 * u)
    tell(Object.fromEntries(Object.keys(to).map((k) => [k, Array.isArray(to[k]) ? to[k].map((x, i) => from[k][i] + (x - from[k][i]) * s) : from[k] + (to[k] - from[k]) * s])))
    if (u === 1) return
  }
}

/** The camera at a spot, looking at another, both in the aircraft's frame: x left, y up, z ahead. CameraSet takes x to the
 * left too: the first run had it to the right, and "the left seat" was inside the head of whoever sat in the right one. */
async function see([x, y, z], [tx, ty, tz], fov = 60) {
  view = { eye: [x, y, z], target: [tx, ty, tz], fov }
  const d = new CameraData()
  Object.assign(d.position, { x, y, z })
  Object.assign(d.targetedPos, { x: tx, y: ty, z: tz })
  d.positionReferential = d.rotationReferential = PositionReferential.SIMOBJECT
  d.positionReferentialObjectId = d.rotationReferentialObjectId = 0
  d.fov = fov * RAD
  sim.send("camera", () => sim.handle.cameraSet(d, CameraDataMask.POSITION | CameraDataMask.TARGETED | CameraDataMask.FOV | CameraDataMask.REFERENTIAL))
  await sleep(350)
}

let over = false
async function finish(why) {
  if (over) return
  over = true
  rec.log("stop", why)
  for (const id of people.values()) sim.remove(id)
  for (const f of Object.values(CHANGES).flat()) fs.copyFileSync(path.join(OUT, f), path.join(INSTALLED, f))
  sim.send("camera back", () => sim.handle.cameraRelease(""))
  await sleep(500)
  const text = [`p58-avatar-in-cockpit, ${sim.version}, ${why}`, ...lines, ...(refused.length ? [`the sim refused: ${[...new Set(refused)].join("; ")}`] : []), `pictures: results/${path.basename(pictures)}/`].join("\n")
  rec.writeReport(text)
  fs.writeFileSync(path.join(pictures, "views.json"), JSON.stringify(views, null, 1))
  console.log(`\n${text}`)
  shooter.close()
  sim.close()
  await rec.close()
  process.exit(0)
}
process.on("SIGINT", () => finish("stopped with Ctrl+C"))

const where = async () => { const r = await sim.read(PLACE), [lat, lon, alt, hdg, pitch, bank] = PLACE.map(([n]) => r.get(n)); return { lat, lon, alt, hdg, pitch, bank } }
/** A spot in the aircraft's frame as a place on the earth. */
function world(a, [x, y, z]) { const [n, e, d] = frameToNed(a, { forward: z, right: -x, up: y }); return { lat: a.lat + n / EARTH_M / RAD, lon: a.lon + e / (EARTH_M * Math.cos(a.lat * RAD)) / RAD, alt: a.alt - d / 0.3048 } }
async function bring(who, at, onGround) {
  rec.log("bring", who)
  const r = await sim.spawn(`${NAME}_${who}`, "", Object.assign(new InitPosition(), { latitude: at.lat, longitude: at.lon, altitude: at.alt, pitch: at.pitch, bank: at.bank, heading: at.hdg, onGround, airspeed: 0 }))
  if (r.id === undefined) return line(`${who}: not created, ${r.error}`)
  people.set(who, r.id)
  if (onGround) return
  for (const e of FREEZES) sim.transmit(e, [1], { object: r.id, quiet: true })
  sim.set(PLACE, [at.lat, at.lon, at.alt, at.hdg, at.pitch, at.bank], { object: r.id, label: `${who} in place` })
}

if (await sim.readOne("IS AVATAR", "bool")) { line("on foot, where the sim's camera can't be taken"); await finish("nothing done") }
sim.transmit("PARKING_BRAKE_SET", [1])
await sleep(1500)
const a = await where()
const sitting = plain(list[0].pose)
tell(sitting)
await bring("SEATED", { ...world(a, origin), hdg: a.hdg, pitch: a.pitch, bank: a.bank }, false)
sim.send("camera", () => sim.handle.cameraAcquire("DUALINPUT_P58"))
await sleep(3000)

const FACE = [-0.28, 0.72, 0.1], LEFT_EYE = [0.25, 0.88, -0.2]
await see(LEFT_EYE, FACE, 75); await picture("sitting-from-left-seat")
await see([0.12, 0.95, 0.5], [-0.28, 0.6, -0.1], 75); await picture("sitting-from-ahead")
await see([0.1, 0.9, -0.75], [-0.2, 0.5, 0.4], 75); await picture("sitting-from-behind")
let now = sitting
for (const p of list.slice(1)) {
  const to = plain(p.pose), s = p.spot, middle = s.map((x, k) => (x + FACE[k]) / 2)
  await see(LEFT_EYE, middle, 75)
  const moving = ease(now, to)
  await sleep(200); await picture(`${p.name}-on-the-way`)
  await moving; await sleep(300)
  await picture(`${p.name}-from-left-seat`, p.name)
  await see([s[0] + (p.hand === "L" ? 0.16 : 0.2), s[1] + 0.12, s[2] - 0.3], s, 50); await picture(`${p.name}-hand`, p.name)
  await see([0.1, 0.9, -0.75], s, 70); await picture(`${p.name}-from-behind`)
  now = to
}
await ease(now, sitting)
const b = await where()
line(`the aircraft moved ${(Math.hypot((b.lat - a.lat) * RAD * EARTH_M, (b.lon - a.lon) * RAD * EARTH_M) * 100).toFixed(1)}cm during the reaches, and turned ${Math.abs(b.hdg - a.hdg).toFixed(2)}°`)

if (!process.argv.includes("--seated-only")) {
  for (const [k, who] of Object.keys(CHANGES).entries()) {
    for (const f of CHANGES[who]) fs.copyFileSync(path.join(LOOKS, f), path.join(INSTALLED, f))
    await bring(who, { ...world(a, [6 + k * 1.3, 0, 1]), hdg: (a.hdg + 270 + 180) % 360, pitch: 0, bank: 0 }, true)
  }
  await sleep(4000)
  await see([6.65, 0.9, 4.2], [6.65, 0.1, 1], 60); await picture("changed-from-ahead")
  await see([3, 0.9, 1.2], [6.6, 0.1, 1], 60); await picture("changed-from-aircraft")
}
await finish("done")
