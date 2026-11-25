import type { ReactNode } from "react"

/**
 * A table cell that spans several rows and columns, so one answer can stand for a block of rows, as What syncs' table
 * says "Depends on the profile" once for the controls a profile decides. Markdown can't merge cells, so a page writes
 * that table as HTML, with `<Merged rows={2} cols={2}>Depends on the profile</Merged>` in the first row the block
 * covers, and leaves the covered cells out of the rows below. The page's Markdown copy prints it as a plain `<td>` with
 * the same spans (lib/markdown.ts).
 */
export function Merged({ rows = 1, cols = 1, children }: { rows?: number; cols?: number; children: ReactNode }) {
  return (
    <td rowSpan={rows} colSpan={cols} className="text-center align-middle text-fd-muted-foreground">
      {children}
    </td>
  )
}
