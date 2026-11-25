"use client"
import { Popover, PopoverContent, PopoverTrigger } from "fumadocs-ui/components/ui/popover"
import type { ReactNode } from "react"

import type { ShotPicture } from "@/lib/shots"

/**
 * A place in our apps, with its icon and a dotted underline, whose picture opens on hover, on a tap, or from the
 * keyboard, as a term's definition does in TermPopover, on the same solid card. The card takes the picture's own width,
 * so the picture shows sharp, and narrows with a phone's screen, so a tab bar still shows whole.
 */
export function UiPopover({ children, icon, picture, alt, note }: { children: ReactNode; icon?: string; picture: ShotPicture; alt: string; note?: string }) {
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={150}
        data-ui-place=""
        className="cursor-help underline decoration-fd-muted-foreground decoration-dotted underline-offset-4 hover:decoration-fd-foreground"
      >
        {icon ? <span className="me-1 inline-block align-[-0.125em]" dangerouslySetInnerHTML={{ __html: icon }} /> : null}
        {children}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        style={{ width: picture.width + 18 }}
        className="min-w-0 max-w-[90vw] bg-fd-card p-2 text-fd-card-foreground shadow-md backdrop-blur-none"
      >
        <img
          src={picture.src}
          srcSet={`${picture.src} 1x, ${picture.src2x} 2x`}
          width={picture.width}
          height={picture.height}
          alt={alt}
          className="h-auto w-full rounded border"
        />
        {note ? <p className="mt-2 px-1 text-sm text-fd-muted-foreground">{note}</p> : null}
      </PopoverContent>
    </Popover>
  )
}
