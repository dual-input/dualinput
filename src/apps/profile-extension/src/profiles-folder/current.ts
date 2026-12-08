// Getting the profiles and keeping them current: each time VS Code starts in the profiles folder and each time its window
// comes back into focus, the extension asks the profiles' site for sources.json and brings the folder up to it
// (record/areas/profiles/09-getting-and-submitting.md, "Staying current"). A file the author hasn't changed moves to its
// newest version, a newly published one appears, and one taken out of the repository goes, while a file the author
// changed stays as they left it, and the Dual Input panel says its live version moved on. Getting the profiles is the
// same check on a folder with no record yet, where every file is new. It imports nothing of VS Code's, so Node's test
// runner tests it against a fake site.

import fs from "node:fs"
import path from "node:path"

import { type Fetch, fetchSources, fetchVersion, hashOf, PROFILES_SITE, type Sources } from "./site.ts"
import { EMPTY, type FileRecord, fullPath, keepVersion, pruneVersions, readState, readVersion, restarted, type State, writeState } from "./state.ts"

/** What staying current does to one file. */
export type Move =
  /** The file takes its newest version: a file new to the folder, one the author hadn't changed, or one they deleted. */
  | { kind: "write"; path: string; hash: string }
  /** The file already holds its newest version, as after the author's own submission went live, so that becomes its start. */
  | { kind: "adopt"; path: string; hash: string }
  /** The file left the repository and the author hadn't changed it, so it goes. */
  | { kind: "remove"; path: string }
  /** The file left the repository, and the author's changes stay, as a new file of theirs. */
  | { kind: "forget"; path: string }

/**
 * What staying current does to each file, from the site's newest versions, `live`, the folder's records, `files`, and
 * the hash of each file's text in the folder, `current`, null for one that isn't there. A file `held` has edits in an
 * editor that aren't saved, so nothing touches it until they are.
 */
export function plan(live: Sources, files: Record<string, FileRecord>, current: Record<string, string | null>, held: ReadonlySet<string>): Move[] {
  const moves: Move[] = []
  for (const path of [...new Set([...Object.keys(live), ...Object.keys(files)])].sort()) {
    if (held.has(path)) continue
    const newest = live[path]
    const record = files[path]
    const start = record?.start ?? null
    const now = current[path] ?? null
    if (newest === undefined) {
      if (start !== null) moves.push(now === start ? { kind: "remove", path } : { kind: "forget", path })
    } else if (now === newest) {
      if (start !== newest) moves.push({ kind: "adopt", path, hash: newest })
    } else if (now === null || now === start) {
      moves.push({ kind: "write", path, hash: newest })
    } else if (record?.sent === newest || record?.opened?.hash === newest) {
      // The newest version is one the author's text grew from, their own submission or the one they opened, so the edits
      // they made since stay theirs, counted from it.
      moves.push({ kind: "adopt", path, hash: newest })
    }
  }
  return moves
}

/** How many downloads run at once, so getting a few hundred files doesn't open a few hundred connections. */
const AT_ONCE = 8

/** What a check did: the folder's record after it, and the files it couldn't bring up to date, each with why. */
export type Checked = { state: State; failed: { path: string; why: string }[] }

/**
 * Brings the profiles folder up to the site's sources.json, and returns its record. A folder with no record starts from
 * an empty one, which is how getting the profiles fills a new folder. `progress` hears each download as it finishes.
 * A file whose download fails keeps its old record, so the next check tries it again.
 */
export async function stayCurrent(folder: string, fetch: Fetch, held: ReadonlySet<string>, progress?: (done: number, total: number) => void, site = PROFILES_SITE): Promise<Checked> {
  const state = readState(folder) ?? structuredClone(EMPTY)
  const fetched = await fetchSources(fetch, state.etag, site)
  const live = fetched?.sources ?? state.live
  const failed: Checked["failed"] = []
  const current: Record<string, string | null> = {}
  // A file that's there but doesn't read is left alone, as one with edits not yet saved is, since the plan would take it
  // for one the author deleted and write over it.
  const left = new Set(held)
  for (const file of new Set([...Object.keys(live), ...Object.keys(state.files)])) {
    try {
      current[file] = hashOfFile(folder, file)
    } catch (error) {
      left.add(file)
      failed.push({ path: file, why: reason(error) })
    }
  }
  const moves = plan(live, state.files, current, left)
  const downloads = moves.filter((move) => move.kind === "write" || (move.kind === "adopt" && current[move.path] !== move.hash)).length
  let done = 0
  const files = { ...state.files }
  const versionOf = async (hash: string) => {
    const text = readVersion(folder, hash) ?? (await fetchVersion(fetch, hash, site))
    progress?.(++done, downloads)
    return text
  }
  // The author can save a file while the downloads run, so a move that writes or removes one first checks that it still
  // holds what the plan read, and leaves it, record and all, when it doesn't, for the next check to plan again.
  const unchanged = (move: Move) => hashOfFile(folder, move.path) === (current[move.path] ?? null)
  await inTurns(moves, AT_ONCE, async (move) => {
    const file = fullPath(folder, move.path)
    try {
      switch (move.kind) {
        case "write": {
          const text = await versionOf(move.hash)
          if (!unchanged(move)) break
          fs.mkdirSync(path.dirname(file), { recursive: true })
          fs.writeFileSync(file, text)
          keepVersion(folder, move.hash, text)
          files[move.path] = { start: move.hash }
          break
        }
        case "adopt": {
          // A file that holds the version already is its copy, while it still does; one that grew from it takes the site's.
          const text = holding(file, move.hash) ?? (await versionOf(move.hash))
          keepVersion(folder, move.hash, text)
          files[move.path] = restarted(files[move.path], move.hash)
          break
        }
        case "remove":
          if (!unchanged(move)) break
          fs.rmSync(file, { force: true })
          delete files[move.path]
          break
        case "forget":
          delete files[move.path]
          break
      }
    } catch (error) {
      failed.push({ path: move.path, why: reason(error) })
    }
  })
  const next: State = { etag: fetched ? fetched.etag : state.etag, live, files }
  writeState(folder, next)
  pruneVersions(folder, next)
  return { state: next, failed }
}

/**
 * The hash of a file's bytes in the folder, or null when there's no such file. Any other failure to read it throws,
 * since a file that's there but doesn't read, as one another program holds open, isn't one to write over.
 */
export function hashOfFile(folder: string, file: string): string | null {
  try {
    return hashOf(fs.readFileSync(fullPath(folder, file)))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null
    throw error
  }
}

/** A file's text, while its bytes are still the version whose hash is `hash`, or null. */
function holding(file: string, hash: string): string | null {
  let bytes: Buffer
  try {
    bytes = fs.readFileSync(file)
  } catch {
    return null
  }
  // A byte-order mark stays in the text, as fetchVersion keeps it, so the copy hashes as the version does.
  return hashOf(bytes) === hash ? new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes) : null
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Runs `work` on each of `items`, `width` at a time. */
async function inTurns<T>(items: T[], width: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const lane = async () => {
    while (next < items.length) await work(items[next++]!)
  }
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, lane))
}
