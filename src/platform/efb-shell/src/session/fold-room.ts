// How much room the Session tab leaves under a list that runs past the page by less than the session card's fold,
// so the card can always fold all the way.

/**
 * The room to leave, from the room the page has, `room`, and how far past its box it runs without it, `natural`, where the
 * card folds over `range`.
 *
 * Measuring again has to settle, since the page measures after each render and renders for each new room, and React takes
 * the whole app off the screen after 50 renders in a row. The sim's engine rounds a zoomed page's heights, so the same page
 * reads a pixel longer or shorter once it has the room, and a room that followed each reading went between two sizes for
 * good, at about 1 in 10 lengths of list on a 575px-wide tablet. So the room grows at once, and shrinks, or goes, only for
 * more than that pixel (measured on MSFS 2024, 2026-12-17, record/areas/interface/log.md, "The EFB app went black").
 */
export function roomUnder(natural: number, range: number, room: number): number {
  const want = natural > (room ? 0 : 1) ? Math.max(0, Math.ceil(range - natural)) : 0
  return want === room - 1 ? room : want
}
