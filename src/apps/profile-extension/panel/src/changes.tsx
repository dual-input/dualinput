// The author's changes, in depths that show one thing at a time (record/areas/profiles/09-getting-and-submitting.md,
// "Staying current" and "Submitting"). While any file differs from its live version, a tile over the panel's islands
// sums them up. Opening it turns the panel into one island of their changes: the overview, where a submission on its
// way and an edit not yet sent are two kinds of row, and a row opens its file's page, where linking Discord stands in
// the place of what you write until it's done. Like every island, a page is cut into
// pieces rather than split into islands, and each status takes the icon and color the submission's card on Discord
// gives it, so the two read as one thing.

import { Badge, Button, cx, Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle, fadeMask, Link, NO_SCROLLBAR, Popover, PopoverContent, PopoverTrigger, Spinner, useScroller } from "@dualinput/ui"
import type { BadgeVariant } from "@dualinput/ui"
import { ChevronLeft, ChevronRight, Circle, CircleAlert, CircleCheck, CircleX, Ellipsis, ExternalLink, FilePen, FilePlus2, FileText, GitCompareArrows, GitPullRequest, Hourglass, Lock, MessagesSquare, Plus, Send, Trash2, Undo2, X } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { useLayoutEffect, useRef, useState } from "react"
import type { ReactNode } from "react"

import { whose } from "../../src/profiles-folder/submit-words.ts"
import { CUT, HEAD, HEAD_LINE, ISLAND, PIECE } from "./island.ts"
import type { ChangedFile, ChangesPage, ChangesView, PanelHost, Pending, Stage, Standing } from "./view.ts"

type Submitted = Extract<Standing, { kind: "submitted" }>

const label = (file: ChangedFile) => file.name ?? file.path.slice(file.path.lastIndexOf("/") + 1)
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const sent = (file: ChangedFile): Submitted | null => (file.stands.kind === "submitted" ? file.stands : null)

/**
 * A status's color, as the submission's card on Discord gives it (src/bot/dev/icons.ts): gray for what waits or runs,
 * amber for what its author has to act on, and red for what failed.
 */
type Tone = "quiet" | "warning" | "trouble"
const TEXT: Record<Tone, string> = { quiet: "text-muted-foreground", warning: "text-warning", trouble: "text-destructive" }
const CHIP: Record<Tone, BadgeVariant> = { quiet: "faint", warning: "warning", trouble: "trouble" }

type Status = { words: string; tone: Tone; icon: LucideIcon | "spinner" | null }

/** Each stage of a submission, in the card's words and with its icons: an hourglass for a wait, a spinner for a run. */
const STAGES: Record<Stage, Status> = {
  modules: { words: "Waiting for modules", tone: "quiet", icon: Hourglass },
  checking: { words: "Running automated checks", tone: "quiet", icon: "spinner" },
  "checks-failed": { words: "Automated checks failed", tone: "trouble", icon: X },
  waiting: { words: "Waiting for approval", tone: "quiet", icon: Hourglass },
  outdated: { words: "Outdated", tone: "warning", icon: CircleAlert },
  approved: { words: "Publishing…", tone: "quiet", icon: "spinner" },
  "publish-failed": { words: "Publishing failed", tone: "trouble", icon: X },
}

/**
 * The stages at which a submission's author can add changes to it. They're the stages of the states `CHANGEABLE` in
 * src/bot/src/submissions.ts names, so change both together, but for an outdated one, whose author brings in the live
 * version's changes first, after which it reads as an edit ready to send.
 */
const CHANGEABLE: readonly Stage[] = ["modules", "checking", "checks-failed", "waiting"]

/** Where an edit not yet sent stands, or null for one that's ready. An edit whose live version moved on is outdated, as a submission is. */
function editStatus(file: ChangedFile): Status | null {
  const { stands } = file
  switch (stands.kind) {
    case "moved-on":
      return { words: "Outdated", tone: "warning", icon: CircleAlert }
    case "clashes":
      return { words: plural(stands.count, "clash to resolve", "clashes to resolve"), tone: "warning", icon: CircleAlert }
    case "errors":
      return { words: plural(stands.count, "error", "errors"), tone: "trouble", icon: X }
    case "taken":
      return { words: stands.opened ? `${stands.submitter}'s submission` : `${stands.submitter}'s submission is in review`, tone: "quiet", icon: Lock }
    default:
      return null
  }
}

