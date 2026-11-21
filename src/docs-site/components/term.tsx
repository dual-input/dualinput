import type { ReactNode } from "react"

import { TermPopover } from "@/components/term-popover"
import { glossary, lookUp } from "@/lib/glossary"

/**
 * A glossary term, as a page writes it: `<Term>core</Term>`, or `<Term of="core">cores</Term>` where the words differ
 * from the term. A term the glossary lacks fails the build.
 */
export function Term({ children, of }: { children: ReactNode; of?: string }) {
  const word = of ?? (typeof children === "string" ? children : "")
  if (!word) throw new Error("A <Term> whose words aren't plain text names its entry with of=\"…\"")
  const entry = lookUp(word)
  return (
    <TermPopover term={entry.term} definition={entry.definition} href={`/glossary#${entry.id}`}>
      {children}
    </TermPopover>
  )
}

/** Every term and its definition, for the glossary page, each with an anchor that <Term>'s link opens. */
export function GlossaryList() {
  return (
    <dl>
      {glossary().map((entry) => (
        <div key={entry.id} id={entry.id} className="scroll-mt-24">
          <dt className="font-medium">{entry.term}</dt>
          <dd className="mb-4 ms-0">{entry.definition}</dd>
        </div>
      ))}
    </dl>
  )
}
