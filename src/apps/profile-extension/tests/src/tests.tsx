// The Testing panel, the extension's view in VS Code's bottom panel beside the Sync log: each `@test` comment in the file
// in the editor, for an author to check off on a test flight, drawn with the kit in the palette that matches VS Code's
// theme (record/areas/profiles/03-the-extension.md, its note of 2026-11-29). It shows one file, the profile or module
// last in the editor, since a workspace's every profile would bury the one being flown. A note's whole row is its
// checkbox, so a check lands wherever it's pressed mid-flight, and the entry's key at its end opens its line. After the
// flight, Delete checked deletes the notes that passed from the file, and the rest stay for the next one. It draws from
// the file's notes alone, so the extension wires it to `serve` by posting them.

import { Button, Checkbox, Confirm, cx, Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle, Link, Root } from "@dualinput/ui"
import { CircleCheck, EyeOff, ListChecks, RotateCcw, Trash2 } from "lucide-react"

import { CUT, FOOT, HEAD, HEAD_LINE, INSET, ISLAND, THIN_SCROLLBAR } from "../../panel/src/island.ts"
import type { Palette } from "../../panel/src/view.ts"
import { counts, noteLabel, type TestNote } from "../../src/tests-panel.ts"

/**
 * What the panel calls on the file it shows: checking a note, unchecking them all, deleting the checked ones from the
 * file, opening a note's line, and hiding the checked notes.
 */
export type TestsHost = {
  check(uri: string, text: string, checked: boolean): void
  uncheckAll(uri: string): void
  deleteChecked(uri: string): void
  open(uri: string, note: TestNote): void
  hideChecked(hide: boolean): void
}

export function Tests({ uri, notes, palette, hideChecked, host }: { uri: string | null; notes: TestNote[]; palette: Palette; hideChecked: boolean; host: TestsHost }) {
  const { checked, all } = counts(notes)
  const shown = hideChecked ? notes.filter((note) => !note.checked) : notes
  return (
    <Root palette={palette} style={{ height: "100%" }}>
      <div className={cx("flex h-full flex-col", INSET)}>
        {/* With no notes, the island is its empty state alone, since a head of controls that do nothing yet is noise. */}
        {uri !== null && all > 0 && (
          <div className={cx("shrink-0", HEAD)}>
            <div className={cx(HEAD_LINE, "px-3.5")}>
              <Progress checked={checked} all={all} />
              <span className="ml-auto" />
              <Button size="xs" variant="ghost" aria-pressed={hideChecked} onClick={() => host.hideChecked(!hideChecked)} className={cx("mr-1", hideChecked && "bg-primary/15 text-primary hover:bg-primary/20")}>
                <EyeOff />
                Hide checked
              </Button>
              <Button size="xs" variant="ghost" disabled={checked === 0} onClick={() => host.uncheckAll(uri)} className="mr-1">
                <RotateCcw />
                Uncheck all
              </Button>
              {/*
                It deletes the notes' comments from the file, so it asks first, in the kit's popover. The deletion is an
                edit in the editor, which shows the file changed until it's saved, and which one undo takes back. The
                question gives no count, which the head shows, since the popover fades out after the count has fallen
                to 0.
              */}
              <Confirm size="xs" variant="ghost" goVariant="danger" align="end" disabled={checked === 0} question="Delete the checked tests from this file?" go="Delete" onConfirm={() => host.deleteChecked(uri)}>
                <Trash2 />
                Delete checked
              </Confirm>
            </div>
          </div>
        )}
        <div className={cx("flex min-h-0 flex-1 flex-col overflow-hidden", uri !== null && all > 0 ? cx(CUT, FOOT) : ISLAND)}>
          {uri === null ? (
            <NoFile />
          ) : all === 0 ? (
            <NoNotes />
          ) : shown.length === 0 ? (
            <AllChecked all={all} show={() => host.hideChecked(false)} />
          ) : (
            <div className={cx("min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5", THIN_SCROLLBAR)}>
              {shown.map((note) => (
                <Note key={`${note.line}:${note.text}`} uri={uri} note={note} host={host} />
              ))}
            </div>
          )}
        </div>
      </div>
    </Root>
  )
}

