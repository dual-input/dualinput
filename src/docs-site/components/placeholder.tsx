import type { ReactNode } from "react"

/**
 * Holds the place of a picture nobody has taken yet, such as one from inside the sim, which the screenshot tool can't
 * render: `<Placeholder>Figures standing around the aircraft on a walkaround</Placeholder>`. It draws a dashed box at
 * a screenshot's shape with the words inside, so a reader of the dev site sees where the picture goes. The page's
 * Markdown copy leaves it out (lib/markdown.ts).
 */
export function Placeholder({ children }: { children: ReactNode }) {
  return (
    <div className="my-6 flex aspect-video items-center justify-center rounded-xl border border-dashed border-fd-muted-foreground/35 p-6 text-center text-sm text-fd-muted-foreground">
      <span>Picture to come: {children}</span>
    </div>
  )
}
