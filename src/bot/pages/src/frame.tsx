// What each of the bot's pages draws in: Dual Input's name over one card, a little above the middle of the browser's
// window, in the kit's dark or light palette as the author's system asks for.

import type { ReactNode } from "react"

import { cx, MarkTile, Root } from "@dualinput/ui"

export type Palette = "dark" | "light"

/** The palette the author's system asks pages for. */
export function systemPalette(): Palette {
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"
}

export function Frame({ palette, children }: { palette: Palette; children: ReactNode }) {
  return (
    <Root palette={palette} style={{ height: "100%" }}>
      <div className="flex h-full flex-col items-center overflow-auto bg-background px-5">
        {/* The space left over splits 1 to 2, so the card sits where the eye lands on a page, above the middle. */}
        <div style={{ flex: 1, minHeight: 24 }} />
        <div className="flex w-full max-w-sm shrink-0 flex-col items-center">
          <div className="mb-5 flex items-baseline text-lg font-semibold text-primary">
            <span className="mr-1.5">
              <MarkTile />
            </span>
            Dual Input
          </div>
          {/* The kit's Card draws shadcn's medium shadow, which only the light palette shows, and on a page of its own it
          read heavy (user, 2026-12-07), so this is the Card's surface with a lighter one. A page that doesn't scroll
          needs none of the layers Card adds for folding. */}
          <div className="w-full rounded-4xl bg-card px-5 py-5 text-sm text-card-foreground shadow-sm ring-1 ring-foreground/10">{children}</div>
        </div>
        <div style={{ flex: 2, minHeight: 24 }} />
      </div>
    </Root>
  )
}

/** A card's heading, and the line under it that says what it's asking or telling. */
export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <>
      <h1 className="text-base font-medium">{title}</h1>
      {children && <p className="mt-1 text-muted-foreground">{children}</p>}
    </>
  )
}

/**
 * How an outcome went, as its tile's color says, with the icons the bot's cards use where they mean the same: something
 * that failed, a submission that's live, and one that ended or a sign-in that didn't happen. A hand-off to VS Code takes
 * no tile, since there the icon drew the eye from what to do (user, 2026-12-07).
 */
const TONES = {
  failed: "bg-destructive/15 text-destructive",
  live: "bg-success/15 text-success",
  ended: "bg-muted text-muted-foreground",
}

/** A page's outcome, rather than a question to the author: a tile with its icon, over its heading and line. */
export function Outcome({ tone, icon, title, children }: { tone: keyof typeof TONES; icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <>
      <div className={cx("mb-4 flex size-10 items-center justify-center rounded-xl [&_svg]:size-5", TONES[tone])}>{icon}</div>
      <Heading title={title}>{children}</Heading>
    </>
  )
}
