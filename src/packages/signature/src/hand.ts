// A person's hand, how they sign the profiles they worked on: a handwriting, a color, a stroke under the name, and how they
// bend the letters. Their account's ID rolls all of it until they make their own, so they sign the same way on every profile.
import { random } from "./random.ts"
import { UNDERLINES } from "./stroke.ts"
import type { Underline } from "./stroke.ts"

/**
 * Each handwriting, by the name a choice of it is kept under: its font, how far its line reaches above and below its
 * baseline, how far a capital and a tail do, and how far `past` its own length a last letter runs, as a t's bar does, all
 * in ems; `scale`, which evens out how large each draws its small letters; and `tight`, the closest its letters come, in
 * hundredths of an em, before they run into each other.
 */
export const HANDWRITINGS = {
  "homemade-apple": { family: "Homemade Apple", scale: 0.7, above: 1.3, below: 0.85, cap: 0.97, tail: 0.6, past: 0.14, tight: -5 },
  "mrs-saint-delafield": { family: "Mrs Saint Delafield", scale: 1.4, above: 0.91, below: 0.62, cap: 0.77, tail: 0.4, past: 0.45, tight: -2 },
  "reenie-beanie": { family: "Reenie Beanie", scale: 1.15, above: 0.84, below: 0.3, cap: 0.68, tail: 0.25, past: 0.05, tight: -6 },
  "la-belle-aurore": { family: "La Belle Aurore", scale: 1, above: 1.08, below: 0.78, cap: 0.76, tail: 0.5, past: 0.14, tight: -2 },
  "nothing-you-could-do": { family: "Nothing You Could Do", scale: 0.8, above: 0.94, below: 0.4, cap: 0.78, tail: 0.4, past: 0.12, tight: -6 },
  "herr-von-muellerhoff": { family: "Herr Von Muellerhoff", scale: 1.4, above: 0.93, below: 0.5, cap: 0.83, tail: 0.4, past: 0.4, tight: -1 },
  "cedarville-cursive": { family: "Cedarville Cursive", scale: 0.9, above: 1.25, below: 0.65, cap: 0.94, tail: 0.45, past: 0.08, tight: -5 },
  zeyada: { family: "Zeyada", scale: 1.1, above: 0.91, below: 0.66, cap: 0.65, tail: 0.45, past: 0.1, tight: -5 },
}
export type Handwriting = keyof typeof HANDWRITINGS

/** Each color of pen, as it is on the notes' paper and on white, and on a dark page, where the same pen would vanish. */
export const COLORS = {
  black: { onLight: "#1c1b1a", onDark: "#ece9e2" },
  blue: { onLight: "#23325f", onDark: "#9db4f2" },
}
export type Color = keyof typeof COLORS

/** How far each of these bends a handwriting, kept to what still looks written by hand, and the step its slider takes. */
export const BENDS = {
  /** How far the letters lean from the handwriting's own lean, in degrees, to the right above 0. */
  slant: { min: -32, max: 32, step: 1 },
  /** How far the whole name turns, in degrees, climbing above 0. */
  tilt: { min: -4, max: 11, step: 1 },
  /** The room between two letters, in hundredths of an em, down to the handwriting's own `tight`. */
  spacing: { min: -6, max: 8, step: 1 },
  /** How wide the letters are, as a percentage of the handwriting's own. */
  width: { min: 70, max: 130, step: 1 },
}
export type Bend = keyof typeof BENDS
/** Each bend where the handwriting is as its font draws it. */
export const UNBENT: Record<Bend, number> = { slant: 0, tilt: 0, spacing: 0, width: 100 }

/** All a person can pick of their signature. */
export type Hand = { handwriting: Handwriting; color: Color; underline: Underline } & Record<Bend, number>

const among = <T>(next: () => number, from: readonly T[]): T => from[Math.floor(next() * from.length) % from.length]!

/**
 * How a roll uses each handwriting, judged by eye on 180 rolls and on a sheet of every capital (2026-12-16): whether it's a
 * `joined` hand, how far it leans left and right, and the names it `misreads`, which it's never rolled for. One that's
 * nearly upright looks like a font, so a roll leans one way or the other, but the two that are drawn upright only look
 * crooked leaning left. A joined hand was never drawn for capitals side by side or most digits: TOGA's letters run
 * together, and a 1 reads as a T. Two handwritings misread no name, so every name has some to roll.
 */
