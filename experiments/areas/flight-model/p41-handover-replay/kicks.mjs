// For each handover to this machine, from a replay's log (see around.mjs for how to get one):
// how long it followed before, the old pilot flying's last aileron against this machine's
// first own readings, the trim as control passed and after, and how far the bank moved in
// the 3s after.
//
//   node kicks.mjs <replay log> <from-s> <to-s>
import fs from "node:fs"
import readline from "node:readline"

import { fields, numberIn } from "./log.mjs"

const [file, fromS, toS] = process.argv.slice(2)
if (!file || !fromS || !toS) {
  console.error("usage: node kicks.mjs <replay log> <from-s> <to-s>")
  process.exit(1)
}
const from = Number(fromS)
const to = Number(toS)
const samples = []
const trims = []
const passes = []
const rl = readline.createInterface({ input: fs.createReadStream(file) })
for await (const line of rl) {
  const stamp = /^(\d+)/.exec(line)
  if (!stamp) continue
  const t = Number(stamp[1]) / 1e6
  if (t < from - 60) continue
  if (t > to) break
  if (line.includes("probe sample")) {
    const f = fields(line)
    samples.push({ t, kind: f.kind, bank: Number(f.bank), aileron: Number(f.aileron) })
  } else if (line.includes('probe reading entry="trim"')) {
    trims.push({ t, value: numberIn(fields(line).value) })
  } else if (t >= from && /session::control: (this core passed|control passed)/.test(line)) {
    passes.push({ t, mine: line.includes("this core passed"), generation: fields(line).generation })
  }
}
const trimAt = (t) => trims.filter((x) => x.t <= t).at(-1)?.value
console.log("generation, followed for, old PF's last aileron -> own aileron at its first report (+0.1s, +0.5s), trim at the pass -> +0.2s -> +1s, bank at the pass, largest bank change in 3s")
for (const [i, pass] of passes.entries()) {
  if (!pass.mine) continue
  const before = passes[i - 1]
  const followed = before ? `${(pass.t - before.t).toFixed(1)}s` : "since the flight began"
  const last = samples.filter((s) => s.kind === "sample" && s.t < pass.t).at(-1)
  const own = samples.filter((s) => s.kind === "lead" && s.t > pass.t && s.t < pass.t + 3)
  const at = (dt) => own.filter((s) => s.t <= pass.t + dt).at(-1)?.aileron
  const moved = Math.max(...own.map((s) => Math.abs(s.bank - (last?.bank ?? 0))))
  console.log(
    `${pass.generation}, ${followed}, ${last?.aileron} -> ${own[0]?.aileron} (${at(0.1)}, ${at(0.5)}), ${trimAt(pass.t)?.toFixed(0)} -> ${trimAt(pass.t + 0.2)?.toFixed(0)} -> ${trimAt(pass.t + 1)?.toFixed(0)}, ${last?.bank.toFixed(1)}°, ${moved.toFixed(1)}°`,
  )
}
