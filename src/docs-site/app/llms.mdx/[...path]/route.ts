import { pagesForAssistants } from "@/lib/source"

export const revalidate = false
// Any other path is a 404, never a cached answer.
export const dynamicParams = false

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  return (await pagesForAssistants.serve(`/${path.join("/")}`)) ?? new Response(null, { status: 404 })
}

export async function generateStaticParams() {
  const params: { path: string[] }[] = []
  for (const file of await pagesForAssistants.files()) {
    // llms.txt and llms-full.txt have routes of their own.
    if (!/^\/llms(-full)?\.txt$/.test(file)) params.push({ path: decodeURI(file).slice(1).split("/") })
  }
  return params
}
