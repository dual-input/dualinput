// The look of an island in the extension's webviews, the Dual Input panel's, the Sync log's, and the Testing panel's, which
// all draw their islands from here so they match.

/**
 * An island: our own background, so our colors read the same in any theme, with the corners VS Code gives its own panels,
 * `panels.cornerRadius`, whose default is `cornerRadius.large`, 8px (read in VS Code 1.148.0,
 * out/vs/workbench/workbench.desktop.main.js), so an island inside VS Code's card has the card's corners.
 */
export const ISLAND = "rounded-[8px] bg-background"

/**
 * An island cut into pieces: a head, such as a tool's title or the Sync log's filter, over the rest, and a foot, such as
 * the picker's button, under it. Every divider in these webviews is such a cut, 1px between two pieces, which shows
 * VS Code's color behind the view, as the gap between islands does, where a drawn line would add one more color over the
 * theme's (user, 2026-11-27). So each piece paints our background and the island around them paints nothing. A piece
 * whose ends fade as it scrolls paints on a wrapper, since the fade would take its background with it.
 */
export const HEAD = "rounded-t-[8px] bg-background"
/** A piece between an island's head and its foot. */
export const PIECE = "bg-background"
export const FOOT = "rounded-b-[8px] bg-background"
/** The cut, on the piece under it. */
export const CUT = "mt-px"

/**
 * A head's line, 44px in every island: the Sync log's filter field and the space it keeps around it, which leaves a
 * tool's title as much room above and below as at its left.
 */
export const HEAD_LINE = "flex h-11 shrink-0 items-center"

/**
 * The inset around a view's islands, on every side, and the gap between them: VS Code's own between its cards,
 * `panels.spacing`, whose default is `spacing.size40`, 4px (read in the same file).
 */
export const INSET = "p-1"
export const GAP = "mt-1"

/**
 * A slim scrollbar for a long list in the bottom panel, the Sync log's or the Testing panel's. The Dual Input panel's
 * islands scroll with fades alone, but 10,000 rows need a bar to find your place, so the list gets a rounded thumb at
 * 30% of the muted color in a clear 10px gutter, brighter under the pointer, with no buttons. Windows draws a wide bar
 * with arrows, and Chromium on Windows keeps small arrows even under the standard `scrollbar-width: thin`, which also
 * overrides these rules, so this styles ::-webkit-scrollbar alone. A webkit thumb repaints only on its own events, not
 * on a hover of the list, so it shows faintly all along rather than on hover (fsc-editor, src/renderer/src/index.css,
 * `.scrollbar-overlay`). It stays out of the kit, whose classes reach the sim's pages too, since Coherent GT is untested
 * on a scrollbar's thumb and track.
 */
export const THIN_SCROLLBAR =
  "[&::-webkit-scrollbar]:w-2.5 [&::-webkit-scrollbar-button]:hidden [&::-webkit-scrollbar-corner]:bg-transparent [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border-2 [&::-webkit-scrollbar-thumb]:border-solid [&::-webkit-scrollbar-thumb]:border-transparent [&::-webkit-scrollbar-thumb]:bg-muted-foreground/30 [&::-webkit-scrollbar-thumb]:bg-clip-content [&::-webkit-scrollbar-thumb:hover]:bg-muted-foreground/50"
