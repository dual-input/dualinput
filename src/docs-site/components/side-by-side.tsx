import type { ReactNode } from "react"

/**
 * Profile text beside what pilots see of it, in one frame, so a reader matches each line to its place on the screen (user,
 * 2026-12-15): `<SideBySide>` around a code block, then a `<Shot>`. On a narrow screen the picture goes under the code.
 */
export function SideBySide({ children }: { children: ReactNode }) {
  return (
    // Each child is a figure with a frame and margins of its own, which go, since this frame holds both. The picture sits in
    // the middle of its side, on the black of our apps' screens, which stay dark in the site's light theme too.
    <div className="my-6 overflow-hidden rounded-xl border sm:grid sm:grid-cols-[4fr_5fr] [&>figure]:my-0 [&>figure]:rounded-none [&>figure]:border-0 [&>figure]:shadow-none [&>figure:last-child]:flex [&>figure:last-child]:items-center [&>figure:last-child]:border-t [&>figure:last-child]:bg-[#0a0a0a] sm:[&>figure:last-child]:border-t-0 sm:[&>figure:last-child]:border-l [&_img]:my-0 [&_img]:h-auto [&_img]:w-full [&_img]:rounded-none [&_img]:border-0">
      {children}
    </div>
  )
}
