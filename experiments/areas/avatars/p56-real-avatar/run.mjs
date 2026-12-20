/*
 * p56's run in the sim: brings the people in one at a time, has them all do each pose, and takes a picture of each.
 *
 *   node run.mjs [--only PLAIN,GRID] [--ahead 4] [--move 4,-12] [--again]
 *
 * They stand left to right in the order given, --ahead meters away. On foot, --move first steps you that many meters
 * ahead and to the right, for a view with no aircraft in it.
 *
 * Needs the package in Community since before the sim started (build.mjs), and a flight that has been under way for ten
 * seconds, parked, best on foot with 8m of open ground ahead. Nobody has to press anything. It takes about a minute.
 *
 * SLOT's files are written over with another person's just before it's created, so whoever shows up says whether the sim
 * reads them that late. --again then takes it out, waits four minutes, which let a texture go in p04, writes the first
 * person back, and creates it once more.
 *
 * Every step is logged before it's done, so after a crash the last line says what did it. Nothing touches the aircraft.
 */

import { InitPosition } from "node-simconnect"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { communityDir } from "../../aircraft/lib/flights.mjs"
import { Recorder, sleep } from "../../aircraft/lib/out.mjs"
import { Sim } from "../../aircraft/lib/sim.mjs"
import { startShooter } from "../../../tools/shot.mjs"
import { offset, wrap } from "../lib/pose.mjs"
import { LOOKS, SLOT_FILES } from "./build.mjs"
import { NAME, numbers, PACKAGE, PEOPLE, POSES, VARIABLES } from "./poses.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const BUILT = path.join(HERE, "out", PACKAGE), INSTALLED = path.join(communityDir(), PACKAGE)
const USER_AVATAR = 0xffffffff - 128 + 1 // SIMCONNECT_OBJECT_ID_USER_AVATAR
const PLACE = [["PLANE LATITUDE", "degrees"], ["PLANE LONGITUDE", "degrees"], ["PLANE ALTITUDE", "feet"], ["PLANE HEADING DEGREES TRUE", "degrees"]]
const option = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined }
const AHEAD_M = Number(option("--ahead") ?? 6), APART_M = 1.4, AHEAD_OF_NOSE_M = 14
const ONLY = option("--only")?.split(",") ?? Object.keys(PEOPLE)

if (!fs.existsSync(INSTALLED)) throw new Error(`${PACKAGE} isn't in Community: run build.mjs install, with the sim closed`)
const rec = new Recorder("p56-real-avatar", { area: "avatars" })
const sim = await Sim.connect(rec, { name: "DUALINPUT_P56 real avatar" })
rec.open()
const pictures = path.join(path.dirname(rec.files.txt), path.basename(rec.files.txt, ".txt"))
const shooter = startShooter(pictures)
const refused = [], lines = [], people = new Map()
rec.onRecord((x) => { if (x.kind === "exception") refused.push(x.text) })
const line = (text) => { lines.push(text); rec.log("result", text) }
const tell = (p) => sim.set(VARIABLES.map((v) => [v, "number"]), numbers(p), { label: p.name ?? "rest" })
const dress = (root) => { for (const f of SLOT_FILES) fs.copyFileSync(path.join(root, f), path.join(INSTALLED, f)) }

async function bring(who, at) {
  const n = refused.length
  rec.log("bring", `${who}: ${PEOPLE[who]}`)
  const r = await sim.spawn(`${NAME}_${who}`, "", Object.assign(new InitPosition(), { latitude: at.lat, longitude: at.lon, altitude: at.alt, pitch: 0, bank: 0, heading: at.hdg, onGround: true, airspeed: 0 }))
  if (r.id === undefined) line(`${who}: not created, ${r.error}`)
  else people.set(who, r.id)
  await sleep(1500)
  if (refused.length > n) line(`${who}: the sim refused something: ${refused.slice(n).join("; ")}`)
}
const picture = async (name) => { const s = await shooter.shot(name); if (s.error) line(`no picture of ${name}: ${s.error}`) }

let over = false
async function finish(why) {
  if (over) return
  over = true
  rec.log("stop", why)
  tell({})
  for (const id of people.values()) sim.remove(id)
  if (people.has("SLOT") || ONLY.includes("SLOT")) dress(BUILT)
  await sleep(500)
  const text = [`p56-real-avatar, ${sim.version}, ${why}`, `in the row: ${ONLY.join(", ")}`, ...lines, `pictures: results/${path.basename(pictures)}/`].join("\n")
  rec.writeReport(text)
  console.log(`\n${text}`)
  shooter.close()
  sim.close()
  await rec.close()
  process.exit(0)
}
process.on("SIGINT", () => finish("stopped with Ctrl+C"))

const here = async (object, label) => { const r = await sim.read(PLACE, { object, label }); const [lat, lon, alt, hdg] = PLACE.map(([n]) => r.get(n)); return Number.isFinite(lat) ? { lat, lon, alt, hdg } : null }
const onFoot = await sim.readOne("IS AVATAR", "bool")
let you = await here(onFoot ? USER_AVATAR : undefined, "where you are")
if (!you || Math.abs(you.lat) < 0.01) { line("no flight under way"); await finish("nothing done") }
// Clear of the aircraft, which hid three of seven people in the first run. SimConnect moves the avatar but doesn't turn it (p44).
const move = option("--move")?.split(",").map(Number)
if (move && onFoot) {
  const to = offset(you, move[0], move[1])
  sim.set(PLACE.slice(0, 2), [to.lat, to.lon], { object: USER_AVATAR, label: "step clear" })
  for (let k = 0; k < 50; k++) { you = await here(USER_AVATAR, "where you are now"); if (Math.hypot(you.lat - to.lat, you.lon - to.lon) < 2e-6) break; await sleep(100) }
  line(`you were moved ${move[0]}m ahead and ${move[1]}m to the right`)
}
line(onFoot ? "on foot" : "in the aircraft, so the people stand ahead of its nose")

const row = (k) => ({ ...offset(you, onFoot ? AHEAD_M : AHEAD_OF_NOSE_M, (k - (ONLY.length - 1) / 2) * APART_M), hdg: wrap(you.hdg + 180) })
tell({})
for (const [k, who] of ONLY.entries()) {
  if (who === "SLOT") { rec.log("slot", "writing the other person's description over it, before the sim first needs it"); dress(LOOKS) }
  await bring(who, row(k))
}
line(`created: ${[...people.keys()].join(", ") || "nobody"}`)
await sleep(3000)
for (const p of POSES) {
  tell(p)
  await sleep(1500)
  await picture(p.name)
}
if (process.argv.includes("--again") && people.has("SLOT")) {
  sim.remove(people.get("SLOT"))
  people.delete("SLOT")
  rec.log("slot", "taken out, and waiting four minutes for the sim to let go of it")
  await sleep(240_000)
  dress(BUILT)
  await bring("SLOT", row(ONLY.indexOf("SLOT")))
  await sleep(3000)
  await picture("slot-again")
}
await finish("done")
