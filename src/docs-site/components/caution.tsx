import { TriangleAlert } from "lucide-react"

/**
 * An amber warning sign at the start of a sentence a reader should watch out for, as in `<Caution /> Avoid turning…`.
 * It's the lightest mark the docs have: it catches the eye without a box, and keeps the sentence in its paragraph. The
 * sign and its amber are `Difference`'s warning's (components/differences.tsx). A screen reader reads it as "Caution:",
 * and the page's Markdown copy prints that (lib/markdown.ts).
 */
export function Caution() {
  return (
    <>
      <TriangleAlert aria-hidden className="me-1.5 inline-block size-4 align-[-0.15em] text-[var(--warning,var(--color-fd-warning))]" />
      <span className="sr-only">Caution: </span>
    </>
  )
}
