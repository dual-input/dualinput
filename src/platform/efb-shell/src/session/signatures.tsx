// The people who wrote the loaded aircraft's profile, signed at the end of its notes as on a card passed around a table: the
// one who wrote most in the slip's bottom right corner, and each after them smaller, as close to the corner as there's room
// (record/areas/interface/decisions.md, "The authors' notes are a handwritten slip on home, before a session").

import { handFrom, handOf, random, room, Signed } from "@dualinput/signature"
import type { Hand } from "@dualinput/signature"
import { useLayoutEffect, useMemo, useRef, useState } from "react"

import type { Contributor } from "../../../../engines/messages/ts/profiles/Contributor.ts"

/** How many sign, after which the rest are counted, since more would fill the slip. */
const MOST = 20
/** How large a signature is, in pixels: that of the one who wrote most, and the smallest a name still reads at. */
const SIZE = { most: 38, least: 14 }
/** How often the names' lengths are measured again, in milliseconds, for the reason `MEASURE_EVERY` gives in authors-notes.tsx. */
const MEASURE_EVERY = 250
/** A letter's length in ems of its size, for a name's first moment, hidden, before it's measured. */
const GUESS = 0.5
/** The room between two signatures, in pixels. */
const GAP = { x: 7, y: 1 }
/** How far apart the places a signature tries are, in pixels. */
const STEP = { x: 6, y: 3 }
/** What each pixel between a signature's middle and the corner costs a place. Up costs more than left, so the group is wide and low. */
const COST = { left: 0.6, up: 1.9 }
/** How far a signature strays from the corner on its own, at the most, in pixels, so the group's edge is ragged. */
const STRAY = { x: 16, y: 8 }

type Pen = { id: string; name: string; hand: Hand; size: number; long: number; next: () => number }
/** A signature's room, from the group's left edge and its bottom, where its top is below 0, and where its name's middle sits across it. */
type Box = { left: number; top: number; wide: number; tall: number; middle: number }

/**
 * Each person's name in their hand, the larger the more of the profile is theirs, and none wider than `across` pixels.
 * `lengths` holds how long each name came out, unbent, in ems of the size it was drawn at.
 */
function pens(people: Contributor[], lengths: number[], across: number): Pen[] {
  const most = people[0]?.lines || 1
  return people.map((one, at) => {
    const made = handFrom(one.signature) ?? handOf(one.id, one.name)
    // A long name tilts less, since its end would climb far off its line.
    const hand = { ...made, tilt: made.tilt * Math.min(1, 8 / one.name.length) }
    const length = lengths[at] ?? GUESS * one.name.length
    const size = SIZE.least + (SIZE.most - SIZE.least) * Math.sqrt(one.lines / most)
    const fits = Math.min(1, across / room(hand, size, length * size).wide)
    return { id: one.id, name: one.name, hand, size: size * fits, long: length * size * fits, next: random(`${one.id} strays`) }
  })
}

const overlap = (a: Box, b: Box) => a.left < b.left + b.wide + GAP.x && b.left < a.left + a.wide + GAP.x && a.top < b.top + b.tall + GAP.y && b.top < a.top + a.tall + GAP.y

/** Where each signature goes: the first in the corner, and each after it in the free place nearest the corner. */
function pack(drawn: Pen[], across: number): Box[] {
  const boxes: Box[] = []
  drawn.forEach((pen, at) => {
    const { wide, tall, left: short } = room(pen.hand, pen.size, pen.long)
    const stray = at === 0 ? { x: 0, y: 0 } : { x: Math.min(pen.next() * STRAY.x, Math.max(0, across - wide)), y: pen.next() * STRAY.y }
    const cost = (right: number, bottom: number) => COST.left * (right + wide / 2) + COST.up * (bottom + tall / 2)
    const place = (right: number, bottom: number): Box => ({ left: across - right - wide, top: -bottom - tall, wide, tall, middle: wide / 2 - short })
    let best: Box | undefined
    let least = Infinity
    // Up from the bottom, until a line's nearest place would cost more than the place found. A line above every other is
    // always free, so it ends.
    for (let bottom = stray.y; cost(stray.x, bottom) < least; bottom += STEP.y) {
      // The first place on a line is always tried, so a name as wide as the slip has one.
      for (let right = stray.x; right === stray.x || right + wide <= across; right += STEP.x) {
        if (cost(right, bottom) >= least) break
        const box = place(right, bottom)
        if (boxes.some((other) => overlap(box, other))) continue
        best = box
        least = cost(right, bottom)
      }
    }
    boxes.push(best ?? place(0, 0))
  })
  return boxes
}

export function Signatures({ people }: { people: Contributor[] }) {
  const signed = Math.min(people.length, MOST)
  const holder = useRef<HTMLDivElement>(null)
  const [found, setFound] = useState<{ across: number; lengths: number[] }>({ across: 0, lengths: [] })
  // Placing 20 names can take most of a frame, and the slip draws again as it's scrolled.
  const { drawn, boxes } = useMemo(() => {
    const drawn = found.across ? pens(people.slice(0, MOST), found.lengths, found.across) : []
    return { drawn, boxes: found.lengths.length === drawn.length ? pack(drawn, found.across) : [] }
  }, [people, found])
  const sizes = useRef<number[]>([])
  sizes.current = drawn.map((pen) => pen.size)
  // It measures the slip first, then, once that's drawn the names, the names.
  useLayoutEffect(() => {
    const measure = () => {
      const across = holder.current?.offsetWidth ?? 0
      // A hidden tab's page stays, its names with no size, and they have to be there as the pilot comes back to it.
      if (!across) return
      const spans = Array.from(holder.current?.children ?? []) as HTMLElement[]
      setFound((now) => {
        const lengths = spans.map((span, at) => span.offsetWidth / sizes.current[at]!)
        // A length comes in whole pixels, so a name drawn at a new size can come out a pixel off with nothing changed.
        const same = now.across === across && now.lengths.length === lengths.length && lengths.every((one, at) => Math.abs(one - now.lengths[at]!) * sizes.current[at]! <= 1)
        return same ? now : { across, lengths }
      })
    }
    measure()
    const timer = window.setInterval(measure, MEASURE_EVERY)
    return () => window.clearInterval(timer)
  }, [found.across, signed])
  const height = boxes.reduce((tallest, box) => Math.max(tallest, -box.top), 0)
  return (
    <div className="mt-3">
      {/* A font's line is taller than its letters, and the notes would scroll to what's under them, so this cuts it off, past the slip's own margins. */}
      <div className="-mx-2 -mb-3 overflow-hidden px-2 pb-3">
        <div ref={holder} style={{ position: "relative", height }}>
          {drawn.map((pen, at) => {
            const box = boxes[at]
            return <Signed key={pen.id} name={pen.name} hand={pen.hand} size={pen.size} long={pen.long} hidden={!box} left={box ? box.left + box.middle : 0} top={box ? height + box.top + box.tall / 2 : 0} />
          })}
        </div>
      </div>
      {people.length > signed && (
        <p className="mt-3 text-right opacity-80" style={{ fontSize: 13, lineHeight: "18px" }}>
          {`and ${people.length - signed} more`}
        </p>
      )}
    </div>
  )
}
