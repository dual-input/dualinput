/*
 * How much of the parachute figure's shortfall follows each frame's length, from the per-frame
 * records p60-carried-by-speed.mjs keeps beside its runs (results/*.full.json, kept on the PC
 * that ran them), and what two corrections would have left, worked out from the frames given no
 * correction:
 *
 *   velocity only           today's CARRY_TRIM once settled: add -a*dt0 to the velocity, where
 *                           a*dt^2 is the fitted shortfall and dt0 the middle of the last 8 frames
 *   with the frame's length place the figure a*dt0^2 off the seat and add -2*a*dt0 to the velocity,
 *                           which leaves about a*(dt - dt0)^2 if the shortfall were a*dt^2 alone
 *
 * The runs with today's correction show how well the first matches what the sim did.
 *
 *   node p60-drag-vs-frame-length.mjs [run times, such as 22-26-23 ...]
 */
import fs from "node:fs"

const DIR = new URL("results/", import.meta.url)
const RUNS = process.argv.slice(2).length ? process.argv.slice(2) : ["21-52-48", "22-03-16", "22-26-23", "22-35-38"]
const L = (n) => `L:CROSSCHECK_P12_${n}`
const pct = (xs, p) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
const mm = (x) => (x * 1000).toFixed(2)
const steps = (xs) => xs.slice(1).map((x, i) => Math.abs(x - xs[i]))
const spread = (xs) => { const s = steps(xs); return `${mm(pct(s, 0.5))} / ${mm(pct(s, 0.95))} / ${mm(Math.max(...s))}` }

function fit(xs, ys) { // least squares y = k x, through the origin
  let sxy = 0, sxx = 0
  for (let i = 0; i < xs.length; i++) { sxy += xs[i] * ys[i]; sxx += xs[i] * xs[i] }
  const k = sxy / sxx, res = ys.map((y, i) => y - k * xs[i])
  return { k, rms: Math.sqrt(res.reduce((a, r) => a + r * r, 0) / res.length) }
}
function corr(a, b) {
  const n = a.length, ma = a.reduce((x, y) => x + y) / n, mb = b.reduce((x, y) => x + y) / n
  let s = 0, sa = 0, sb = 0
  for (let i = 0; i < n; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2 }
  return s / Math.sqrt(sa * sb)
}

console.log("Frame-to-frame moves are given as the middle / 19 frames in 20 / the most, in mm.")
for (const run of RUNS) {
  const legs = JSON.parse(fs.readFileSync(new URL(`p60-carried-by-speed-2026-12-20-${run}.full.json`, DIR), "utf8"))
  for (const { kind, leg, rows } of legs) {
    if (!/^(Parachute|Aircraft)$/.test(kind) || !/^(carried|banked)_body/.test(leg)) continue
    // one row per frame of the module, from its second second on
    const f = rows.filter((r, i) => i && r[L("ALIVE")] !== rows[i - 1][L("ALIVE")]).slice(60)
    const dt = f.map((r) => r[L("DT")]), axes = { forward: f.map((r) => r[L("ERR_FWD")]), up: f.map((r) => r[L("ERR_UP")]) }
    console.log(`\n${run}, ${kind}, ${leg}: ${f.length} frames of ${(pct(dt, 0.05) * 1000).toFixed(1)}ms to ${(pct(dt, 0.95) * 1000).toFixed(1)}ms, ${(pct(dt, 0.5) * 1000).toFixed(1)}ms in the middle`)
    for (const [axis, e] of Object.entries(axes)) {
      const sq = fit(dt.map((d) => d * d), e), r = corr(dt, e)
      let line = `  ${axis}: ${mm(pct(e, 0.5))}mm in the middle; fitted as a*dt^2, a ${sq.k.toFixed(1)} m/s^2, ${mm(sq.rms)}mm left unexplained; this frame's length explains ${Math.round(r * r * 100)}% of the variation`
      if (/trim/.test(leg)) { console.log(`${line}\n    measured with today's correction: ${spread(e)}`); continue }
      const velocityOnly = [], withLength = []
      for (let i = 8; i < f.length; i++) {
        const dt0 = pct(dt.slice(i - 8, i), 0.5)
        velocityOnly.push(e[i] - sq.k * dt0 * dt[i])
        withLength.push(e[i] + sq.k * dt0 * dt0 - 2 * sq.k * dt0 * dt[i])
      }
      console.log(`${line}\n    no correction ${spread(e)}; velocity only ${spread(velocityOnly)}; with the frame's length ${spread(withLength)}`)
    }
  }
}
