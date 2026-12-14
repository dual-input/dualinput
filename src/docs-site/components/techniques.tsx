import { Heading } from "fumadocs-ui/components/heading"
import { Construction, Lightbulb } from "lucide-react"
import type { ReactNode } from "react"

/**
 * Advanced techniques' problems and the ways that solved them, so a reader skimming the page tells a problem from its
 * techniques at a glance, and one problem can hold several techniques without a heading of the page's for each, which
 * made the page read messier (user, 2026-12-14). `<Problem>` boxes the problem under its label and a roadblock, and each
 * `<Technique title="Hold its timeout">` after it sets one way apart with a light bulb and a rule down its left, in
 * yellow, since the site's blue marks everything else. The page's Markdown copy writes each under its label in bold
 * (lib/markdown.ts).
 */
export function Problem({ children }: { children: ReactNode }) {
  return (
    <div className="my-6 rounded-xl border bg-fd-card p-4 text-fd-card-foreground">
      {/* The label takes its sign's gray, so it reads as a label and the problem's own words stand out under it. */}
      <p className="not-prose flex items-center gap-3 font-medium text-fd-muted-foreground">
        <Construction aria-hidden className="size-4 shrink-0" />
        Problem
      </p>
      {/* The text lines up under the label's word, past the 16px sign and the 12px gap. */}
      <div className="prose-no-margin mt-1 ps-7">{children}</div>
    </div>
  )
}

/**
 * A technique's title is a heading with an anchor of its own, made from its words as a section heading's is, so a
 * reader can link someone straight to one way of solving a problem; `id` gives another where two techniques on a page
 * share a title. Fumadocs' Heading draws the link and the copy button a section heading has.
 */
export function Technique({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <div className="my-6">
      <div className="not-prose flex items-center gap-3">
        <Lightbulb aria-hidden className="size-4 shrink-0 text-yellow-600 dark:text-yellow-400" />
        <Heading as="h3" id={id ?? slugOf(title)} className="m-0 text-base font-medium">
          {title}
        </Heading>
      </div>
      {/* The rule runs down from the bulb's middle, 8px into its 16px, less half the rule's 2px. */}
      <div className="prose-no-margin ms-[7px] mt-2 border-s-2 border-yellow-600/30 ps-[19px] dark:border-yellow-400/30">{children}</div>
    </div>
  )
}

/** "Hold its timeout" becomes `hold-its-timeout`, as a section heading's anchor is made from its words. */
function slugOf(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}
