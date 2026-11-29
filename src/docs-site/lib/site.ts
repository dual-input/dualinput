// What the site says about itself, in its header and its links to the pages' source.

export const siteName = "Dual Input"

/** The docs' own name, which each page's title in the browser's tab and each link's preview carry, as "Who flies | Dual Input Docs". */
export const docsName = `${siteName} Docs`

/**
 * Where the site is served, which link previews, canonical addresses, and the sitemap give in full. The `routes` in
 * src/docs-site/wrangler.jsonc name the same host, so change both together.
 */
export const siteUrl = "https://docs.dualinput.app"

/** The pictures prepare.ts writes for the site to serve, by their path on it. */
export const siteImages = {
  favicon: "/generated/favicon.ico",
  /** The app's icon, square, which a doc page's link preview shows small beside its words. */
  icon: { url: "/generated/icon.png", width: 512, height: 512 },
  /** The repository's social preview, which the home page's link preview shows large. */
  preview: { url: "/generated/social-preview.png", width: 1280, height: 640 },
}

/** Where a page's source lives on GitHub, for each page's "Edit on GitHub" link. */
export const repository = {
  owner: "dual-input",
  name: "dualinput",
  branch: "main",
}

export function sourceUrl(pagePath: string): string {
  return `https://github.com/${repository.owner}/${repository.name}/blob/${repository.branch}/docs/${encodeURI(pagePath)}`
}
