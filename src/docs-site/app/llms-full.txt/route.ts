import { pagesForAssistants } from "@/lib/source"

export const revalidate = false

export async function GET() {
  return (await pagesForAssistants.serve("/llms-full.txt"))!
}
