/*
 * p59: does one of the sim's own people look right moving, reaching for whatever the pilot clicks, and what do they cost
 * the frame rate?
 *
 *   node experiments/areas/avatars/p59-live-avatar.mjs          with the pilot in the left seat of the Baron 58P, parked
 *   ... --demo                                                  clicks by itself and takes pictures, with nobody there
 *   ... --dry                                                   clicks every named control with no sim, and checks the moves
 *   ... --who SLOT                                              brings another of p58's people: SLOT, written over since, or ME, the pilot's own avatar
 *   ... --demo --look                                           only the face and two reaches, with no frame rates: ten seconds
 *   ... --fly                                                   held in the seat by a module in the sim, for taxiing and flying
 *   ... --demo --fly                                            puts the aircraft in the air by itself, and back, with and without that
 *   ... --carry --who KIND_Parachute                            p58's parachute figure, carried as p60 carries it, for taxiing and flying
 *
 * The person sits in the right seat (p58's, which has to be in Community since before the sim started) and acts as if the
 * clicks were theirs. A click's ray meets the cockpit's model as in p25, the part it meets says how to take it (lib/grips.mjs),
 * and p58's body.mjs works out the reach. From the left seat:
 *
 *   1. They appear. Page Down, then click, drag, and turn knobs anywhere, and watch them. Page Up when you've seen enough.
 *   2. Look at them and leave the mouse alone for 40 seconds, while it compares the frame rate with and without them.
 *
 * With --fly, crosscheck-p12-follow holds them in the seat every frame, as our module holds today's figures, and has to be in
 * Community since before the sim started. It aims a frame ahead, since what it writes shows a frame later, and frames that take
 * longer or shorter than the last leave them centimeters off, which the report sums up. With "steady" 1 in p59-tune.json, the
 * hips try to make up for that, which came a frame late and made it worse (p58's build.mjs). Fly as you like, and Page Up ends
 * it, with no frame rates.
 *
 * p59-tune.json beside this file holds the speeds, and is read again whenever it changes. Clicks are read through Raw Input,
 * a copy, so the sim gets every one. Nothing touches the aircraft. Page Up or Ctrl+C ends it and takes the person out.
 */

import { CameraData, CameraDataMask, InitPosition, PositionReferential } from "node-simconnect"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { communityDir } from "../aircraft/lib/flights.mjs"
import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"
import { startBeeper, startKeys, startSpeaker } from "../../tools/guide.mjs"
import { startMouse } from "../../tools/mouse.mjs"
import { startShooter } from "../../tools/shot.mjs"
import { jump } from "./lib/aloft.mjs"
import { poseAt } from "./lib/animate.mjs"
import { animationCode, behaviorText, cockpitFiles, visibilityCode } from "./lib/cockpit-files.mjs"
import { frameToNed } from "./lib/frames.mjs"
import { grip, movingParts, partOf } from "./lib/grips.mjs"
import { MEASURED, rayThrough } from "./lib/pick.mjs"
import { cast, crossPlane, loadCockpit, repose, subtree } from "./lib/raycast.mjs"
import { compile } from "./lib/rpn.mjs"
import { placed } from "./p56-real-avatar/skeleton.mjs"
import { frame, GRIDS, GRIP_ORDER, length, turns } from "./p58-avatar-in-cockpit/body.mjs"
import { NAME, PACKAGE, SKELETON } from "./p58-avatar-in-cockpit/build.mjs"
import { createReacher, startReacher, WHEEL_X } from "./p58-avatar-in-cockpit/reacher.mjs"
import { COCKPIT } from "./p58-avatar-in-cockpit/scene.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url)), TUNE = path.join(HERE, "p59-tune.json")
// --carry is --fly with the figure carried as p60 carries it: not frozen, put in the seat every frame and given the aircraft's body
// velocity, with the module making up for its own drag. It's for p58's parachute kind, --who KIND_Parachute.
const CARRY = process.argv.includes("--carry")
const DRY = process.argv.includes("--dry"), DEMO = process.argv.includes("--demo"), LOOK = process.argv.includes("--look"), FLY = CARRY || process.argv.includes("--fly"), RAD = Math.PI / 180
const WHO = process.argv.includes("--who") ? process.argv[process.argv.indexOf("--who") + 1] : "SEATED"
let tune = JSON.parse(fs.readFileSync(TUNE, "utf8"))
const sub = (a, b) => a.map((x, k) => x - b[k]), add = (a, b) => a.map((x, k) => x + b[k])

