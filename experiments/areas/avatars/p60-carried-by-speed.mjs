/*
 * p60: can the sim carry one of its own people along with the aircraft by the velocity it's given, so they sit still in their
 * seat in flight whatever the frame rate does?
 *
 *   node experiments/areas/avatars/p60-carried-by-speed.mjs                 with the Baron 58P parked and nobody at the controls
 *   ... --kinds Human,Boat                                                  only those kinds of object
 *   ... --pictures                                                          ten pictures of each kind after its measurements
 *   ... --kinds Aircraft --legs carried_body,banked_body --seconds 12       only those tries, of every kind named, each for 12s
 *   ... --up 3                                                              held 3m above the seat, clear of the cockpit
 *   ... --capture                                                           records each try's screen around the figure's head
 *   ... --no-held                                                           leaves out today's way before and after
 *   ... --kinds sim:balloon,simobj:balloon,Balloon --legs carried_body      the sim's own hot air balloon, as an aircraft and as a
 *                                                                           plain object, then p58's, built from floating.json
 *
 * Today's figures are held by writing where the seat will be a frame later, as if the next frame took as long as the last, and
 * with the frame rate free that leaves them 5cm off in the middle and 17cm for one frame in 20 at 160kt (p59). Here,
 * crosscheck-p12-follow puts the person where the seat is now and gives them the aircraft's velocity (its mode 6), so the sim
 * moves both by the same frame, if it moves the person at all. That should depend on the kind of object they are, so p58's
 * package has the same person as each kind of object in its KINDS, and has to be in Community since before the sim started, as
 * the module does.
 *
 * For each kind it puts the Baron 3,000ft up at 165kt with nobody at the controls, as p59's --demo --fly does, and tries:
 *
 *   held       frozen and written a frame ahead, as today's figures are (StaticObject only, first and last)
 *   carried    not frozen, put where the seat is every frame, and given the velocity, the seat's own as it turns, and the turn
 *   coasting   not frozen, put there once, then given only the velocity: does the sim alone carry them?
 *   banked     carried again, in a 30° bank
 *
 * each for 5s, reading every frame where the module found them in the aircraft's own frame. As an aircraft (--kinds Aircraft),
 * created as traffic outside ATC and let go by the sim's AI pilot, they're also carried and coasting with the velocity in the
 * aircraft's own frame, as our FS Copilot work gave traffic aircraft, and it asks whether the sim counts them as traffic, as it
 * does for the frozen figure of today's kind: whether they're in SimConnect's list of aircraft nearby, and in the sim's own
 * traffic list (GET_AIR_TRAFFIC), which its traffic displays and TCAS read. Then it puts the Baron back where it
 * stood. Every frame is kept in the run's .full.json, too big to commit, and with --pictures the pictures go in a folder beside
 * it, for shake.ps1.
 *
 * The turned legs carry a kind by the body velocity turned against the aircraft, to tell whether its drag depends on which way
 * it faces: turned_right (90° right), turned_back (180°), nose_up and nose_down (60°), and on_its_side (banked 90°), with
 * crosscheck-p12-follow 0.7.3 or later. Each line says which way the object faced, as the module read it. Kinds p58 built from
 * its --extra files can be named in --kinds like any other, and sim:<word> is the first of the sim's own hot air balloons or
 * aircraft with that word in its title, or any of several words split by |, created as the aircraft is, as simobj:<word> is created as a plain object. The traffic
 * check asks SimConnect for helicopters and hot air balloons nearby too, which an add-on that asks for aircraft doesn't see.
 *
 * On 2026-12-20 the sim moved none of the kinds by the velocity: carried, they sat exactly a frame's travel behind the seat
 * (results/p60-carried-by-speed-2026-12-20-20-44-41.txt). As an aircraft given the body velocity, they sat within 1mm (-21-06-29
 * and -21-09-53), but counted as traffic, which a TCAS warns of (p60-on-tcas.mjs). As a parachute given the body velocity, they
 * weren't traffic, but sat about 12mm short and shivered by a millimeter or two (-21-52-48 and -22-03-16).
 */

