// A release's steps, each one step of a workflow (record/areas/build/01-the-build.md, "A
// release"):
//
//   node tools/release.ts pr                opens or updates the release pull request, from the
//                                           commits since the last release, with the notes Claude
//                                           drafts for it
//   node tools/release.ts notes [<commit>]  prints the notes Claude drafts for the commits after
//                                           <commit>, or since the last release
//   node tools/release.ts start <commit>    stops unless <commit> is a release commit whose version
//                                           isn't published yet, and whose workflows match main's
//   node tools/release.ts download          fetches the newest release's full package, which `pack`
//                                           makes a delta from
//   node tools/release.ts pack              packs target/release-folder, with the release's notes
//   node tools/release.ts upload <commit>   uploads what `pack` wrote as a draft, with the tag on
//                                           <commit>, once its workflows still match main's
//   node tools/release.ts check             checks that the draft holds what `pack` wrote
//   node tools/release.ts publish           publishes the draft as the newest release
//   node tools/release.ts marketplace       publishes the profile extension on VS Code's Marketplace
//
// `pr` runs on each push to main (.github/workflows/release-pr.yml), and the rest when CI
// passes on a release commit, `chore(release): <version>` (.github/workflows/release.yml).
//
// `pack` packs target/release-folder, which `node tools/build.ts release` lays out, as the root
// Cargo.toml's version into target/releases, where `vpk` makes a delta from the release before
// when that one is there. It installs `vpk` into target/vpk the first time, which needs the
// .NET 8 SDK or later. It runs on a developer's PC too, and so does `notes`; the other steps
// reach GitHub, through `gh` with the workflow's token in GH_TOKEN, and run only in a workflow.

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

import { commitsSince, lastRelease, nextVersion, parseCommit, setVersion } from "./lib/changes.ts"
import { COMMENT_OPENS, type Draft, draftComment, draftNotes } from "./lib/notes.ts"
import { workspaceVersion } from "./lib/package.ts"
import { EXTENSION_PACKAGE, extensionVsix } from "./lib/profile-extension.ts"
import { fullPackage, pack, RELEASE_FOLDER, RELEASES, vpk } from "./lib/release.ts"
import { Failed, main, output, run } from "./lib/run.ts"

const USAGE = "usage: node tools/release.ts pr | notes [<commit>] | start <commit> | download | pack | upload <commit> | check | publish | marketplace"

/**
 * vsce, Microsoft's tool that publishes an extension on the Marketplace, at a pinned version,
 * whose `--oidc` came in by 4.1.1. It runs through npx in the release workflow's Marketplace job
 * alone, since it would add 135 packages to every `npm ci` (record/areas/profiles/log.md,
 * 2026-11-22).
 */
const VSCE = "@vscode/vsce@4.1.1"

/**
 * A release commit's title, which the release pull request's commit takes, and a release
 * commit pushed by hand, the first release's or a stuck one's; squash-merging adds ` (#<n>)`.
 */
