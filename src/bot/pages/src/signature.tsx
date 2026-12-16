// The page an author picks their signature on: after their contributor name at their first Submit, and from the link
// `/profiles signature` answers with (record/areas/profiles/09-getting-and-submitting.md, "Signatures"). Its bench is
// `node tools/dev.ts bot`.

import { useLayoutEffect, useRef, useState } from "react"

import { Button, cx, Slider, Spinner } from "@dualinput/ui"
import { CircleX, Dices, PenLine, TriangleAlert } from "lucide-react"

import { type Bend, BENDS, type Color, COLORS, fontOf, type Hand, type Handwriting, HANDWRITINGS, roll, room, Signed, stroke, UNBENT, type Underline, UNDERLINES } from "@dualinput/signature"

import type { SignStep } from "../../src/page-data.ts"
import { Heading, Outcome } from "./frame.tsx"

/** The notes' paper, as `PAPER` in src/platform/efb-shell/src/session/authors-notes.tsx, so change both together. */
const PAPER = "#cdc2a6"
/** Each backdrop of the preview: the notes' paper, where pilots see the signature, and a light and a dark page. */
const ON = {
  paper: { color: PAPER, dark: false, tall: 120, size: 50 },
  light: { color: "#ffffff", dark: false, tall: 54, size: 24 },
  dark: { color: "#0a0a0a", dark: true, tall: 54, size: 24 },
}
/** The least room around a name, in pixels. */
const ROOM = { beside: 22, above: 9 }
const BEND_NAMES: Record<Bend, string> = { slant: "Slant", tilt: "Tilt", spacing: "Spacing", width: "Width" }

/** The name as its hand signs it, as large as its backdrop takes. */
function On({ backdrop, name, hand, className }: { backdrop: keyof typeof ON; name: string; hand: Hand; className?: string }) {
  const { color, dark, tall, size: most } = ON[backdrop]
  const box = useRef<HTMLDivElement>(null)
  const written = useRef<HTMLSpanElement>(null)
  const [found, setFound] = useState({ across: 0, long: 0, size: most })
  useLayoutEffect(() => {
    const measure = () => {
      const across = box.current?.clientWidth ?? 0
      const long = written.current?.offsetWidth ?? 0
      if (!across || !long) return
      setFound((now) => {
        // A name's length goes with its size, so its length at the most it can be follows from any.
        const full = room(hand, most, (long / now.size) * most)
        const size = most * Math.min(1, (across - ROOM.beside * 2) / full.wide, (tall - ROOM.above * 2) / full.tall)
        return Math.abs(size - now.size) < 0.2 && Math.abs(long - now.long) < 0.5 && now.across === across ? now : { across, long, size }
      })
    }
    measure()
    void document.fonts.ready.then(measure)
    const timer = window.setInterval(measure, 250)
    return () => window.clearInterval(timer)
  }, [name, hand, most, tall])
  return (
    <div ref={box} className={cx("relative overflow-hidden", className)} style={{ background: color, height: tall }}>
      <Signed measured={written} name={name} hand={hand} dark={dark} size={found.size} long={found.long} left={found.across / 2 - room(hand, found.size, found.long).left} top={tall / 2} hidden={!found.across} />
    </div>
  )
}

/** How near its middle a slider has to come to stop there, so a person finds the handwriting's own way again by feel. */
const SNAP: Record<Bend, number> = { slant: 2, tilt: 0, spacing: 0, width: 2 }

const ROW = "flex items-center"
const ROW_NAME = "w-20 shrink-0 text-xs text-muted-foreground"

