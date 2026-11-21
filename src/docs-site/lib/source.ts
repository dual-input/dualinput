// The pages in docs/, and the front matter every page carries, which docs-writing.md's "Before drafting" asks for.
import fs from "node:fs"
import path from "node:path"

import { llms, loader } from "fumadocs-core/source"
import { metaSchema, pageSchema } from "fumadocs-core/source/schema"
import { defineDocs } from "fumadocs-mdx/macro"
import { z } from "zod"

import { forAssistants } from "./markdown.ts"
import { ROOT } from "./paths.ts"

/**
 * A page lists the record's documents, the code, and the vendor pages it restates, so a change to one of them finds
 * the page by searching docs/ for its path. A path that no longer exists fails the build, since the page it names is
 * then restating something that moved or went.
 */
const source = z.string().refine((s) => /^https?:\/\//.test(s) || fs.existsSync(path.join(ROOT, s.split("#")[0])), {
  message: "names a path the repository doesn't have",
})

const page = pageSchema.extend({
  reader: z.enum(["pilot", "profile-author", "developer", "anyone"]),
  level: z.enum(["new", "experienced", "any"]),
  need: z.string().min(1),
  sources: z.array(source),
})

const docs = defineDocs({
  dir: "../../docs",
  docs: {
    // docs/ also holds the screenshots' gallery, a README.md, which isn't a page.
    files: ["**/*.mdx"],
    schema: page,
    postprocess: { includeProcessedMarkdown: true },
  },
  meta: {
    files: ["**/meta.json"],
    schema: metaSchema,
  },
})

export const pages = loader({
  baseUrl: "/",
  source: docs.toFumadocsSource(),
})

/** llms.txt, one file of every page, and each page's Markdown copy (record/areas/build/01-the-build.md, "The docs"). */
export const pagesForAssistants = llms(pages, {
  renderPage: async (p) => `# ${p.data.title} (${p.url})\n\n${forAssistants(await p.data.getText("processed"))}`,
  renderUrl: (item) => (/^\/.*\.(md|txt)$/.test(item.url) ? `/llms.mdx${item.url}` : item.url),
})
