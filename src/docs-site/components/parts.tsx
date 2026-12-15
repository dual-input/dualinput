import { Children, type ReactNode } from "react"

/**
 * A code block with its pieces explained right under it, in one frame, so a reader never goes back to the code to find
 * what a sentence is about (user, 2026-12-15): `<Parts>` around a code block, then a `<Part>` for each piece, whose
 * first line is the piece as the code has it, in its color, `` `:1{:.name}` ``, and whose lines after it say what it is.
 * The pieces sit in a column as wide as the widest one, so their explanations line up.
 */
export function Parts({ children }: { children: ReactNode }) {
  return (
    // The code block's own frame goes, since this one holds it, and its rows' line divides it from the pieces.
    <div className="my-6 overflow-hidden rounded-xl border sm:grid sm:grid-cols-[fit-content(45%)_1fr] [&>figure]:col-span-2 [&>figure]:my-0 [&>figure]:rounded-none [&>figure]:border-0 [&>figure]:shadow-none">
      {children}
    </div>
  )
}

/** One piece of the code above, and what it is, beside it, or under it on a narrow screen. */
export function Part({ children }: { children: ReactNode }) {
  // MDX hands over the piece as the first paragraph, and its explanation as the rest.
  const [piece, ...rest] = Children.toArray(children).filter((child) => !(typeof child === "string" && !child.trim()))
  return (
    <div className="col-span-2 grid gap-x-6 gap-y-1 border-t px-4 py-3 text-sm sm:grid-cols-subgrid">
      {/* The piece drops inline code's box, so it looks as it does in the code above. */}
      <div className="[&>p]:my-0 [&_code]:border-0! [&_code]:bg-transparent! [&_code]:p-0! [&_code]:text-[0.8125rem]!">{piece}</div>
      <div className="prose-no-margin">{rest}</div>
    </div>
  )
}