import { CameraData, CameraDataMask, InitPosition, PositionReferential, SimConnectDataType, Waypoint } from "node-simconnect"
import fs from "node:fs"
import path from "node:path"

import { communityDir } from "../aircraft/lib/flights.mjs"
import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"
import { record, simClient } from "../../tools/capture.mjs"
import { Inspector, listPages, runProbe } from "../../tools/inspector.mjs"
import { startShooter } from "../../tools/shot.mjs"
import { jump } from "./lib/aloft.mjs"
import { cockpitFiles } from "./lib/cockpit-files.mjs"
import { frameToNed } from "./lib/frames.mjs"
import { frame, GRIDS, GRIP_ORDER } from "./p58-avatar-in-cockpit/body.mjs"
import { AIRCRAFT, KINDS, kindTitle, NAME, PACKAGE, SKELETON } from "./p58-avatar-in-cockpit/build.mjs"
import { createReacher } from "./p58-avatar-in-cockpit/reacher.mjs"
import { COCKPIT } from "./p58-avatar-in-cockpit/scene.mjs"

const arg = (name) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : null)
const ONLY = arg("kinds")?.split(","), PICTURES = process.argv.includes("--pictures"), RAD = Math.PI / 180, EARTH_M = 6_371_000
const SECONDS = Number(arg("seconds") ?? 5), ONLY_LEGS = arg("legs")?.split(","), CAPTURE = process.argv.includes("--capture")
const { origin, home } = createReacher(new Map(JSON.parse(fs.readFileSync(SKELETON, "utf8"))))
// --up raises where they're held, in meters, to keep a kind that collides clear of the cockpit.
const SPOT = { FWD: origin[2], RIGHT: -origin[0], UP: origin[1] + Number(arg("up") ?? 0) }

if (!fs.existsSync(path.join(communityDir(), PACKAGE, "SimObjects", "Misc", kindTitle(KINDS[0])))) throw new Error(`${PACKAGE} in Community has no kinds of object: build p58 again, and install it with the sim closed`)
const rec = new Recorder("p60-carried-by-speed", { area: "avatars" }), sim = await Sim.connect(rec, { name: "DUALINPUT_P60 carried" })
rec.open()
const lines = [], line = (text) => { lines.push(text); rec.log("result", text); console.log(text) }
const P12 = (n) => [`L:CROSSCHECK_P12_${n}`, "number"], tell = (values) => sim.set(Object.keys(values).map(P12), Object.values(values), { quiet: true, record: false })
const POSE = [["PLANE LATITUDE", "degrees"], ["PLANE LONGITUDE", "degrees"], ["PLANE ALTITUDE", "feet"], ["PLANE HEADING DEGREES TRUE", "degrees"], ["PLANE PITCH DEGREES", "degrees"], ["PLANE BANK DEGREES", "degrees"]]
const VELOCITY = ["X", "Y", "Z"].map((a) => [`VELOCITY WORLD ${a}`, "feet per second"])
const WATCH = [P12("ALIVE"), P12("DT"), P12("ERR_FWD"), P12("ERR_RIGHT"), P12("ERR_UP"), P12("OBJ_VX"), P12("OBJ_VY"), P12("OBJ_VZ"), P12("ERRORS"), P12("LAST_ERROR"), ...VELOCITY, ["ABSOLUTE TIME", "seconds"], ["AIRSPEED TRUE", "knots"], ["PLANE BANK DEGREES", "degrees"],
  P12("OBJ_H"), P12("OBJ_P"), P12("OBJ_B"), ["PLANE HEADING DEGREES TRUE", "degrees"], ["PLANE PITCH DEGREES", "degrees"]]
const FREEZES = ["FREEZE_LATITUDE_LONGITUDE_SET", "FREEZE_ALTITUDE_SET", "FREEZE_ATTITUDE_SET"]
const pictures = path.join(path.dirname(rec.files.txt), path.basename(rec.files.txt, ".txt")), shooter = PICTURES ? startShooter(pictures) : null
let person = null, ground = null, held = false, over = false
const kept = []

