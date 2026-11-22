import { ChevronRight, Plus } from "lucide-react"
import Link from "next/link"
import type { ReactNode } from "react"

import { byMaker, maturityLabel, supportedAircraft, type SupportedAircraft as Aircraft } from "@/lib/aircraft"

/**
 * The supported aircraft, as a page writes it: `<SupportedAircraft href="/profile-authors">Missing an
 * aircraft?</SupportedAircraft>`. A list of rows rather than a grid of cards, so it stays readable at 50 aircraft,
 * each maker's aircraft under the maker's name. The page's words, with the link, close the list as a row of its own,
 * drawn as the slot a new aircraft would fill, so a pilot who doesn't find theirs meets the way to add it right there.
 */
export function SupportedAircraft({ href, children }: { href?: string; children?: ReactNode }) {
  return (
    <div className="not-prose my-6 overflow-hidden rounded-xl border bg-fd-card text-fd-card-foreground">
      {byMaker(supportedAircraft).map(([maker, aircraft]) => (
        <section key={maker} className="border-b last:border-b-0">
          <p className="bg-fd-muted px-4 py-1.5 text-xs font-medium text-fd-muted-foreground">{maker}</p>
          <ul>
            {aircraft.map((entry) => (
              <li key={entry.name} className="flex items-center justify-between gap-4 border-t px-4 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{entry.name}</p>
                  {entry.authors && <p className="text-xs text-fd-muted-foreground">Profile by {entry.authors}</p>}
                </div>
                <Maturity maturity={entry.maturity} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {href && children && (
        <Link
          href={href}
          className="group flex items-center gap-3 px-4 py-3 text-sm text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground"
        >
          <span className="relative flex size-6 shrink-0 items-center justify-center rounded-full border border-dashed border-fd-primary/60 text-fd-primary">
            <span aria-hidden className="add-aircraft-ring absolute inset-0 rounded-full border border-fd-primary" />
            <Plus className="size-3.5" />
          </span>
          <span className="min-w-0 flex-1 [&_p]:m-0">{children}</span>
          <ChevronRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  )
}

/**
 * The maturity as the EFB app's badge draws it, so a pilot meets the same mark in the docs and in the sim: Stable
 * filled gray, Experimental outlined. The app's `maturityBadge` in src/platform/efb-shell/src/session/aircraft-picker.tsx
 * picks those two variants of the UI kit's Badge (src/packages/ui/src/marks.tsx), whose classes this copies under
 * Fumadocs' names for the same colors, so change this when either changes.
 */
function Maturity({ maturity }: { maturity: Aircraft["maturity"] }) {
  const variant = maturity === "stable" ? "border-transparent bg-fd-secondary text-fd-secondary-foreground" : "border-fd-border text-fd-foreground"
  return (
    <span className={`inline-flex h-5 shrink-0 items-center justify-center whitespace-nowrap rounded-3xl border px-2 py-0.5 text-xs font-medium ${variant}`}>
      {maturityLabel(maturity)}
    </span>
  )
}
