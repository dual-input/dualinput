import { CircleX, Info, TriangleAlert } from "lucide-react"
import type { ReactNode } from "react"

/**
 * Preflight's differences as a page explains them, each with the icon the EFB app gives its level, so a pilot finds the
 * line they're looking at by its icon and its words: `<Differences>` around `<Difference level="warning" title="Liveries
 * differ">`. The icons and colors are the app's, `LevelIcon` in src/platform/efb-shell/src/session/differences.tsx, so
 * change both together.
 */
export function Differences({ children }: { children: ReactNode }) {
  return <div className="my-6 divide-y overflow-hidden rounded-xl border bg-fd-card text-fd-card-foreground">{children}</div>
}

const ICONS = {
  error: <CircleX className="mt-0.5 size-4 shrink-0 text-fd-error" />,
  // The app's own amber, which only the dark palette names, with Fumadocs' amber for the light one.
  warning: <TriangleAlert className="mt-0.5 size-4 shrink-0 text-[var(--warning,var(--color-fd-warning))]" />,
  info: <Info className="mt-0.5 size-4 shrink-0 text-fd-muted-foreground" />,
}

export function Difference({ level, title, children }: { level: keyof typeof ICONS; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 px-4 py-3">
      {ICONS[level]}
      <div className="min-w-0">
        <p className="not-prose mb-1 text-sm font-medium">{title}</p>
        <div className="prose-no-margin text-sm text-fd-muted-foreground">{children}</div>
      </div>
    </div>
  )
}
