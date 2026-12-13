import { LinkIcon } from "lucide-react"
import { Children, type ReactNode } from "react"

/**
 * A list of a profile's fields to look up, as a dictionary lists words, so a page of them needs neither a heading for
 * each nor a table whose cells can't hold an example: `<Fields>` around `<Field id="owner" takes="pilot_flying or
 * shared">`, whose first line is the field's name in its color, `` `owner{:.field}` ``, and whose lines after it explain
 * it. The name stands alone, since a name shown with a value read as an example of neither. Names sit in a column of
 * their own and explanations in a second, so a reader runs an eye down the names to find one, as down a dictionary's,
 * and a frame around them keeps the fields together as one list. The page's Markdown copy writes each field as its
 * lines (lib/markdown.ts).
 */
export function Fields({ children }: { children: ReactNode }) {
  return <div className="my-8 divide-y overflow-hidden rounded-xl border">{children}</div>
}

/**
 * One field: its name, what it takes, and "required" for a field every entry needs, then what it does, beside it, or
 * under it on a narrow screen. `id` is the anchor another page links to, as `/profile-authors/other-fields#owner`, and
 * pointing at the field shows a link to it, as a heading does.
 */
export function Field({ id, takes, required, children }: { id?: string; takes?: string; required?: boolean; children: ReactNode }) {
  // MDX hands over the field's name as the first paragraph, and its explanation as the rest.
  const [name, ...rest] = Children.toArray(children).filter((child) => !(typeof child === "string" && !child.trim()))
  return (
    <div id={id} className="group grid scroll-m-28 gap-x-8 gap-y-2 px-5 py-5 transition-colors hover:bg-fd-muted/40 sm:grid-cols-[9.5rem_1fr]">
      <div>
        <div className="flex items-center gap-1.5">
          {/* The name drops inline code's box and takes a heading's weight, since inline code's size made it the
              smallest thing on the page. */}
          <div className="[&>p]:my-0 [&_code]:border-0! [&_code]:bg-transparent! [&_code]:p-0! [&_code]:text-base! [&_code]:font-semibold!">{name}</div>
          {id && (
            <a href={`#${id}`} aria-label="Link to this field" className="text-fd-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100">
              <LinkIcon className="size-3.5" />
            </a>
          )}
        </div>
        {/* "required" stays as quiet as what the field takes, since it's a detail beside the field, not its point. */}
        <div className="mt-1 text-xs text-fd-muted-foreground">{[takes, required && "required"].filter(Boolean).join(" · ")}</div>
      </div>
      {/* The explanation's values drop inline code's box too, so they don't compete with the names. */}
      <div className="prose-no-margin [&_code]:border-0! [&_code]:bg-transparent! [&_code]:p-0!">{rest}</div>
    </div>
  )
}