const ROLLS: Record<Handwriting, { joined: boolean; left?: [far: number, near: number]; right: [near: number, far: number]; misreads?: RegExp }> = {
  // Its T and I read as a J, its R as a C, its D as a B, its Q as a 2, and its V as an N.
  "homemade-apple": { joined: true, left: [-30, -16], right: [10, 28], misreads: /[A-Z][A-Z]|[0-9DIQRTV]/ },
  // Its I reads as an F, and its Q as a 2.
  "mrs-saint-delafield": { joined: true, left: [-30, -12], right: [0, 30], misreads: /[A-Z][A-Z]|[0-9IQ]/ },
  "reenie-beanie": { joined: false, right: [14, 32] },
  // Its I reads as a D.
  "la-belle-aurore": { joined: true, left: [-28, -16], right: [8, 28], misreads: /I/ },
  "nothing-you-could-do": { joined: false, left: [-26, -18], right: [12, 28] },
  "herr-von-muellerhoff": { joined: true, left: [-32, -14], right: [-6, 12], misreads: /[A-Z][A-Z]|[0-9Q]/ },
  // Its D and I read as other letters, its U as two, and its underscore runs as long as a word.
  "cedarville-cursive": { joined: true, left: [-26, -16], right: [10, 28], misreads: /[A-Z][A-Z]|[DIU_]/ },
  // Its J reads as an f, its t as a z, its K as a u, and its x as an n.
  zeyada: { joined: false, right: [12, 30], misreads: /[A-Z][A-Z]|[JKXtx_]/ },
}

/** How often a joined hand comes up beside a printed one, since it looks most like a signature. */
const OFTEN = { joined: 2, printed: 1 }
/**
 * How many of all rolls have a stroke under them. A joined hand is better without one more often than not, and a printed one
 * looks like plain writing until it has one.
 */
const STROKES = { joined: 0.35, printed: 0.75 }
/** How many of all rolls lean left, of the handwritings that can. */
const LEFT = 0.25

/** A roll of the dice for `name`: a signature from anywhere its handwriting looks good. The same `next` always gives the same roll. */
export function roll(name: string, next: () => number = Math.random): Hand {
  // Every number comes first and in one order, so a new name changes only what it has to: the handwriting, when it misreads the new one.
  const [lean, side, tilt, width, spacing, stroke, underline, pen] = [next(), next(), next(), next(), next(), next(), next(), next()] as [number, number, number, number, number, number, number, number]
  const all = ([] as Handwriting[]).concat(...(Object.keys(HANDWRITINGS) as Handwriting[]).map((one) => Array.from({ length: OFTEN[ROLLS[one].joined ? "joined" : "printed"] }, () => one)))
  let handwriting = among(next, all)
  while (ROLLS[handwriting].misreads?.test(name)) handwriting = among(next, all)
  // Adding 0 makes a rounded -0.3 a 0, where Math.round gives -0, which JSON saves as 0.
  const at = (share: number, [low, high]: [number, number]) => Math.round(low + share * (high - low)) + 0
  const { joined, left: back, right } = ROLLS[handwriting]
  const left = side < LEFT ? back : undefined
  const wide = at(width, [88, 130])
  const strokes = (Object.keys(UNDERLINES) as Underline[]).filter((one) => one !== "none")
  return {
    handwriting,
    slant: at(lean, left ?? right),
    // A name that leans back and climbs looks about to fall over, and one that runs downhill looks tired.
    tilt: at(tilt, [1, left ? 6 : 10]),
    width: wide,
    // Letters set closer than their font draws them are what makes a roll hard to read, and narrow ones need more room still.
    spacing: at(spacing, [wide < 100 ? 1 : 0, 5]),
    underline: stroke < STROKES[joined ? "joined" : "printed"] ? strokes[Math.floor(underline * strokes.length) % strokes.length]! : "none",
    color: pen < 0.5 ? "black" : "blue",
  }
}

/** The hand an account's ID rolls the person who goes by `name`, the same everywhere, until they make their own. */
export const handOf = (id: string, name: string): Hand => roll(name, random(`${id} signs`))

/**
 * The hand someone saved, from the profiles' index or a request, or none when any of it isn't one this version knows, such
 * as a handwriting a later version adds, so the name is drawn in the hand its person's ID rolls.
 */
export function handFrom(saved: unknown): Hand | undefined {
  if (typeof saved !== "object" || saved === null) return undefined
  const { handwriting, color, underline, slant, tilt, spacing, width } = saved as Record<string, unknown>
  const known = (one: unknown, of: object): boolean => typeof one === "string" && Object.prototype.hasOwnProperty.call(of, one)
  if (!known(handwriting, HANDWRITINGS) || !known(color, COLORS) || !known(underline, UNDERLINES)) return undefined
  const bends = { slant, tilt, spacing, width } as Record<Bend, number>
  for (const bend of Object.keys(BENDS) as Bend[]) if (!Number.isInteger(bends[bend]) || bends[bend] < BENDS[bend].min || bends[bend] > BENDS[bend].max) return undefined
  return { handwriting, color, underline, ...bends } as Hand
}

/** The fonts a name is written in: its handwriting, then the notes' own, and the app's for a letter neither has, such as a Cyrillic one. */
export const fontOf = (handwriting: Handwriting) => `"DualInput ${HANDWRITINGS[handwriting].family}", "DualInput Kalam", "DualInput Geist", sans-serif`
