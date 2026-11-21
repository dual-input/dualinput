import { DocsLayout } from "fumadocs-ui/layouts/docs"
import type { ReactNode } from "react"

import { siteName, repository } from "@/lib/site"
import { pages } from "@/lib/source"

import { Mark } from "../../../packages/ui/src/mark.tsx"

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <DocsLayout
      tree={pages.getPageTree()}
      // The mark beside the name, as the EFB app's header draws them.
      nav={{
        title: (
          <>
            <Mark className="size-5 text-fd-primary" />
            <span className="font-medium">{siteName}</span>
          </>
        ),
      }}
      githubUrl={`https://github.com/${repository.owner}/${repository.name}`}
    >
      {children}
    </DocsLayout>
  )
}
