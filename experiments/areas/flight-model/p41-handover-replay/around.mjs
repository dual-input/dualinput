// Prints the flight from a replay's log, one row per step: the aircraft as the newest sample
// placed it, from Lead on this machine or from the pilot flying's samples, and the newest
// reading of each state entry named.
//
// The log comes from a replay on a build with probe.patch applied, beside this file:
//   git apply experiments/areas/flight-model/p41-handover-replay/probe.patch
//   cargo build --release -p dualinput-core
//   $env:PROBE_GO_ON = '1'; target/release/dualinput-core.exe replay <a copy of inputs.zst>
// The replay writes replay/log.txt beside the recording, so copy the recording first.
// PROBE_GO_ON lets the replay run on past a checkpoint that differs.
//
//   node around.mjs <replay log> <from-s> <to-s> [step-ms] [entries, comma-separated]
//
// Times are seconds on the core's counter. In the rows, `pitch` is A:PLANE PITCH DEGREES,
// negative nose up, and `bank` is A:PLANE BANK DEGREES, negative to the right.
import fs from "node:fs"
import readline from "node:readline"

import { fields, numberIn } from "./log.mjs"

const DEFAULT_ENTRIES = "trim,g1000_ap,g1000_fd,g1000_ap_hdg,g1000_ap_alt,g1000_ap_vs,g1000_ap_nav,g1000_vs_target,throttle"
const [file, fromS, toS, stepMs = "500", entryList = DEFAULT_ENTRIES] = process.argv.slice(2)
if (!file || !fromS || !toS) {
  console.error("usage: node around.mjs <replay log> <from-s> <to-s> [step-ms] [entries]")
  process.exit(1)
}
const from = Number(fromS)
const to = Number(toS)
const step = Number(stepMs) / 1000
const entries = entryList.split(",")

const state = {}
let sample = null
let nextRow = from
const rl = readline.createInterface({ input: fs.createReadStream(file) })
for await (const line of rl) {
  const stamp = /^(\d+)/.exec(line)
  if (!stamp) continue
  const t = Number(stamp[1]) / 1e6
  if (t > to) break
  if (line.includes("probe reading")) {
    const f = fields(line)
    if (entries.includes(f.entry)) state[f.entry] = numberIn(f.value) ?? f.value
  } else if (line.includes("probe sample")) {
    sample = fields(line)
  } else if (t >= from && /session::control: (this core passed|control passed)/.test(line)) {
    console.log(`---- ${t.toFixed(2)} ${line.includes("this core passed") ? "this machine takes control" : "the other machine takes control"}, generation ${fields(line).generation}`)
  }
  if (t >= nextRow && t >= from && sample) {
    nextRow = t + step
    const s = sample
    const n = (key, digits = 1, width = 6) => Number(s[key]).toFixed(digits).padStart(width)
    const readings = entries.map((e) => `${e.replace("g1000_", "")}=${typeof state[e] === "number" ? Math.round(state[e] * 10) / 10 : state[e]}`).join(" ")
    console.log(`${t.toFixed(2)} ${s.kind.padEnd(6)} alt ${n("alt", 0, 5)} pitch ${n("pitch")} bank ${n("bank")} hdg ${n("heading")} ail ${s.aileron.padStart(6)} elev ${s.elevator.padStart(6)} rud ${s.rudder.padStart(6)} | ${readings}`)
  }
}
