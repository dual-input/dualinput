// The `.dualinput\` folder inside the author's profiles folder, which keeps the version each file started from, its hash
// and a copy, so the extension knows what the author changed, and where a merge starts
// (record/areas/profiles/09-getting-and-submitting.md, "Staying current"). It lives inside the profiles folder, so it
// moves with it, and package.json's `configurationDefaults` hides it from the Explorer. Its `state.json` is also what
// makes a folder a profiles folder, where the extension updates files and submits them, so a checkout of the profiles'
// repository, which has none, is left to git. It imports nothing of VS Code's, so Node's test runner tests it alone.

import fs from "node:fs"
import path from "node:path"

import type { Sources } from "./site.ts"

/**
 * The record of the folder's files, inside the profiles folder. package.json's `workspaceContains` activation event names
 * the same path, so change both together.
 */
export const STATE_FILE = ".dualinput/state.json"

/** Each starting version's copy, as `.dualinput/versions/<hash>.yaml`, kept once for every file that started from it. */
const VERSIONS = ".dualinput/versions"

/** What the extension keeps of one file of the folder, by its path in the folder, as `aircraft/asobo-c172sp.yaml`. */
export type FileRecord = {
  /** The hash of the version the file started from, which versions/ holds a copy of, or null for one started from nothing. */
  start: string | null
  /** The hash of what the author last submitted of it, which says whether they changed it since. */
  sent?: string
  /**
   * The start the author last submitted it from. The bot can mark a submission outdated before the profiles' site
   * publishes the version that outdated it, so a start that still equals this one says the author hasn't brought that
   * version's changes in yet.
   */
  sentFrom?: string | null
  /** The submission "Open in VS Code" downloaded into it, and that text's hash. */
  opened?: { submission: string; hash: string }
  /**
   * The hash of the author's text before "Bring in" merged the live version into it, and the start it had then. The
   * merge is an edit the author can undo, and an undo puts back a text that didn't start from the live version, so
   * while the file holds that text it starts from this start again (`startOf`), and Submit never sends it on top of
   * the live version.
   */
  merged?: { from: string; start: string | null }
}

/** The folder's record: sources.json as the site last answered, with its ETag, and each file the extension keeps a record of. */
export type State = { etag: string | null; live: Sources; files: Record<string, FileRecord> }

export const EMPTY: State = { etag: null, live: {}, files: {} }

/** The version a file whose text hashes to `hash` started from: the one before its "Bring in" while it holds the text from before it, and its start otherwise. */
export function startOf(record: FileRecord | undefined, hash: string): string | null {
  return record?.merged?.from === hash ? record.merged.start : (record?.start ?? null)
}

/** A file's record with a new start, which ends what its note of the text before a "Bring in" says. */
export function restarted(record: FileRecord | undefined, start: string | null): FileRecord {
  const next: FileRecord = { ...record, start }
  delete next.merged
  return next
}

/** A file's full path, from its path in the folder, whose parts a slash parts. */
export function fullPath(folder: string, file: string): string {
  return path.join(folder, ...file.split("/"))
}

/**
 * The folder's record, or null for a folder that isn't a profiles folder: one with no record, or a checkout of a
 * repository. A record that doesn't read counts as none, so the extension updates and removes nothing it can't account for.
 */
export function readState(folder: string): State | null {
  if (fs.existsSync(path.join(folder, ".git"))) return null
  let read: Partial<State>
  try {
    read = JSON.parse(fs.readFileSync(fullPath(folder, STATE_FILE), "utf8")) as Partial<State>
  } catch {
    return null
  }
  return { etag: read.etag ?? null, live: read.live ?? {}, files: read.files ?? {} }
}

/** Writes the folder's record whole, through a file beside it, so a VS Code closed mid-write leaves the last record whole. */
export function writeState(folder: string, state: State): void {
  const file = fullPath(folder, STATE_FILE)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(`${file}.new`, JSON.stringify(state, null, 2))
  fs.renameSync(`${file}.new`, file)
}

/** Keeps a copy of a version, once. */
export function keepVersion(folder: string, hash: string, text: string): void {
  const file = fullPath(folder, `${VERSIONS}/${hash}.yaml`)
  if (fs.existsSync(file)) return
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text)
}

/** A kept version's text, or null when there's no copy of it. */
export function readVersion(folder: string, hash: string): string | null {
  try {
    return fs.readFileSync(fullPath(folder, `${VERSIONS}/${hash}.yaml`), "utf8")
  } catch {
    return null
  }
}

/**
 * Removes the copies no file starts from, so versions/ holds one copy for each starting version and no more. The start
 * before a file's "Bring in" stays too, since an undo of the merge starts the file from it again.
 */
export function pruneVersions(folder: string, state: State): void {
  const kept = new Set(Object.values(state.files).flatMap((record) => [record.start, record.merged?.start ?? null].flatMap((start) => (start ? [`${start}.yaml`] : []))))
  const versions = fullPath(folder, VERSIONS)
  if (!fs.existsSync(versions)) return
  for (const name of fs.readdirSync(versions)) if (!kept.has(name)) fs.rmSync(path.join(versions, name), { force: true })
}

/**
 * Every profile and module in the folder, by its path in the folder: each `.yaml` in `aircraft/`, and anywhere under
 * `modules/`, as the language takes them (`PATTERNS` in ../builds.ts).
 */
export function folderFiles(folder: string): string[] {
  const found: string[] = []
  const walk = (at: string, deep: boolean) => {
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(fullPath(folder, at), { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith(".yaml")) found.push(`${at}/${entry.name}`)
      else if (deep && entry.isDirectory()) walk(`${at}/${entry.name}`, true)
    }
  }
  walk("aircraft", false)
  walk("modules", true)
  return found.sort()
}
