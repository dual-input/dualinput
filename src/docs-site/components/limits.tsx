import { ChevronRight } from "lucide-react"
import Link from "next/link"
import type { ReactNode } from "react"

import { pages } from "@/lib/source"

/**
 * Known limits as rows a pilot scans for the thing they wanted to do: `<Limits>` around `<Limit title="Multiplayer has
 * to be off" href="/pilots">`. A row with an `href` links its whole width to the page that explains it, and names that
 * page beside its arrow, so a reader knows where it leads before they select it; its line under the title then holds
 * plain words, never a link of its own. The box is the one Preflight's differences use, in components/differences.tsx,
 * so the two read as one family.
 */
export function Limits({ children }: { children: ReactNode }) {
  return <div className="my-6 divide-y overflow-hidden rounded-xl border bg-fd-card text-fd-card-foreground">{children}</div>
}

export function Limit({ title, href, children }: { title: string; href?: string; children?: ReactNode }) {
  // On a phone the page's name goes under the row's words, since beside them it squeezes them to a few per line.
  const target = href ? (
    <span className="flex shrink-0 items-center gap-1 text-xs text-fd-muted-foreground">
      {pageTitle(href)}
      <ChevronRight className="size-4" />
    </span>
  ) : null
  const words = (
    <div className="min-w-0 flex-1">
      <p className="not-prose text-sm font-medium">{title}</p>
      {children ? <div className="prose-no-margin mt-1 text-sm text-fd-muted-foreground">{children}</div> : null}
      {target ? <div className="mt-1.5 sm:hidden">{target}</div> : null}
    </div>
  )
  if (!href) return <div className="flex gap-3 px-4 py-3">{words}</div>
  return (
    <Link href={href} className="not-prose flex items-center gap-3 px-4 py-3 text-fd-card-foreground no-underline transition-colors hover:bg-fd-accent">
      {words}
      <div className="hidden sm:flex">{target}</div>
    </Link>
  )
}

/** The title of the page an `href` such as "/pilots/what-syncs#displays" opens, which fails the build when no page has it. */
function pageTitle(href: string): string {
  const url = href.split("#")[0]
  const page = pages.getPages().find((p) => p.url === url)
  if (!page) throw new Error(`<Limit href="${href}"> names no page in docs/`)
  return page.data.title
}