const statusOf = (file: ChangedFile): Status => {
  const submission = sent(file)
  return submission ? STAGES[submission.stage] : (editStatus(file) ?? { words: file.fresh ? `New ${file.kind}, ready to submit` : "Ready to submit", tone: "quiet", icon: null })
}

/** Whether a file needs its author before it can move on. */
const needsYou = (file: ChangedFile) => statusOf(file).tone !== "quiet"

function StatusIcon({ icon, className }: { icon: LucideIcon | "spinner" | null; className?: string }) {
  if (icon === null) return null
  if (icon === "spinner") return <Spinner className={className} />
  const Icon = icon
  return <Icon className={className} />
}

/** A status as a chip, in the EFB app's way: its icon and its words, soft in its color. */
function Chip({ status }: { status: Status }) {
  return (
    <Badge variant={CHIP[status.tone]} className="font-medium">
      <StatusIcon icon={status.icon} className="size-3" />
      <span>{status.words}</span>
    </Badge>
  )
}

/** The lines a file adds and takes out, in the colors every diff uses. */
function Lines({ file, className }: { file: ChangedFile; className?: string }) {
  return (
    <span className={cx("whitespace-nowrap font-mono text-[11px] tabular-nums", className)}>
      <span className="text-success">+{file.added}</span>
      {file.removed > 0 && <span className="ml-1 text-destructive">−{file.removed}</span>}
    </span>
  )
}

// The tile ---------------------------------------------------------------------------------------------------------

/**
 * The tile over the panel's islands, the way into the author's changes, in the build line's way: "Your changes", then the
 * one thing most worth knowing in its color. It says the same words whatever the files are, so it reads as one place
 * whose news changes, not as a new thing each time.
 */
export function ChangesTile({ changes, host }: { changes: ChangesView; host: PanelHost }) {
  const { files } = changes
  const needing = files.filter(needsYou).length
  const inReview = files.filter((file) => sent(file) && !needsYou(file)).length
  const status: Status = needing
    ? { words: `${needing} need${needing === 1 ? "s" : ""} you`, tone: "warning", icon: CircleAlert }
    : inReview
      ? { words: `${inReview} in review`, tone: "quiet", icon: Hourglass }
      : { words: `${files.length} to submit`, tone: "quiet", icon: FilePen }
  return (
    <button type="button" className={cx("group w-full shrink-0 px-4 text-left hover:bg-muted/40", HEAD_LINE, ISLAND)} onClick={() => host.go({ kind: "overview" })}>
      <span className="mr-2.5 text-[13px] font-medium">Your changes</span>
      <span className={cx("flex min-w-0 items-center text-[13px]", TEXT[status.tone])}>
        <StatusIcon icon={status.icon} className="mr-1 size-3.5 shrink-0" />
        <span className="truncate">{status.words}</span>
      </span>
      <ChevronRight className="ml-auto size-4 shrink-0 pl-0.5 text-muted-foreground group-hover:text-foreground" />
    </button>
  )
}

// The pages ----------------------------------------------------------------------------------------------------------

/**
 * A page of the author's changes, one island in the islands' place: its head, then its pieces, which scroll inside the
 * island's rounded foot, the last stretching to fill it so the page keeps the panel's shape.
 */
export function ChangesPages({ changes, page, host }: { changes: ChangesView; page: ChangesPage; host: PanelHost }) {
  const file = page.kind === "file" ? changes.files.find((one) => one.path === page.path) : undefined
  const scroller = useScroller()
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {file ? <Head title="Your changes" onBack={() => host.go({ kind: "overview" })} more={<More file={file} host={host} />} /> : <Head title="Your changes" onBack={() => host.go(null)} />}
      <div
        ref={scroller.ref}
        onScroll={scroller.onScroll}
        onWheel={scroller.onWheel}
        onMouseDown={scroller.onMouseDown}
        style={fadeMask(scroller.above, scroller.below, 16, 16)}
        className={cx("flex min-h-0 flex-1 flex-col overflow-y-auto rounded-b-[8px]", CUT, NO_SCROLLBAR, scroller.cursor)}
      >
        {file && page.kind === "file" ? (
          <FilePage key={file.path} file={file} words={page.words} changes={changes} host={host} />
        ) : changes.files.length === 0 ? (
          <Centered>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FilePen />
              </EmptyMedia>
              <EmptyTitle>Nothing changed</EmptyTitle>
              <EmptyDescription style={BALANCED}>Edit a profile or a module, and it shows here.</EmptyDescription>
            </EmptyHeader>
          </Centered>
        ) : (
          <Overview files={changes.files} host={host} />
        )}
        {/* What's left of the island under the last piece, unless a centered page fills it all. */}
        {changes.files.length > 0 && <div className={cx("min-h-3 flex-1", PIECE)} />}
      </div>
    </div>
  )
}