// ------------------------------------------------ the person

const bones = new Map(JSON.parse(fs.readFileSync(SKELETON, "utf8")))
const { origin, home, still, aim, reach, wrist } = DRY ? createReacher(bones) : startReacher(SKELETON, bones)
const here = (p) => sub(p, origin)
const FIELDS = Object.keys(GRIDS).flatMap((n) => [[n, 0], [n, 1]]), HANDS = ["L", "R"]
/** A pose as one row of numbers: every angle, then each hand's grip. */
const row = (p) => [...FIELDS.map(([n, k]) => p[n][k]), ...HANDS.map((h) => GRIP_ORDER.indexOf(p[`GRIP_${h}`]))]
const unrow = (v) => ({ ...Object.fromEntries(Object.keys(GRIDS).map((n, i) => [n, [v[2 * i], v[2 * i + 1]]])), GRIP_L: v[FIELDS.length], GRIP_R: v[FIELDS.length + 1] })

/** A number on its way somewhere, starting as fast as it was going and arriving at rest: the smoothest way between the two. */
class Glide {
  constructor(at) { this.c = [at, 0, 0, 0, 0, 0]; this.t = 0; this.T = 1e-3 }
  state() {
    const [a, b, c, d, e, f] = this.c, t = Math.min(this.t, this.T)
    return [a + t * (b + t * (c + t * (d + t * (e + t * f)))), b + t * (2 * c + t * (3 * d + t * (4 * e + t * 5 * f))), 2 * c + t * (6 * d + t * (12 * e + t * 20 * f))]
  }
  to(goal, T) {
    const [x, v, a] = this.t >= this.T ? [this.state()[0], 0, 0] : this.state(), h = goal - x - v * T - (a * T * T) / 2, hv = -v - a * T, ha = -a
    this.c = [x, v, a / 2, (10 * h - 4 * hv * T + (ha * T * T) / 2) / T ** 3, (-15 * h + 7 * hv * T - ha * T * T) / T ** 4, (6 * h - 3 * hv * T + (ha * T * T) / 2) / T ** 5]
    this.t = 0
    this.T = T
  }
  step(dt) { this.t += dt; return this.state()[0] }
}
const glides = row(home).map((x) => new Glide(x))
let heading = home // the pose they're on their way to
function go(pose, seconds) {
  heading = pose
  const v = row(pose)
  // The fingers are in shape a little before the hand arrives.
  glides.forEach((g, i) => g.to(v[i], i < FIELDS.length ? seconds : seconds * 0.8))
}

/** How long a hand takes to a spot from where it is now, in seconds. */
const journey = (want) => tune.reach + tune.reachPerMeter * length(sub(want.at, wrist(unrow(glides.map((g) => g.state()[0])), want.hand)))
/** The full answer tries six ways to bend the arm, and is worth changing course for only when it's plainly better. */
const better = (full, quick) => full.cost < 0.8 * quick.cost

// ------------------------------------------------ what a click meets

const cockpit = loadCockpit([COCKPIT]), model = cockpit.models[0], parts = movingParts(model)
const meets = (hit) => { const n = partOf(model, parts, hit.node); return n === -1 ? { kind: "press", name: "a fixed part" } : { kind: grip(parts.get(n)), name: model.nodes[n].name, part: parts.get(n) } }

// ------------------------------------------------ with no sim