const where = async () => { const r = await sim.read(POSE), [lat, lon, alt, hdg, pitch, bank] = POSE.map(([n]) => r.get(n)); return { lat, lon, alt, hdg, pitch, bank } }
const seatAt = (a) => { const [n, e, d] = frameToNed(a, { forward: SPOT.FWD, right: SPOT.RIGHT, up: SPOT.UP }); return { latitude: a.lat + n / EARTH_M / RAD, longitude: a.lon + e / (EARTH_M * Math.cos(a.lat * RAD)) / RAD, altitude: a.alt - d / 0.3048, heading: a.hdg, pitch: a.pitch, bank: a.bank } }
const land = async () => { if (!ground) return; sim.transmit("THROTTLE_SET", [0]); jump(sim, { ...ground, onGround: true }); sim.transmit("PARKING_BRAKE_SET", [1]); await sleep(2500) }
const away = () => { tell({ MODE: 0, OBJECT: 0, SEAT: 0 }); if (person !== null) sim.remove(person); person = null }

async function finish(why) {
  if (over) return
  over = true
  away()
  await land()
  if (held) sim.send("camera back", () => sim.handle.cameraRelease(""))
  fs.writeFileSync(rec.files.txt.replace(/\.txt$/, ".full.json"), JSON.stringify(kept))
  const text = [`p60-carried-by-speed, ${sim.version}, ended by ${why}`, ...lines].join("\n")
  rec.writeReport(text)
  shooter?.close()
  sim.close()
  await rec.close()
  process.exit(0)
}
process.on("SIGINT", () => finish("Ctrl+C"))

// ------------------------------------------------ before anything

const files = cockpitFiles((await sim.readStrings(["TITLE"])).get("TITLE") ?? "")
if (!files?.gltf || path.resolve(files.gltf) !== path.resolve(COCKPIT)) { line("the aircraft isn't the Baron 58P this was built for"); await finish("the wrong aircraft") }
const parked = await sim.read([["SIM ON GROUND", "bool"], ["GROUND VELOCITY", "knots"], ["IS AVATAR", "bool"]])
if (!parked.get("SIM ON GROUND") || parked.get("GROUND VELOCITY") > 1 || parked.get("IS AVATAR")) { line("the Baron isn't parked with the pilot in it, so nothing was done"); await finish("not parked") }
const dt = await sim.readOne(...P12("DT")), alive = await sim.readOne(...P12("ALIVE"))
await sleep(500)
if (!((await sim.readOne(...P12("ALIVE"))) > alive)) { line("crosscheck-p12-follow isn't running: it has to be in Community before the sim starts"); await finish("no module") }
if (!(dt > 0)) { line("crosscheck-p12-follow is older than 0.7.0, with no mode 6: build it again, and start the sim after"); await finish("an old module") }
ground = { ...(await where()), onGround: true, airspeed: 0 }

// Sitting as p59's people sit, with nothing moving them.
const pose = [...Object.entries(GRIDS).map(([n, g]) => frame(g, home[n])), GRIP_ORDER.indexOf(home.GRIP_L), GRIP_ORDER.indexOf(home.GRIP_R), 0, 0]
sim.set([...Object.keys(GRIDS), "GRIP_L", "GRIP_R", "BLINK", "STEADY"].map((n) => [`L:${NAME}_${n}`, "number"]), pose, { quiet: true, record: false })

