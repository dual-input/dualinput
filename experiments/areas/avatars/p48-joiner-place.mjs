/*
 * p48: where a joiner on foot stands from the load to the first steps, on
 * MSFS 2024.
 *
 * Since fe2e5bbf, flight-model sync's first place takes the pilot's avatar
 * along as it turns the joiner's aircraft to the pilot flying's heading, so a
 * joiner keeps their spot by the door. On 2026-12-17, in tools/sim/go-to.ts's
 * first case, the joiner still couldn't walk (reported by the user). Either
 * the Vars API's write doesn't move the avatar, or the sim stands it back
 * where it had, or it stands clear of the wing and something else holds it.
 *
 * It only reads. Start it before the join, at the world map, and stop it with
 * Ctrl+C, or it ends after 15 minutes:
 *
 *   node experiments/areas/avatars/p48-joiner-place.mjs
 *
 * Output: a line each time the avatar or the aircraft moves or turns, on the
 * console, every sample in
 * experiments/areas/avatars/results/p48-joiner-place-<time>.ndjson, and the
 * lines in the .txt beside it. Times are the core's log's, microseconds on the
 * same clock, so a line goes beside the core's stage changes.
 */

import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"
import { toBody, turn } from "./lib/pose.mjs"

// MSFS 2024 SDK, SimConnect.h: SIMCONNECT_OBJECT_ID_MAX + 1, which p01
// measured following the avatar.
const USER_AVATAR = 0xffffffff - 128 + 1

const PLACE = [["PLANE LATITUDE", "degrees"], ["PLANE LONGITUDE", "degrees"], ["PLANE ALTITUDE", "feet"], ["PLANE HEADING DEGREES TRUE", "degrees"]]
const MOVED_M = 0.15
const TURNED_DEG = 1
const END_MS = 15 * 60_000

const rec = new Recorder("p48-joiner-place", { area: "avatars" })
const sim = await Sim.connect(rec, { name: "DUALINPUT_P48 joiner-place" })
rec.open()

const now = () => Number(process.hrtime.bigint() / 1000n)
const place = (v) => {
  const [lat, lon, alt, hdg] = PLACE.map(([n]) => v.get(n))
  return Number.isFinite(lat) ? { lat, lon, alt, hdg } : null
}
const apart = (a, b) => {
  const d = toBody({ ...a, hdg: 0 }, b)
  return Math.hypot(d.forward, d.right)
}

const lines = []
let aircraft = null
let avatar = null
let camera = null
let said = { aircraft: null, avatar: null, camera: null }

function tell(who) {
  const t = now()
  rec.data("sample", who, { t, aircraft, avatar, camera })
  const was = said[who]
  const is = { aircraft, avatar, camera }[who]
  if (!is) return
  if (who !== "camera" && was && apart(was, is) < MOVED_M && Math.abs(turn(was.hdg, is.hdg)) < TURNED_DEG) return
  if (who === "camera" && was === is) return
  said = { ...said, [who]: is }
  const stands = aircraft && avatar ? toBody(aircraft, avatar) : null
  const text =
    `${t}µs ${who}` +
    (who === "camera" ? ` state ${is}` : ` ${is.lat.toFixed(7)} ${is.lon.toFixed(7)} ${is.alt.toFixed(1)}ft hdg ${is.hdg.toFixed(1)}${was ? `, moved ${apart(was, is).toFixed(2)}m` : ""}`) +
    (stands ? `; the avatar is ${stands.forward.toFixed(2)}m forward and ${stands.right.toFixed(2)}m right of the aircraft` : "")
  lines.push(text)
  console.log(text)
}

sim.watch(PLACE, { period: "frame", changed: false, label: "aircraft", onData: (v) => { aircraft = place(v) ?? aircraft; tell("aircraft") } })
sim.watch(PLACE, { period: "frame", changed: false, label: "avatar", object: USER_AVATAR, onData: (v) => { avatar = place(v) ?? avatar; tell("avatar") } })
sim.watch([["CAMERA STATE", "number"]], { period: "frame", changed: false, label: "camera", onData: (v) => { camera = v.get("CAMERA STATE") ?? camera; tell("camera") } })

async function finish() {
  rec.writeReport([`p48-joiner-place, ${sim.version}`, ...lines].join("\n"))
  console.log(`report: ${rec.files.txt}`)
  sim.close()
  await rec.close()
  process.exit(0)
}
process.on("SIGINT", finish)
await sleep(END_MS)
await finish()