if (DRY) {
  const NAMED = /knob|switch|button|push|lever/i, EYE = [0.25, 0.88, -0.14], seen = []
  let worst = 0, was = home
  for (const [n, p] of parts) {
    const d = sub(p.middle, EYE)
    if (!NAMED.test(model.nodes[n].name) || length(d) > 1.2 || p.middle[2] < 0.1) continue
    const hit = cast(cockpit, EYE, d)
    if (!hit) continue
    const what = meets(hit), want = aim(hit.point, hit.normal, what.kind), t0 = performance.now(), got = reach(want), ms = performance.now() - t0
    // As in the sim: a quick answer from the control before, which the full one replaces only when it's better.
    const t1 = performance.now(), first = reach(want, true, was), quick = performance.now() - t1, turned = better(got, first)
    was = turned ? got.pose : first.pose
    seen.push({ name: what.name, kind: what.kind, off: (turned ? got : first).off, first: first.off, turned, aside: got.aside, ms, quick, lean: Math.hypot(...got.pose.SPINE.map((x, k) => x - home.SPINE[k])) })
    // The way there, as the sim would be told it: no jump at the start, none when it changes course midway.
    const seconds = journey(want)
    go(got.pose, seconds)
    let before = null
    for (let f = 0; f < 60; f++) {
      if (f === Math.round(seconds * 30)) go(home, tune.home)
      const v = unrow(glides.map((g) => g.step(1 / 60))), s = aim(hit.point, hit.normal, what.kind).hand
      const at = wrist(v, s)
      if (before) worst = Math.max(worst, length(sub(at, before)) * 60)
      before = at
    }
    go(home, 1e-3); glides.forEach((g) => g.step(1))
  }
  const share = (f) => `${Math.round((100 * seen.filter(f).length) / seen.length)}%`, middle = (k) => seen.map((s) => s[k]).sort((a, b) => a - b)[seen.length >> 1]
  console.log(`${seen.length} clicks: ${share((s) => s.off < 0.005)} touched within 5mm, ${share((s) => s.off < 0.02)} within 2cm; half lean under ${middle("lean").toFixed(0)}°, the most ${Math.max(...seen.map((s) => s.lean)).toFixed(0)}°`)
  console.log(`working out a reach takes ${middle("ms").toFixed(0)}ms in the middle and ${Math.max(...seen.map((s) => s.ms)).toFixed(0)}ms at most, and the quick answer ${middle("quick").toFixed(0)}ms and ${Math.max(...seen.map((s) => s.quick)).toFixed(0)}ms; the hand moves at ${worst.toFixed(1)} m/s at most`)
  console.log(`the quick answer touches within 5mm in ${share((s) => s.first < 0.005)}, and the full one replaces it in ${share((s) => s.turned)}`)
  console.log(`grips: ${Object.entries(Object.groupBy(seen, (s) => s.kind)).map(([k, v]) => `${k} ${v.length}`).join(", ")}`)
  for (const s of seen.filter((s) => s.off >= 0.02 || s.aside > 45).slice(0, 14)) console.log(`  ${s.name}: ${s.kind}, ${(s.off * 100).toFixed(1)}cm off, ${s.aside.toFixed(0)}° aside, leans ${s.lean.toFixed(0)}°`)
  process.exit(0)
}

// ------------------------------------------------ the sim

if (!fs.existsSync(path.join(communityDir(), PACKAGE))) throw new Error(`${PACKAGE} isn't in Community: run p58's build.mjs install, with the sim closed`)
const PLACE = [["PLANE LATITUDE", "degrees"], ["PLANE LONGITUDE", "degrees"], ["PLANE ALTITUDE", "feet"], ["PLANE HEADING DEGREES TRUE", "degrees"], ["PLANE PITCH DEGREES", "degrees"], ["PLANE BANK DEGREES", "degrees"]]
const NUMBERS = [...Object.keys(GRIDS), "GRIP_L", "GRIP_R", "BLINK"].map((n) => [`L:${NAME}_${n}`, "number"]), EARTH_M = 6_371_000, SIMOBJECT = 1
const rec = new Recorder("p59-live-avatar", { area: "avatars" }), sim = await Sim.connect(rec, { name: "DUALINPUT_P59 live avatar" })
rec.open()
const lines = [], stats = { clicks: 0, missed: 0, drags: 0, kinds: {}, off: [], ms: [], there: [] }
const line = (text) => { lines.push(text); rec.log("result", text) }
const keys = DEMO ? null : await startKeys(), beep = DEMO ? () => {} : startBeeper(), say = DEMO ? () => {} : startSpeaker()
const pictures = path.join(path.dirname(rec.files.txt), path.basename(rec.files.txt, ".txt")), shooter = DEMO ? startShooter(pictures) : null
let person = null, stopMouse = null, over = false, held = false, ground = null
/** Tells the module in the sim, and reads what it says back. */
const P12 = (n) => [`L:CROSSCHECK_P12_${n}`, "number"], tell = (values) => sim.set(Object.keys(values).map(P12), Object.values(values), { quiet: true, record: false })
const firm = (on) => sim.set([[`L:${NAME}_STEADY`, "number"]], [on], { quiet: true, record: false })
const letBe = () => { if (FLY) tell({ MODE: 0, OBJECT: 0, SEAT: 0 }) }
/** Back where it was parked, if it's been put in the air. */
const land = () => { if (!ground) return; sim.transmit("THROTTLE_SET", [0]); jump(sim, { ...ground, onGround: true }); sim.transmit("PARKING_BRAKE_SET", [1]); ground = null }
async function finish(why) {
  if (over) return
  over = true
  stopMouse?.()
  land()
  letBe()
  if (!DEMO) steadiness("in all, before the hips", steady)
  if (person !== null) sim.remove(person)
  if (held) sim.send("camera back", () => sim.handle.cameraRelease(""))
  await sleep(500)
  const spread = (list) => { const s = list.slice().sort((a, b) => a - b); return `${s[s.length >> 1].toFixed(0)}ms in the middle and ${s.at(-1).toFixed(0)}ms at most` }
  const text = [`p59-live-avatar, ${sim.version}, ended by ${why}`, ...lines, `clicks: ${stats.clicks}, ${stats.missed} of them on nothing, ${stats.drags} dragged; ${Object.entries(stats.kinds).map(([k, n]) => `${k} ${n}`).join(", ")}`, ...(stats.ms.length ? [`after a click the hand set off in ${spread(stats.ms)}, and was there in ${spread(stats.there)}; ${stats.off.filter((x) => x < 0.01).length} of ${stats.off.length} touched within 1cm`] : []), `speeds: ${JSON.stringify(tune)}`].join("\n")
  rec.writeReport(text)
  console.log(`\n${text}`)
  shooter?.close()
  sim.close()
  await rec.close()
  process.exit(0)
}
process.on("SIGINT", () => finish("Ctrl+C"))

