import { Step, Steps } from "fumadocs-ui/components/steps"
import defaultComponents from "fumadocs-ui/mdx"
import type { MDXComponents } from "mdx/types"

import { Shot } from "@/components/shot"
import { GlossaryList, Term } from "@/components/term"
import { Ui } from "@/components/ui"

/** What a page in docs/ can use: Fumadocs' components, and ours, which docs-writing.md describes. */
export function mdxComponents(overrides?: MDXComponents) {
  return { ...defaultComponents, Steps, Step, Shot, Term, Ui, GlossaryList, ...overrides } satisfies MDXComponents
}