/** A piece of a page's island, cut from the one above it, as the status island's build is from its line. */
function Piece({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("shrink-0 first:mt-0", CUT, PIECE, className)}>{children}</div>
}

/**
 * A page's head: the way back, its title the target as well as its arrow, so a press on either goes back, and the page's
 * menu. The arrow keeps a square of its own, the size of an icon button, so the gap to the title is the one an icon
 * button beside a title leaves, and the head's 6px inset equals the space above and below that square, so the arrow sits
 * as far from the island's edge as from its top.
 */
function Head({ title, onBack, more }: { title: string; onBack: () => void; more?: ReactNode }) {
  return (
    <div className={cx("shrink-0 px-1.5", HEAD_LINE, HEAD)}>
      <button type="button" onClick={onBack} className="group flex h-8 min-w-0 items-center rounded-4xl pr-3 text-[13px] font-semibold outline-none hover:bg-muted/50 focus-visible:bg-muted/50">
        <span className="flex size-8 shrink-0 items-center justify-center text-muted-foreground group-hover:text-foreground">
          <ChevronLeft className="size-4" />
        </span>
        <span className="ml-1 truncate">{title}</span>
      </button>
      <span className="flex-1" />
      {more}
    </div>
  )
}

/**
 * Lines of a centered paragraph evened out, since the island's width otherwise leaves its last word alone on a line. The
 * kit's stylesheet makes no `text-wrap` class, which Coherent GT drops, and this panel runs in VS Code alone, as the
 * Testing panel's empty state does.
 */
const BALANCED = { textWrap: "balance" } as const

/**
 * A page that's one moment rather than a list, centered in the whole island as the Sync log's and the Testing panel's
 * empty states are, with the kit's compact empty state, which sizes its type to the panel's: its icon, its title, a line,
 * and what to do.
 */
function Centered({ children }: { children: ReactNode }) {
  return (
    <div className={cx("flex min-h-0 flex-1 flex-col", PIECE)}>
      <Empty compact className="px-6">{children}</Empty>
    </div>
  )
}

// The overview -------------------------------------------------------------------------------------------------------

/** Every changed file: the submissions first, the newest news and soon gone, then the edits being worked on. */
function Overview({ files, host }: { files: ChangedFile[]; host: PanelHost }) {
  const submissions = files.filter((file) => sent(file))
  const edits = files.filter((file) => !sent(file))
  return (
    <>
      {submissions.length > 0 && (
        <Section title="Submitted" count={submissions.length}>
          {submissions.map((file) => (
            <SubmissionRow key={file.path} file={file} submission={sent(file)!} host={host} />
          ))}
        </Section>
      )}
      {edits.length > 0 && (
        <Section title="Not submitted" count={edits.length}>
          {edits.map((file) => (
            <EditRow key={file.path} file={file} host={host} />
          ))}
        </Section>
      )}
    </>
  )
}

/** A piece of rows under a line that names them and counts them. */
function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <Piece className="pb-1.5 pt-3">
      <p className="flex items-center px-4 pb-1 text-xs font-medium text-muted-foreground">
        {title}
        <span className="ml-1.5 rounded-full bg-foreground/10 px-1.5 text-[10px] leading-4 tabular-nums text-foreground">{count}</span>
      </p>
      <div className="px-1.5">{children}</div>
    </Piece>
  )
}

/**
 * A row that opens its file's page, the whole row the target. Its hover changes color at once, with no transition, as the
 * picker's and the inspector's rows do: the rows sit in a box with a mask for its fades, and with a fading background and
 * a chevron sliding on hover, sweeping the pointer over them made them flicker (user, 2026-12-08).
 */
function RowButton({ onOpen, children }: { onOpen: () => void; children: ReactNode }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && (event.preventDefault(), onOpen())}
      className="group flex cursor-default items-start rounded-2xl px-2.5 py-2.5 outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
    >
      {children}
      <ChevronRight className="ml-2 mt-0.5 size-4 shrink-0 text-muted-foreground/60 group-hover:text-muted-foreground" />
    </div>
  )
}

/** A row's name. Its maker waits for its page, since in a row it cut the name short, and an author's own edits rarely share one. */
function Name({ file }: { file: ChangedFile }) {
  return <p className="truncate text-[13px] font-medium leading-5">{label(file)}</p>
}

