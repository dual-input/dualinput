// A line drawn across the authors' slip in one quick stroke, a little uneven, as a hand draws one. The strokes differ, and
// lines that follow each other take them in turn, so a column of them doesn't look copied.

import { cx } from "@dualinput/ui"

/** Each stroke, 100 units wide and 6 tall, which is stretched to what holds it and drawn 6px tall, so a stroke, close to level, keeps its thickness at any width. */
const STROKES = [
  "M1 4C22 2.2 46 4.6 70 3C82 2.3 92 2.8 99 3.6",
  "M0.6 2.8C18 3.9 35 2.3 54 3.4C72 4.4 88 3.1 99.4 2.6",
  "M1.2 3.3C14 2.4 33 4.1 50 3.7C68 3.2 84 2.2 98.6 3.9",
  "M0.8 3.8C26 4.3 41 2.5 62 2.7C78 2.9 90 4 99.2 3.2",
  "M1 2.6C20 2.2 38 3.8 57 4.1C75 4.3 87 2.9 98.8 3",
]

export function HandLine({ at, color, weight, className }: { at: number; color: string; weight: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 6" preserveAspectRatio="none" fill="none" aria-hidden className={cx("pointer-events-none absolute left-0 h-1.5 w-full", className)}>
      <path d={STROKES[at % STROKES.length]} stroke={color} strokeWidth={weight} strokeLinecap="round" />
    </svg>
  )
}

/** Numbers from 0 to 1 that the same text always gives. */
function random(text: string): () => number {
  let state = 2166136261
  for (let i = 0; i < text.length; i++) state = Math.imul(state ^ text.charCodeAt(i), 16777619)
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822519) + 1013904223
    return ((state >>> 8) & 0xffff) / 0xffff
  }
}

/** A stroke up to `quick` pixels long is one flick of the pen, and one from `careful` pixels on is drawn slowly, with those between a mix of the two. */
const PACE = { quick: 45, careful: 110 }
/** How far down its box an underline's highest point sits, in pixels, which is 2 under the letters' feet. */
const PEAK = 4.2

/**
 * A pen's underline, `width` pixels long, from the left edge of what holds it. Under a word it's a quick flick, which bows up
 * a little, since the hand swings from a pivot below the line, and tilts. Under several it's drawn with more care, so it
 * runs nearly straight and only wavers. Either way it's close under the letters, through the tail of a y or a g rather than
 * below it, and misses the words' edges by a little. Its `place` in the notes decides the rest, so a word underlined twice
 * gets two different strokes, and each looks the same every time the notes show.
 */
export function Underline({ place, width, color, weight }: { place: string; width: number; color: string; weight: number }) {
  const next = random(place)
  const between = (low: number, high: number) => low + next() * (high - low)
  const care = Math.min(1, Math.max(0, (width - PACE.quick) / (PACE.careful - PACE.quick)))
  const mix = (quick: number, careful: number) => quick + (careful - quick) * care
  const from = between(-1.5, 3)
  const to = width + between(mix(-2, -1), mix(4, 2))
  const climb = mix(between(0, 1.3), between(-0.4, 0.5))
  const bow = mix(between(0.35, 0.7), between(0, 0.25))
  // Where the bow leans, early or late in the stroke, and how far a slow hand wavers on its way.
  const lean = between(0.6, 1.4)
  const waver = mix(0.1, 0.5)
  const start = PEAK + bow + climb / 2
  const early = start - climb / 3 - (4 / 3) * bow * lean + between(-waver, waver)
  const late = start - (climb * 2) / 3 - (4 / 3) * bow * (2 - lean) + between(-waver, waver)
  const run = to - from
  return (
    <svg viewBox={`0 0 ${width + 6} 10`} fill="none" aria-hidden className="pointer-events-none absolute left-0" style={{ width: width + 6, height: 10, bottom: -1, overflow: "visible" }}>
      <path d={`M${from} ${start}C${from + run / 3} ${early} ${from + (run * 2) / 3} ${late} ${to} ${start - climb}`} stroke={color} strokeWidth={weight * between(0.9, 1.12)} strokeLinecap="round" />
    </svg>
  )
}