"use client"
import { CircleHelp } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "fumadocs-ui/components/ui/popover"
import type { ReactNode } from "react"

/**
 * A small question mark after a few words, whose note opens on hover, on a tap, or from the keyboard, as a term's
 * definition does, on the same solid card: `Set in one go <Hint>If an aircraft needs…</Hint>`. It holds the why
 * behind a short cell or line, for the reader who wants it, where the sentence itself would grow too long. The page's
 * Markdown copy prints the note in parentheses (lib/markdown.ts).
 */
export function Hint({ children }: { children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger openOnHover delay={150} aria-label="More about this" className="relative -top-px ms-1 inline-flex cursor-help align-middle text-fd-muted-foreground hover:text-fd-foreground">
        <CircleHelp aria-hidden className="size-[1.1em]" />
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-72 min-w-0 max-w-[90vw] bg-fd-card p-3 text-sm text-fd-muted-foreground shadow-md backdrop-blur-none">
        {children}
      </PopoverContent>
    </Popover>
  )
}