const see = async (eye, target, fov) => { const d = new CameraData(); Object.assign(d.position, { x: eye[0], y: eye[1], z: eye[2] }); Object.assign(d.targetedPos, { x: target[0], y: target[1], z: target[2] }); d.positionReferential = d.rotationReferential = PositionReferential.SIMOBJECT; d.positionReferentialObjectId = d.rotationReferentialObjectId = 0; d.fov = fov * RAD; sim.send("camera", () => sim.handle.cameraSet(d, CameraDataMask.POSITION | CameraDataMask.TARGETED | CameraDataMask.FOV | CameraDataMask.REFERENTIAL)); await sleep(300) }
// p59's view from the left seat, so shake.ps1's patches fit.
if (PICTURES || CAPTURE) { sim.send("camera", () => sim.handle.cameraAcquire("DUALINPUT_P60")); held = true; await see([0.22, 0.9, -0.25], [-0.2, 0.6, 0.25], 75) }

// With --capture, the part of the screen around the figure's head and the standby compass beside it, from shake.ps1's patches in
// a 1,200-pixel-wide picture with its top 100 pixels cut, with room to move. shiver.mjs reads the patches from beside each video.
let region = null
if (CAPTURE) {
  const c = simClient()
  if (!c) { line("no sim window to capture"); await finish("no window") }
  const k = c.width / 1200, toScreen = ([x, y, w, h]) => [c.x + x * k, c.y + 100 + y * k, w * k, h * k], even = (n) => Math.max(2, Math.round(n / 2) * 2)
  const person = toScreen([690, 60, 130, 130]), cockpit = toScreen([370, 115, 80, 60]), room = 220
  const x = Math.round(Math.max(c.x, Math.min(person[0], cockpit[0]) - room)), y = Math.round(Math.max(c.y, Math.min(person[1], cockpit[1]) - room))
  const right = Math.min(c.x + c.width, Math.max(person[0] + person[2], cockpit[0] + cockpit[2]) + room), bottom = Math.min(c.y + c.height, Math.max(person[1] + person[3], cockpit[1] + cockpit[3]) + room)
  const width = even(right - x), height = even(bottom - y), inside = ([px, py, w, h]) => [px - x, py - y, w, h].map(Math.round)
  region = { x, y, width, height, person: inside(person), cockpit: inside(cockpit) }
}

// ------------------------------------------------ the sums

