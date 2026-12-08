// The docs' site: Fumadocs builds the pages in docs/ into static files, which a Cloudflare Worker
// serves at docs.dualinput.app (record/decisions/049-docs-fumadocs-site-on-cloudflare.md).
// `npm run build` runs prepare.ts first, which writes the palette's stylesheet and the screenshots'
// crops that the pages read.
import os from "node:os"

import { createMDX } from "fumadocs-mdx/next"
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js"

const withMDX = createMDX()

/**
 * The dev server leaves out the static export, because with it a path no page has, such as a page's old path after
 * a rename, stops on Next.js's error about generateStaticParams instead of the 404 the exported site gives.
 * It also takes requests from this machine's own network addresses, so a phone on the same network can read the
 * pages at the Network address `next dev` prints: Next.js refuses its scripts and live reload from any host but
 * localhost unless allowedDevOrigins lists it.
 * @type {(phase: string) => import('next').NextConfig}
 */
const config = (phase) => ({
  output: phase === PHASE_DEVELOPMENT_SERVER ? undefined : "export",
  allowedDevOrigins: phase === PHASE_DEVELOPMENT_SERVER ? networkAddresses() : undefined,
  reactStrictMode: true,
})

/** This machine's IPv4 addresses on its networks, such as 192.168.1.20, leaving out loopback. */
function networkAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((address) => address && address.family === "IPv4" && !address.internal)
    .map((address) => address.address)
}

export default (phase) => withMDX(config(phase))
