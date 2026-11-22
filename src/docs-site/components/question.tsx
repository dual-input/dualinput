import type { ReactNode } from "react"

/**
 * A question a reader may have on the side of the page's subject, with its answer always shown, as a page writes it:
 * `<Question title="Can I fly an aircraft without a profile?">`. It's drawn as a full-width card like a page's cards,
 * so it reads as an aside rather than as one more section.
 */
export function Question({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="my-6 rounded-xl border bg-fd-card p-4 text-fd-card-foreground">
      <p className="not-prose mb-1 text-sm font-medium">{title}</p>
      <div className="prose-no-margin text-sm text-fd-muted-foreground">{children}</div>
    </div>
  )
}
