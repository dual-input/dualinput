// Run following the cursor: while the Dual Input panel shows Run, the cursor settling in another entry of the active
// editor shows Run for that entry. The extension waits for the cursor to settle and tells `serve` where it is, and
// `serve` decides what Run shows: an entry with a Run lens there, held while a Run is under way, with the value field
// the author last left on it (record/areas/profiles/04-the-extension-in-the-sim.md, "Run"). It imports nothing of
// VS Code's, so Node's test runner tests it alone.

import type { Command } from "./bridge.ts"

/**
 * How long the cursor rests before Run follows it, in ms, so arrowing through a file shows Run for the entry the
 * cursor stops in rather than for each one it passes (user, 2026-12-03).
 */
export const SETTLE = 200

/**
 * The server's command that takes the cursor's place. `serve` takes it by this name, in
 * tools/profile-builder/src/serve/sim.rs, so change both together.
 */
export const FOLLOW = "dualInput.panel.follow"

/** The active editor's cursor: its file's URI as the server writes it, and its line and character, counted from 0. */
export type Cursor = { uri: string; line: number; character: number }

/** The timer a follow waits on, which a test fakes: `after` runs `run` once `ms` pass, and returns what cancels it. */
export type Timer = { after(ms: number, run: () => void): () => void }

const SYSTEM: Timer = {
  after: (ms, run) => {
    const timer = setTimeout(run, ms)
    return () => clearTimeout(timer)
  },
}

/** What a follow asks of the extension: whether the panel shows Run, and sending the server a command. */
export type FollowEnds = { showsRun(): boolean; execute(command: Command): void }

export class Follow {
  private readonly ends: FollowEnds
  private readonly timer: Timer
  private cancel: (() => void) | null = null

  constructor(ends: FollowEnds, timer: Timer = SYSTEM) {
    this.ends = ends
    this.timer = timer
  }

  /**
   * The active editor's cursor moved, in a profile or a module, to `cursor`. Each move waits `SETTLE` again, and while
   * the panel shows anything but Run, a move does nothing.
   */
  moved(cursor: Cursor): void {
    this.stop()
    if (!this.ends.showsRun()) return
    this.cancel = this.timer.after(SETTLE, () => {
      this.cancel = null
      if (this.ends.showsRun()) this.ends.execute({ command: FOLLOW, arguments: [cursor.uri, { line: cursor.line, character: cursor.character }] })
    })
  }

  /**
   * Drops a move still settling: when another editor becomes active, whose cursor didn't move, and when a lens or a
   * command opens the panel on an entry, which a move just before it doesn't override.
   */
  stop(): void {
    this.cancel?.()
    this.cancel = null
  }
}
