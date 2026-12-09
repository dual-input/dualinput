import { PenLine } from "lucide-react"
import type { ReactNode } from "react"

/** What a page we haven't written yet says, unless it says what's still to come itself. */
const COMING_SOON = "We're still writing this page."

/**
 * Holds a page we haven't written yet, `<ComingSoon />`, or the rest of a page with a section written,
 * `<ComingSoon>The rest of this page is coming soon.</ComingSoon>`. It draws a dashed box, as a picture still to come
 * does, with a pen in a round badge in the docs' amber, `<Caution />`'s (components/caution.tsx), so it reads as part
 * of the page and not as a notice. `not-prose` keeps the page's paragraph margins out, so the badge, the heading, and
 * the line sit close together in the box's room. The page's Markdown copy writes it as "Coming soon." and any words it
 * was given (lib/markdown.ts).
 */
export function ComingSoon({ children }: { children?: ReactNode }) {
  return (
    <div className="not-prose my-8 flex flex-col items-center rounded-2xl border border-dashed border-fd-muted-foreground/35 px-6 py-14 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--warning,var(--color-fd-warning))_15%,transparent)] text-[var(--warning,var(--color-fd-warning))]">
        <PenLine className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-base font-semibold text-fd-foreground">Coming soon</p>
      <p className="mt-0.5 text-sm text-fd-muted-foreground">{children ?? COMING_SOON}</p>
    </div>
  )
}