const where = async () => { const r = await sim.read(PLACE), [lat, lon, alt, hdg, pitch, bank] = PLACE.map(([n]) => r.get(n)); return { lat, lon, alt, hdg, pitch, bank } }
const seatAt = (a) => { const [n, e, d] = frameToNed(a, { forward: origin[2], right: -origin[0], up: origin[1] }); return [a.lat + n / EARTH_M / RAD, a.lon + e / (EARTH_M * Math.cos(a.lat * RAD)) / RAD, a.alt - d / 0.3048, a.hdg, a.pitch, a.bank] }
/** How far from the seat the module found them, in each reading of it: { t, off (meters), knots, bank, g, ground }. */
const steady = [], READ = [P12("CAL_NOW_NN"), P12("FRAMES"), P12("ERRORS"), ["AIRSPEED TRUE", "knots"], ["PLANE BANK DEGREES", "degrees"], ["G FORCE", "gforce"], ["SIM ON GROUND", "bool"]]
async function measure() {
  if (person === null || over) return
  const r = await sim.read(READ), [off, frames, errors, knots, bank, g, onGround] = READ.map(([n]) => r.get(n))
  if (person === null || over || off === undefined) return
  steady.push({ t: Date.now(), off, frames, errors, knots, bank, g, onGround })
  rec.data("steady", `${(off * 1000).toFixed(1)}mm off, ${knots.toFixed(0)}kt, bank ${(-bank).toFixed(0)}°, ${g.toFixed(2)}g`, { off, frames, errors, knots, bank, g, onGround })
}
function steadiness(when, list) {
  if (!FLY || !list.length) return
  const worst = list.reduce((a, b) => (b.off > a.off ? b : a)), middle = list.map((s) => s.off).sort((a, b) => a - b)[list.length >> 1], end = list.at(-1)
  line(`${when}: ${(middle * 1000).toFixed(1)}mm from the seat in the middle, and ${(worst.off * 1000).toFixed(1)}mm at most, at ${worst.knots.toFixed(0)}kt, banked ${Math.abs(worst.bank).toFixed(0)}°, ${worst.g.toFixed(2)}g; held for ${(end.frames - list[0].frames).toFixed(0)} frames with ${(end.errors - list[0].errors).toFixed(0)} errors`)
}
async function bring() {
  const [latitude, longitude, altitude, hdg, pitch, bank] = seatAt(await where())
  const r = await sim.spawn(`${NAME}_${WHO}`, "", Object.assign(new InitPosition(), { latitude, longitude, altitude, pitch, bank, heading: hdg, onGround: false, airspeed: 0 }))
  if (r.id === undefined) { line(`the person wasn't created: ${r.error}`); await finish("no person") }
  person = r.id
  if (!CARRY) for (const e of ["FREEZE_LATITUDE_LONGITUDE_SET", "FREEZE_ALTITUDE_SET", "FREEZE_ATTITUDE_SET"]) sim.transmit(e, [1], { object: person, quiet: true })
  sim.set(PLACE, [latitude, longitude, altitude, hdg, pitch, bank], { object: person, quiet: true })
  // Nose up and right wing down are negative (p15), and a lead of one frame held a seated figure best in flight (p16).
  const spot = { FWD: origin[2], RIGHT: -origin[0], UP: origin[1] }
  const carried = CARRY ? { MODE: 6, LEAD: 0, CARRY_POS: 1, CARRY_BODY: 1, CARRY_TURN: 1, CARRY_SPIN: 0, CARRY_TRIM: 0.5 } : { MODE: 1, LEAD: tune.lead }
  if (FLY) { tell({ ...spot, CAL_FWD: spot.FWD, CAL_RIGHT: spot.RIGHT, CAL_UP: spot.UP, SIGN_PITCH: -1, SIGN_BANK: -1, OBJECT: person, SEAT: person }); firm(CARRY ? 0 : tune.steady); tell(carried); await sleep(200); tell({ CAL_RESET: 1 }) }
}
const away = () => { letBe(); if (person !== null) sim.remove(person); person = null }

