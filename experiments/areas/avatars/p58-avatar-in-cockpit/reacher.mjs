/*
 * Works out whole poses for p59's person, on a thread of its own, since one takes about 90ms and the person would freeze
 * for that long if the thread that moves them did it.
 *
 *   const r = createReacher(bones)                          the same sums, right here
 *   const r = startReacher(skeletonFile, bones)             on a thread: await r.reach(want, quick, heading)
 *
 * Both give { still, list, origin, home, aim, reach }: p58's scene, how a hand should meet a spot, and the pose for it. On the
 * thread, only the newest of the reaches that wait is worked out, and the others give null, so a run of clicks can't pile up.
 */

import fs from "node:fs"
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads"
import { fileURLToPath } from "node:url"

import { placed } from "../p56-real-avatar/skeleton.mjs"
import { dot, length, look, solve, turns, unit } from "./body.mjs"
import { scene } from "./scene.mjs"

const sub = (a, b) => a.map((x, k) => x - b[k]), add = (a, b) => a.map((x, k) => x + b[k]), times = (a, s) => a.map((x) => x * s)
/** Where the right seat's yoke divides what the left hand takes from what the right does. */
export const WHEEL_X = -0.25

export function createReacher(bones) {
  const { still, list, origin } = scene(bones), home = list[0].pose, here = (p) => sub(p, origin)
  const shoulder = { L: add([0.165, 1.37, -0.03], origin), R: add([-0.165, 1.37, -0.03], origin) }
  const wrist = (pose, h) => placed(bones, `${h === "L" ? "Left" : "Right"}Hand`, turns(bones, { ...pose, GRIP_L: "rest", GRIP_R: "rest" }, still)).at
  const rests = { L: wrist(home, "L"), R: wrist(home, "R") }

  /** How a hand should meet a spot on a surface: which hand, the grip, and the ways it points and its palm faces. */
  function aim(point, normal, kind) {
    const hand = point[0] < WHEEL_X - 0.05 ? "R" : "L", into = times(normal, -1), reach = unit(sub(point, shoulder[hand])), down = [0, -1, 0]
    const off = (v, a) => unit(sub(v, times(a, dot(v, a))))
    if (kind === "grab") return { hand, grip: "grab", at: here(point), along: off(add(reach, [0, 0.15, 0.2]), normal), palm: unit(add(into, times(down, 0.4))) }
    const along = unit(add(times(into, 0.8), reach))
    return { hand, grip: kind === "pinch" ? "pinch" : "point", at: here(point), along, palm: off(Math.abs(along[1]) > 0.8 ? [0, 0, -1] : down, along) }
  }

  /** The whole pose for a hand at a spot, the other hand kept where it rests. */
  function reach(want, quick = false, heading = home) {
    const got = solve(bones, want, quick ? heading : home, still, true, quick), other = want.hand === "L" ? "R" : "L"
    // Leaning carries the other hand along. A few centimeters don't show, and more is put back.
    const kept = length(sub(wrist(got.pose, other), rests[other])) < 0.02 ? got.pose : solve(bones, { hand: other, grip: home[`GRIP_${other}`], at: list[0][`held_${other}`] }, got.pose, still, false, true).pose
    return { ...got, pose: look(bones, kept, want.at, still) }
  }
  return { still, list, origin, home, aim, reach, wrist }
}

export function startReacher(skeletonFile, bones) {
  const here = createReacher(bones), worker = new Worker(fileURLToPath(import.meta.url), { workerData: { skeletonFile } })
  let running = null, next = null
  const start = (job) => { running = job; if (job) worker.postMessage(job.ask) }
  worker.on("message", (got) => { const { ok } = running, job = next; next = null; start(job); ok(got) })
  worker.unref()
  return { ...here, reach: (want, quick = false, heading = here.home) => new Promise((ok) => { const job = { ok, ask: { want, quick, heading } }; if (!running) return start(job); next?.ok(null); next = job }) }
}

if (!isMainThread && workerData?.skeletonFile) {
  const { reach } = createReacher(new Map(JSON.parse(fs.readFileSync(workerData.skeletonFile, "utf8"))))
  parentPort.on("message", ({ want, quick, heading }) => parentPort.postMessage(reach(want, quick, heading)))
}
