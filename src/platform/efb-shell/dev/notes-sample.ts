// Made-up notes from a profile's authors, for the Baron the dev page's scenes load. The names and the facts are examples,
// not the Baron profile's own.

import type { AuthorsNotes } from "../../../engines/messages/ts/profiles/AuthorsNotes.ts"
import type { NoteBlock } from "../../../engines/messages/ts/profiles/NoteBlock.ts"
import type { NoteSpan } from "../../../engines/messages/ts/profiles/NoteSpan.ts"

/** A line as the core hands it to the app, from `**bold**` and `_underline_` as an author writes them. */
const spans = (line: string): NoteSpan[] =>
  line
    .split(/(\*\*[^*]+\*\*|_[^_]+_)/)
    .filter((part) => part !== "")
    .map((part) => {
      const bold = part.startsWith("**")
      const underline = part.startsWith("_")
      const marks = bold ? 2 : underline ? 1 : 0
      return { text: part.slice(marks, part.length - marks), bold, underline }
    })
const p = (line: string): NoteBlock => ({ t: "paragraph", text: spans(line) })
const ul = (...items: string[]): NoteBlock => ({ t: "bullets", items: items.map(spans) })
const ol = (...items: string[]): NoteBlock => ({ t: "numbers", first: 1, items: items.map(spans) })
const on = (name: string, ...notes: NoteBlock[]) => ({ name, notes })

const TEXT = [
  p("Set the tablet's **failure rate to 0** on every PC before you fly, since each sim rolls its own failures."),
  p("Start cold and dark together, then:"),
  ol("Let the pilot flying run the engine start.", "Wait for _both_ engines before you touch the avionics.", "Load the same flight plan on each PC, since the GPS keeps its own."),
  p("What doesn't sync yet:"),
  ul("The KNS-81's 10 waypoints", "The tablet's own pages", "The ADF's elapsed timer, which starts at 0 for a pilot who joins late"),
]
const CONTROLS = [
  on("Cabin altitude", p("Follows the pilot flying's controller, so yours can _lag by a second or two_.")),
  on("Surface deice", p("The boots cycle on each PC's own timer, so their lights can blink out of step.")),
  on("Gear crank", p("Turn it _slowly_. A fast spin drops turns on the other side.")),
  on("Engine monitor left button held", p("Hold it for a full second, or the other PC reads a press.")),
]
const MORE = [
  on("Pilot altimeter", p("Each pilot keeps their own setting.")),
  on("HSI RNAV source", p("Set it after the KNS-81 is tuned.")),
  on("Pressurization test", p("Only the pilot who holds the switch hears the horn.")),
  on("Oxygen handle", p("Needs two pulls in a bottle that's nearly empty.")),
  on("Autopilot vertical speed", p("Turn the wheel a notch at a time.")),
  on("Door seal", p("Its pump sounds only on the PC that started it.")),
]

/**
 * The notes the profile authors' Notes page writes, docs/profile-authors/notes.mdx, the profile's and its entries', so change
 * these and the page's profile text together.
 */
const PAGE_TEXT = [
  p("Everything syncs but the tablet."),
  p("Before your first flight, on each PC:"),
  ol("Load the same **flight plan**", "Turn random failures **off**"),
  p("Start the engines _one at a time_."),
]
const PAGE_CONTROLS = [on("Cabin altitude", p("Can lag by a second or two")), on("Gear crank", p("Turn it _slowly_"))]

/** Each state of the slip a person looks at. */
export const NOTES = {
  full: { text: TEXT, entries: CONTROLS },
  short: { text: PAGE_TEXT, entries: [] },
  controls: { text: [], entries: PAGE_CONTROLS },
  long: { text: TEXT, entries: [...CONTROLS, ...MORE] },
} satisfies Record<string, AuthorsNotes>