const files = cockpitFiles((await sim.readStrings(["TITLE"])).get("TITLE") ?? "")
if (!files?.gltf || path.resolve(files.gltf) !== path.resolve(COCKPIT)) { line("the aircraft isn't the Baron 58P this was built for"); await finish("the wrong aircraft") }
if (await sim.readOne("IS AVATAR", "bool")) { line("on foot: this needs you in the left seat"); await finish("nobody in the seat") }

if (FLY) {
  const alive = () => sim.readOne(...P12("ALIVE")), was = await alive()
  await sleep(500)
  if (!((await alive()) > was)) { line("crosscheck-p12-follow isn't running: it has to be in Community before the sim starts"); await finish("no module to hold them") }
}

// The model posed from the aircraft's own code, as in p25.
const behavior = behaviorText(files.xml), codes = animationCode(behavior)
const runnable = (code) => { try { const c = compile(code, { lenient: true }); return !c.usesState && c.vars.every((v) => v.kind === "A" || v.kind === "L") ? c : null } catch { return null } }
const plays = (model.g.animations ?? []).flatMap((a) => { const e = codes.get((a.name ?? "").toLowerCase()), c = e && runnable(e.code); return c ? [{ animation: a, length: e.length, code: c }] : [] })
const moved = new Set(plays.flatMap((p) => p.animation.channels.flatMap((c) => [...subtree(model, c.target.node)])))
const shows = [...visibilityCode(behavior)].flatMap(([name, code]) => { const i = model.nodes.findIndex((n) => (n.name ?? "").toLowerCase() === name), c = i >= 0 && runnable(code); return c ? [{ code: c, nodes: subtree(model, i) }] : [] })
const key = (v) => (v.kind === "A" ? v.name : `${v.kind}:${v.name}`), values = new Map(), get = (v) => values.get(key(v)) ?? 0
const watched = [...new Map([...plays, ...shows].flatMap((p) => p.code.vars.map((v) => [key(v), [key(v), v.unit]]))).values()]
for (let i = 0; i < watched.length; i += 200) sim.watch(watched.slice(i, i + 200), { period: "frame", label: "cockpit variables", onData: (got) => { for (const [k, v] of got) values.set(k, v) } })
function castFrom(eye, direction) {
  repose(cockpit, 0, poseAt(model, plays.map((p) => ({ animation: p.animation, frame: p.code.run(get), length: p.length }))), moved)
  const hidden = new Set(shows.filter((s) => !s.code.run(get)).flatMap((s) => [...s.nodes]))
  return cast(cockpit, eye, direction, { skip: hidden })
}