function SignaturePicker({ name, hand, onChange }: { name: string; hand: Hand; onChange: (hand: Hand) => void }) {
  const initials = name.trim().slice(0, 2)
  return (
    <>
      <div className="overflow-hidden rounded-lg ring-1 ring-foreground/15">
        <On backdrop="paper" name={name} hand={hand} />
        <div className="flex">
          <On backdrop="light" name={name} hand={hand} className="w-1/2" />
          <On backdrop="dark" name={name} hand={hand} className="w-1/2" />
        </div>
      </div>
      <div role="radiogroup" aria-label="Handwriting" className="mt-3 flex justify-between">
        {(Object.keys(HANDWRITINGS) as Handwriting[]).map((handwriting) => {
          const picked = handwriting === hand.handwriting
          return (
            <label key={handwriting} title={HANDWRITINGS[handwriting].family} className={cx("relative flex h-9 cursor-pointer items-center justify-center overflow-hidden rounded-md", picked ? "bg-primary/20 text-primary ring-2 ring-primary" : "bg-muted text-foreground hover:bg-muted/70")} style={{ width: 37 }}>
              <input type="radio" name="handwriting" className="sr-only" aria-label={HANDWRITINGS[handwriting].family} checked={picked} onChange={() => onChange({ ...hand, handwriting, spacing: Math.max(hand.spacing, HANDWRITINGS[handwriting].tight) })} />
              <span style={{ fontFamily: fontOf(handwriting), fontSize: 20 * HANDWRITINGS[handwriting].scale, lineHeight: 1 }}>{initials}</span>
            </label>
          )
        })}
      </div>
      <div className="mt-4 space-y-2.5">
        {(Object.keys(BENDS) as Bend[]).map((bend) => (
          <div key={bend} className={ROW}>
            <span className={ROW_NAME}>{BEND_NAMES[bend]}</span>
            <Slider aria-label={BEND_NAMES[bend]} value={hand[bend]} min={bend === "spacing" ? HANDWRITINGS[hand.handwriting].tight : BENDS[bend].min} max={BENDS[bend].max} step={BENDS[bend].step} from={UNBENT[bend]} onValueChange={(value) => onChange({ ...hand, [bend]: Math.abs(value - UNBENT[bend]) <= SNAP[bend] ? UNBENT[bend] : value })} />
          </div>
        ))}
        <div className={ROW}>
          <span className={ROW_NAME}>Underline</span>
          <div role="radiogroup" aria-label="Underline" className="flex flex-1 justify-between">
            {(Object.keys(UNDERLINES) as Underline[]).map((underline) => {
              const picked = underline === hand.underline
              return (
                <label key={underline} title={underline} className={cx("flex h-7 cursor-pointer items-center justify-center rounded-md", picked ? "bg-primary/20 text-primary ring-2 ring-primary" : "bg-muted text-foreground hover:bg-muted/70")} style={{ width: 37 }}>
                  <input type="radio" name="underline" className="sr-only" aria-label={underline} checked={picked} onChange={() => onChange({ ...hand, underline })} />
                  {underline === "none" ? (
                    <CircleX className="size-3.5 opacity-60" />
                  ) : (
                    <svg viewBox="-6 -5 72 30" style={{ width: 31, height: 13 }}>
                      <path d={stroke(underline, "", 52, 46)} fill="currentColor" stroke="currentColor" strokeWidth={1.6} />
                    </svg>
                  )}
                </label>
              )
            })}
          </div>
        </div>
        <div className={ROW}>
          <span className={ROW_NAME}>Color</span>
          <div role="radiogroup" aria-label="Color" className="flex flex-1">
            {(Object.keys(COLORS) as Color[]).map((color) => {
              const picked = color === hand.color
              return (
                // The colors sit on the paper, since both all but vanish on a dark page.
                <label key={color} title={color === "black" ? "Black" : "Blue"} className={cx("mr-2 flex h-7 cursor-pointer items-center justify-center rounded-md", picked ? "ring-2 ring-primary" : "opacity-70 hover:opacity-100")} style={{ width: 37, background: PAPER }}>
                  <input type="radio" name="color" className="sr-only" aria-label={color} checked={picked} onChange={() => onChange({ ...hand, color })} />
                  <span className="block size-3.5 rounded-full" style={{ background: COLORS[color].onLight }} />
                </label>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}

/** What the page's buttons do, which the page's entry wires to the bot and the bench to its stand-ins. `again` goes back to the signature that didn't save. */
export type SignActions = { save: (hand: Hand) => void; again: () => void }

/** The page `/profiles signature`'s link opens. */
export function SignPage({ step, actions }: { step: SignStep; actions: SignActions }) {
  switch (step.at) {
    case "pick":
      return <MakeSignature name={step.name} from={step.hand} saving={step.saving} save={actions.save} />
    case "saved":
      return (
        <Outcome tone="live" icon={<PenLine />} title="Signature saved">
          Pilots see it on your profiles the next time they start Dual Input. You can close this tab.
        </Outcome>
      )
    case "over":
      return (
        <Outcome tone="ended" icon={<CircleX />} title="This link has expired">
          Type <span className="font-mono">/profiles signature</span> in Discord to get a new one.
        </Outcome>
      )
    case "error":
      return (
        <>
          <Outcome tone="failed" icon={<TriangleAlert />} title="We couldn't save your signature">
            Something failed on Dual Input's side. Wait a minute, then try again.
          </Outcome>
          <Button variant="outline" className="mt-4" onClick={actions.again}>
            Try again
          </Button>
        </>
      )
  }
}

/** Another roll of the dice, in the color the author picked, and never in the handwriting they're looking at, so each press shows. */
function surprise(name: string, now: Hand): Hand {
  let next = roll(name)
  while (next.handwriting === now.handwriting) next = roll(name)
  return { ...next, color: now.color }
}

/**
 * Making a signature, starting `from` one. `linking` says the author is on their way to their first Submit, so the page
 * goes on rather than ending.
 */
export function MakeSignature({ name, from, linking, saving, save }: { name: string; from: Hand; linking?: boolean; saving?: boolean; save: (hand: Hand) => void }) {
  const [hand, setHand] = useState(from)
  return (
    <>
      <Heading title="Make your signature">It goes under the notes pilots read, on every profile you contribute to.</Heading>
      <div className="mt-4">
        <SignaturePicker name={name} hand={hand} onChange={setHand} />
      </div>
      <div className="mt-5 flex">
        <Button variant="outline" className="mr-2" onClick={() => setHand((now) => surprise(name, now))}>
          <Dices />
          Surprise me
        </Button>
        <Button className="flex-1" disabled={saving} onClick={() => save(hand)}>
          {saving && <Spinner />}
          {linking ? "Continue" : "Save"}
        </Button>
      </div>
      {linking && (
        <p className="mt-4 text-xs text-muted-foreground">
          You can change it later with <span className="font-mono">/profiles signature</span> in Discord.
        </p>
      )}
    </>
  )
}
