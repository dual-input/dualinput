// A change on a page is one moment in three steps, so nothing moves two ways at once and nothing moves
// while it's being read (record/areas/interface/decisions.md, "A scrolling page folds its surfaces, and a
// change on a page is one moment in three steps"):
//   1. out: what's going fades, words rising 4px as they go;
//   2. move: with nothing changing on show, the layout settles;
//   3. in: what's arriving fades in, starting once the layout is about 80% there, since one step after
//      the other left a row blank for a beat.
// A control a pilot pressed answers at once, outside the moment. With motion reduced, every change does: the new state
// shows as it comes, with no steps to wait through.

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import type { CSSProperties, ReactNode } from "react"

import { useRoot } from "../lib/root.tsx"

/** In milliseconds, `inAt` counted from the layout's start, and a moment ends after the fifth `step`, the most any page waits. */
export const MOMENT = { out: 120, move: 220, inAt: 150, in: 200, step: 40, steps: 5 }
export const ARRIVE = MOMENT.out + MOMENT.inAt

export type Stage = "idle" | "out" | "move" | "in"

/**
 * The moment's clock. A new key starts a moment, which shows the value from before it until the layout
 * moves; with the key unchanged, the value shows as it comes, so a count rolls with no moment. A key
 * that changes back before the layout moves ends the moment where it is. Where nothing's layout moves,
 * `inAt` lets what arrives follow at once, after the frame or two it takes to place it below its spot.
 */
