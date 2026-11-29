// The sitemap, every page's full address, which the static export writes as sitemap.xml so search engines find each
// page, and robots.txt points them to.
import type { MetadataRoute } from "next"

import { siteUrl } from "@/lib/site"
import { pages } from "@/lib/source"

export const dynamic = "force-static"

export default function sitemap(): MetadataRoute.Sitemap {
  return pages.getPages().map((page) => ({ url: new URL(page.url, siteUrl).toString() }))
}
