// What the site says about itself, in its header and its links to the pages' source.

export const siteName = "Dual Input"

/** Where a page's source lives on GitHub, for each page's "Edit on GitHub" link. */
export const repository = {
  owner: "dual-input",
  name: "dualinput",
  branch: "main",
}

export function sourceUrl(pagePath: string): string {
  return `https://github.com/${repository.owner}/${repository.name}/blob/${repository.branch}/docs/${encodeURI(pagePath)}`
}
