import type { ReactNode } from "react"

// Each child is a figure with a frame and margins of its own, which go, since one frame holds both. The picture sits on the
// black of our apps' screens, which stay dark in the site's light theme too.
const FRAME =
  "my-6 overflow-hidden rounded-xl border [&>figure]:my-0 [&>figure]:rounded-none [&>figure]:border-0 [&>figure]:shadow-none [&>figure:last-child]:border-t [&>figure:last-child]:bg-[#0a0a0a] [&_img]:my-0 [&_img]:h-auto [&_img]:w-full [&_img]:rounded-none [&_img]:border-0"

/**
 * Profile text beside what pilots see of it, in one frame, so a reader matches each line to its place on the screen (user,
 * 2026-12-15): `<SideBySide>` around a code block, then a `<Shot>`. On a narrow screen the picture goes under the code.
 */
export function SideBySide({ children }: { children: ReactNode }) {
  return (
    // The picture sits in the middle of its side.
    <div className={`${FRAME} sm:grid sm:grid-cols-[4fr_5fr] [&>figure:last-child]:flex [&>figure:last-child]:items-center sm:[&>figure:last-child]:border-t-0 sm:[&>figure:last-child]:border-l`}>{children}</div>
  )
}

/**
 * Profile text above what pilots see of it, each the frame's full width, for text whose lines need the room, as sentences do
 * (user, 2026-12-16): `<Stacked>` around a code block, then a `<Shot>`.
 */
export function Stacked({ children }: { children: ReactNode }) {
  return <div className={FRAME}>{children}</div>
}