const fixed = (x, n = 0) => x.toFixed(n), mm = (m) => fixed(m * 1000)
function sums(rows) {
  const seen = new Set(), f = []
  for (const { values: v } of rows) { const id = v["L:CROSSCHECK_P12_ALIVE"]; if (!seen.has(id)) { seen.add(id); f.push(v) } }
  if (f.length < 10) return { frames: f.length }
  const get = (v, n) => v[`L:CROSSCHECK_P12_${n}`], err = f.map((v) => ["ERR_FWD", "ERR_RIGHT", "ERR_UP"].map((n) => get(v, n)))
  const size = err.map((e) => Math.hypot(...e)).sort((a, b) => a - b), at = (q) => size[Math.min(size.length - 1, Math.floor(size.length * q))]
  const dts = f.map((v) => get(v, "DT") * 1000), dtMid = dts.slice().sort((a, b) => a - b)[dts.length >> 1], dtSd = Math.sqrt(dts.reduce((a, b) => a + (b - dtMid) ** 2, 0) / dts.length)
  const changed = err.slice(1).filter((e, k) => e.some((x, i) => x !== err[k][i])).length / (err.length - 1)
  // How much of the aircraft's velocity the person still had when the module read it, the frame after it was given.
  const air = f.map((v) => VELOCITY.map(([n]) => v[n])), own = f.map((v) => ["OBJ_VX", "OBJ_VY", "OBJ_VZ"].map((n) => get(v, n)))
  const share = own.map((o, k) => (o[0] * air[k][0] + o[1] * air[k][1] + o[2] * air[k][2]) / Math.max(1e-6, Math.hypot(...air[k]) ** 2)).sort((a, b) => a - b)[own.length >> 1]
  const mean = [0, 1, 2].map((i) => err.reduce((a, e) => a + e[i], 0) / err.length)
  // The shiver: how far it moves about its own average, which a steady offset doesn't, measured once the first half second is past.
  const late = err.slice(Math.min(40, err.length >> 2)), middle = [0, 1, 2].map((i) => late.reduce((a, e) => a + e[i], 0) / late.length)
  const shiver = Math.sqrt(late.reduce((a, e) => a + e.reduce((b, x, i) => b + (x - middle[i]) ** 2, 0), 0) / late.length)
  // Which way the object faced against the aircraft, as the module read it: degrees right, nose up, and right wing down.
  const wrap = (x) => ((x + 540) % 360) - 180, median = (xs) => xs.slice().sort((a, b) => a - b)[xs.length >> 1]
  const faced = get(f[0], "OBJ_H") === 0 && get(f.at(-1), "OBJ_H") === 0 ? null
    : [median(f.map((v) => wrap(get(v, "OBJ_H") - v["PLANE HEADING DEGREES TRUE"]))), median(f.map((v) => -(get(v, "OBJ_P") - v["PLANE PITCH DEGREES"]))), median(f.map((v) => -(get(v, "OBJ_B") - v["PLANE BANK DEGREES"])))]
  return { shiver, faced, frames: f.length, fps: (f.length - 1) / (f.at(-1)["ABSOLUTE TIME"] - f[0]["ABSOLUTE TIME"]), dtMid, dtSd, mid: at(0.5), p95: at(0.95), max: size.at(-1), mean, share, changed, knots: f.at(-1)["AIRSPEED TRUE"], errors: get(f.at(-1), "ERRORS") - get(f[0], "ERRORS"), lastError: get(f.at(-1), "LAST_ERROR") }
}
const told = (kind, leg, s) => s.frames < 10
  ? `${kind}, ${leg}: only ${s.frames} frames read`
  : `${kind}, ${leg}: ${mm(s.mid)}mm off in the middle, ${mm(s.p95)}mm for 19 in 20, ${mm(s.max)}mm at most; shivering ${fixed(s.shiver * 1000, 1)}mm about its average; on average ${mm(s.mean[0])}mm ahead, ${mm(s.mean[1])}mm right, ${mm(s.mean[2])}mm up; kept ${fixed(s.share * 100)}% of the velocity; moved in ${fixed(s.changed * 100)}% of frames; ${s.frames} frames at ${fixed(s.fps)} a second (${fixed(s.dtMid, 1)}ms, give or take ${fixed(s.dtSd, 1)}), ${fixed(s.knots)}kt${s.errors ? `; ${s.errors} errors, the last ${s.lastError}` : ""}`
  + (s.faced ? `; faced ${fixed(s.faced[0])}° right, ${fixed(s.faced[1])}° nose up, ${fixed(s.faced[2])}° right wing down of the aircraft` : "; which way it faced wasn't read: the module is older than 0.7.3")

// ------------------------------------------------ as traffic

/** Whether the figure, in the seat, counts as traffic: in SimConnect's list of aircraft nearby, which ATC, traffic tools, and
 * other add-ons read, and in the sim's own traffic list, which its traffic displays and TCAS read, asked from a cockpit panel. */
