// The profile authors' notes on the loaded aircraft, on home before a session: their text, then the notes of single
// controls, then everyone who wrote the profile, signed. It looks like something the authors slipped into the app rather than a part of it: a slip of
// manila paper taped on a little off square, written by hand in black ink, its title in red pencil
// (record/areas/interface/decisions.md, "The authors' notes are a handwritten slip on home, before a session").

import { cx, fadeMask, NO_SCROLLBAR, useScroller } from "@dualinput/ui"
import { Fragment, useLayoutEffect, useRef, useState } from "react"
import type { CSSProperties } from "react"

import type { AuthorsNotes as Notes } from "../../../../engines/messages/ts/profiles/AuthorsNotes.ts"
import type { EntryNotes } from "../../../../engines/messages/ts/profiles/EntryNotes.ts"
import type { NoteBlock } from "../../../../engines/messages/ts/profiles/NoteBlock.ts"
import type { NoteSpan } from "../../../../engines/messages/ts/profiles/NoteSpan.ts"
import { HandLine, Underline } from "./hand-line.tsx"
import { Signatures } from "./signatures.tsx"

const TITLE = "Notes from the profile authors"
/** The paper is darker than white, so it doesn't outshine the dark page around it. */
const PAPER = "#cdc2a6"
const INK = "#1c1b1a"
const PENCIL = "#a33a2c"
/** The line between two controls, light enough that a pilot reads the words first. */
const DIVIDER = "rgba(28, 27, 26, 0.25)"
/** A word in a script the handwriting lacks falls back to the app's own font. */
const HAND: CSSProperties = { fontFamily: '"DualInput Kalam", "DualInput Geist", sans-serif', fontSize: 15, lineHeight: "22px" }
/** How far the slip's ends fade while there's more that way, in pixels. */
const FADE = 32
/** How long the slip takes to go as a session starts, and to come once home is back, in milliseconds. */
const GO_MS = 150
/** How often an underline checks where its words sit, in milliseconds, since the font loads after they first show, and Coherent GT has no ResizeObserver (record/areas/architecture/coherent-gt.md, "Web APIs"). */
const MEASURE_EVERY = 250

const capFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Underlined words, with one stroke under all of them on a line of text, as a hand draws it, rather than one under each. */
function Underlined({ span, place }: { span: NoteSpan; place: string }) {
  const words = span.text.split(" ")
  const box = useRef<HTMLSpanElement>(null)
  /** For each word that starts a line of text, how far its stroke runs, to the end of the last word there; 0 for the rest. */
  const [widths, setWidths] = useState<number[]>([])
  useLayoutEffect(() => {
    const measure = () => {
      const shown = Array.from(box.current?.children ?? []) as HTMLElement[]
      // A hidden tab's page stays, its words with no size, and its strokes have to be there as the pilot comes back to it.
      if (shown.every((word) => !word.offsetWidth)) return
      const found = shown.map((word, i) => {
        if (i > 0 && shown[i - 1]!.offsetTop === word.offsetTop) return 0
        let last = i
        while (last + 1 < shown.length && shown[last + 1]!.offsetTop === word.offsetTop) last++
        return shown[last]!.offsetLeft + shown[last]!.offsetWidth - word.offsetLeft
      })
      setWidths((now) => (now.join() === found.join() ? now : found))
    }
    measure()
    const timer = window.setInterval(measure, MEASURE_EVERY)
    return () => window.clearInterval(timer)
  }, [span.text])
  return (
    <span ref={box} className={cx(span.bold && "font-bold")}>
      {words.map((word, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span className="relative inline-block">
            {word}
            {!!widths[i] && <Underline place={`${place} ${i}`} width={widths[i]!} color={INK} weight={1.3} />}
          </span>
        </Fragment>
      ))}
    </span>
  )
}

/** `place` tells this text from the rest of the notes, for what's drawn a little differently in each place. */
function Spans({ spans, place }: { spans: NoteSpan[]; place: string }) {
  return (
    <>
      {spans.map((span, at) =>
        span.underline ? (
          <Underlined key={at} span={span} place={`${place} ${at}`} />
        ) : (
          <span key={at} className={cx(span.bold && "font-bold")}>
            {span.text}
          </span>
        ),
      )}
    </>
  )
}

