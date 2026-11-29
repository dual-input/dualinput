// The Testing panel, the extension's view in VS Code's bottom panel beside the Sync log: each `@test` comment in the file
// in the editor, for an author to check off on a test flight, drawn with the kit in the palette that matches VS Code's
// theme (record/areas/profiles/03-the-extension.md, its note of 2026-11-29). It shows one file, the profile or module
// last in the editor, since a workspace's every profile would bury the one being flown. A note's whole row is its
// checkbox, so a check lands wherever it's pressed mid-flight, and the entry's key at its end opens its line. After the
// flight, Delete checked deletes the notes that passed from the file, and the rest stay for the next one. It draws from
// the file's notes alone, so the extension wires it to `serve` by posting them.

import { Button, Checkbox, Confirm, cx, Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle, Link, Root } from "@dualinput/ui"
import { CircleCheck, EyeOff, ListChecks, RotateCcw, Trash2 } from "lucide-react"
import type { CSSProperties } from "react"

import { CUT, FOOT, HEAD, HEAD_LINE, INSET, ISLAND, THIN_SCROLLBAR } from "../../panel/src/island.ts"
import type { Palette } from "../../panel/src/view.ts"
import type { Look, Syntax } from "../../src/syntax.ts"
import { counts, noteLabel, notePlace, type TestNote } from "../../src/tests-panel.ts"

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

export function Tests({ uri, notes, palette, syntax, hideChecked, host }: { uri: string | null; notes: TestNote[]; palette: Palette; syntax: Syntax; hideChecked: boolean; host: TestsHost }) {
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
                <Note key={`${note.line}:${note.text}`} uri={uri} note={note} syntax={syntax} host={host} />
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
 * A note's row, which checks it wherever it's pressed but on its place, by mouse, or by Space or Enter on its checkbox.
 * A checked note's words fade, so what's left to check stands out. The place at the row's end, the entry and field the
 * note is about or its line, opens the note's line. It sits outside the checkbox's own element, since the kit takes the
 * mouse from everything inside a checkbox, so a press and its release land on one element, which would leave the place
 * no hover and send its press to the checkbox.
 */
function Note({ uri, note, syntax, host }: { uri: string; note: TestNote; syntax: Syntax; host: TestsHost }) {
  const toggle = () => host.check(uri, note.text, !note.checked)
  return (
    <div
      onClick={(event) => {
        if (!(event.target instanceof Element && event.target.closest("a"))) toggle()
      }}
      className="flex min-h-8 cursor-pointer select-none items-start rounded-lg px-2 py-1.5 text-[13px] leading-5 hover:bg-muted/50 has-[[role=checkbox]:focus-visible]:bg-muted/50"
    >
      <div
        role="checkbox"
        aria-checked={note.checked}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key !== " " && event.key !== "Enter") return
          event.preventDefault()
          toggle()
        }}
        className="flex min-w-0 flex-1 items-start outline-none"
      >
        <Checkbox checked={note.checked} tabIndex={-1} aria-hidden className="mr-2.5 mt-0.5" />
        <span className={cx("min-w-0 flex-1 break-words", note.checked && "text-muted-foreground", !note.text && "italic")}>{noteLabel(note)}</span>
      </div>
      <Place uri={uri} note={note} syntax={syntax} host={host} />
    </div>
  )
}

/**
 * Where a note is, which opens its line: the entry it touches, as the Sync log draws a key, and the field, as the editor
 * draws a field's key, or its line, muted, for one touching neither, since a line number names nothing in the profile
 * (user, 2026-11-29).
 */
function Place({ uri, note, syntax, host }: { uri: string; note: TestNote; syntax: Syntax; host: TestsHost }) {
  const open = () => host.open(uri, note)
  const title = `Open line ${note.line + 1}`
  // A checked note's place fades with its words, so what's left to check stands out.
  const className = cx("ml-4 shrink-0 whitespace-nowrap", note.checked && "opacity-60")
  if (note.entry === null) {
    return (
      <Link tone="muted" title={title} onClick={open} className={className}>
        {notePlace(note).label}
      </Link>
    )
  }
  // The entry's look is the link's own, as the Sync log's key is, so the line a hover draws under the link is in its color.
  return (
    <Link tone="plain" title={title} onClick={open} className={className} style={lookOf(syntax.entry)}>
      {note.entry}
      {note.field !== null && <span style={lookOf(syntax.field)}>.{note.field}</span>}
    </Link>
  )
}

/**
 * A part's look as a style, the way the editor draws that part of a profile, or the text's own before the first post.
 * Its weight is set either way, since a field's part sits inside the entry's bold link.
 */
function lookOf(look: Look | undefined): CSSProperties | undefined {
  return look && { color: look.color, fontWeight: look.bold ? 600 : 400, fontStyle: look.italic ? "italic" : undefined }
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

/**
 * The panel on a file with no notes, which says how to write one, and under it, fainter, a whole one (user, 2026-11-29).
 * The bottom panel opens about 160px tall, so this takes the kit's compact empty state.
 */
function NoNotes() {
  return (
    <Empty compact>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ListChecks />
        </EmptyMedia>
        {/*
          Its lines balanced, since the column's width leaves the sentence's last word alone on a line otherwise. The
          kit's stylesheet makes no `text-wrap` class, which Coherent GT drops, and this panel runs in VS Code alone.
        */}
        <EmptyDescription style={{ textWrap: "balance" }}>
          Write a comment with <Code>@test</Code> anywhere in the file, and it shows here.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Code muted># @test this is an example test comment</Code>
      </EmptyContent>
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

/** Code in a sentence, in the text's color, or `muted`, fainter than the description above it, as an example under it. */
function Code({ children, muted = false }: { children: string; muted?: boolean }) {
  return <code className={cx("whitespace-nowrap rounded-md bg-muted px-1.5 py-px font-mono text-xs", muted ? "text-muted-foreground/70" : "text-foreground")}>{children}</code>
}
