import { useEffect, useLayoutEffect, useRef, useState } from "react"
import type { RefObject } from "react"

import { place } from "./place.ts"
import type { Placed, Placement } from "./place.ts"
import { useRoot } from "./root.tsx"

/** A popup stays mounted this long after it closes, in milliseconds, so its way out can play. */
const EXIT = 100

/** Keeps a popup mounted through its way out, `exit` milliseconds: `leaving` is true from its close until it unmounts. With motion reduced it has no way out to play. */
export function usePresence(open: boolean, exit = EXIT): { mounted: boolean; leaving: boolean } {
  const { reduceMotion } = useRoot()
  const [mounted, setMounted] = useState(open)
  useEffect(() => {
    if (open) {
      setMounted(true)
      return
    }
    const timer = window.setTimeout(() => setMounted(false), exit)
    return () => window.clearTimeout(timer)
  }, [open, exit])
  return { mounted: open || (mounted && !reduceMotion), leaving: !open }
}

/** Places a popup against its anchor, in the kit root's units, and again whenever the page moves under it. */
export function useAnchored(open: boolean, anchor: RefObject<HTMLElement | null>, popup: RefObject<HTMLElement | null>, placement: Placement): Placed | null {
  const { element: root } = useRoot()
  const [placed, setPlaced] = useState<Placed | null>(null)
  const latest = useRef(placement)
  latest.current = placement
  useLayoutEffect(() => {
    if (!open || !root) return
    const update = () => {
      const from = anchor.current
      const box = popup.current
      if (!from || !box) return
      // A popup on a zoomed root, as the dev pages and the docs' screenshots draw the kit, would land off its anchor:
      // Chromium reads a rect in the window's pixels, while `offsetWidth` and the popup's `left` are in the root's
      // own units. So the anchor's rect is divided by the root's zoom, which is 1 in Coherent GT, whose rects are in
      // the root's units already (record/areas/interface/log.md, "A rect reads as the window's pixels over the zoom").
      const origin = root.getBoundingClientRect()
      const zoom = root.offsetWidth ? origin.width / root.offsetWidth : 1
      const at = from.getBoundingClientRect()
      const next = place(
        { left: (at.left - origin.left) / zoom, top: (at.top - origin.top) / zoom, width: at.width / zoom, height: at.height / zoom },
        { width: box.offsetWidth, height: box.offsetHeight },
        { left: 0, top: 0, width: root.offsetWidth, height: root.offsetHeight },
        latest.current,
      )
      setPlaced((last) => (last && last.left === next.left && last.top === next.top && last.side === next.side && last.arrow === next.arrow ? last : next))
    }
    update()
    window.addEventListener("resize", update)
    window.addEventListener("scroll", update, true)
    return () => {
      window.removeEventListener("resize", update)
      window.removeEventListener("scroll", update, true)
    }
  }, [open, root, anchor, popup])
  return placed
}

/** Closes a popup on a press outside every one of `inside`, or on Escape, which arrives by its keyCode alone in the EFB (record/areas/interface/decisions.md, "The kit follows what the sim gives an EFB app"). */
export function useDismiss(open: boolean, inside: RefObject<HTMLElement | null>[], onDismiss: () => void): void {
  const latest = useRef(onDismiss)
  latest.current = onDismiss
  useEffect(() => {
    if (!open) return
    const onPress = (event: MouseEvent) => {
      const target = event.target as Node
      if (!inside.some((ref) => ref.current?.contains(target))) latest.current()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.keyCode === 27) latest.current()
    }
    document.addEventListener("mousedown", onPress)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onPress)
      document.removeEventListener("keydown", onKey)
    }
    // The refs a popup passes are its own for its whole life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
}