let cam = null
sim.handle.on("cameraData", ({ cameraData: c }) => { if (c.positionReferential === SIMOBJECT) cam = { t: Date.now(), at: [c.position.x, c.position.y, c.position.z], pitch: c.pbh.pitch, yaw: c.pbh.bank, fov: c.fov > Math.PI ? c.fov * RAD : c.fov } })
setInterval(() => { if (!over) sim.send("camera get", () => sim.handle.cameraGet(SIMOBJECT)) }, 30)
for (let i = 0; i < 60 && !cam; i++) await sleep(50)
if (!cam) { line("the sim didn't say where the camera is"); await finish("no camera") }

// ------------------------------------------------ what they do

let until = 0, press = null, latest = 0
/** Sends them to what was clicked: off at once on a quick answer, and corrected on the way by the full one. Stops when
 * something newer has been clicked. */
async function take(hit, label, cast) {
  const mine = ++latest, what = meets(hit), want = aim(hit.point, hit.normal, what.kind), t0 = performance.now()
  stats.clicks++; stats.kinds[what.kind] = (stats.kinds[what.kind] ?? 0) + 1
  const first = await reach(want, true, heading), ms = performance.now() - t0
  if (!first || mine !== latest) return rec.log("click", `${label}: ${what.name}, passed over for a newer one`)
  const seconds = journey(want)
  go(first.pose, seconds)
  stats.ms.push(ms + cast); stats.there.push(ms + cast + seconds * 1000)
  const full = await reach(want), turned = full && mine === latest && better(full, first)
  if (turned) go(full.pose, Math.max(0.1, seconds - (performance.now() - t0 - ms) / 1000))
  const { off } = turned ? full : first
  stats.off.push(off)
  rec.log("click", `${label}: ${what.name}, ${what.kind} with the ${want.hand === "L" ? "left" : "right"} hand, ${(off * 100).toFixed(1)}cm off, set off ${(ms + cast).toFixed(0)}ms after the click and there after ${(ms + cast + seconds * 1000).toFixed(0)}ms${turned ? ", changing course on the way" : ""}`, { point: hit.point, normal: hit.normal, node: hit.chain[0], kind: what.kind, off, ms, cast, seconds, turned: !!turned })
}
const letGo = (ms) => { until = Date.now() + ms }
let last = performance.now(), blinkAt = 2, blink = 0, clock = 0
function tick() {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000)
  last = now
  clock += dt
  if (until && Date.now() > until && !press) { until = 0; latest++; go(home, tune.home) }
  const v = unrow(glides.map((g) => g.step(dt)))
  if (clock > blinkAt) { blink += (100 * dt) / 1.88; if (blink >= 100) { blink = 0; blinkAt = clock + 2 + Math.random() * 4 } }
  // Breathing leans the back on its first angle, which the sim blends between frames. On the chest's second angle, which
  // frame() rounds to whole rows of a quarter degree, it stepped, and the figure seemed to shiver at rest (2026-12-20).
  v.SPINE = [v.SPINE[0] + tune.breath * Math.sin((clock * 2 * Math.PI) / 4.2), v.SPINE[1]]
  sim.set(NUMBERS, [...Object.entries(GRIDS).map(([n, g]) => frame(g, v[n])), Math.min(3, Math.max(0, v.GRIP_L)), Math.min(3, Math.max(0, v.GRIP_R)), blink], { quiet: true, record: false })
}
tick()
await bring()
let ticking = setInterval(tick, 8)
fs.watchFile(TUNE, { interval: 500 }, () => { try { tune = JSON.parse(fs.readFileSync(TUNE, "utf8")); rec.log("tune", JSON.stringify(tune)); if (FLY && !CARRY) { tell({ LEAD: tune.lead }); firm(tune.steady) } } catch { /* half saved */ } })
// With no module holding them, a nudge shouldn't leave them behind.
if (FLY) setInterval(measure, 250)
else setInterval(async () => { if (person === null || over) return; const p = seatAt(await where()); if (person !== null) sim.set(PLACE, p, { object: person, quiet: true, record: false }) }, 1000)