/** A row's status line: its icon and words in its color. */
function StatusLine({ status, after }: { status: Status; after?: string }) {
  return (
    <p className={cx("mt-0.5 flex items-center text-xs leading-4", TEXT[status.tone])}>
      <StatusIcon icon={status.icon} className="mr-1 size-3 shrink-0" />
      <span className="truncate">{status.words}</span>
      {after && <span className="ml-1 shrink-0 text-muted-foreground">· {after}</span>}
    </p>
  )
}

/** A submission, as a pull request is shown: its icon in its stage's color, its stage, and how far along it is. */
function SubmissionRow({ file, submission, host }: { file: ChangedFile; submission: Submitted; host: PanelHost }) {
  const status = STAGES[submission.stage]
  return (
    <RowButton onOpen={() => host.go({ kind: "file", path: file.path })}>
      <GitPullRequest className={cx("mr-3 mt-0.5 size-4 shrink-0", TEXT[status.tone])} />
      <div className="min-w-0 flex-1">
        <Name file={file} />
        <StatusLine status={status} after={submission.since && submission.stage !== "outdated" ? "edited since" : undefined} />
        <Track stage={submission.stage} />
      </div>
    </RowButton>
  )
}

/** An edit not yet sent: a file, what's in its way or that it's ready, and the lines it changes. */
function EditRow({ file, host }: { file: ChangedFile; host: PanelHost }) {
  const Icon = file.fresh ? FilePlus2 : FilePen
  return (
    <RowButton onOpen={() => host.go({ kind: "file", path: file.path })}>
      <Icon className={cx("mr-3 mt-0.5 size-4 shrink-0", file.fresh ? "text-success" : "text-muted-foreground")} />
      <div className="min-w-0 flex-1">
        <Name file={file} />
        <StatusLine status={statusOf(file)} />
      </div>
      <Lines file={file} className="ml-2 mt-1" />
    </RowButton>
  )
}

// A submission's way to Live ---------------------------------------------------------------------------------------

type Step = "done" | "current" | "waiting" | "blocked" | "failed" | "todo"

/** Where a submission is on its way, as its three steps: the automated checks, approval, and going live. */
function stepsOf(stage: Stage): [checks: Step, approval: Step, live: Step] {
  switch (stage) {
    case "modules":
      return ["waiting", "todo", "todo"]
    case "checking":
      return ["current", "todo", "todo"]
    case "checks-failed":
      return ["failed", "todo", "todo"]
    case "waiting":
      return ["done", "current", "todo"]
    case "outdated":
      return ["done", "blocked", "todo"]
    case "approved":
      return ["done", "done", "current"]
    case "publish-failed":
      return ["done", "done", "failed"]
  }
}

const STEP_BAR: Record<Step, string> = {
  done: "bg-success/70",
  current: "bg-foreground/45",
  waiting: "bg-foreground/25",
  blocked: "bg-warning",
  failed: "bg-destructive",
  todo: "bg-foreground/10",
}

/** A submission's three steps as a bar of three, so a row shows at a glance how far along it is. */
function Track({ stage }: { stage: Stage }) {
  return (
    <div className="mt-2 flex" aria-hidden>
      {stepsOf(stage).map((step, at) => (
        <span key={at} className={cx("h-1 flex-1 rounded-full", at > 0 && "ml-1", STEP_BAR[step])} />
      ))}
    </div>
  )
}

