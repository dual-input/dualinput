/*
 * p21: what does a spring-loaded switch's input event read while it's held,
 * by a pilot's mouse or by writes repeated from outside?
 *
 * It reads one input event about every 30ms for a number of seconds and prints
 * each change with its time, changing nothing in the sim.
 *
 *   node experiments/areas/profiles/p21-held-switch.mjs [input event] [seconds]
 *
 * The defaults are the Cessna 172's annunciator switch, SAFETY_Light, whose
 * 0 is test, 1 bright, and 2 dim, and 20s.
 */

import { Recorder, sleep } from "../aircraft/lib/out.mjs"
import { Sim } from "../aircraft/lib/sim.mjs"

const name = process.argv[2] ?? "SAFETY_Light"
const seconds = Number(process.argv[3] ?? 20)
const rec = new Recorder("p21-held-switch", { area: "profiles" })
const sim = await Sim.connect(rec, { name: "DUALINPUT P21 held-switch" })
const event = (await sim.inputEvents()).find((e) => e.name.toLowerCase() === name.toLowerCase())
if (!event) {
  console.error(`the loaded aircraft has no input event ${name}`)
  process.exit(1)
}

// The light dimmers, since a press that dims a panel may move one of them and keep it there.
const DIMMERS = Array.from({ length: 30 }, (_, i) => [`LIGHT POTENTIOMETER:${i + 1}`, "percent"])

const t0 = Date.now()
const lines = []
const say = (text) => {
  const line = `${String(Date.now() - t0).padStart(6)}ms  ${text}`
  console.log(line)
  lines.push(line)
}
let last = null
const lastDimmer = new Map()
let reads = 0
console.log(`reading ${event.name} and the light dimmers for ${seconds}s; use the switch now`)
while (Date.now() - t0 < seconds * 1000) {
  const value = await sim.getInputEvent(event.hash)
  reads++
  if (value !== last) {
    say(`${event.name} = ${value}`)
    last = value
  }
  if (reads % 5 === 1) {
    const dimmers = await sim.read(DIMMERS)
    for (const [n] of DIMMERS) {
      if (!dimmers.has(n)) continue
      const v = Math.round(Number(dimmers.get(n)) * 10) / 10
      if (lastDimmer.get(n) !== v) {
        say(`${n} = ${v}`)
        lastDimmer.set(n, v)
      }
    }
  }
  await sleep(30)
}

const report = [
  `p21 · ${event.name} read about every 30ms for ${seconds}s, MSFS 2024`,
  `${new Date(rec.started).toISOString()}, ${sim.version}, ${reads} reads`,
  ...lines,
].join("\n")
rec.writeReport(report)
sim.close()
await rec.close()
process.exit(0)