async function compare(seconds) {
  const got = { none: [], still: [], moving: [] }, spots = [[-0.05, 0.46, 0.58], [-0.44, 0.57, 0.6], [0.03, 0.26, 0.43]]
  for (const what of ["none", "still", "moving", "none", "still", "moving"]) {
    if (what === "none") { clearInterval(ticking); away() } else if (person === null) { await bring(); go(home, 0.1) }
    if (what !== "none") { clearInterval(ticking); if (what === "moving") ticking = setInterval(tick, 8) }
    await sleep(1500)
    let n = 0
    const busy = what === "moving" ? setInterval(async () => go(n++ % 2 ? home : (await reach(aim(spots[(n >> 1) % 3], [0, 0, -1], "press"))).pose, 0.6), 900) : null
    const r = await sim.frameRate(seconds * 1000)
    clearInterval(busy)
    if (r.fps) got[what].push(r.fps)
  }
  const fps = (k) => got[k].map((x) => x.toFixed(1)).join(" and "), mean = (k) => got[k].reduce((a, b) => a + b, 0) / got[k].length, ms = (k) => 1000 / mean(k) - 1000 / mean("none")
  line(`frames a second with nobody there ${fps("none")}; with them sitting still ${fps("still")} (${ms("still").toFixed(2)}ms a frame more); reaching ${fps("moving")} (${ms("moving").toFixed(2)}ms more)`)
}

if (DEMO) {
  const ahead = castFrom(cam.at, rayThrough(cam, { x: 0, y: -0.35, width: 16, height: 9 }, MEASURED))
  line(`the camera is at ${cam.at.map((x) => x.toFixed(2)).join(", ")}; a click a little below the middle of the view would meet ${ahead ? `${meets(ahead).name} at ${ahead.point.map((x) => x.toFixed(2)).join(", ")}` : "nothing"}`)
  sim.send("camera", () => sim.handle.cameraAcquire("DUALINPUT_P59")); held = true
  const see = async (eye, target, fov) => { const d = new CameraData(); Object.assign(d.position, { x: eye[0], y: eye[1], z: eye[2] }); Object.assign(d.targetedPos, { x: target[0], y: target[1], z: target[2] }); d.positionReferential = d.rotationReferential = PositionReferential.SIMOBJECT; d.positionReferentialObjectId = d.rotationReferentialObjectId = 0; d.fov = fov * RAD; sim.send("camera", () => sim.handle.cameraSet(d, CameraDataMask.POSITION | CameraDataMask.TARGETED | CameraDataMask.FOV | CameraDataMask.REFERENTIAL)); await sleep(300) }
  const EYE = [0.25, 0.88, -0.14]
  await see([0.22, 0.9, -0.25], [-0.2, 0.6, 0.25], 75)
  await sleep(1500); await shooter.shot("home")
  const face = add(add(placed(bones, "Head", turns(bones, home, still)).at, origin), [0, 0.07, 0.06])
  await see(add(face, [0.1, 0.02, 0.42]), face, 45); await sleep(700); await shooter.shot("face")
  await see(add(face, [0.34, 0.02, 0.2]), face, 45); await shooter.shot("face-from-the-side")
  await see([0.22, 0.9, -0.25], [-0.2, 0.6, 0.25], 75)
  if (FLY) {
    // Parked, and put 20cm too far ahead: with the hips making up for it, they should sit where they did.
    steadiness("parked", steady)
    const at = await where()
    for (const [name, ahead, on] of [["parked-right", 0, 1], ["parked-20cm-ahead", 0.2, 0], ["parked-20cm-ahead-made-up-for", 0.2, 1]]) { tell({ FWD: origin[2] + ahead }); firm(on); await sleep(700); await shooter.shot(name) }
    tell({ FWD: origin[2] })
    // Then into the air with nobody at the controls, for pictures from one spot: level without the hips' help and with it, and into
    // a turn with it.
    for (const [leg, bank, on] of [["loose", 0, 0], ["steady", 0, 1], ["turning", -30, 1]]) {
      ground = at
      firm(on)
      sim.transmit("THROTTLE_SET", [10_500])
      jump(sim, { ...at, alt: at.alt + 3000, pitch: -3, bank, airspeed: 165 })
      await sleep(1500); tell({ CAL_RESET: 1 }); await sleep(1000)
      const from = steady.length
      for (let k = 0; k < 10; k++) { await shooter.shot(`${leg}-${k}`); await sleep(120) }
      const n = model.nodes.findIndex((x) => x.name === "EltSwitch"), p = parts.get(partOf(model, parts, n)), hit = castFrom(EYE, sub(p.middle, EYE))
      if (hit && bank) { await take(hit, `EltSwitch, ${leg}`, 0); await sleep(700); await shooter.shot(`${leg}-reaching`); letGo(0) }
      steadiness(`${leg}, before the hips`, steady.slice(from))
    }
    land()
    await sleep(3000); await shooter.shot("back-on-the-ground")
    await finish("the demo's end")
  }
  for (const name of ["COM_Knob_Mhz_1_SOUND_REPLACEMENT", "AP_AltitudeButton", "ENGINE_Lever_Throttle_2", "HANDLING_Lever_Flaps", "EltSwitch", "LANDING_GEAR_Lever_Gear"].filter((n) => !LOOK || /Throttle|Elt/.test(n))) {
    const n = model.nodes.findIndex((x) => x.name === name), p = parts.get(partOf(model, parts, n)), hit = p && castFrom(EYE, sub(p.middle, EYE))
    if (!hit) { line(`${name}: nothing to click`); continue }
    await take(hit, name, 0)
    await sleep(250); await shooter.shot(`${name}-going`)
    await sleep(700); await shooter.shot(`${name}-there`)
    await see(add(hit.point, [hit.point[0] < WHEEL_X - 0.05 ? 0.22 : 0.17, 0.14, -0.3]), hit.point, 50); await shooter.shot(`${name}-close`)
    await see([0.22, 0.9, -0.25], [-0.2, 0.6, 0.25], 75)
    letGo(0); await sleep(350); await shooter.shot(`${name}-leaving`); await sleep(600)
  }
  if (!LOOK) await compare(5)
  await finish("the demo's end")
}

