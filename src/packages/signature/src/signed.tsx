// A name as its person signs it, which the EFB app's slip and the page they pick it on both draw.

import type { CSSProperties, Ref } from "react"

import { COLORS, fontOf, HANDWRITINGS } from "./hand.ts"
import type { Hand } from "./hand.ts"
import { stroke, UNDERLINES } from "./stroke.ts"

/**
 * What a name takes up once its hand bends it: across, from top to bottom, and how far its own middle sits left of that
 * room's, since a last letter's bar or the stroke under it runs on past its end. `long` is how long the name comes out
 * unbent, in pixels.
 */
export function room(hand: Hand, size: number, long: number): { wide: number; tall: number; left: number } {
  const face = HANDWRITINGS[hand.handwriting]
  const font = size * face.scale
  const high = face.cap * font + Math.max(face.tail * 0.7 * font, UNDERLINES[hand.underline].under * size)
  const turn = (Math.abs(hand.tilt) * Math.PI) / 180
  const past = Math.max(face.past * font, UNDERLINES[hand.underline].past * size) * (hand.width / 100)
  const across = long * (hand.width / 100) + past + high * Math.tan((Math.abs(hand.slant) * Math.PI) / 180) * 0.6
  return { wide: across * Math.cos(turn) + high * Math.sin(turn), tall: high * Math.cos(turn) + across * Math.sin(turn) * 0.75, left: past / 2 }
}

/** The name, its middle at what holds it's `left` and `top`. `size` is what its small letters come out at, in any handwriting, and `long` how long the name came out unbent, which its stroke goes by. */
export function Signed({ name, hand, size, left, top, long, hidden, measured, dark }: { name: string; hand: Hand; size: number; left: number; top: number; long?: number; hidden?: boolean; measured?: Ref<HTMLSpanElement>; dark?: boolean }) {
  const face = HANDWRITINGS[hand.handwriting]
  const pen = COLORS[hand.color][dark ? "onDark" : "onLight"]
  const font = size * face.scale
  // The line box is an em tall, with the baseline this far down it, and the letters' own middle above that.
  const baseline = ((1 - face.above - face.below) / 2 + face.above) * font
  const tail = Math.max(face.tail * 0.7 * font, UNDERLINES[hand.underline].under * size)
  const middle = baseline - (face.cap * font - tail) / 2
  const style: CSSProperties = {
    position: "absolute",
    left,
    top: top - middle,
    visibility: hidden ? "hidden" : "visible",
    whiteSpace: "nowrap",
    fontFamily: fontOf(hand.handwriting),
    fontSize: font,
    lineHeight: 1,
    letterSpacing: (hand.spacing / 100) * font,
    color: pen,
    transformOrigin: `50% ${middle}px`,
    transform: `translateX(-50%) rotate(${-hand.tilt}deg) skewX(${-hand.slant}deg) scaleX(${hand.width / 100})`,
  }
  return (
    <span ref={measured} style={style}>
      {name}
      {!!long && hand.underline !== "none" && (
        // Nearly the stroke's own size, since Coherent GT rounds a box of 1px down to nothing on a small tablet, whose page is
        // zoomed below 1 (record/areas/architecture/coherent-gt.md, "Scaling"), and an empty box draws nothing.
        <svg aria-hidden style={{ position: "absolute", left: 0, top: baseline, width: long, height: size, overflow: "visible" }}>
          <path d={stroke(hand.underline, name, long, size)} fill={pen} />
        </svg>
      )}
    </span>
  )
}
