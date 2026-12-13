import { Children, type ReactNode } from "react"

/**
 * A list of a profile's fields to look up, as a dictionary lists words, so a page of them needs neither a heading for
 * each nor a table whose cells can't hold an example: `<Fields>` around `<Field id="owner">`, whose first line is the
 * field as an author writes it, `` `owner: pilot_flying{:.line}` ``, and whose lines after it explain it. A divider
 * between fields keeps a short one from looking lost and a long one from crowding the next, as Stripe's and Mintlify's
 * parameter lists do. The page's Markdown copy writes each field as its lines (lib/markdown.ts).
 */
export function Fields({ children }: { children: ReactNode }) {
  return <div className="my-6 divide-y border-y">{children}</div>
}

/**
 * One field: its line, with "Required" beside it for a field every entry needs, then what it does. `id` is the anchor
 * another page links to, as `/profile-authors/other-fields#owner`.
 */
export function Field({ id, required, children }: { id?: string; required?: boolean; children: ReactNode }) {
  // MDX hands over the field's line as the first paragraph, and its explanation as the rest.
  const [line, ...rest] = Children.toArray(children).filter((child) => !(typeof child === "string" && !child.trim()))
  return (
    <div id={id} className="scroll-m-28 py-4">
      <div className="flex flex-wrap items-center gap-2 [&>p]:my-0">
        {line}
        {required && <span className="rounded-md border px-1.5 py-0.5 text-xs font-medium text-fd-muted-foreground">Required</span>}
      </div>
      {rest.length > 0 && <div className="prose-no-margin mt-2">{rest}</div>}
    </div>
  )
}
