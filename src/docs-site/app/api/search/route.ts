import { createFromSource } from "fumadocs-core/search/server"

import { pages } from "@/lib/source"

// Written once, at build time, as the index the reader's browser searches.
export const revalidate = false

export const { staticGET: GET } = createFromSource(pages, { language: "english" })
