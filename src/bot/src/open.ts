// The page a submission card's "Open in VS Code" opens, which hands the browser the submission's
// `vscode://` link, since Discord won't link one from a bot's message
// (record/areas/profiles/09-getting-and-submitting.md, "What Submit does").

import type { Env } from "./index.ts"
import type { OpenStep } from "./page-data.ts"
import { page } from "./pages.ts"
import { postLink, postOf } from "./posts.ts"
import { submissionOf } from "./submissions.ts"

/**
 * The address VS Code passes to the profile extension, which downloads the submission's newest version. `handleUri` in
 * src/apps/profile-extension/src/profiles-folder/author.ts reads it, so change both together.
 */
const VS_CODE_OPEN = "vscode://dual-input.dualinput-profiles/open"

export async function openPage(env: Env, id: string): Promise<Response> {
  const row = await submissionOf(env, id)
  if (!row) return page({ page: "open", step: { at: "error" } })
  const post = await postOf(env, row.file)
  const postAddress = post ? postLink(env, post.thread) : undefined
  // A submission merged on its way live has nothing left to open but what goes live.
  const ended: Partial<Record<typeof row.state, OpenStep>> = { approved: { at: "live" }, unpublished: { at: "live" }, live: { at: "live" }, withdrawn: { at: "withdrawn" }, closed: { at: "closed" } }
  const step = ended[row.state]
  if (step) return page({ page: "open", step, post: postAddress })
  const submitter = await env.DB.prepare("SELECT name FROM accounts WHERE id = ?").bind(row.submitter).first<{ name: string }>()
  return page({
    page: "open",
    step: { at: "opening", submission: { name: row.name, maker: row.maker ?? undefined, submitter: submitter?.name ?? "someone", adds: Boolean(row.adds), description: row.description } },
    link: `${VS_CODE_OPEN}?submission=${row.id}`,
    post: postAddress,
  })
}
