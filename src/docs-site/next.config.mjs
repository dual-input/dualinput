// The docs' site: Fumadocs builds the pages in docs/ into static files, which a Cloudflare Worker
// serves at docs.dualinput.app (record/decisions/049-docs-fumadocs-site-on-cloudflare.md).
// `npm run build` runs prepare.ts first, which writes the palette's stylesheet and the screenshots'
// crops that the pages read.
import { createMDX } from "fumadocs-mdx/next"
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js"

const withMDX = createMDX()

/**
 * The dev server leaves out the static export, because with it a path no page has, such as a page's old path after
 * a rename, stops on Next.js's error about generateStaticParams instead of the 404 the exported site gives.
 * @type {(phase: string) => import('next').NextConfig}
 */
const config = (phase) => ({
  output: phase === PHASE_DEVELOPMENT_SERVER ? undefined : "export",
  reactStrictMode: true,
})

export default (phase) => withMDX(config(phase))