/** How far the flight's checks have come: the count, and a bar that turns the success color once every note is checked. */
function Progress({ checked, all }: { checked: number; all: number }) {
  const done = checked === all
  return (
    <div className="flex shrink-0 items-center text-[13px]">
      {done && <CircleCheck className="mr-1.5 size-4 text-success" />}
      <span className="whitespace-nowrap tabular-nums">{done ? `All ${all} checked` : `${checked} of ${all} checked`}</span>
      <span className="ml-3 h-1.5 w-28 overflow-hidden rounded-full bg-track">
        <span className={cx("block h-full rounded-full", done ? "bg-success" : "bg-primary")} style={{ width: `${(checked / all) * 100}%` }} />
      </span>
    </div>
  )
}

/**
 * A note's row, the whole of it a checkbox, by mouse or by Space or Enter. A checked note's words fade, so what's left
 * to check stands out. The entry's key at the row's end, or its line where it sits outside an entry, opens the note's
 * line, and a press on it checks nothing.
 */
function Note({ uri, note, host }: { uri: string; note: TestNote; host: TestsHost }) {
  const toggle = () => host.check(uri, note.text, !note.checked)
  return (
    <div
      role="checkbox"
      aria-checked={note.checked}
      tabIndex={0}
      onClick={(event) => {
        if (!(event.target instanceof Element && event.target.closest("a"))) toggle()
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== " " && event.key !== "Enter")) return
        event.preventDefault()
        toggle()
      }}
      className="flex min-h-8 cursor-pointer select-none items-start rounded-lg px-2 py-1.5 text-[13px] leading-5 outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
    >
      <Checkbox checked={note.checked} tabIndex={-1} aria-hidden className="pointer-events-none mr-2.5 mt-0.5" />
      <span className={cx("min-w-0 flex-1 break-words", note.checked && "text-muted-foreground", !note.text && "italic")}>{noteLabel(note)}</span>
      <Place uri={uri} note={note} host={host} />
    </div>
  )
}

/**
 * Where a note is: the entry's key, or its line where it sits outside an entry, which opens the line. It's muted, since
 * the note's words are what an author reads mid-flight, and where it sits is for later, back in the editor.
 */
function Place({ uri, note, host }: { uri: string; note: TestNote; host: TestsHost }) {
  return (
    <Link tone="plain" title={`Open line ${note.line + 1}`} onClick={() => host.open(uri, note)} className="ml-4 shrink-0 whitespace-nowrap text-xs leading-5 text-muted-foreground hover:text-foreground">
      {note.entry ?? `line ${note.line + 1}`}
    </Link>
  )
}

/** The panel before a profile has been in the editor, which it follows. */
function NoFile() {
  return (
    <Empty compact>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ListChecks />
        </EmptyMedia>
        <EmptyTitle>Open a profile</EmptyTitle>
        <EmptyDescription>
          Its test notes show here, each comment that starts with <Code>@test</Code>, to check off on a test flight.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

/** The panel on a file with no notes, which says how to write one. The bottom panel opens about 160px tall, so this takes the kit's compact empty state. */
function NoNotes() {
  return (
    <Empty compact>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ListChecks />
        </EmptyMedia>
        <EmptyTitle>No tests in this file</EmptyTitle>
        <EmptyDescription>
          Start a comment with <Code>@test</Code> anywhere in the file, as in <Code># @test the key holds START</Code>, and it shows here to check off on a test flight.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

/** The panel with every note checked and Hide checked on, which would otherwise look like a file with none. */
function AllChecked({ all, show }: { all: number; show: () => void }) {
  return (
    <Empty compact>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CircleCheck className="text-success" />
        </EmptyMedia>
        <EmptyTitle>{all === 1 ? "The 1 test is checked" : `All ${all} tests checked`}</EmptyTitle>
        <EmptyDescription>
          Hide checked is on.{" "}
          <Link className="font-medium" onClick={show}>
            Show checked
          </Link>
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

function Code({ children }: { children: string }) {
  return <code className="whitespace-nowrap rounded-md bg-muted px-1.5 py-px font-mono text-xs text-foreground">{children}</code>
}
