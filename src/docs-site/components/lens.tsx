import { Funnel, Play, Plus, SquareMousePointer } from "lucide-react"
import type { ReactNode } from "react"

/** The icons the profile extension's lenses show, as VS Code's `$(add)`, `$(play)`, `$(inspect)`, and `$(filter)`. */
const ICONS = { add: Plus, play: Play, inspect: SquareMousePointer, filter: Funnel }

/**
 * A lens of the profile extension's, the gray line VS Code draws above a line of the profile, set in a sentence as
 * `<Lens icon="add">Add &lt;your aircraft&gt;</Lens>`: its icon and words in the gray of VS Code's lenses, framed as
 * inline code is, so a reader finds the words above the line. It's text rather than a screenshot, since a lens's small
 * words blur when a picture of them grows to a sentence's height, and a picture would show one aircraft's name where
 * the reader's own shows (user, 2026-12-07). The page's Markdown copy writes its words in bold (lib/markdown.ts).
 */
export function Lens({ icon, children }: { icon: keyof typeof ICONS; children: ReactNode }) {
  const Icon = ICONS[icon]
  return (
    <span className="inline-flex items-center gap-1 rounded-md border bg-fd-muted px-1.5 align-[-0.1em] text-[0.875em] leading-[1.6] text-fd-muted-foreground">
      <Icon aria-hidden className="size-[1em]" strokeWidth={1.75} />
      {children}
    </span>
  )
}