const RELEASE_TITLE = /^chore\(release\): (\d+\.\d+\.\d+)(?: \(#\d+\))?$/

/** The branch the release pull request comes from, which `pr` rewrites from main each time. */
const BRANCH = "release"

/**
 * The end of every release's notes, which `pack` adds below the user's, so the release pull
 * request's description stays theirs alone, and the notes point to every change, small ones too.
 */
const NOTES_END = "---\n\nEvery change to Dual Input, day by day, is on [memory.dualinput.app/changes](https://memory.dualinput.app/changes)."

main(() => {
  const [step, ...args] = process.argv.slice(2)
  const commit = args.length === 1 && /^[0-9a-f]{40}$/.test(args[0]!) ? args[0]! : undefined
  if (step === "pack" && args.length === 0) {
    if (!fs.existsSync(RELEASE_FOLDER)) throw new Failed(`${RELEASE_FOLDER} holds no release; run node tools/build.ts release first`)
    const notes = path.join(RELEASES, "..", "release-notes.md")
    fs.writeFileSync(notes, process.env.GITHUB_REPOSITORY ? `${written(mergedFor(workspaceVersion()))}\n\n${NOTES_END}\n` : "Packed on a developer's PC, so it has no notes.\n")
    pack(workspaceVersion(), notes)
    const extension = extensionVsix(EXTENSION_PACKAGE)
    if (!fs.existsSync(extension)) throw new Failed(`${extension} isn't built; node tools/build.ts release builds it`)
    fs.copyFileSync(extension, extensionVsix(RELEASES))
    console.log(`packed version ${workspaceVersion()} into ${RELEASES}, with the profile extension`)
  } else if (step === "pr" && args.length === 0) pullRequest()
  else if (step === "notes" && args.length <= 1) {
    const draft = draftNotes(args[0] ?? lastRelease()!, "", "")
    console.log(`${draft.notes}\n\n---\n\n${draftComment(draft, output("git", ["rev-parse", "--short=8", "HEAD"]).trim())}`)
  }
  else if (step === "start" && commit) start(commit)
  else if (step === "download" && args.length === 0) download()
  else if (step === "upload" && commit) upload(commit)
  else if (step === "check" && args.length === 0) check()
  else if (step === "publish" && args.length === 0) publish()
  else if (step === "marketplace" && args.length === 0) marketplace()
  else throw new Failed(`${USAGE}\nA commit is its 40 hex digits.`)
})

/** The repository, as `owner/name`, which the workflow names. */
function repository(): string {
  const repo = process.env.GITHUB_REPOSITORY
  if (!repo) throw new Failed("GITHUB_REPOSITORY isn't set; this step runs only in the release workflow")
  return repo
}

function api<T>(route: string, ...args: string[]): T {
  return JSON.parse(output("gh", ["api", ...args, `repos/${repository()}/${route}`])) as T
}

type Release = { id: number; tag_name: string; draft: boolean; html_url: string; assets: { id: number; name: string }[] }

/** Every release, drafts among them when the token can push. */
function releases(): Release[] {
  return api<Release[]>("releases?per_page=100")
}

/** `vpk`'s environment: the token, which it reads from VPK_TOKEN, so no command line shows it. */
function vpkEnv(): NodeJS.ProcessEnv {
  const token = process.env.GH_TOKEN
  if (!token) throw new Failed("GH_TOKEN isn't set; this step runs only in the release workflow")
  return { ...process.env, VPK_TOKEN: token }
}

type PullRequest = { number: number; title: string; body: string | null; draft: boolean; merged_at: string | null; head: { sha: string } }

/** The release pull requests, newest first, the open one or the closed ones. */
function releasePullRequests(state: "open" | "closed"): PullRequest[] {
  return api<PullRequest[]>(`pulls?state=${state}&head=${repository().split("/")[0]}:${BRANCH}&per_page=30`)
}

/** A description as it was written: GitHub's editor ends its lines in CRLF. */
function written(pull: PullRequest | undefined): string {
  return (pull?.body ?? "").replace(/\r\n/g, "\n").trim()
}

/** A published release's notes as the user wrote them, without `NOTES_END`, which Claude would take for their wording. */
function theirs(body: string): string {
  const notes = body.replace(/\r\n/g, "\n").trim()
  return notes.endsWith(NOTES_END) ? notes.slice(0, -NOTES_END.length).trim() : notes
}

/**
 * The release pull request that was merged for `version`, whose description, as the user left
 * it, is the release's notes. It goes by the title rather than the commit, since a release
 * commit pushed by hand, once a failed one's cause is fixed, has no pull request.
 */
function mergedFor(version: string): PullRequest {
  const merged = releasePullRequests("closed").find((p) => p.merged_at && p.title === `chore(release): ${version}`)
  if (!merged) throw new Failed(`no merged pull request is titled \`chore(release): ${version}\`, and its description is the release's notes`)
  if (!written(merged)) throw new Failed(`the description of #${merged.number} is empty, and it's the release's notes: write them there, then re-run this job`)
  return merged
}

/**
 * Stops, the first time it runs for a release, when `commit` ships a change that reached main
 * after its notes were written: one pushed just before the merge, or the fix that let a failed
 * release go ahead. The next release counts its commits from this one's tag, so a change left
 * out here never gets a note. Running the job again releases it, since by then the user has
 * seen the list. GitHub compares the two, since this checkout holds one commit.
 */
function notesCover(merged: PullRequest, commit: string): void {
  if (process.env.GITHUB_RUN_ATTEMPT !== "1") return
  const { commits } = api<{ commits: { sha: string; commit: { message: string } }[] }>(`compare/${merged.head.sha}...${commit}`)
  const late = commits
    .map(({ sha, commit: { message } }) => parseCommit(sha, message.split("\n")[0]!, message))
    .filter((c) => nextVersion("0.0.0", [c]))
  if (!late.length) return
  throw new Failed(
    `these reached main after the notes in #${merged.number}'s description were written:\n${late.map((c) => `  ${c.sha.slice(0, 8)} ${c.title}`).join("\n")}\nAdd what a reader would notice to that description, then re-run this job, which releases them either way.`,
  )
}

/**
 * Opens the release pull request, or rewrites it: the `release` branch becomes main plus one
 * commit, `chore(release): <version>`, which writes the next version into every file that holds
 * it, and the pull request's description holds the release's notes so far. It does nothing while
 * no commit since the last release changes what pilots run. The first release, with no tag
 * before it, is a commit of that title pushed to main by hand. The workflow's own token pushes
 * the branch, so GitHub holds the pull request's CI run for an approval nobody gives; merging it
 * runs CI on main, which releases it.
 *
 * The branch's parent is the last commit the description's notes cover, so a run that fails
 * partway, or that a newer push cancels, leaves its commits to the next one.
 */
function pullRequest(): void {
  const last = lastRelease()
  if (!last) return console.log("no release is tagged yet: push the first, `chore(release): <version>`, to main by hand")
  // Between a release commit's merge and its tag, main holds a version no release has yet. A
  // release commit whose CI or release failed holds main there too, until a release commit
  // pushed by hand, once the cause is fixed, releases it.
  if (workspaceVersion() !== last) {
    return console.log(`main holds ${workspaceVersion()}, which isn't released yet: if its release commit's CI or release failed, fix the cause, then push an empty \`chore(release): ${workspaceVersion()}\` to main`)
  }
  const next = nextVersion(last, commitsSince(last))
  if (!next) return console.log(`nothing since ${last} is a feat, fix, or perf, so there's nothing to release`)
  const open = releasePullRequests("open")[0]
  const { notes, draft } = notesFor(last, open)
  const title = `chore(release): ${next}`
  const folder = path.join(RELEASES, "..", "release-pr")
  fs.mkdirSync(folder, { recursive: true })
  const file = (name: string, text: string) => {
    fs.writeFileSync(path.join(folder, name), text)
    return path.join(folder, name)
  }
  const shared = ["--repo", repository(), "--title", title]
  // The description is written before the branch is pushed, since the branch says which commits
  // the notes cover: the other way around, a run that failed between the two would leave commits
  // out of the notes for good. Without a new draft it stays as it is, in case the user is in it.
  if (open) run("gh", ["pr", "edit", String(open.number), ...shared, ...(draft ? ["--body-file", file("notes.md", notes)] : [])])
  const covered = output("git", ["rev-parse", "--short=8", "HEAD"]).trim()
  setVersion(last, next)
  const bot = ["-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com"]
  run("git", ["switch", "--quiet", "-C", BRANCH])
  run("git", [...bot, "commit", "--quiet", "--all", "-m", title])
  // The checkout keeps no token, since Claude reads the repository's folder, so git asks gh for
  // it. The empty helper first drops the runner's own, Git Credential Manager, which would ask a person.
  run("git", ["-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "push", "--quiet", "--force", "origin", BRANCH])
  // `gh pr create` prints the new pull request's address, which ends in its number.
  const number = open ? String(open.number) : output("gh", ["pr", "create", ...shared, "--body-file", file("notes.md", notes), "--base", "main", "--head", BRANCH]).trim().split("/").at(-1)!
  if (draft) {
    // Anyone can comment on the pull request, so only the workflow's own comment is added to.
    const earlier = api<{ id: number; body: string; user: { login: string } }[]>(`issues/${number}/comments?per_page=100`).find(
      (c) => c.user.login === "github-actions[bot]" && c.body.startsWith(COMMENT_OPENS),
    )
    const body = file("comment.md", draftComment(draft, covered, earlier?.body))
    if (earlier) run("gh", ["api", "--silent", "--method", "PATCH", `repos/${repository()}/issues/comments/${earlier.id}`, "-F", `body=@${body}`])
    else run("gh", ["pr", "comment", number, "--repo", repository(), "--body-file", body])
  }
  // `notesFor` held it as a draft, or a run that failed partway left it one.
  if (open && (draft || open.draft)) run("gh", ["pr", "ready", number, "--repo", repository()])
}

/**
 * The notes for the commits since `last`, and Claude's draft when it had to write some. An open
 * pull request keeps its description while no newer commit changes what pilots run. Otherwise
 * Claude adds the newer commits to it, or drafts from the last release when it's empty, which is
 * also how the user asks for a fresh draft. The pull request is a draft meanwhile, which GitHub
 * won't merge, since a merge then would release commits its notes leave out.
 */
function notesFor(last: string, open: PullRequest | undefined): { notes: string; draft?: Draft } {
  if (open) run("git", ["fetch", "--quiet", "origin", BRANCH])
  const recent = api<(Release & { body: string })[]>("releases?per_page=3").filter((r) => !r.draft)
  for (let pull = open; ; ) {
    const current = written(pull)
    const since = current ? output("git", ["merge-base", "HEAD", "FETCH_HEAD"]).trim() : last
    if (current && !nextVersion(last, commitsSince(since))) return { notes: current }
    if (pull && !pull.draft) run("gh", ["pr", "ready", String(pull.number), "--undo", "--repo", repository()])
    const draft = draftNotes(since, current, recent.map((r) => `# ${r.tag_name}\n\n${theirs(r.body)}`).join("\n\n"))
    const now = releasePullRequests("open")[0]
    // The user edited the description while Claude wrote, so Claude starts again from their text.
    if (written(now) !== current) pull = now
    else return { notes: draft.notes.trim() || current || "Nothing you'd notice changed in this release.", draft }
  }
}

/**
 * Stops unless `commit` is a release commit whose version the tree holds and whose notes are
 * written, and unless no published release has that version, since a release's tag is its
 * version and a published one never changes. A draft of it doesn't stop it: `upload` deletes
 * it. CI's run on the commit passed, or the release workflow wouldn't have started.
 */
function start(commit: string): void {
  const head = output("git", ["rev-parse", "HEAD"]).trim()
  if (head !== commit) throw new Failed(`the checkout is at ${head}, not ${commit}`)
  const title = output("git", ["log", "-1", "--format=%s", commit]).trim()
  const titled = RELEASE_TITLE.exec(title)?.[1]
  const version = workspaceVersion()
  if (titled !== version) throw new Failed(`${commit}'s title, "${title}", doesn't release the version the tree holds, ${version}`)
  const published = releases().find((r) => r.tag_name === version && !r.draft)
  if (published) throw new Failed(`version ${version} is published already, at ${published.html_url}`)
  notesCover(mergedFor(version), commit)
  workflowsMatchMain(commit)
  console.log(`releasing version ${version} from ${commit}`)
}

/**
 * Stops, naming the recovery, unless `commit`'s .github/workflows/ matches main's. GitHub
 * refuses a release whose commit's workflows differ from the default branch's to a token that
 * can't change workflows, and no workflow's token can, so a workflow change that reaches main
 * while a release runs stops it. A release commit pushed on top of that change releases the
 * version from main's tip. `start` checks before the build, and `upload` again before GitHub
 * would refuse. (documented, https://docs.github.com/en/rest/releases/releases#create-a-release)
 */
function workflowsMatchMain(commit: string): void {
  run("git", ["fetch", "--quiet", "origin", "main"])
  const diff = spawnSync("git", ["diff", "--quiet", commit, "FETCH_HEAD", "--", ".github/workflows"], { encoding: "utf8" })
  if (diff.status === 0) return
  if (diff.status !== 1) throw new Failed(`git diff of ${commit}'s workflows against main's failed:\n${diff.stderr}`)
  const version = workspaceVersion()
  throw new Failed(
    `main's .github/workflows/ changed after ${commit}, and GitHub won't let this workflow's token release a commit whose workflows differ from main's: push an empty \`chore(release): ${version}\` to main, whose CI run releases ${version} from main's tip`,
  )
}

/**
 * Fetches the newest release's full package into target/releases, and fails unless it's the
 * one releases/latest names, or nothing came and nothing is published. `vpk download github`
 * exits 0 having fetched nothing, and would fetch a draft its token could list, which this
 * job's read-only token can't.
 */
function download(): void {
  fs.rmSync(RELEASES, { recursive: true, force: true })
  fs.mkdirSync(RELEASES, { recursive: true })
  run(vpk(), ["download", "github", "--repoUrl", `https://github.com/${repository()}`, "--outputDir", RELEASES], { env: vpkEnv() })
  const newest = latestTag()
  const fetched = fs.readdirSync(RELEASES).filter((f) => f.endsWith("-full.nupkg"))
  const wanted = newest ? [fullPackage(newest)] : []
  if (fetched.join() !== wanted.join()) {
    throw new Failed(`vpk download github fetched ${fetched.join(", ") || "nothing"}, where the newest release, ${newest ?? "none yet"}, holds ${wanted.join("") || "nothing"}`)
  }
  console.log(newest ? `fetched ${wanted[0]}, which the delta starts from` : "no release is published yet, so this one carries no delta")
}

/** The tag releases/latest names, or null when no release is published. */
function latestTag(): string | null {
  const result = spawnSync("gh", ["api", `repos/${repository()}/releases/latest`], { encoding: "utf8" })
  if (result.status === 0) return (JSON.parse(result.stdout) as Release).tag_name
  // gh prints "gh: Not Found (HTTP 404)" when no release is published.
  if (/HTTP 404/.test(result.stderr)) return null
  throw new Failed(`gh api releases/latest failed:\n${result.stderr}`)
}

/** Deletes a draft of this version that a failed run left, since `vpk upload github` refuses a tag a release holds, then uploads a draft no pilot sees. */
function upload(commit: string): void {
  workflowsMatchMain(commit)
  const version = workspaceVersion()
  for (const draft of releases().filter((r) => r.tag_name === version && r.draft)) {
    console.log(`deleting the draft a failed run left: ${draft.html_url}`)
    output("gh", ["api", "--method", "DELETE", `repos/${repository()}/releases/${draft.id}`])
  }
  run(vpk(), ["upload", "github", "--repoUrl", `https://github.com/${repository()}`, "--tag", version, "--targetCommitish", commit, "--outputDir", RELEASES], { env: vpkEnv() })
  // The profile extension's .vsix goes beside the installer, for an author who installs it by
  // hand rather than from the Marketplace.
  run("gh", ["release", "upload", version, extensionVsix(RELEASES), "--repo", repository(), "--clobber"])
}

/** This version's draft, which `upload` left. */
function draft(): Release {
  const version = workspaceVersion()
  const found = releases().find((r) => r.tag_name === version && r.draft)
  if (!found) throw new Failed(`no draft of version ${version} is there to check or publish`)
  return found
}

/**
 * Fails unless the draft holds every file `vpk pack` listed in assets.win.json, and its
 * releases.win.json, the feed the desktop app's updater reads, lists this version's full
 * package and, when `download` fetched the release before into target/releases, this version's
 * delta from it. The draft's feed lists only this build's packages, so the release before shows
 * only here. fsc-editor's v0.1.0 shipped with nothing attached while its publisher exited 0
 * (fsc-editor, commit 7b2348e).
 */
function check(): void {
  const version = workspaceVersion()
  const release = draft()
  const uploaded = new Set(release.assets.map((a) => a.name))
  const packed = (JSON.parse(fs.readFileSync(path.join(RELEASES, "assets.win.json"), "utf8")) as { RelativeFileName: string }[]).map((a) => a.RelativeFileName)
  const missing = [...packed, "releases.win.json", path.basename(extensionVsix(RELEASES))].filter((f) => !uploaded.has(f))
  if (missing.length) throw new Failed(`the draft ${release.html_url} lacks ${missing.join(", ")}`)
  const feedAsset = release.assets.find((a) => a.name === "releases.win.json")!
  const feed = JSON.parse(output("gh", ["api", "-H", "Accept: application/octet-stream", `repos/${repository()}/releases/assets/${feedAsset.id}`])) as {
    Assets: { Version: string; Type: string; FileName: string }[]
  }
  const ours = (type: string) => feed.Assets.some((a) => a.Version === version && a.Type === type && uploaded.has(a.FileName))
  if (!ours("Full")) throw new Failed(`the draft's releases.win.json lists no full package of ${version} that the draft holds`)
  const older = fs.readdirSync(RELEASES).some((f) => f.endsWith("-full.nupkg") && f !== fullPackage(version))
  if (older && !ours("Delta")) throw new Failed(`the build fetched the release before, but the draft's releases.win.json lists no delta of ${version} that the draft holds`)
  console.log(`the draft holds the ${packed.length} files vpk pack wrote, and its feed lists ${version}'s full package${older ? " and its delta" : ""}`)
}

function publish(): void {
  const release = draft()
  output("gh", ["api", "--method", "PATCH", `repos/${repository()}/releases/${release.id}`, "-F", "draft=false", "-f", "make_latest=true"])
  console.log(`published https://github.com/${repository()}/releases/tag/${release.tag_name}`)
}

/**
 * Publishes the profile extension on VS Code's Marketplace, under the publisher `dual-input`,
 * through the Marketplace's Trusted Publishing: vsce trades the job's GitHub OIDC token for a
 * Marketplace credential, which the publisher's policy grants to release.yml in this repository,
 * so no secret is stored, where a personal access token would be, and Azure DevOps retires
 * those on 2026-12-01 (documented,
 * https://code.visualstudio.com/api/working-with-extensions/publishing-extension). npx runs from
 * Node's own install, since Node refuses to start the `npx.cmd` shim without a shell.
 */
function marketplace(): void {
  const extension = extensionVsix(RELEASES)
  if (!fs.existsSync(extension)) throw new Failed(`${extension} isn't in the release's artifact`)
  const npx = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npx-cli.js")
  run(process.execPath, [npx, "--yes", VSCE, "publish", "--oidc", "--packagePath", extension])
}