function Blocks({ blocks, place }: { blocks: NoteBlock[]; place: string }) {
  return (
    <>
      {blocks.map((block, at) => {
        // A list sits closer to the line above it, which most often introduces it, than one paragraph to the next.
        const apart = at > 0 && (block.t !== "paragraph" && blocks[at - 1]!.t === "paragraph" ? "mt-1" : "mt-2")
        if (block.t === "paragraph")
          return (
            <p key={at} className={cx(apart)}>
              <Spans spans={block.text} place={`${place} ${at}`} />
            </p>
          )
        const first = block.t === "numbers" ? block.first : null
        return (
          <ul key={at} className={cx(apart)}>
            {block.items.map((spans, item) => (
              <li key={item} className={cx("relative", first === null ? "pl-5" : "pl-7")}>
                <span className="absolute left-0 top-0">{first === null ? "–" : `${first + item}.`}</span>
                <Spans spans={spans} place={`${place} ${at} ${item}`} />
              </li>
            ))}
          </ul>
        )
      })}
    </>
  )
}

/** The notes of single controls, each beside its control's name, with a line drawn between two, and one under the text above them. */
function Controls({ entries, under }: { entries: EntryNotes[]; under: boolean }) {
  return (
    <div className={cx(under && "mt-3")}>
      {entries.map((entry, at) => (
        <div key={at} className="relative flex items-start py-2.5">
          {(at > 0 || under) && <HandLine at={at + 1} color={DIVIDER} weight={1.2} className="-top-[3px]" />}
          <p className="mr-4 w-[34%] shrink-0 font-bold">{capFirst(entry.name)}</p>
          <div className="min-w-0 flex-1">
            <Blocks blocks={entry.notes} place={`${entry.name} ${at}`} />
          </div>
        </div>
      ))}
    </div>
  )
}

/** The slip, which is `going` while home turns into a session's card, or a session's card back into home. */
export function AuthorsNotes({ notes, going }: { notes: Notes; going: boolean }) {
  const scroller = useScroller()
  return (
    <section
      aria-label={TITLE}
      className="relative mx-1 flex min-h-0 flex-col rounded-[2px] px-4 pt-3"
      style={{ ...HAND, background: PAPER, color: INK, transform: "rotate(-0.8deg)", boxShadow: "0 8px 18px rgba(0, 0, 0, 0.4)", opacity: going ? 0 : 1, transition: `opacity ${GO_MS}ms ease-out` }}
    >
      {/* The tape. */}
      <span className="absolute -top-2.5 left-1/2 -ml-10 h-5 w-20" style={{ background: "rgba(226, 218, 196, 0.55)", transform: "rotate(2deg)", boxShadow: "0 1px 2px rgba(0, 0, 0, 0.15)" }} />
      <h2 className="relative shrink-0 self-start font-bold" style={{ color: PENCIL, fontSize: 17 }}>
        {TITLE}
        <HandLine at={0} color={PENCIL} weight={1.8} className="bottom-0" />
      </h2>
      {/* The room above and under the notes is the scroller's own padding, so it scrolls away with them, and the fades start right at the title's underline and the slip's edge. The room beside them is for a letter that leans past the text's edge, as a p's tail does, which a scroller cuts off. */}
      <div ref={scroller.ref} onScroll={scroller.onScroll} onMouseDown={scroller.onMouseDown} onWheel={scroller.onWheel} className={cx("-mx-2 min-h-0 select-none overflow-y-auto break-words px-2 pb-3 pt-1.5", NO_SCROLLBAR, scroller.cursor)} style={fadeMask(scroller.above, scroller.below, FADE, FADE)}>
        <Blocks blocks={notes.text} place="text" />
        {notes.entries.length > 0 && <Controls entries={notes.entries} under={notes.text.length > 0} />}
        {notes.contributors.length > 0 && <Signatures people={notes.contributors} />}
      </div>
    </section>
  )
}
