import { Check as CheckIcon } from "lucide-react"

/**
 * A green check mark for a table cell that answers yes, as in `| Active pause | | <Check /> |`, so a reader scans a
 * column of marks rather than a column of words. It centers itself in its cell, since a table a page writes as HTML
 * has no column alignment to give it. A screen reader reads it as "Yes", and the page's Markdown copy prints
 * "Yes" (lib/markdown.ts). The green is the apps' success color, which only the dark palette names, with Fumadocs' green
 * for the light one, as `Difference`'s amber does.
 */
export function Check() {
  return (
    <>
      <CheckIcon aria-hidden className="mx-auto block size-4 text-[var(--success,var(--color-fd-success))]" strokeWidth={3} />
      <span className="sr-only">Yes</span>
    </>
  )
}
