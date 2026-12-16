// Draws the dev page at a lower frame rate than the browser's, as the sim's EFB does, 15 a second at the world map
// (measured on MSFS 2024, 2026-11-01, record/areas/interface/log.md, "The EFB's document draws 15 frames a second at the
// world map, half the rate of the sim's other documents, so a quick click often lands between two frames"), so how a
// motion reads at that rate can be judged with no sim. What draws by `requestAnimationFrame` gets a frame that often, and
// each CSS transition and animation is paused and stepped on at the same moments. It runs in a browser alone, since
// Coherent GT has no `getAnimations`.

const browserFrame = window.requestAnimationFrame.bind(window)

/** The time between frames, in milliseconds, or 0 at the browser's own rate. */
let every = 0
let nextId = 1
let queue = new Map<number, FrameRequestCallback>()
let last = 0
/** When the next frame is due, kept a whole number of frames on, so a browser frame landing late doesn't slow the rate. */
let due = 0
let running = false
const stepped = new Set<Animation>()

/** Moves each CSS transition and animation on by a frame, ending one that's run its course. */
function stepAnimations(by: number): void {
  for (const animation of document.getAnimations()) {
    if (!stepped.has(animation)) {
      animation.pause()
      stepped.add(animation)
      continue
    }
    const end = Number(animation.effect?.getComputedTiming().endTime ?? 0)
    const at = Number(animation.currentTime ?? 0) + by
    if (at >= end) {
      animation.finish()
      stepped.delete(animation)
    } else animation.currentTime = at
  }
}

function onBrowserFrame(now: number): void {
  browserFrame(onBrowserFrame)
  if (now < due - 1) return
  due = Math.max(due + every, now)
  if (every) stepAnimations(now - last)
  last = now
  const waiting = queue
  queue = new Map()
  waiting.forEach((callback) => callback(now))
}

/** Draws at `fps` frames a second from here on, or at the browser's own rate with none. */
export function setFrameRate(fps: number | null): void {
  every = fps ? 1000 / fps : 0
  due = 0
  if (!every) {
    stepped.forEach((animation) => animation.play())
    stepped.clear()
  }
  if (running) return
  running = true
  window.requestAnimationFrame = (callback) => {
    queue.set(nextId, callback)
    return nextId++
  }
  window.cancelAnimationFrame = (id) => void queue.delete(id)
  browserFrame(onBrowserFrame)
}