/** A submission's way to Live, step by step, the card's words for each. */
function Timeline({ submission }: { submission: Submitted }) {
  const [checks, approval, live] = stepsOf(submission.stage)
  // A step that waits on a person shows an hourglass, as the card does, and one a machine works through shows a spinner.
  const rows: { step: Step; title: string; detail?: string; person?: boolean }[] = [
    { step: "done", title: "Submitted" },
    {
      step: checks,
      title: { done: "Automated checks passed", current: "Running automated checks", waiting: "Waiting for modules", failed: "Automated checks failed", blocked: "", todo: "Automated checks" }[checks],
      detail: checks === "waiting" ? "Checks run once the modules it uses are live." : undefined,
    },
    { step: approval, title: { done: "Approved", current: "Waiting for approval", waiting: "", failed: "", blocked: "Can't be approved yet", todo: "Approval" }[approval], person: true },
    {
      step: live,
      title: { done: "Live", current: "Publishing…", waiting: "", failed: "Publishing failed", blocked: "", todo: "Live" }[live],
      detail: live === "failed" ? "It goes live as soon as a publish succeeds." : undefined,
    },
  ]
  // Each step's icon sits in a column as wide as the icon, on a line as tall as its title, and the line down to the next
  // step fills the rest of the column, so the layout centers both rather than an offset set by hand.
  return (
    <ol>
      {rows.map((row, at) => {
        const last = at === rows.length - 1
        return (
          <li key={at} className="flex">
            <div className="mr-3 flex w-4 shrink-0 flex-col items-center">
              <span className="flex h-5 items-center">
                <StepIcon step={row.step} person={row.person ?? false} />
              </span>
              {!last && <span className={cx("my-1 w-px flex-1", row.step === "done" ? "bg-success/40" : "bg-foreground/15")} />}
            </div>
            <div className={cx("min-w-0 flex-1", !last && "pb-5")}>
              <p className={cx("text-[13px] leading-5", row.step === "todo" ? "text-muted-foreground" : "font-medium text-foreground")}>{row.title}</p>
              {row.detail && <p className="mt-0.5 text-xs leading-4 text-muted-foreground">{row.detail}</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/** A step's icon, a line icon in the status's color with nothing behind it, as the card's icons are. */
function StepIcon({ step, person }: { step: Step; person: boolean }) {
  switch (step) {
    case "done":
      return <CircleCheck className="size-4 text-success" />
    case "current":
      return person ? <Hourglass className="size-4 text-muted-foreground" /> : <Spinner className="size-4 text-muted-foreground" />
    case "waiting":
      return <Hourglass className="size-4 text-muted-foreground" />
    case "failed":
      return <CircleX className="size-4 text-destructive" />
    case "blocked":
      return <CircleAlert className="size-4 text-warning" />
    case "todo":
      return <Circle className="size-4 text-foreground/20" />
  }
}

// A file's page ------------------------------------------------------------------------------------------------------

/**
 * One file's page: its name and what changed, then the one thing in its way, what you write to send it, and how far its
 * submission is, each a piece of the page's island.
 */
function FilePage({ file, words, changes, host }: { file: ChangedFile; words: string; changes: ChangesView; host: PanelHost }) {
  const submission = sent(file)
  const { stands } = file
  const { account } = changes
  const pending = changes.pending[file.path] ?? null
  // Submit is open to an edit that's ready, and to a submission its author edited since, without errors, at a stage the
  // bot takes a new version at.
  const composer = stands.kind === "changed" || (submission !== null && submission.since && submission.errors === 0 && CHANGEABLE.includes(submission.stage))
  return (
    <>
      {/*
        What the file is, said once: its maker and kind over its name, as the EFB app names an aircraft, and its status. The
        file itself shows only as the two ways to look at it, the button that opens it, named by its file name, and the one
        that shows what changed, named by the lines it adds and takes out, since a row of its path beside its name said
        the same thing twice.
      */}
      <Piece className="px-4 pb-4 pt-4">
        <p className="truncate text-xs leading-4 text-muted-foreground">{[file.maker, file.fresh ? `New ${file.kind}` : file.kind === "profile" ? "Profile" : "Module"].filter(Boolean).join(" · ")}</p>
        <p className="mt-0.5 truncate text-[17px] font-semibold leading-6">{label(file)}</p>
        <div className="mt-2 flex">
          {/* Someone else's submission gets a short chip, since the box under it says the rest. */}
          <Chip
            status={
              submission
                ? STAGES[submission.stage]
                : stands.kind === "taken" && !stands.opened
                  ? { words: `In review by ${stands.submitter}`, tone: "quiet", icon: Lock }
                  : (editStatus(file) ?? { words: "Not submitted", tone: "quiet", icon: FilePen })
            }
          />
        </div>
        {/*
          The file and its edits as plain text that opens them, with a background only under the pointer, so the status
          chip above stands alone as the one pill, rather than three pills of two kinds reading as one row. The first sits
          out by its padding, so its icon lines up with the text above it.
        */}
        <div className="-ml-2 mt-3 flex min-w-0">
          <Button size="xs" variant="ghost" className="mr-1 min-w-0 px-2 font-normal text-muted-foreground" title={`Open ${file.path}`} onClick={() => host.open(file.path)}>
            <FileText />
            <span className="truncate">{file.path.slice(file.path.lastIndexOf("/") + 1)}</span>
          </Button>
          {/* It compares the file with the version the author started from, in VS Code, so it's named for their edits, apart from the card's Changes, which opens the pull request. */}
          <Button size="xs" variant="ghost" className="shrink-0 px-2 font-normal text-muted-foreground" title="Compare with the version you started from" onClick={() => host.diff(file.path)}>
            <GitCompareArrows />
            <span>Your edits</span>
            <Lines file={file} />
          </Button>
        </div>
      </Piece>
      <Obstacle file={file} pending={pending} host={host} />
      {/*
        The field comes before the progress, so what a note asks for is right under it. Until Discord is linked, linking
        stands in its place: the author sees their changes first, and meets the requirement when it's time to submit,
        before writing a word.
      */}
      {composer &&
        (account === "linked" ? (
          <Composer key={file.path} file={file} start={words} again={submission !== null} submitting={pending === "submitting"} contributor={changes.contributor} host={host} />
        ) : (
          <LinkStep linking={account === "linking"} host={host} />
        ))}
      {submission && (
        <Piece className="px-4 pb-4 pt-3">
          <p className="mb-3 text-xs font-medium text-muted-foreground">Progress</p>
          <Timeline submission={submission} />
          <DiscordButton onClick={() => host.card(submission.card)} />
        </Piece>
      )}
    </>
  )
}

/**
 * Linking Discord, which every submission needs, in the field's place and laid out as the field is, so it reads as the
 * step before writing. Its license line is the fine print under the button that agrees to it. The license's words are
 * the user's draft (user, 2026-12-08).
 */
function LinkStep({ linking, host }: { linking: boolean; host: PanelHost }) {
  if (linking)
    return (
      <Piece className="px-4 pb-4 pt-3.5">
        <p className="flex items-center text-[13px] font-medium leading-5">
          <Spinner className="mr-2 size-3.5 text-muted-foreground" />
          Finish linking in your browser
        </p>
        <p className="mt-1 text-xs leading-[18px] text-muted-foreground">Sign in to Discord there and pick your contributor name.</p>
        <Button variant="outline" className="mt-4 w-full" onClick={() => host.link(false)}>
          Cancel
        </Button>
      </Piece>
    )
  return (
    <Piece className="px-4 pb-4 pt-3.5">
      <p className="text-[13px] font-medium leading-5">Link Discord to submit</p>
      <p className="mt-1 text-xs leading-[18px] text-muted-foreground">Your submissions are posted and reviewed on Dual Input's Discord server, under your account.</p>
      <Button className="mt-4 w-full" onClick={() => host.link(true)}>
        <ExternalLink />
        <span>Link Discord</span>
      </Button>
      <p className="mt-3 text-[11px] leading-4 text-muted-foreground/80">Profiles you submit become part of Dual Input's community profiles, under the MIT license, for anyone to use, modify, build on, and redistribute.</p>
    </Piece>
  )
}

function DiscordButton({ onClick, className = "mt-4" }: { onClick: () => void; className?: string }) {
  return (
    <Button size="xs" variant="outline" className={className} onClick={onClick}>
      <MessagesSquare />
      <span>Open on Discord</span>
    </Button>
  )
}

/**
 * The one thing between a file and its next step, as a box in its color with the one button that deals with it, or
 * nothing. `pending` is what's on its way for the file, which a Bring in's button shows.
 */
function Obstacle({ file, pending, host }: { file: ChangedFile; pending: Pending | null; host: PanelHost }) {
  const { stands } = file
  const bringing = pending === "bringing-in" ? "Bringing in…" : null
  switch (stands.kind) {
    case "moved-on": {
      const who = whose(stands.by)
      return (
        <Note tone="warning" icon={CircleAlert} title="A newer version is live" action={<Act tone="warning" pending={bringing} onClick={() => host.update(file.path)}>{who ? `Bring in ${who}` : "Bring in the changes"}</Act>}>
          {who ?? "Changes"} to this {file.kind} went live after you started editing. Bring them into your copy so you can submit your edits.
        </Note>
      )
    }
    case "clashes":
      return (
        <Note tone="warning" icon={CircleAlert} title={`Resolve ${plural(stands.count, "clash", "clashes")}`} action={<Act tone="warning" onClick={() => host.open(file.path)}>Resolve clashes</Act>}>
          You and the live version changed the same lines. Pick what to keep.
        </Note>
      )
    case "errors":
      return <ErrorsNote count={stands.count} host={host} />
    case "taken":
      return (
        <Note tone="quiet" icon={Lock} title={stands.opened ? `This is ${stands.submitter}'s submission` : `${stands.submitter}'s submission is in review`} action={<DiscordButton className="" onClick={() => host.card(stands.card)} />}>
          {stands.opened ? `Only ${stands.submitter} can change it. Share your edits in its post on Discord.` : `There can only be one submission for a ${file.kind} at a time. Wait for it to go live to submit yours.`}
        </Note>
      )
    case "submitted":
      if (stands.stage === "outdated")
        return (
          <Note tone="warning" icon={CircleAlert} title="A newer version is live" action={<Act tone="warning" pending={bringing} onClick={() => host.update(file.path)}>Bring in the changes</Act>}>
            This {file.kind} changed after you submitted. Bring the changes into your copy, then submit again.
          </Note>
        )
      // Errors in the edits since it was sent keep the field away, and show above its progress, which stays.
      if (stands.errors > 0) return <ErrorsNote count={stands.errors} host={host} />
      // A submission edited since needs no note: the field under it asks what changed and adds it.
      if (stands.stage === "checks-failed" && !stands.since)
        return (
          <Note tone="trouble" icon={X} title="The automated checks failed" action={<Act tone="trouble" onClick={() => host.card(`${stands.pullRequest}/checks`)}>See what failed</Act>}>
            If the reason isn't clear, ask xip on Discord.
          </Note>
        )
      return null
    case "changed":
      return null
  }
}

function ErrorsNote({ count, host }: { count: number; host: PanelHost }) {
  return <Note tone="trouble" icon={X} title={`Fix ${plural(count, "error", "errors")} to submit`} action={<Act tone="trouble" onClick={host.problems}>Show problems</Act>} />
}

const BOX: Record<Tone, string> = { quiet: "bg-foreground/[0.06]", warning: "bg-warning/10", trouble: "bg-destructive/10" }
/** A box's words: its color for a warning or a failure, title and line both, so the line reads as part of the warning. */
const BOX_TITLE: Record<Tone, string> = { quiet: "text-foreground", warning: "text-warning", trouble: "text-destructive" }
const BOX_LINE: Record<Tone, string> = { quiet: "text-muted-foreground", warning: "text-warning/85", trouble: "text-destructive/85" }

/** A box in a piece of the page, tinted in its color: its icon, its title, a line on why, and its button. */
function Note({ tone, icon: Icon, title, action, children }: { tone: Tone; icon: LucideIcon; title: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <Piece className="px-3 py-3">
      <div className={cx("flex rounded-2xl px-3.5 py-3", BOX[tone])}>
        <Icon className={cx("mr-2.5 mt-0.5 size-4 shrink-0", TEXT[tone])} />
        <div className="min-w-0 flex-1">
          <p className={cx("text-[13px] font-medium leading-5", BOX_TITLE[tone])}>{title}</p>
          {children && <p className={cx("mt-0.5 text-xs leading-[18px]", BOX_LINE[tone])}>{children}</p>}
          {action && <div className="mt-3">{action}</div>}
        </div>
      </div>
    </Piece>
  )
}

/** A box's button, filled in the box's color, which shows `pending`'s words with a spinner, and stays off, while its work is on its way. */
function Act({ tone, pending = null, onClick, children }: { tone: Tone; pending?: string | null; onClick: () => void; children: string }) {
  return (
    <Button size="sm" variant={tone === "warning" ? "warning" : tone === "trouble" ? "danger" : "secondary"} disabled={pending !== null} onClick={onClick}>
      {pending === null ? (
        children
      ) : (
        <>
          <Spinner />
          <span>{pending}</span>
        </>
      )}
    </Button>
  )
}

/**
 * What the author changed, in a line or a few, which becomes their card's body and the commit's message, and Submit,
 * which they press each time, since sending is deliberate. It types into its own state and tells the extension each
 * change, so a keystroke never waits on the extension's view. Under it is the account it goes under, as `contributor`
 * names it, with the way to link another. While the Submit is `submitting`, which can take seconds, the field and the
 * button stay off and the button says so, and so does "Switch account", since a linking puts its own step in place of
 * the field, which read as being signed out while the Submit went on under the old account.
 */
function Composer({ file, start, again, submitting, contributor, host }: { file: ChangedFile; start: string; again: boolean; submitting: boolean; contributor: string | null; host: PanelHost }) {
  const [words, setWords] = useState(start)
  return (
    <Piece className="px-4 pb-4 pt-3.5">
      <label htmlFor="changes-words" className="text-[13px] font-medium leading-5">
        {again ? "What changed since you submitted?" : file.fresh ? `Describe this ${file.kind}` : "What did you change?"}
      </label>
      <textarea
        id="changes-words"
        rows={4}
        value={words}
        disabled={submitting}
        placeholder={again ? "Fixed the right tank too." : file.fresh ? "Covers the default variants. Lights, fuel, and the avionics sync." : "Fixed the fuel selector, which skipped OFF."}
        onChange={(event) => {
          setWords(event.target.value)
          host.describe(event.target.value)
        }}
        className="mt-2 block w-full resize-none rounded-2xl border border-transparent bg-field px-3 py-2.5 text-[13px] leading-5 outline-none placeholder:text-muted-foreground/60 focus:border-ring focus:ring-3 focus:ring-ring/30 disabled:pointer-events-none disabled:opacity-50"
      />
      <p className="mt-2 text-xs leading-[18px] text-muted-foreground">
        {again
          ? `Posted in the ${file.kind}'s Discord post, as an update to your submission.`
          : file.fresh
            ? `This starts the ${file.kind}'s post on Dual Input's Discord.`
            : `This goes with your submission in the ${file.kind}'s post on Dual Input's Discord.`}
      </p>
      {/* A new version is added to the submission, as the post's update says "added changes". */}
      <Button className="mt-4 w-full" disabled={!words.trim() || submitting} onClick={() => host.submit(file.path, words.trim())}>
        {submitting ? <Spinner /> : again ? <Plus /> : <Send />}
        <span>{submitting ? (again ? "Adding changes…" : "Submitting…") : again ? "Add changes" : "Submit"}</span>
      </Button>
      <p className="mt-3 text-[11px] leading-4 text-muted-foreground">
        {contributor ? `Submitting as ${contributor}` : "Submitting with your linked Discord account"} · <Link disabled={submitting} onClick={() => host.link(true)}>Switch account</Link>
      </p>
    </Piece>
  )
}

/** The page's rarer actions, out of the way in its head: the pull request, withdrawing, and discarding. */
function More({ file, host }: { file: ChangedFile; host: PanelHost }) {
  const submission = sent(file)
  // The bot withdraws a submission at the stages its states `CHANGEABLE` covers, an outdated one's among them, and refuses
  // one already approved, which is on its way live.
  const withdrawable = submission !== null && (CHANGEABLE.includes(submission.stage) || submission.stage === "outdated")
  return (
    <Popover>
      <PopoverTrigger>
        <Button size="icon-sm" variant="ghost" aria-label="More" className="text-muted-foreground">
          <Ellipsis className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 p-1.5">
        {submission && <MenuLine icon={ExternalLink} onPick={() => host.card(submission.pullRequest)}>View the pull request</MenuLine>}
        {withdrawable && <MenuLine icon={Undo2} onPick={() => host.withdraw(file.path)}>Withdraw submission</MenuLine>}
        {!file.fresh && (
          <MenuLine icon={Trash2} danger onPick={() => host.discard(file.path)}>
            Discard changes
          </MenuLine>
        )}
        {!submission && file.fresh && <p className="px-2 py-1.5 text-xs text-muted-foreground">Delete the file to drop a new {file.kind}.</p>}
      </PopoverContent>
    </Popover>
  )
}

/** A line of a menu, the whole line the target, as a line of the Sync log's menus is. */
function MenuLine({ icon: Icon, danger, onPick, children }: { icon: LucideIcon; danger?: boolean; onPick: () => void; children: string }) {
  return (
    <div
      role="menuitem"
      tabIndex={0}
      onClick={onPick}
      onKeyDown={(event) => (event.key === " " || event.key === "Enter") && (event.preventDefault(), onPick())}
      className={cx("flex cursor-default items-center rounded-xl px-2 py-1.5 text-xs outline-none hover:bg-muted/50 focus-visible:bg-muted/50", danger && "text-destructive")}
    >
      <Icon className={cx("mr-2 size-3.5", !danger && "text-muted-foreground")} />
      {children}
    </div>
  )
}

/**
 * A page sliding in: from the right as the author goes a step in, and from the left as they go back, so they feel where
 * they are without a trail of names. With `from` null, as the islands are when the panel opens, it shows at once. The
 * page's own style is its resting place and the animation only plays toward it, since a page waiting on an animation
 * frame stayed invisible in a tab the browser held in the background.
 */
export function Slide({ from, children }: { from: "right" | "left" | null; children: ReactNode }) {
  const page = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (from === null) return
    page.current?.animate([{ transform: `translateX(${from === "right" ? 16 : -16}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 160, easing: "ease-out" })
    // A page slides once, as it mounts.
  }, [])
  return (
    <div ref={page} className="flex min-h-0 flex-1 flex-col">
      {children}
    </div>
  )
}
