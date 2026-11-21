"use client"
import { Popover, PopoverContent, PopoverTrigger } from "fumadocs-ui/components/ui/popover"
import type { ReactNode } from "react"

/**
 * A term with a dotted underline whose definition opens on hover, on a tap, since a phone has no hover, or from the
 * keyboard, since the trigger is a button.
 */
export function TermPopover({ children, term, definition, href }: { children: ReactNode; term: string; definition: string; href: string }) {
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={150}
        className="cursor-help underline decoration-fd-muted-foreground decoration-dotted underline-offset-4 hover:decoration-fd-foreground"
      >
        {children}
      </PopoverTrigger>
      <PopoverContent className="max-w-80 text-sm">
        <p className="font-medium text-fd-foreground">{term}</p>
        <p className="mt-1 text-fd-muted-foreground">{definition}</p>
        <a href={href} className="mt-2 inline-block text-xs text-fd-primary">
          In the glossary
        </a>
      </PopoverContent>
    </Popover>
  )
}
