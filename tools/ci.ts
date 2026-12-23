// The steps of CI's workflows, in .github/workflows/, that take more than one command
// (record/areas/build/01-the-build.md, "CI"). Each runs only in a workflow, which sets the
// variables it reads.
//
//   node tools/ci.ts changes
//
// `changes` tells each job of ci.yml what the push or pull request changed: `code`, unless
// every file it changed is in record/, docs/, experiments/, .claude/, or .agents/, or is Markdown. A pull
// request that changes no code runs none of the checks or the bench. A push to `main` runs
// everything, so every commit on `main` has a run of its own that a release can take
// (record/areas/architecture/02-code-map.md, "CI"), but for `bench` on a release commit whose
// parent passed it, since the two hold the same code but for the version.

import fs from "node:fs"
import path from "node:path"

import { matrix } from "./bench/order.ts"
import { RELEASE_TITLE, VERSION_FILES } from "./lib/changes.ts"
import { ROOT } from "./lib/repo.ts"
import { Failed, main, output } from "./lib/run.ts"

/** A path from the root that isn't code, as `changes` above gives them. */
const NOT_CODE = /^(record|docs|experiments|\.claude|\.agents)\/|\.md$/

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
  const bench = code && !(process.env.GITHUB_EVENT_NAME === "push" && benchPassed())
  console.log(`code: ${code}, bench: ${bench}`)
  const out = process.env.GITHUB_OUTPUT
  if (!out) throw new Failed("GITHUB_OUTPUT isn't set; this step runs only in a workflow")
  // Each scenario's job, longest first, which the bench's matrix takes.
  const files = fs.readdirSync(path.join(ROOT, "tools", "bench", "scenarios")).filter((f) => f.endsWith(".ts"))
  const scenarios = JSON.stringify(matrix(files.map((f) => f.replace(/\.ts$/, ""))))
  fs.appendFileSync(out, `code=${code}\nbench=${bench}\nscenarios=${scenarios}\n`)
}

/**
 * Whether the bench already passed on the code checked out: it's a release commit that writes
 * nothing but the new version, and CI passed on its parent. When the parent's run failed, hasn't
 * finished, or can't be read, the bench runs here.
 */
function benchPassed(): boolean {
  const title = output("git", ["log", "-1", "--format=%s", "HEAD"]).trim()
  if (!RELEASE_TITLE.test(title)) return false
  const files = output("git", ["diff", "--name-only", "--no-renames", "HEAD^1", "HEAD"]).split("\n").filter(Boolean)
  const others = files.filter((f) => !VERSION_FILES.includes(f))
  if (others.length > 0) {
    console.log(`the release commit changes more than the version, so the bench runs: ${others.join(", ")}`)
    return false
  }
  const parent = output("git", ["rev-parse", "HEAD^1"]).trim()
  try {
    const route = `repos/${process.env.GITHUB_REPOSITORY}/actions/workflows/ci.yml/runs?head_sha=${parent}&event=push&status=success`
    const passed = Number(output("gh", ["api", route, "--jq", ".total_count"])) > 0
    console.log(`CI ${passed ? "passed" : "hasn't passed"} on ${parent}, the commit this release is made from`)
    return passed
  } catch (error) {
    console.log(`CI's runs on ${parent} couldn't be read, so the bench runs: ${error instanceof Error ? error.message : error}`)
    return false
  }
}
