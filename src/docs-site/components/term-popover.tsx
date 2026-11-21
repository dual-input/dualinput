"use client"
import { Popover, PopoverContent, PopoverTrigger } from "fumadocs-ui/components/ui/popover"
import type { ReactNode } from "react"

/**
 * A term with a dotted underline whose definition opens on hover, on a tap, since a phone has no hover, or from the
 * keyboard, since the trigger is a button. Fumadocs' popover is see-through and blurred, and as wide as what opened it,
 * which suits its menus; a definition sits over text, so it takes the solid surface of the cards Fumadocs draws on the
 * page, at a width of its own.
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
      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-72 min-w-0 max-w-[90vw] bg-fd-card p-3 text-fd-card-foreground shadow-md backdrop-blur-none"
      >
        <p className="font-medium">{term}</p>
        <p className="mt-1 text-fd-muted-foreground">{definition}</p>
        <a href={href} className="mt-2 inline-block text-xs font-medium text-fd-primary hover:underline">
          In the glossary
        </a>
      </PopoverContent>
    </Popover>
  )
}
