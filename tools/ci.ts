// The steps of CI's workflows, in .github/workflows/, that take more than one command
// (record/areas/build/01-the-build.md, "CI"). Each runs only in a workflow, which sets the
// variables it reads.
//
//   node tools/ci.ts changes
//
// `changes` tells each job of ci.yml what the push or pull request changed: `code`, unless
// every file it changed is in record/, docs/, experiments/, or .claude/, or is Markdown. A pull
// request that changes no code runs none of the checks or the bench; a push to `main` runs
// everything, so every commit on `main` has a run of its own that a release can take
// (record/areas/architecture/02-code-map.md, "CI").

import fs from "node:fs"
import path from "node:path"

import { matrix } from "./bench/order.ts"
import { ROOT } from "./lib/repo.ts"
import { Failed, main, output } from "./lib/run.ts"

/** A path from the root that isn't code, as `changes` above gives them. */
const NOT_CODE = /^(record|docs|experiments|\.claude)\/|\.md$/

main(() => {
  const [step, ...args] = process.argv.slice(2)
  if (step === "changes" && args.length === 0) return changes()
  throw new Failed("usage: node tools/ci.ts changes")
})

function changes(): void {
  let code = true
  if (process.env.GITHUB_EVENT_NAME === "pull_request") {
    // A pull request's run checks out its merge into the base branch, whose first parent is
    // the base, so the two differ by exactly what the pull request changes.
    // A rename lists both paths, so code moved into experiments/ still counts as changed code.
    const files = output("git", ["diff", "--name-only", "--no-renames", "HEAD^1", "HEAD"]).split("\n").filter(Boolean)
    console.log(`the pull request changes ${files.length} ${files.length === 1 ? "file" : "files"}:\n  ${files.join("\n  ")}`)
    code = files.some((f) => !NOT_CODE.test(f))
  }
  console.log(`code: ${code}`)
  const out = process.env.GITHUB_OUTPUT
  if (!out) throw new Failed("GITHUB_OUTPUT isn't set; this step runs only in a workflow")
  // Each scenario's job, longest first, which the bench's matrix takes.
  const files = fs.readdirSync(path.join(ROOT, "tools", "bench", "scenarios")).filter((f) => f.endsWith(".ts"))
  const scenarios = JSON.stringify(matrix(files.map((f) => f.replace(/\.ts$/, ""))))
  fs.appendFileSync(out, `code=${code}\nscenarios=${scenarios}\n`)
}