async function asTraffic(kind) {
  const AIRCRAFT_TYPE = 2, nearby = await sim.byType(AIRCRAFT_TYPE, 300), at = await where()
  // And SimConnect's lists of helicopters and of hot air balloons, which an add-on asking for aircraft alone doesn't see.
  const others = { helicopters: await sim.byType(3, 300), balloons: await sim.byType(6, 300) }
  let listed = null, why = ""
  try {
    const page = (await listPages()).find((p) => /^VCockpit/i.test(p.title ?? ""))
    if (!page) why = "no cockpit panel to ask"
    else {
      const insp = await new Inspector(page.id).open()
      // The list is bound in a panel only once the panel has a map listener.
      await runProbe(insp, `window.DUALINPUT_P60_MAPS = window.DUALINPUT_P60_MAPS || RegisterViewListener("JS_LISTENER_MAPS", function () {})`, { settle: 1500 })
      const out = await runProbe(insp, `Coherent.call("GET_AIR_TRAFFIC").then(function (l) { console.log(JSON.stringify(l || [])) }, function (e) { console.log("refused: " + e) })`, { settle: 1500 })
      insp.close()
      try { listed = JSON.parse(out.trim().split("\n").at(-1)) } catch { why = out.trim() || "no answer" }
    }
  } catch (e) { why = e.message.split("\n")[0] }
  // The list's entries are matched by the object's ID, uId, since the list moves them only about once a second: in flight it had
  // figures in the seat 65m behind it, and a search by distance missed them (2026-12-21).
  const apart = (t) => Math.hypot((t.lat - at.lat) * RAD * EARTH_M, (t.lon - at.lon) * RAD * EARTH_M * Math.cos(at.lat * RAD))
  const mine = listed?.find((t) => t.uId === person)
  line(`${kind}, as traffic: SimConnect lists ${nearby.length} aircraft within 300m, ${nearby.includes(person) ? "the figure among them" : "not the figure"}; `
    + Object.entries(others).map(([n, ids]) => `${ids.length} ${n}${ids.includes(person) ? ", the figure among them" : ""}`).join(", ") + "; "
    + (listed ? `the sim's traffic list has ${listed.length}, ${mine ? `the figure among them, ${apart(mine).toFixed(0)}m from the Baron` : "not the figure"}` : `the sim's traffic list wasn't read: ${why}`))
  kept.push({ kind, leg: "traffic", nearby, others, listed, person })
}

// ------------------------------------------------ steering

/** Gives the figure somewhere to go, for kinds the sim's own AI drives: one waypoint 2km ahead of the seat along the aircraft's
 * track, at the aircraft's speed (SimConnect's AI WAYPOINT LIST, flagged with the speed it asks for and to work out its climb),
 * and AI DESIRED SPEED and HEADING, in case those are what that kind's AI reads. */
const WAYPOINTS = 59_100, SPEED_REQUESTED = 4, COMPUTE_VERTICAL_SPEED = 16
let steerable = false
async function steering(id) {
  if (!steerable) { sim.send("define the waypoint list", () => sim.handle.addToDataDefinition(WAYPOINTS, "AI WAYPOINT LIST", "number", SimConnectDataType.WAYPOINT)); steerable = true }
  const r = await sim.read([...POSE, ...VELOCITY], { label: "steering" }), [lat, lon, alt, hdg, pitch, bank] = POSE.map(([n]) => r.get(n))
  const [east, up, north] = VELOCITY.map(([n]) => r.get(n) * 0.3048), level = Math.hypot(east, north)
  if (level < 1 || id !== person) return
  const seat = seatAt({ lat, lon, alt, hdg, pitch, bank }), k = 2000 / level, knots = Math.hypot(east, up, north) / 0.5144
  const wp = Object.assign(new Waypoint(), { latitude: seat.latitude + (north * k) / EARTH_M / RAD, longitude: seat.longitude + (east * k) / (EARTH_M * Math.cos(lat * RAD)) / RAD, altitude: seat.altitude + (up * k) / 0.3048, flags: SPEED_REQUESTED | COMPUTE_VERTICAL_SPEED, speed: knots, throttle: 100 })
  sim.send("steer", () => sim.handle.setDataOnSimObject(WAYPOINTS, id, [wp]))
  sim.set([["AI DESIRED SPEED", "knots"], ["AI DESIRED HEADING", "degrees"]], [knots, (Math.atan2(east, north) / RAD + 360) % 360], { object: id, quiet: true, record: false })
}

// ------------------------------------------------ each kind

