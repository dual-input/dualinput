import type { ReactNode } from "react"

/**
 * A question a reader may have on the side of the page's subject, with its answer always shown, as a page writes it:
 * `<Question title="Can I fly an aircraft without a profile?">`. It's drawn as a full-width card like a page's cards,
 * so it reads as an aside rather than as one more section. A title that holds profile text in its colors, which a
 * `title` string can't, goes in as the answer's first line in bold, and the card draws that line as its title.
 */
export function Question({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="my-6 rounded-xl border bg-fd-card p-4 text-fd-card-foreground">
      {title && <p className="not-prose mb-1 text-sm font-medium">{title}</p>}
      {/* A list after a paragraph sits as far under it as the answer does under a bold-line title, so the card's gaps match. */}
      <div className={`prose-no-margin text-sm text-fd-muted-foreground [&>p:has(+ul)]:mb-3! [&>p+ul]:mt-0! [&>p+ul>li:first-child]:mt-0! ${title ? "" : "[&>p:first-child]:mb-3! [&>p:first-child]:font-medium [&>p:first-child]:text-fd-card-foreground [&>p:first-child+*]:mt-0!"}`}>{children}</div>
    </div>
  )
}
