// The pages in docs/, and the front matter every page carries, which docs-writing.md's "Before drafting" asks for.
import fs from "node:fs"
import path from "node:path"

import { llms, loader } from "fumadocs-core/source"
import { metaSchema, pageSchema } from "fumadocs-core/source/schema"
import { applyMdxPreset } from "fumadocs-mdx/config"
import { defineDocs } from "fumadocs-mdx/macro"
import { createElement } from "react"
import { z } from "zod"

import { icons } from "./icons.ts"
import { forAssistants } from "./markdown.ts"
import { ROOT } from "./paths.ts"
import { profileCode, remarkProfileRoles } from "./profile-code.ts"

/**
 * A page lists the record's documents, the code, and the vendor pages it restates, so a change to one of them finds
 * the page by searching docs/ for its path. A path the repository doesn't have fails the build, since the page it names is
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
    // Fumadocs' own options, as a collection without options of its own gets, with profile text's colors in code blocks
    // and in sentences. The roles go first, so a heading's ID is made from its words without them. The dev server reads
    // these options once, so a change to them or to lib/profile-code.ts shows only after it restarts (seen 2026-12-07).
    mdxOptions: async (environment) =>
      applyMdxPreset({ rehypeCodeOptions: await profileCode(), remarkPlugins: (plugins) => [remarkProfileRoles, ...plugins] })(environment),
  },
  meta: {
    files: ["**/meta.json"],
    schema: metaSchema,
  },
})

/** A section's meta.json names its icon in the sidebar, from the icons lib/icons.ts lists. */
export const pages = loader({
  baseUrl: "/",
  source: docs.toFumadocsSource(),
  icon: (name) => (name && name in icons ? createElement(icons[name]) : undefined),
})

/** llms.txt, one file of every page, and each page's Markdown copy (record/areas/build/01-the-build.md, "The docs"). */
export const pagesForAssistants = llms(pages, {
  renderPage: async (p) => `# ${p.data.title} (${p.url})\n\n${forAssistants(await p.data.getText("processed"))}`,
  renderUrl: (item) => (/^\/.*\.(md|txt)$/.test(item.url) ? `/llms.mdx${item.url}` : item.url),
})
