import { Card as FumadocsCard, Cards as FumadocsCards, type CardProps } from "fumadocs-ui/components/card"
import { Step, Steps } from "fumadocs-ui/components/steps"
import defaultComponents from "fumadocs-ui/mdx"
import type { MDXComponents } from "mdx/types"
import { type ComponentProps, createElement } from "react"

import { Difference, Differences } from "@/components/differences"
import { Question } from "@/components/question"
import { Shot } from "@/components/shot"
import { SupportedAircraft } from "@/components/supported-aircraft"
import { GlossaryList, Term } from "@/components/term"
import { Ui } from "@/components/ui"
import { iconOf } from "@/lib/icons"

/** A page names a card's icon, as `icon="Plane"`, since a page in docs/ imports nothing. */
function Card({ icon, ...props }: CardProps) {
  return <FumadocsCard icon={typeof icon === "string" ? createElement(iconOf(icon)) : icon} {...props} />
}

/**
 * A group of cards, each card's icon in the site's accent color. `<Cards optional>` draws its cards with a dashed
 * border, a shade darker than the site's faint one so the dashes show, on no background, with plain icons, so a page
 * can set what's recommended apart from what's required.
 */
function Cards({ optional, className, ...props }: ComponentProps<"div"> & { optional?: boolean }) {
  return (
    <FumadocsCards
      className={[
        optional
          ? "[&_[data-card]]:border-dashed [&_[data-card]]:border-fd-muted-foreground/35 [&_[data-card]]:bg-transparent"
          : "[&_[data-card]>div:first-child]:border-fd-primary/30 [&_[data-card]>div:first-child]:bg-fd-primary/10 [&_[data-card]>div:first-child]:text-fd-primary",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  )
}

/** What a page in docs/ can use: Fumadocs' components, and ours, which docs-writing.md describes. */
export function mdxComponents(overrides?: MDXComponents) {
  return {
    ...defaultComponents,
    Card,
    Cards,
    Difference,
    Differences,
    Steps,
    Step,
    Shot,
    Term,
    Ui,
    GlossaryList,
    Question,
    SupportedAircraft,
    ...overrides,
  } satisfies MDXComponents
}
