// The docs' site: Fumadocs builds the pages in docs/ into static files, which a Cloudflare Worker
// serves at docs.dualinput.app (record/decisions/049-docs-fumadocs-site-on-cloudflare.md).
// `npm run build` runs prepare.ts first, which writes the palette's stylesheet and the screenshots'
// crops that the pages read.
import { createMDX } from "fumadocs-mdx/next"

const withMDX = createMDX()

/** @type {import('next').NextConfig} */
const config = {
  output: "export",
  reactStrictMode: true,
}

export default withMDX(config)
