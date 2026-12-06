/*
 * p44: whether SimConnect moves and turns the pilot's avatar on foot, on
 * MSFS 2024.
 *
 * Join starts a joiner on foot beside the aircraft at the pilot flying's
 * coordinates, and flight-model sync then turns the aircraft to the pilot
 * flying's heading. On 2026-12-06, in tools/sim/go-to.ts's first case, that
 * turn swung the Baron's wing over the avatar, which then couldn't walk
 * (reported by the user). Carrying the avatar along with the aircraft's turn
 * needs a write to the avatar's place, and we've only read it, through
 * SIMCONNECT_OBJECT_ID_USER_AVATAR (record/areas/avatars/log.md, 2026-10-02).
 *
 * About a minute, on foot, stuck in the aircraft or not:
 *
 *   move    Page Down writes the avatar's latitude and longitude 4m farther
 *           from the aircraft's reference point, and reads where it stands
 *           over the next 3s. If it hasn't moved, it tries again with the
 *           altitude written too.
 *   turn    Page Down writes the avatar's true heading 90° to the right.
 *   walk    Walk: Page Down if you can, Page Up if you're stuck.
 *
 * Page Up skips the move and the turn. Nothing touches the aircraft or the
 * pilot's input.
 *
 *   node experiments/areas/avatars/p44-move-avatar.mjs
 *
 * Output: one line per step on the console, every sample in
 * experiments/areas/avatars/results/p44-move-avatar-<time>.ndjson, and the
 * report in the .txt beside it.
 */

import { startBeeper, startKeys, startSpeaker } from "../../tools/guide.mjs"
import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"
import { offset, toBody, turn, wrap } from "./lib/pose.mjs"

// MSFS 2024 SDK, SimConnect.h: SIMCONNECT_OBJECT_ID_MAX + 1, which p01
// measured following the avatar.
const USER_AVATAR = 0xffffffff - 128 + 1

const PLACE = [["PLANE LATITUDE", "degrees"], ["PLANE LONGITUDE", "degrees"], ["PLANE ALTITUDE", "feet"], ["PLANE HEADING DEGREES TRUE", "degrees"]]
const AWAY_M = 4
const MOVED_M = 1

const rec = new Recorder("p44-move-avatar", { area: "avatars" })
const sim = await Sim.connect(rec, { name: "DUALINPUT_P44 move-avatar" })
rec.open()
const keys = await startKeys()
const beep = startBeeper()
const say = startSpeaker()

const exceptions = []
rec.onRecord((x) => { if (x.kind === "exception") exceptions.push(x.text) })

let avatar = null
sim.watch(PLACE, {
  period: "frame",
  changed: false,
  label: "avatar",
  object: USER_AVATAR,
  onData: (v) => {
    const [lat, lon, alt, hdg] = PLACE.map(([n]) => v.get(n))
    if (Number.isFinite(lat)) avatar = { lat, lon, alt, hdg, t: Date.now() }
  },
})
const fresh = () => avatar && Date.now() - avatar.t < 1000

const metersBetween = (a, b) => {
  const d = toBody({ ...a, hdg: 0 }, b)
  return Math.hypot(d.forward, d.right)
}

async function ask(words) {
  rec.log("ask", words)
  say(words)
  beep(880, 120)
  const k = await keys.next()
  rec.log("key", `${k.key}, with ${k.foreground} in front`, k)
  return k.key === "START"
}

// The avatar's samples for `ms` after a write, each with its time since the write.
async function follow(ms) {
  const out = []
  const start = Date.now()
  while (Date.now() - start < ms) {
    await sleep(50)
    if (avatar && avatar.t >= start && out.at(-1)?.t !== avatar.t) out.push({ ...avatar, dt: avatar.t - start })
  }
  for (const s of out) rec.data("sample", `${s.dt}ms`, s)
  return out
}

// The first sample at or after each time, and the last.
const at = (seen, ms) => seen.find((s) => s.dt >= ms) ?? seen.at(-1)