say("Sit in the left seat and look at the right one. Press Page Down to start.")
console.log("\nIn the left seat of the Baron, look at the right seat. Page Down starts.")
while ((await keys.next()).key !== "START") { /* Page Up before the start does nothing */ }
beep(1000, 100)
say(FLY ? "Taxi, take off, and fly as you like. Watch whether they stay in the seat, and click anything. Press Page Up when you've seen enough." : "Click anything in the cockpit, and watch them reach for it. Press Page Up when you've seen enough.")
console.log(FLY ? "Taxi, take off, and fly as you like. Watch whether they stay in the seat, and click anything. Page Up when you've seen enough." : "Click, drag, and turn knobs anywhere, and watch them. Page Up when you've seen enough.")
let size = { width: 16, height: 9 }, dragging = 0
stopMouse = await startMouse((m) => {
  if (m.width && m.height) size = { width: m.width, height: m.height }
  if (m.kind === "size" || !m.foreground || !cam || m.t - cam.t > 500) return
  const ray = () => rayThrough(cam, m, MEASURED)
  if (m.kind === "left" || m.kind === "wheel") {
    if (m.kind === "wheel" && until && press === null && Date.now() < until - tune.linger + 600) return letGo(tune.linger * 2)
    const t0 = performance.now(), hit = castFrom(cam.at, ray()), took = performance.now() - t0
    if (!hit) { stats.missed++; stats.clicks++; return }
    take(hit, m.kind === "wheel" ? "wheel" : "click", took)
    if (m.kind === "wheel") letGo(tune.linger * 2)
    else { press = { hit, want: aim(hit.point, hit.normal, meets(hit).kind), moved: false }; until = 0 }
  } else if (m.kind === "move" && press && Date.now() - dragging > 60) {
    const at = crossPlane(cam.at, ray(), press.hit.point, press.hit.normal)
    if (!at || length(sub(at, press.hit.point)) < 0.01) return
    dragging = Date.now()
    if (!press.moved) stats.drags++
    press.moved = true
    const mine = ++latest
    reach({ ...press.want, at: here(at) }, true, heading).then((got) => { if (got && mine === latest) go(got.pose, 0.15) })
  } else if (m.kind === "leftup" && press) { press = null; letGo(tune.linger) }
})
while ((await keys.next()).key !== "SKIP") { /* Page Down does nothing here */ }
beep(700, 100)
stopMouse(); stopMouse = null
press = null; latest++; go(home, tune.home)
if (FLY) { say("Done. Thank you."); await finish("Page Up") }
say("Now look at them, and leave the mouse alone for 40 seconds. They'll come and go while I measure the frame rate.")
console.log("Look at them and leave the mouse alone for 40 seconds. They'll come and go while it measures the frame rate.")
await sleep(6000)
await compare(5)
say("Done. Thank you.")
await sleep(1500)
await finish("the end")
