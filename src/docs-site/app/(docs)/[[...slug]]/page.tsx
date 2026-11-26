import { searchPath } from "fumadocs-core/breadcrumb"
import type * as PageTree from "fumadocs-core/page-tree"
import { createRelativeLink } from "fumadocs-ui/mdx"
import { DocsBody, DocsDescription, DocsPage, DocsTitle, MarkdownCopyButton, ViewOptionsPopover } from "fumadocs-ui/layouts/docs/page"
import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { mdxComponents } from "@/components/mdx"
import { siteName, sourceUrl } from "@/lib/site"
import { pages } from "@/lib/source"

interface Props {
  params: Promise<{ slug?: string[] }>
}

export default async function Page({ params }: Props) {
  const { slug } = await params
  const page = pages.getPage(slug)
  if (!page) notFound()
  const Body = page.data.body
  const markdownUrl = `/llms.mdx${page.url === "/" ? "/index" : page.url}.md`
  return (
    // The links to the previous and next page sit as far below the page as a section's heading sits below the text
    // before it, so they read as apart from the page's last section rather than part of it.
    <DocsPage toc={page.data.toc} full={page.data.full} footer={{ className: "mt-8", items: neighbors(page.url) }}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
      <div className="flex flex-row items-center gap-2 border-b pb-6">
        <MarkdownCopyButton markdownUrl={markdownUrl} />
        <ViewOptionsPopover markdownUrl={markdownUrl} githubUrl={sourceUrl(page.path)} />
      </div>
      <DocsBody>
        <Body components={mdxComponents({ a: createRelativeLink(pages, page) })} />
      </DocsBody>
    </DocsPage>
  )
}

/**
 * The pages before and after this one, which Fumadocs' footer takes from the sidebar the page shows, minus a sidebar's
 * link into a section of this same page. The Pilots sidebar links to Send a bug report's "Sending the log", and with the
 * link counted, that page showed itself as its own previous page; on Direct vs. Relay the link stays, as its next.
 * The link names a section, not the page, so that the docs' top level, not Pilots, owns the page and shows its own
 * sidebar there, since Fumadocs gives a page to the first sidebar entry whose address is the page's.
 */
function neighbors(url: string): { previous?: PageTree.Item; next?: PageTree.Item } {
  const tree = pages.getPageTree()
  const path = searchPath(tree.children, url) ?? []
  const root = path.findLast((node): node is PageTree.Folder => node.type === "folder" && !!node.root) ?? tree
  const list: PageTree.Item[] = []
  const walk = (node: PageTree.Node) => {
    if (node.type === "folder") {
      if (node.index) walk(node.index)
      for (const child of node.children) walk(child)
    } else if (node.type === "page" && !node.external && !(node.url.includes("#") && node.url.split("#")[0] === url)) list.push(node)
  }
  for (const child of root.children) walk(child)
  const at = list.findIndex((node) => node.url === url)
  return at === -1 ? {} : { previous: list[at - 1], next: list[at + 1] }
}

// A path no page has is a 404, as the exported site's would be, rather than an error from the dev server.
export const dynamicParams = false

export function generateStaticParams() {
  return pages.generateParams()
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const page = pages.getPage(slug)
  if (!page) notFound()
  return {
    title: page.url === "/" ? siteName : `${page.data.title} | ${siteName}`,
    description: page.data.description,
  }
}
