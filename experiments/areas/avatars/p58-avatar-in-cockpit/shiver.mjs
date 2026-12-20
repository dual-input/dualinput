/*
 * How much a figure moves against the cockpit from one frame to the next, as the screen showed it, in a video from
 * experiments/tools/capture.mjs:
 *
 *   node shiver.mjs <video.mkv> [<more.mkv> ...]
 *
 * Each video needs a <video>.json beside it giving two patches in the video's own pixels, person and cockpit, each [x, y, width,
 * height], as p60's --capture writes. It follows both patches from the first frame through every frame, to a fraction of a pixel,
 * and takes the cockpit's movement away from the person's, which leaves what the figure did against the cockpit. Then it says how
 * far the figure moved from one frame to the next, which is the shiver the eye sees, and how far it wandered about its average,
 * in screen pixels. A frame where either patch matched poorly is left out and counted.
 */

import { spawn } from "node:child_process"
import fs from "node:fs"

const HALF = 2 // frames are read at half size, which keeps it quick and still finds a patch to a tenth of a pixel

/** Where the patch [x, y, w, h] of frame a fits best in frame b, within reach pixels of [gx, gy]: normalized correlation over
 * every second pixel, refined to a fraction of a pixel by a parabola through the best and its neighbors. */
function find(a, b, width, height, [x0, y0, pw, ph], [gx, gy], reach) {
  let sa = 0, saa = 0, n = 0
  for (let y = 0; y < ph; y += 2) for (let x = 0; x < pw; x += 2) { const v = a[(y0 + y) * width + x0 + x]; sa += v; saa += v * v; n++ }
  const size = 2 * reach + 1, score = new Float64Array(size * size).fill(-2)
  let best = -2, bx = 0, by = 0
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    const ox = x0 + gx + dx, oy = y0 + gy + dy
    if (ox < 0 || oy < 0 || ox + pw > width || oy + ph > height) continue
    let sb = 0, sbb = 0, sab = 0
    for (let y = 0; y < ph; y += 2) {
      const ra = (y0 + y) * width + x0, rb = (oy + y) * width + ox
      for (let x = 0; x < pw; x += 2) { const v = a[ra + x], u = b[rb + x]; sb += u; sbb += u * u; sab += u * v }
    }
    const c = (sab - (sa * sb) / n) / Math.sqrt((saa - (sa * sa) / n) * (sbb - (sb * sb) / n) + 1e-9)
    score[(dy + reach) * size + dx + reach] = c
    if (c > best) { best = c; bx = dx; by = dy }
  }
  const at = (dx, dy) => score[(dy + reach) * size + dx + reach], peak = (l, m, r) => { const q = l - 2 * m + r; return Math.abs(q) > 1e-9 && l > -2 && r > -2 ? (0.5 * (l - r)) / q : 0 }
  const fx = Math.abs(bx) < reach ? peak(at(bx - 1, by), best, at(bx + 1, by)) : 0, fy = Math.abs(by) < reach ? peak(at(bx, by - 1), best, at(bx, by + 1)) : 0
  return { x: gx + bx + fx, y: gy + by + fy, score: best, edge: Math.abs(bx) === reach || Math.abs(by) === reach }
}

async function measure(video) {
  const side = JSON.parse(fs.readFileSync(video.replace(/\.mkv$/, ".json"), "utf8").replace(/^\uFEFF/, ""))
  const width = Math.floor(side.width / HALF), height = Math.floor(side.height / HALF), frame = width * height
  const scale = (p) => p.map((v) => Math.floor(v / HALF)), person = scale(side.person), cockpit = scale(side.cockpit)
  // Passthrough keeps ffmpeg from repeating frames to fill a steady rate.
  const ff = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", video, "-vf", `scale=${width}:${height}`, "-fps_mode", "passthrough", "-pix_fmt", "gray", "-f", "rawvideo", "-"], { stdio: ["ignore", "pipe", "inherit"] })
  // The recording holds only frames where the screen changed (capture.mjs), and passthrough keeps ffmpeg from adding repeats, so
  // every frame counts. The first ten are left out, while the view settles.
  let first = null, pending = Buffer.alloc(0), was = { p: [0, 0], c: [0, 0] }, poor = 0, seen = 0
  const moves = [], skip = 10
  const take = (f) => {
    if (seen++ < skip) return
    if (!first) { first = Buffer.from(f); moves.push([0, 0]); return }
    const follow = (patch, guess) => { let r = find(first, f, width, height, patch, guess, 6); if (r.edge || r.score < 0.6) r = find(first, f, width, height, patch, guess, 40); return r }
    const p = follow(person, [Math.round(was.p[0]), Math.round(was.p[1])]), c = follow(cockpit, [Math.round(was.c[0]), Math.round(was.c[1])])
    if (p.score < 0.5 || c.score < 0.5) { poor++; moves.push(null); return }
    was = { p: [p.x, p.y], c: [c.x, c.y] }
    moves.push([(p.x - c.x) * HALF, (p.y - c.y) * HALF])
  }
  for await (const chunk of ff.stdout) {
    pending = Buffer.concat([pending, chunk])
    while (pending.length >= frame) { take(pending.subarray(0, frame)); pending = pending.subarray(frame) }
  }
  const good = moves.filter(Boolean), mean = [0, 1].map((i) => good.reduce((a, m) => a + m[i], 0) / good.length)
  const steps = moves.slice(1).flatMap((m, k) => (m && moves[k] ? [Math.hypot(m[0] - moves[k][0], m[1] - moves[k][1])] : []))
  if (steps.length < 10) return `${side.label ?? video}: too little to measure, with ${moves.length} frames and ${poor} matched poorly`
  const q = (l, f) => l[Math.min(l.length - 1, Math.floor(l.length * f))], moved = steps.filter((s) => s > 0.05).sort((a, b) => a - b)
  const wander = good.map((m) => Math.hypot(m[0] - mean[0], m[1] - mean[1])).sort((a, b) => a - b), big = steps.filter((s) => s > 10).length
  // Sideways and up-and-down apart, since a sway shows in one and not the other.
  const side2 = (i) => Math.sqrt(good.reduce((a, m) => a + (m[i] - mean[i]) ** 2, 0) / good.length)
  return `${side.label ?? video}: ${moves.length} frames, ${moved.length} of which moved; when it moved, by ${moved.length ? q(moved, 0.5).toFixed(2) : "-"} pixels in the middle, ${moved.length ? q(moved, 0.95).toFixed(2) : "-"} for 19 in 20, ${moved.length ? moved.at(-1).toFixed(1) : "-"} at most, and over 10 pixels ${big} times; it wandered ${q(wander, 0.5).toFixed(2)} pixels from its average in the middle, ${side2(0).toFixed(2)} across and ${side2(1).toFixed(2)} up and down${poor ? `; ${poor} frames matched poorly` : ""}`
}

for (const video of process.argv.slice(2)) console.log(await measure(video))