export function useMoment<T>(key: string, value: T, inAt = MOMENT.inAt): { shown: T; from: T; to: T; stage: Stage } {
  const { reduceMotion } = useRoot()
  const [shownKey, setShownKey] = useState(key)
  const [stage, setStage] = useState<Stage>("idle")
  const held = useRef(value)
  const from = useRef(value)
  if (key === shownKey || reduceMotion) held.current = value
  useEffect(() => {
    // With motion reduced the key keeps up with each change, so turning the switch off starts no moment.
    if (key === shownKey || reduceMotion) {
      setShownKey(key)
      setStage("idle")
      return
    }
    from.current = held.current
    setStage("out")
    const timers = [
      window.setTimeout(() => {
        setShownKey(key)
        setStage("move")
      }, MOMENT.out),
      window.setTimeout(() => setStage("in"), MOMENT.out + inAt),
      window.setTimeout(() => setStage("idle"), MOMENT.out + inAt + MOMENT.in + MOMENT.steps * MOMENT.step),
    ]
    return () => timers.forEach((timer) => window.clearTimeout(timer))
    // The moment starts on a new key alone; the key it shows moves on inside it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reduceMotion])
  if (reduceMotion) return { shown: value, from: value, to: value, stage: "idle" }
  const shown = key === shownKey ? value : held.current
  return { shown, stage, from: stage === "idle" ? shown : from.current, to: value }
}

/**
 * How a part that changes in the moment looks at each step: gone in the first, hidden below its place in
 * the second, and fading up into it in the third, after `at` steps. A part that doesn't change is left
 * alone. A block, such as a paragraph or a list, fades without rising. A part whose own spot doesn't
 * move with the layout arrives early, as the layout starts to move, rather than waiting on it.
 */
export function part(stage: Stage, changes: boolean, at = 0, rise = true, early = false): CSSProperties {
  if (!changes || stage === "idle") return {}
  const y = (px: number) => (rise ? `translateY(${px}px)` : "none")
  if (stage === "out") return { opacity: 0, transform: y(-4), transition: `opacity ${MOMENT.out}ms ease-in, transform ${MOMENT.out}ms ease-in` }
  if (stage === "move" && !early) return { opacity: 0, transform: y(4) }
  const delay = at * MOMENT.step
  return { opacity: 1, transform: "none", transition: `opacity ${MOMENT.in}ms ease-out ${delay}ms, transform ${MOMENT.in}ms ease-out ${delay}ms` }
}

/** How often an open room measures its content again, in milliseconds, as a scroll box does. */
const MEASURE_EVERY = 250

/**
 * A part that comes and goes: its room opens to its content's height, or shuts, in the moment's second
 * step, and holds what it had while it shuts. Coherent GT has no ResizeObserver
 * (record/areas/architecture/coherent-gt.md, "Web APIs"), so the content is measured after every render,
 * and again a few times a second, since it can change size with no render here, as a font loads, or as
 * the tab of a page that rendered while hidden opens. A room on a hidden page
 * measures nothing, since its content reads 0 there: the EFB app keeps every tab's page mounted, and one
 * that took 0 left its content spilling over the page below it once its tab opened. An open room follows its
 * content's height. It cuts off what overflows it only while it's shut or moving, so a card at rest in it
 * keeps its outline and shadow.
 */
export function Room({ open, pad = "", style, children }: { open: boolean; pad?: string; style?: CSSProperties; children?: ReactNode }) {
  const { reduceMotion } = useRoot()
  const last = useRef(children)
  if (open) last.current = children
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number>()
  const measure = () => {
    const box = inner.current
    // A block in a shown page is as wide as what holds it, so a width of 0 says the page is hidden.
    if (!box || box.offsetWidth === 0) return
    const measured = box.offsetHeight
    setHeight((was) => (was === measured ? was : measured))
  }
  useLayoutEffect(measure)
  useEffect(() => {
    const timer = window.setInterval(measure, MEASURE_EVERY)
    return () => window.clearInterval(timer)
    // The timer reads only refs and sets state through its updater.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [moving, setMoving] = useState(false)
  const was = useRef(open)
  useEffect(() => {
    if (was.current === open) return
    was.current = open
    setMoving(true)
    const timer = window.setTimeout(() => setMoving(false), MOMENT.move)
    return () => window.clearTimeout(timer)
  }, [open])
  return (
    <div style={{ height: open ? height : 0, overflow: open && (!moving || reduceMotion) ? "visible" : "hidden", transition: `height ${MOMENT.move}ms ease-in-out` }}>
      <div ref={inner} className={pad}>
        <div style={style}>{last.current}</div>
      </div>
    </div>
  )
}

/**
 * A part that one control opens and shuts, such as a help note's body: opening, it eases open at once,
 * since there's nothing to clear first, and its content fades in once it's about 80% open; shutting, its
 * content fades first, then it eases shut. Run as the page's moment, opening waited out a fade of content
 * already hidden, and shutting let the content fade back in over the room's last pixels.
 */
export function useReveal(open: boolean): { open: boolean; style: CSSProperties } {
  const { reduceMotion } = useRoot()
  const [shown, setShown] = useState(open)
  const [look, setLook] = useState<"rest" | "hidden" | "in" | "out">("rest")
  const was = useRef(open)
  useEffect(() => {
    const changed = was.current !== open
    was.current = open
    if (!changed || reduceMotion) {
      setShown(open)
      setLook("rest")
      return
    }
    const timers: number[] = []
    if (open) {
      setShown(true)
      setLook("hidden")
      timers.push(window.setTimeout(() => setLook("in"), MOMENT.inAt))
      timers.push(window.setTimeout(() => setLook("rest"), MOMENT.inAt + MOMENT.in))
    } else {
      setLook("out")
      timers.push(
        window.setTimeout(() => {
          setShown(false)
          setLook("hidden")
        }, MOMENT.out),
      )
      timers.push(window.setTimeout(() => setLook("rest"), MOMENT.out + MOMENT.move))
    }
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [open, reduceMotion])
  if (reduceMotion) return { open, style: {} }
  const style: CSSProperties =
    look === "hidden" ? { opacity: 0 } : look === "out" ? { opacity: 0, transition: `opacity ${MOMENT.out}ms ease-in` } : look === "in" ? { opacity: 1, transition: `opacity ${MOMENT.in}ms ease-out` } : {}
  return { open: shown, style }
}
