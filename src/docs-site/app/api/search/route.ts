import { createFromSource } from "fumadocs-core/search/server"

import { withoutRoles } from "@/lib/profile-code"
import { pages } from "@/lib/source"

// Written once, at build time, as the index the reader's browser searches.
export const revalidate = false

// Each page's index as Fumadocs builds it by default, from the Markdown the page holds, which keeps the role a page gives
// a piece of profile text, as `variants:{:.field}`, so the index drops it from each result's words.
export const { staticGET: GET } = createFromSource(pages, {
  language: "english",
  buildIndex: (page) => {
    const { headings, contents } = page.data.structuredData
    return {
      id: page.url,
      url: page.url,
      title: page.data.title,
      description: page.data.description,
      structuredData: {
        headings: headings.map((heading) => ({ ...heading, content: withoutRoles(heading.content) })),
        contents: contents.map((content) => ({ ...content, content: withoutRoles(content.content) })),
      },
    }
  },
})
