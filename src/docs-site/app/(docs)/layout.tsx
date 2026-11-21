import { DocsLayout } from "fumadocs-ui/layouts/docs"
import type { ReactNode } from "react"

import { siteName, repository } from "@/lib/site"
import { pages } from "@/lib/source"

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <DocsLayout
      tree={pages.getPageTree()}
      nav={{ title: siteName }}
      githubUrl={`https://github.com/${repository.owner}/${repository.name}`}
    >
      {children}
    </DocsLayout>
  )
}