const LEGS = {
  held: { MODE: 1, LEAD: 1, freeze: 1, bank: 0 }, carried: { MODE: 6, LEAD: 0, CARRY_POS: 1, freeze: 0, bank: 0 }, coasting: { MODE: 6, LEAD: 0, CARRY_POS: 0, freeze: 0, bank: 0 }, banked: { MODE: 6, LEAD: 0, CARRY_POS: 1, freeze: 0, bank: -30 },
  // With the aircraft's velocity in its own frame, as our FS Copilot work gave traffic aircraft.
  carried_body: { MODE: 6, LEAD: 0, CARRY_POS: 1, CARRY_BODY: 1, freeze: 0, bank: 0 }, coasting_body: { MODE: 6, LEAD: 0, CARRY_POS: 0, CARRY_BODY: 1, freeze: 0, bank: 0 },
  banked_body: { MODE: 6, LEAD: 0, CARRY_POS: 1, CARRY_BODY: 1, freeze: 0, bank: -30 },
  // With the module making up for the figure's own drag (CARRY_TRIM, half of each frame's shortfall), for the parachute.
  carried_body_trim: { MODE: 6, LEAD: 0, CARRY_POS: 1, CARRY_BODY: 1, CARRY_TRIM: 0.5, freeze: 0, bank: 0 }, banked_body_trim: { MODE: 6, LEAD: 0, CARRY_POS: 1, CARRY_BODY: 1, CARRY_TRIM: 0.5, freeze: 0, bank: -30 },
  // Carried by the body velocity, turned against the aircraft, in its own frame (CARRY_ROT, degrees in the sim's own sense:
  // pitch is nose down, bank is left wing down).
  turned_right: { MODE: 6, LEAD: 0, CARRY_POS: 1, CARRY_BODY: 1, CARRY_ROT_H: 90, freeze: 0, bank: 0 }, turned_back: { MODE: 6, LEAD: 0, CARRY_POS: 1, CARRY_BODY: 1, CARRY_ROT_H: 180, freeze: 0, bank: 0 },
  nose_up: { MODE: 6, LEAD: 0, CARRY_POS: 1, CARRY_BODY: 1, CARRY_ROT_P: -60, freeze: 0, bank: 0 }, nose_down: { MODE: 6, LEAD: 0, CARRY_POS: 1, CARRY_BODY: 1, CARRY_ROT_P: 60, freeze: 0, bank: 0 },
  on_its_side: { MODE: 6, LEAD: 0, CARRY_POS: 1, CARRY_BODY: 1, CARRY_ROT_B: -90, freeze: 0, bank: 0 },
  // Driven by the kind's own AI toward a waypoint at the aircraft's speed: put in the seat every frame, or once.
  steered: { MODE: 1, LEAD: 0, freeze: 0, bank: 0, steer: true }, steered_coasting: { MODE: 1, LEAD: 0, freeze: 0, bank: 0, steer: true, once: true },
}
// An aircraft is created as traffic outside ATC, and let go by the sim's AI pilot, as our FS Copilot work did with traffic.
const createAircraft = async (init, title = AIRCRAFT, livery = "") => {
  const r = await sim.ask(`create ${title}`, 5000, (req) => sim.handle.aICreateNonATCAircraftEx1(title, livery, "DI58", init, req), (a) => ({ id: a.objectID }))
  if (r.id === undefined) return { error: r.error ?? (r.timedOut ? "timed out" : "no reply") }
  sim.release(r.id)
  return r
}
// sim:<word> is the first of the sim's own objects whose title has that word, a hot air balloon's or an aircraft's, created as
// an aircraft is; simobj:<word> is the same object created as a plain one. Kinds p58 built as aircraft, from its --extra file,
// are created as the aircraft is, and <kind>Object as a plain one.
const OWN = {}
for (const word of new Set((ONLY ?? []).filter((k) => /^sim(obj)?:/.test(k)).map((k) => k.split(":")[1].toLowerCase()))) {
  for (const type of [6, 2]) {
    const found = (await sim.liveries({ type })).find((l) => word.split("|").some((w) => l.title?.toLowerCase().includes(w)))
    if (found) { OWN[word] = found; break }
  }
  line(OWN[word] ? `sim:${word} is "${OWN[word].title}", livery "${OWN[word].livery}"` : `sim:${word}: none of the sim's balloons or aircraft has "${word}" in its title`)
}
const planes = path.join(communityDir(), PACKAGE, "SimObjects", "Airplanes"), isPlane = (k) => k === "Aircraft" || fs.existsSync(path.join(planes, kindTitle(k)))
async function create(kind, init) {
  const own = kind.match(/^(sim|simobj):(.+)$/)
  if (own) {
    const o = OWN[own[2].toLowerCase()]
    if (!o) return { error: "not among the sim's objects" }
    return own[1] === "sim" ? createAircraft(init, o.title, o.livery) : sim.spawn(o.title, o.livery, init)
  }
  if (isPlane(kind)) return createAircraft(init, kindTitle(kind))
  const base = kind.replace(/Object$/, "")
  if (base !== kind && isPlane(base)) return sim.spawn(kindTitle(base), "", init)
  return sim.spawn(kindTitle(kind), "", init)
}
// --no-held leaves out today's way before and after, for someone watching one kind alone.
const HELD = process.argv.includes("--no-held") ? [] : [["StaticObject", ["held"]]]
const flying = (k) => isPlane(k) || /^sim:/.test(k)
const runs = [...HELD, ...(ONLY ?? [...KINDS, "Aircraft"]).map((k) => [k, ONLY_LEGS ?? (flying(k) ? ["carried", "carried_body", "coasting", "coasting_body", "banked", "banked_body"] : ["carried", "coasting", "banked"])]), ...HELD]
for (const [kind, legs] of runs) {
  const init = Object.assign(new InitPosition(), { ...seatAt(await where()), onGround: false, airspeed: 0 })
  const r = await create(kind, init)
  if (r.id === undefined) { line(`${kind}: not created, ${r.error}`); continue }
  person = r.id
  await sleep(1500)
  tell({ ...SPOT, SIGN_PITCH: -1, SIGN_BANK: -1, CARRY_SPIN: 1, CARRY_TURN: 1, OBJECT: person, SEAT: person })
  for (const leg of legs) {
    const { freeze, bank, steer, once, ...values } = LEGS[leg]
    for (const e of FREEZES) sim.transmit(e, [freeze], { object: person, quiet: true })
    tell({ CARRY_POS: 1, CARRY_BODY: 0, CARRY_TRIM: 0, CARRY_ROT_H: 0, CARRY_ROT_P: 0, CARRY_ROT_B: 0, ...values })
    sim.transmit("THROTTLE_SET", [10_500])
    jump(sim, { ...ground, alt: ground.alt + 3000, pitch: -3, bank, airspeed: 165, onGround: false })
    const steered = steer ? setInterval(() => steering(person).catch(() => {}), 250) : null
    await sleep(2000)
    // Coasting is put in the seat once, after the jump; steered coasting by a moment of mode 1, then nothing but its own AI.
    tell({ CARRY_FIX: 1 })
    if (once) { await sleep(150); tell({ MODE: 0 }) }
    await sleep(500)
    const video = path.join(pictures, `${leg}_${kind}.mkv`)
    if (CAPTURE) fs.mkdirSync(pictures, { recursive: true })
    const capturing = CAPTURE ? record(video, region, SECONDS) : null
    const rows = await sim.burst(WATCH, SECONDS * 1000, { label: `${kind} ${leg}` }), s = sums(rows)
    clearInterval(steered)
    const captured = await capturing
    if (captured?.error) line(`${kind}, ${leg}: not captured, ${captured.error}`)
    else if (captured) fs.writeFileSync(video.replace(/\.mkv$/, ".json"), JSON.stringify({ label: `${kind}, ${leg}`, seconds: SECONDS, width: region.width, height: region.height, person: region.person, cockpit: region.cockpit }))
    line(told(kind, leg, s))
    kept.push({ kind, leg, sums: s, rows: rows.map((x) => x.values) })
    if (leg === "held" || leg === "carried_body" || (flying(kind) && leg === "carried")) await asTraffic(kind)
    if (PICTURES && leg !== "coasting") for (let k = 0; k < 10; k++) { await shooter.shot(`${leg}_${kind}-${k}`); await sleep(120) }
  }
  away()
  await land()
}
await finish("the end")