const lines = []
const line = (text) => { lines.push(text); rec.log("result", text) }

async function plane() {
  const r = await sim.read(PLACE)
  const [lat, lon, alt, hdg] = PLACE.map(([n]) => r.get(n))
  return { lat, lon, alt, hdg }
}

async function move() {
  if (!(await ask(`Page Down moves you ${AWAY_M} meters farther from the aircraft. Page Up skips.`))) return line("move: skipped")
  const before = { ...avatar }
  const a = await plane()
  const body = toBody(a, before)
  const r = Math.hypot(body.forward, body.right)
  const [f, s] = r > 0.1 ? [body.forward / r, body.right / r] : [0, -1]
  const target = offset(a, body.forward + f * AWAY_M, body.right + s * AWAY_M)
  line(`move: the aircraft at heading ${a.hdg.toFixed(1)}°, the avatar ${body.forward.toFixed(2)}m forward and ${body.right.toFixed(2)}m right of its reference point, ${(body.up / 0.3048).toFixed(1)}ft above it, facing ${before.hdg.toFixed(1)}°`)

  for (const [label, vars, values] of [
    ["latitude and longitude", PLACE.slice(0, 2), [target.lat, target.lon]],
    ["latitude, longitude, and altitude", PLACE.slice(0, 3), [target.lat, target.lon, before.alt]],
  ]) {
    const from = { ...avatar }
    const n = exceptions.length
    sim.set(vars, values, { object: USER_AVATAR, label: `avatar ${label}` })
    const seen = await follow(3000)
    if (!seen.length) {
      line(`move with ${label}: no avatar sample in 3s`)
      continue
    }
    const show = (ms) => {
      const p = at(seen, ms)
      return `at ${p.dt}ms moved ${metersBetween(from, p).toFixed(2)}m, ${metersBetween(target, p).toFixed(2)}m from the target, altitude ${(p.alt - from.alt).toFixed(2)}ft`
    }
    const refused = exceptions.slice(n)
    line(`move with ${label}: ${show(200)}; ${show(1000)}; ${show(3000)}${refused.length ? `; refused: ${refused.join("; ")}` : ""}`)
    if (metersBetween(from, seen.at(-1)) >= MOVED_M) return
  }
}

async function rotate() {
  if (!(await ask("Page Down turns you 90 degrees to the right. Page Up skips."))) return line("turn: skipped")
  const before = { ...avatar }
  const n = exceptions.length
  sim.set(PLACE.slice(3), [wrap(before.hdg + 90)], { object: USER_AVATAR, label: "avatar heading" })
  const seen = await follow(2000)
  if (!seen.length) return line("turn: no avatar sample in 2s")
  const show = (ms) => {
    const p = at(seen, ms)
    return `at ${p.dt}ms turned ${turn(before.hdg, p.hdg).toFixed(1)}° and moved ${metersBetween(before, p).toFixed(2)}m`
  }
  const refused = exceptions.slice(n)
  line(`turn: ${show(200)}; ${show(2000)}${refused.length ? `; refused: ${refused.join("; ")}` : ""}`)
}

async function finish() {
  const text = [`p44-move-avatar, ${sim.version}`, ...lines].join("\n")
  rec.writeReport(text)
  console.log(`\n${text}\n\nreport: ${rec.files.txt}`)
  sim.close()
  await rec.close()
  process.exit(0)
}

process.on("SIGINT", () => { line("stopped with Ctrl+C"); finish() })

for (let i = 0; i < 30 && !fresh(); i++) await sleep(100)
while (!fresh()) {
  if (!(await ask("No avatar on foot. Get out of the aircraft, then press Page Down, or Page Up to stop."))) await finish()
}
await move()
await rotate()
line(`walk: ${(await ask("Try walking. Page Down if you can walk, Page Up if you're stuck.")) ? "the pilot walks" : "the pilot is stuck"}`)
await finish()
