// The bot's three pages, as the Worker answers their addresses: a few lines of HTML that load the
// pages' script and stylesheet, which the pages' build puts in public/pages/ and Cloudflare serves,
// and carry the page's data for React to draw from (record/areas/profiles/09-getting-and-submitting.md,
// "The bot's pages").

import type { PageData } from "./page-data.ts"

/**
 * The page with `data` in it. Before the script draws, the page shows the kit's background, dark
 * or light as the author's system asks, so it doesn't flash white: `colors.background` and
 * `lightColors.background` in src/packages/ui/palette/palette.ts name the same colors, so change
 * them together.
 */
export function page(data: PageData): Response {
  // A `<` in the data would let a name like `</script>` end the script early, so each is escaped.
  const json = JSON.stringify(data).replace(/</g, "\\u003c")
  const html =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>Dual Input</title><link rel="stylesheet" href="/pages/app.css">` +
    `<style>html,body,#page{height:100%;margin:0}body{background:#0a0a0a}@media (prefers-color-scheme: light){body{background:#ffffff}}</style>` +
    `</head><body><div id="page"></div><script id="data" type="application/json">${json}</script><script src="/pages/app.js"></script></body></html>`
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })
}
