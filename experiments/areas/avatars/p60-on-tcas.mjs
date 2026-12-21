/*
 * p60, on TCAS: does a TCAS in the sim show p60's aircraft figure, and does switching its transponder off keep it off?
 *
 *   node experiments/areas/avatars/p60-on-tcas.mjs          with the Baron 58P parked, and its traffic page in view
 *   ... --kind Parachute                                    the figure as another of p58's kinds of object in place of an aircraft
 *   ... --kind Airship                                      or one p58 built as an aircraft from floating.json, created as the
 *                                                           aircraft is
 *   ... --knots 110                                         flown at 110kt, for an aircraft slower than the Baron, such as a 172
 *
 * p58's package has to be in Community with DUALINPUT_P58_KIND_Aircraft, and crosscheck-p12-follow 0.7.1 or later, both since
 * before the sim started. Whoever watches the traffic page says what it showed:
 *
 *   0 to 12s    parked, the figure 1 NM ahead and 1,000 ft above, frozen, with its transponder as it comes
 *   12 to 27s   the same with its transponder off
 *   27 to 47s   3,000 ft up, the figure carried in the right seat (p60's mode 6 with the body velocity), transponder off
 *   47 to 62s   the same with its transponder on
 *
 * Each step prints the figure's transponder as the sim reads it, and whether it's in the sim's own traffic list. Then it takes
 * the figure out and puts the Baron back where it stood.
 *
 * On 2026-12-20 the Baron's Garmin GTN showed the figure parked, and gave a traffic alert with it in the seat, its transponder off
 * from the start.
 */

import { InitPosition } from "node-simconnect"
import fs from "node:fs"
import path from "node:path"

import { communityDir } from "../aircraft/lib/flights.mjs"
import { sleep } from "../aircraft/lib/out.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"
import { Inspector, listPages, runProbe } from "../../tools/inspector.mjs"
import { jump } from "./lib/aloft.mjs"
import { AIRCRAFT, kindTitle, PACKAGE, SKELETON } from "./p58-avatar-in-cockpit/build.mjs"
import { createReacher } from "./p58-avatar-in-cockpit/reacher.mjs"

const KIND = process.argv.includes("--kind") ? process.argv[process.argv.indexOf("--kind") + 1] : "Aircraft"
const PLANE = KIND === "Aircraft" || fs.existsSync(path.join(communityDir(), PACKAGE, "SimObjects", "Airplanes", kindTitle(KIND))), TITLE = KIND === "Aircraft" ? AIRCRAFT : kindTitle(KIND)

