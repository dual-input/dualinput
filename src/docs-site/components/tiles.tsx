import Link from "fumadocs-core/link"
import { Bot } from "lucide-react"
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react"

import { Chat } from "@/components/chat"
import { Photo } from "@/components/photo"
import { Placeholder } from "@/components/placeholder"
import { Shot } from "@/components/shot"

/**
 * A process as numbered tiles, one step to a tile, for a page that shows a whole process before any page teaches it,
 * such as the profile authors' What to expect. Each `<Tile title="…">` takes the step's words, and the `<Shot>`s,
 * `<Photo>`s, `<Chat>`s, and `<Placeholder>`s among them go to the tile's right, stacked, reaching its right and bottom edges, so each
 * picture's `<Shot>` takes crop="corner". A tile shows at most 583 by 200 CSS pixels of it, when the tiles stack under
 * the `sm` breakpoint, so the `<Shot>` also takes size="600 200", which stops the crop there, and its file holds no
 * part of the window a reader can't see. `<Tile badge="ai" href="…">` sets a tile apart from the steps, as the
 * other way through them, with a robot, the icon the extension's MCP server island shows, in Claude's orange in place
 * of its number, since few readers know MCP's own icon (user, 2026-12-06), and links the whole tile.
 */
export function Tiles({ children }: { children: ReactNode }) {
  const tiles = Children.toArray(children).filter(isValidElement) as ReactElement<TileProps>[]
  return <ol className="not-prose mt-6 mb-8 flex list-none flex-col gap-4 p-0">{tiles.map((tile, i) => cloneElement(tile, { n: i + 1 }))}</ol>
}

interface TileProps {
  title: string
  /** A robot in place of the step's number, for the tile on AI tools. */
  badge?: "ai"
  /** Where the whole tile links, with an arrow after its title. */
  href?: string
  /** The step's number, which `<Tiles>` gives each tile from its place. */
  n?: number
  children?: ReactNode
}

export function Tile({ title, badge, href, n, children }: TileProps) {
  const parts = Children.toArray(children)
  const isPicture = (part: ReactNode) => isValidElement(part) && (part.type === Shot || part.type === Photo || part.type === Chat || part.type === Placeholder)
  const pictures = parts.filter(isPicture)
  const words = parts.filter((part) => !isPicture(part))
  const body = (
    <>
      <div className="flex flex-col gap-1.5 p-6">
        {badge === "ai" ? (
          <span className="mb-2 flex size-7 items-center justify-center rounded-full bg-[#D97757]/20 text-[#D97757]">
            <Bot className="size-4" aria-label="AI tool" role="img" />
          </span>
        ) : (
          <span className="mb-2 flex size-7 items-center justify-center rounded-full bg-fd-primary/15 text-sm font-semibold text-fd-primary">{n}</span>
        )}
        <h3 className="text-base font-semibold text-fd-foreground">
          {title}
          {href ? <span className="ml-2 inline-block text-fd-muted-foreground transition-transform group-hover:translate-x-1">→</span> : null}
        </h3>
        <div className="text-sm leading-relaxed text-fd-muted-foreground [&_p]:my-0 [&_p+p]:mt-2 [&_strong]:font-semibold [&_strong]:text-fd-foreground">
          {words}
        </div>
      </div>
      {pictures.length > 0 ? (
        <div
          className={[
            "flex h-56 flex-col gap-3 pt-6 pl-6 sm:pl-0",
            // A picture shows at its own size from its top-left corner, so the part a step shows sits at the corner, its
            // text as sharp as the app's, and the rest runs off the tile's edges. Filling the column would blur a
            // small crop by enlarging it.
            "[&>*]:min-h-0 [&>*]:flex-1 [&>*]:overflow-hidden [&_figure]:my-0 [&_figure_img]:h-auto [&_figure_img]:w-auto [&_figure_img]:max-w-none [&_figure_img]:rounded-none [&_figure_img]:rounded-tl-lg [&_figure_img]:border-0 [&_figure_img]:border-t [&_figure_img]:border-l",
            "[&>div]:my-0 [&>div]:aspect-auto [&>div]:rounded-none [&>div]:rounded-tl-lg [&>div]:border-r-0 [&>div]:border-b-0",
          ].join(" ")}
        >
          {pictures}
        </div>
      ) : null}
    </>
  )
  const tile = "grid overflow-hidden rounded-2xl bg-fd-muted/50 sm:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
  return (
    <li>
      {href ? (
        <Link href={href} className={`group ${tile} transition-colors hover:bg-fd-muted`}>
          {body}
        </Link>
      ) : (
        <div className={tile}>{body}</div>
      )}
    </li>
  )
}
