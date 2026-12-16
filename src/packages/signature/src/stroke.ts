// The stroke a person draws under their name, as a pen leaves it: one quick line that swells where the hand presses and
// thins as it lifts, drawn at the name's own length, so a loop stays round under a long name and a short one.

import { random } from "./random.ts"

type Point = [x: number, y: number]
/** A stretch of a line: where it starts, its two handles, and where it ends. */
type Curve = [Point, Point, Point, Point]

/** Each stroke, and how far it reaches under the letters' feet and past the name's end, in ems of the name's size. */
export const UNDERLINES = {
  none: { under: 0, past: 0 },
  line: { under: 0.2, past: 0.3 },
  swoosh: { under: 0.3, past: 0.55 },
  return: { under: 0.38, past: 0.4 },
  loop: { under: 0.44, past: 0.5 },
  zigzag: { under: 0.32, past: 0.2 },
}
export type Underline = keyof typeof UNDERLINES

/** How thick a stroke is where the hand presses, in ems of the name's size, which is about what the handwritings' own lines are. */
const THICK = 0.045
/** How many pieces each curve is drawn in, few enough to be cheap and enough to look smooth. */
const PIECES = 18

/** The curves of one way to draw a stroke, for a name `wide` pixels long whose ems are `em` pixels, its feet at 0. `stray` moves a point a little, as no hand draws one line twice. */
function curves(underline: Underline, wide: number, em: number, stray: (by: number) => number): Curve[] {
  // How this hand draws every stroke of its own: reaching further or less at either end, lower or higher, and turned a little.
  const reach = { start: stray(0.22), end: stray(0.28) }
  const lower = 0.08 + stray(0.05)
  const turn = stray(0.045)
  // A point this far along the name and then this many ems past it, this many ems under its feet.
  const at = (along: number, past: number, under: number): Point => {
    const x = along * wide + (past + (1 - along) * reach.start + along * reach.end + stray(0.05)) * em
    return [x, (under + lower + stray(0.025)) * em - (x - wide / 2) * turn]
  }
  const through = (from: Point, ...rest: Point[]): Curve[] => {
    const found: Curve[] = []
    for (let i = 0; i + 2 < rest.length; i += 3) found.push([i === 0 ? from : rest[i - 1]!, rest[i]!, rest[i + 1]!, rest[i + 2]!])
    return found
  }
  switch (underline) {
    case "none":
      return []
    case "line":
      return through(at(0, -0.12, 0.17), at(0.3, 0, 0.09), at(0.68, 0, 0.17), at(1, 0.25, 0.07))
    case "swoosh":
      return through(at(0.06, 0, 0.08), at(0.02, 0, 0.36), at(0.5, 0, 0.3), at(1, 0.5, -0.06))
    case "return":
      return through(at(1, 0, 0), at(1, 0.4, 0.1), at(0.95, 0, 0.18), at(0.7, 0, 0.19), at(0.4, 0, 0.2), at(0.16, 0, 0.2), at(0.07, 0, 0.27), at(0.01, 0, 0.33), at(0.1, 0, 0.36), at(0.24, 0, 0.33), at(0.5, 0, 0.28), at(0.75, 0, 0.25), at(1, 0.35, 0.22))
    case "loop":
      return through(at(0, -0.1, 0.14), at(0.25, 0, 0.08), at(0.45, 0, 0.17), at(0.62, 0, 0.15), at(0.62, 0.36, 0.13), at(0.62, 0.34, 0.42), at(0.62, 0.1, 0.4), at(0.62, -0.12, 0.38), at(0.62, 0.02, 0.2), at(0.62, 0.36, 0.14), at(0.85, 0, 0.06), at(0.95, 0, 0.06), at(1, 0.45, -0.04))
    case "zigzag":
      return through(at(0, -0.05, 0.1), at(0.35, 0, 0.05), at(0.7, 0, 0.09), at(1, 0.05, 0.06), at(1, 0.25, 0.05), at(0.95, 0, 0.14), at(0.62, 0, 0.18), at(0.36, 0, 0.21), at(0.2, 0, 0.2), at(0.22, 0, 0.26), at(0.24, 0, 0.3), at(0.6, 0, 0.23), at(0.9, 0, 0.17))
  }
}

/** How hard the hand presses this share of the way along: quickly on, and off over the last part of the line, where the pen flicks away. */
function pressure(along: number): number {
  const on = Math.min(1, along / 0.14)
  const off = Math.min(1, (1 - along) / 0.45)
  return 0.18 + 0.82 * on * (2 - on) * off * (2 - off)
}

/** A stroke as an outline to fill, for a name `wide` pixels long. Each name gets its own, the same every time. */
export function stroke(underline: Underline, name: string, wide: number, em: number): string {
  const next = random(`${name} ${underline}`)
  const line: { spot: Point; across: Point; back: boolean }[] = []
  for (const [a, b, c, d] of curves(underline, wide, em, (by) => (next() * 2 - 1) * by)) {
    for (let i = line.length ? 1 : 0; i <= PIECES; i++) {
      const t = i / PIECES
      const u = 1 - t
      const on = (n: 0 | 1) => u * u * u * a[n] + 3 * u * u * t * b[n] + 3 * u * t * t * c[n] + t * t * t * d[n]
      const way = (n: 0 | 1) => u * u * (b[n] - a[n]) + 2 * u * t * (c[n] - b[n]) + t * t * (d[n] - c[n])
      const long = Math.hypot(way(0), way(1)) || 1
      line.push({ spot: [on(0), on(1)], across: [-way(1) / long, way(0) / long], back: way(0) < 0 })
    }
  }
  if (!line.length) return ""
  const far = [0]
  for (let i = 1; i < line.length; i++) far.push(far[i - 1]! + Math.hypot(line[i]!.spot[0] - line[i - 1]!.spot[0], line[i]!.spot[1] - line[i - 1]!.spot[1]))
  // A hand presses less on its way back to the left.
  const side = (by: 1 | -1) =>
    line.map(({ spot, across, back }, i) => {
      const half = (by * THICK * em * pressure(far[i]! / far[far.length - 1]!) * (back ? 0.7 : 1)) / 2
      return `${(spot[0] + across[0] * half).toFixed(2)} ${(spot[1] + across[1] * half).toFixed(2)}`
    })
  return `M${[...side(1), ...side(-1).reverse()].join("L")}Z`
}