const { origin } = createReacher(new Map(JSON.parse(fs.readFileSync(SKELETON, "utf8"))))
const SEAT = { FWD: origin[2], RIGHT: -origin[0], UP: origin[1] }, NM = 1852, FT = 0.3048, RAD = Math.PI / 180, EARTH_M = 6_371_000
const rec = new Proxy({}, { get: () => () => {} }), sim = await Sim.connect(rec, { name: "DUALINPUT_P60 on TCAS" })
const POSE = [["PLANE LATITUDE", "degrees"], ["PLANE LONGITUDE", "degrees"], ["PLANE ALTITUDE", "feet"], ["PLANE HEADING DEGREES TRUE", "degrees"], ["PLANE PITCH DEGREES", "degrees"], ["PLANE BANK DEGREES", "degrees"]]
const r = await sim.read([...POSE, ["SIM ON GROUND", "bool"], ["GROUND VELOCITY", "knots"]]), [lat, lon, alt, hdg, pitch, bank] = POSE.map(([n]) => r.get(n))
if (!r.get("SIM ON GROUND") || r.get("GROUND VELOCITY") > 1) { console.log("not parked, so nothing was done"); process.exit(1) }
const ground = { lat, lon, alt, hdg, pitch, bank, onGround: true, airspeed: 0 }, started = Date.now()
const say = (s) => console.log(`${((Date.now() - started) / 1000).toFixed(0).padStart(3)}s  ${s}`)
const P12 = (n) => [`L:CROSSCHECK_P12_${n}`, "number"], tell = (v) => sim.set(Object.keys(v).map(P12), Object.values(v), { quiet: true, record: false })
const XPDR = [["TRANSPONDER STATE:1", "enum"], ["TRANSPONDER CODE:1", "number"], ["TRANSPONDER AVAILABLE", "bool"]]
const FREEZES = ["FREEZE_LATITUDE_LONGITUDE_SET", "FREEZE_ALTITUDE_SET", "FREEZE_ATTITUDE_SET"]
const at = (meters, feetUp) => [lat + (meters * Math.cos(hdg * RAD)) / EARTH_M / RAD, lon + (meters * Math.sin(hdg * RAD)) / (EARTH_M * Math.cos(lat * RAD)) / RAD, alt + feetUp, hdg, 0, 0]
// --knots sets the speed it's flown at, 165 by default, for an aircraft slower than the Baron.
const KNOTS = process.argv.includes("--knots") ? Number(process.argv[process.argv.indexOf("--knots") + 1]) : 165
const up = async () => { sim.transmit("THROTTLE_SET", [10_500]); jump(sim, { ...ground, alt: alt + 3000, pitch: -3, bank: 0, airspeed: KNOTS, onGround: false }); await sleep(2000) }
const page = (await listPages()).find((p) => /^VCockpit/i.test(p.title ?? "")), insp = page ? await new Inspector(page.id).open() : null
// The sim's own traffic list is bound in a panel once the panel has a map listener.
if (insp) await runProbe(insp, `window.DUALINPUT_P60_MAPS = window.DUALINPUT_P60_MAPS || RegisterViewListener("JS_LISTENER_MAPS", function () {})`, { settle: 1500 })
let figure = null, holdOff = null
const listed = async () => {
  if (!insp) return "no panel to ask the sim's traffic list"
  const out = (await runProbe(insp, `Coherent.call("GET_AIR_TRAFFIC").then(function (l) { console.log(JSON.stringify(l || [])) }, function (e) { console.log("refused " + e) })`, { settle: 800 })).trim()
  const lists = []
  for (const [type, name] of [[2, "aircraft"], [6, "balloons"]]) { const ids = await sim.byType(type, 3000); lists.push(`SimConnect's ${name} ${ids.includes(figure) ? "have" : "don't have"} it`) }
  // Where the list puts the figure, against where the Baron is: meters ahead and to the right, and feet above, as a TCAS would
  // show it, with the list's altitude taken as feet.
  const b = await sim.read(POSE), [blat, blon, balt, bhdg] = POSE.map(([n]) => b.get(n))
  const offset = (t) => { const n = (t.lat - blat) * RAD * EARTH_M, e = (t.lon - blon) * RAD * EARTH_M * Math.cos(blat * RAD), h = bhdg * RAD; return `${(n * Math.cos(h) + e * Math.sin(h)).toFixed(0)}m ahead, ${(-n * Math.sin(h) + e * Math.cos(h)).toFixed(0)}m right, at ${t.alt.toFixed(0)} against the Baron's ${balt.toFixed(0)}ft${t.isOnGround ? ", on the ground" : ""}` }
  try { const l = JSON.parse(out.split("\n").at(-1)), mine = l.find((t) => t.uId === figure); return `${l.length} in the sim's traffic list${mine ? `, the figure among them, ${offset(mine)}` : ""}; ${lists.join(", ")}` } catch { return `${out}; ${lists.join(", ")}` }
}
const state = async () => { try { const v = await sim.read(XPDR, { object: figure }); return `transponder state ${v.get("TRANSPONDER STATE:1")}, code ${v.get("TRANSPONDER CODE:1")}, available ${v.get("TRANSPONDER AVAILABLE")}` } catch (e) { return `no transponder read: ${e.message}` } }
const xpdr = (on) => sim.set([XPDR[0]], [on], { object: figure, quiet: true })
try {
  const first = at(NM, 1000), init = Object.assign(new InitPosition(), { latitude: first[0], longitude: first[1], altitude: first[2], heading: hdg, onGround: false, airspeed: 0 })
  const c = PLANE ? await sim.ask(`create ${TITLE}`, 5000, (req) => sim.handle.aICreateNonATCAircraftEx1(TITLE, "", "DI58", init, req), (a) => ({ id: a.objectID })) : await sim.spawn(kindTitle(KIND), "", init)
  if (c.id === undefined) throw new Error(`the figure wasn't created: ${c.error ?? "no reply"}`)
  figure = c.id
  if (PLANE) sim.release(figure)
  for (const e of FREEZES) sim.transmit(e, [1], { object: figure, quiet: true })
  sim.set(POSE, first, { object: figure, quiet: true })
  await sleep(1500)
  const was = (await sim.read(XPDR, { object: figure })).get("TRANSPONDER STATE:1")
  say(`parked; the figure 1 NM ahead and 1,000 ft above, as it comes: ${await state()}; ${await listed()}`); await sleep(10_000)
  // Off, and kept off in case the sim turns it back on.
  xpdr(0); holdOff = setInterval(() => xpdr(0), 1000); await sleep(1000)
  say(`its transponder off: ${await state()}; ${await listed()}`); await sleep(13_000)
  for (const e of FREEZES) sim.transmit(e, [0], { object: figure, quiet: true })
  tell({ ...SEAT, SIGN_PITCH: -1, SIGN_BANK: -1, LEAD: 0, CARRY_POS: 1, CARRY_BODY: 1, CARRY_TURN: 1, CARRY_SPIN: 0, OBJECT: figure, SEAT: figure }); tell({ MODE: 6 })
  await up()
  say(`flying; the figure in the right seat, transponder off: ${await state()}; ${await listed()}`); await sleep(17_000)
  clearInterval(holdOff); holdOff = null; xpdr(was || 4)
  await up()
  say(`its transponder on: ${await state()}; ${await listed()}`); await sleep(13_000)
} catch (err) { say(`stopped: ${err.message}`) } finally {
  if (holdOff) clearInterval(holdOff)
  tell({ MODE: 0, OBJECT: 0, SEAT: 0 })
  if (figure !== null) sim.remove(figure)
  sim.transmit("THROTTLE_SET", [0]); jump(sim, ground); sim.transmit("PARKING_BRAKE_SET", [1])
  if (insp) { await insp.evaluate(`(function(){ try { window.DUALINPUT_P60_MAPS.unregister() } catch (e) {} window.DUALINPUT_P60_MAPS = null; return 1 })()`).catch(() => {}); insp.close() }
  say("taken out, and back on the ground")
  await sleep(1000)
  sim.close()
}
process.exit(0)
