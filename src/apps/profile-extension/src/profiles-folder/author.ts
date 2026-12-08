// What an author does with their profiles folder, in VS Code: getting the profiles, keeping them current, the changes
// the Dual Input panel shows, each of the panel's calls on them, Submit among them, and the `vscode://` links the
// browser hands back from the submission bot (record/areas/profiles/09-getting-and-submitting.md). What each file
// shows and what staying current does are decided in the modules beside this one, which Node's test runner tests, and
// this holds what only VS Code does: its editors, dialogs, secret storage, and settings.

import { execFile } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { promisify } from "node:util"

import * as vscode from "vscode"

import type { ChangedFile, ChangesPage, ChangesView, Going, Pending } from "../../panel/src/view.ts"
import type { ChangesCall } from "../bridge.ts"
import { appliedNotice, type Dialog, discardDialog, type Notice, openDialog, whose } from "./submit-words.ts"
import { afterRefusal, Bot, lastingLinking, newLinking, type Refusal, type Waiting } from "./bot.ts"
import { changedFile, clashesIn, nameAndMaker, ownSubmission } from "./changes.ts"
import { stayCurrent } from "./current.ts"
import { discordAppInstalled, linkToOpen } from "./discord.ts"
import { lineChanges } from "./lines.ts"
import { decode, fetchVersion, hashOf, isFilePath } from "./site.ts"
import { folderFiles, fullPath, keepVersion, pruneVersions, readState, readVersion, restarted, startOf, type State, writeState } from "./state.ts"

/** The author's token for the submission bot, in VS Code's secret storage, which keeps it out of their settings. */
const TOKEN = "dualInput.botToken"

/**
 * The token's account's contributor name, beside the token in secret storage, which every VS Code window shares, so a
 * window shows it from its start, before the bot answers, and while the bot can't be reached.
 */
const CONTRIBUTOR = "dualInput.contributorName"

/**
 * The linking under way, as `Linking` in ./bot.ts, in secret storage, which every VS Code window shares, since VS Code
 * hands the browser's `vscode://` link to one window, which may not be the one that started the linking.
 */
const LINKING = "dualInput.linking"

/**
 * The setting that names the profiles folder, which getting the profiles writes. package.json's `configuration` declares
 * it, and its Explorer button's `when` and its walkthrough step's completion read it, so change them together.
 */
const FOLDER_SETTING = "profilesFolder"

/** The scheme of a file's starting version, which "Your edits" compares the file with, read from its copy in `.dualinput\`. */
const START_SCHEME = "dualinput-start"

/** How long the panel's changes wait for typing to pause before they're found again, so a keystroke doesn't read the folder. */
const SETTLE_MS = 250

/**
 * What the language server gets for its variant error that names a waiting submission covering a path: the submissions
 * waiting, and the files live on the profiles' site, as the folder's record last read them, which get no such error.
 */
export type WaitingList = { waiting: Waiting[]; live: string[] }

/** What the extension gives the profiles folder: the panel, and the language server's waiting list and merge. */
export type AuthorEnds = {
  output: vscode.LogOutputChannel
  secrets: vscode.SecretStorage
  /** Posts the author's changes to the Dual Input panel, or null outside a profiles folder. */
  show(changes: ChangesView | null): void
  /** Hands the language server the submissions waiting, for the variant error that names one covering a path. */
  waiting(listed: WaitingList): void
  /** The language server's three-way merge of a file, which formats the three versions first, and the clashes it left. */
  merge(versions: { base: string; live: string; mine: string; liveLabel: string }): Promise<{ text: string; clashes: number }>
}

export class Author implements vscode.Disposable {
  private readonly ends: AuthorEnds
  private readonly bot: Bot
  /** The window's profiles folder, or null in a window that has none, as one on a checkout of the profiles' repository. */
  private folder: string | null = null
  private state: State | null = null
  private waiting: Waiting[] = []
  private account: ChangesView["account"] = "unlinked"
  private contributor: string | null = null
  /**
   * Where the panel is in the author's changes, the words typed on each file's page, and what's on its way for each file,
   * which outlive the panel's webview.
   */
  private page: Going = null
  private readonly words = new Map<string, string>()
  private readonly pending = new Map<string, Pending>()
  /** Whether Discord's app is installed, read once a session, as the first card opens. */
  private discordApp: Promise<boolean> | undefined
  /** Whose submissions moved each file's live version on, by its path and the two hashes, as the bot's Changes request names them. */
  private readonly by = new Map<string, string[]>()
  private readonly asked = new Set<string>()
  /** Each file's text as the folder held it last, kept while its size and time stay the same. */
  private readonly texts = new Map<string, { stamp: string; text: string; hash: string }>()
  /** Each starting version's text, by its hash, which never changes. */
  private readonly starts = new Map<string, string>()
  private readonly counts = new Map<string, { added: number; removed: number }>()
  private checking: Promise<void> | null = null
  /** The last change to the folder's record, which the next waits for. */
  private turn: Promise<unknown> = Promise.resolve()
  private timer: NodeJS.Timeout | undefined
  /** The view last posted, which a refusal compares against to tell whether the panel showed what stands in the way. */
  private last: ChangesView | null = null
  private watcher: vscode.FileSystemWatcher | undefined
  private readonly listening: vscode.Disposable[]

  constructor(ends: AuthorEnds) {
    this.ends = ends
    this.bot = new Bot(fetch, () => Promise.resolve(ends.secrets.get(TOKEN)))
    const settle = (uri: vscode.Uri) => {
      if (this.fileOf(uri)) this.schedule()
    }
    this.listening = [
      vscode.workspace.onDidChangeTextDocument(({ document }) => settle(document.uri)),
      vscode.workspace.onDidCloseTextDocument((document) => settle(document.uri)),
      vscode.languages.onDidChangeDiagnostics(({ uris }) => uris.some((uri) => this.fileOf(uri)) && this.schedule()),
      vscode.window.onDidChangeWindowState(({ focused }) => focused && void this.check()),
      vscode.workspace.onDidChangeWorkspaceFolders(() => void this.start()),
      ends.secrets.onDidChange(({ key }) => key === TOKEN && void this.tokenChanged()),
      vscode.workspace.registerTextDocumentContentProvider(START_SCHEME, { provideTextDocumentContent: (uri) => (uri.query ? this.startText(uri.query) : "") }),
    ]
  }

  /** Finds the window's profiles folder and brings it up to date, as VS Code starts in it or its folders change. */
  async start(): Promise<void> {
    const linked = Boolean(await this.ends.secrets.get(TOKEN))
    this.account = linked ? "linked" : "unlinked"
    this.contributor = linked ? ((await this.ends.secrets.get(CONTRIBUTOR)) ?? null) : null
    const folder = (vscode.workspace.workspaceFolders ?? []).map(({ uri }) => uri).find((uri) => uri.scheme === "file" && readState(uri.fsPath) !== null)?.fsPath ?? null
    if (folder !== this.folder) {
      this.watcher?.dispose()
      this.folder = folder
      this.state = folder === null ? null : readState(folder)
      this.watcher = folder === null ? undefined : vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, "{aircraft/*.yaml,modules/**/*.yaml}"))
      for (const event of this.watcher ? [this.watcher.onDidCreate, this.watcher.onDidChange, this.watcher.onDidDelete] : []) event(() => this.schedule())
    }
    this.post()
    await this.check()
  }

  dispose(): void {
    clearTimeout(this.timer)
    this.watcher?.dispose()
    for (const listener of this.listening) listener.dispose()
  }

  /**
   * Brings the folder up to the profiles' site and asks the bot for the submissions waiting, as VS Code starts in it and
   * as its window comes back into focus. A check asked for while one runs waits for that one.
   */
  check(): Promise<void> {
    const folder = this.folder
    if (!folder) return Promise.resolve()
    this.checking ??= this.inTurn(() => this.checkNow(folder)).finally(() => {
      this.checking = null
    })
    return this.checking
  }

  /**
   * Runs `work` once each change to the folder's record before it has finished. A check reads the record, waits on the
   * profiles' site, and writes the record back, so a Submit that recorded what it sent meanwhile would lose it. Work in
   * a turn calls `checkNow`, never `check`, which would wait for the turn it's in.
   */
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const run = this.turn.then(work, work)
    this.turn = run.catch(() => undefined)
    return run
  }

  private async checkNow(folder: string): Promise<void> {
    // The contributor name is the bot's, not the folder's, so its request runs beside the folder's check.
    const named = this.fetchContributor()
    try {
      const { state, failed } = await stayCurrent(folder, fetch, this.held())
      this.state = state
      for (const { path: file, why } of failed) this.ends.output.warn(`Dual Input couldn't update ${file}: ${why}`)
    } catch (error) {
      this.state = readState(folder)
      this.ends.output.warn(`Dual Input couldn't check for newer profiles: ${reason(error)}`)
    }
    // A Changes request that failed is asked again once per check, not at every view.
    this.asked.clear()
    await this.fetchWaiting()
    await named
    this.post()
  }

  /**
   * Asks the bot for the linked account's contributor name, so a rename with `/profiles name` shows at the next check,
   * and keeps it beside the token. A token the bot doesn't know is forgotten, so a file's page asks to link Discord.
   */
  private async fetchContributor(): Promise<void> {
    const failed = (why: string) => this.ends.output.warn(`Dual Input couldn't get your contributor name from its submission bot: ${why}`)
    try {
      const token = await this.ends.secrets.get(TOKEN)
      if (!token) return
      const answer = await this.bot.me()
      // A linking that finished meanwhile, as one that switched accounts, holds another account's token and name.
      if ((await this.ends.secrets.get(TOKEN)) !== token) return
      if (answer.ok) {
        if (answer.value === this.contributor) return
        await this.ends.secrets.store(CONTRIBUTOR, answer.value)
        this.contributor = answer.value
      } else if (afterRefusal(answer.refusal) === "relink") await this.forget()
      else failed(answer.refusal.message)
    } catch (error) {
      failed(reason(error))
    }
  }

  /** Forgets a token the bot doesn't know, and its name, so a file's page asks to link Discord. */
  private async forget(): Promise<void> {
    await this.ends.secrets.delete(CONTRIBUTOR)
    await this.ends.secrets.delete(TOKEN)
    this.account = "unlinked"
    this.contributor = null
  }

  /** Asks the bot for the submissions waiting, and hands the language server them, with the live files, which a check may have changed. */
  private async fetchWaiting(): Promise<void> {
    try {
      this.waiting = await this.bot.waiting()
    } catch (error) {
      this.ends.output.warn(`Dual Input couldn't get the submissions waiting from its submission bot: ${reason(error)}`)
    }
    this.ends.waiting(this.lastWaiting())
  }

  /** The waiting list as the bot last gave it, which a language server that starts again gets at once. */
  lastWaiting(): WaitingList {
    return { waiting: this.waiting, live: Object.keys(this.state?.live ?? {}) }
  }

  private async tokenChanged(): Promise<void> {
    const linked = Boolean(await this.ends.secrets.get(TOKEN))
    this.account = linked ? "linked" : this.account === "linking" ? "linking" : "unlinked"
    this.contributor = linked ? ((await this.ends.secrets.get(CONTRIBUTOR)) ?? null) : null
    this.post()
    // The bot marks the author's own submissions from the token, so another token changes which they are.
    await this.fetchWaiting()
    this.post()
  }

  // The panel's view -------------------------------------------------------------------------------------------------

  /**
   * Takes the panel from the changes' pages back to its islands, since a tool the author opens from the editor, such as
   * Run, shows in an island, and the pages stand in the islands' place.
   */
  leavePages(): void {
    if (this.page === null) return
    this.page = null
    this.post()
  }

  /** Finds the author's changes again once typing pauses. */
  private schedule(): void {
    if (this.timer) return
    this.timer = setTimeout(() => {
      this.timer = undefined
      this.post()
    }, SETTLE_MS)
  }

  private post(): void {
    this.last = this.build()
    this.ends.show(this.last)
  }

  private build(): ChangesView | null {
    const { folder, state } = this
    if (!folder || !state) return null
    const files: ChangedFile[] = []
    for (const file of new Set([...folderFiles(folder), ...Object.keys(state.files)])) {
      const read = this.textOf(folder, file)
      if (!read) continue
      const record = state.files[file]
      const startHash = startOf(record, read.hash)
      // `changedFile` leaves out the same files, and skipping them here spares reading each one's diagnostics.
      if (startHash === read.hash && !ownSubmission(file, this.waiting)) continue
      const live = state.live[file] ?? null
      const facts = { path: file, text: read.text, hash: read.hash, start: startHash === null ? null : { hash: startHash, text: this.startText(startHash) }, live, errors: this.errorsIn(fullPath(folder, file)), record }
      const changed = changedFile(facts, this.waiting, this.byFor(file, startHash, live), this.count)
      if (changed) files.push(changed)
    }
    // A file's page whose file left the list, as one discarded or gone live, gives way to the overview, or to the islands
    // once nothing's left.
    const shown = this.page?.kind === "file" ? this.page.path : null
    if (shown !== null && !files.some(({ path: file }) => file === shown)) this.page = files.length > 0 ? { kind: "overview" } : null
    const page: ChangesPage | null = this.page === null || this.page.kind === "overview" ? this.page : { kind: "file", path: this.page.path, words: this.words.get(this.page.path) ?? "" }
    return { files, account: this.account, contributor: this.contributor, pending: Object.fromEntries(this.pending), page }
  }

  /** A file's text and hash: an editor's while it holds edits not yet saved, and otherwise the folder's. */
  private textOf(folder: string, file: string): { text: string; hash: string } | null {
    const full = fullPath(folder, file)
    const editing = vscode.workspace.textDocuments.find((document) => document.isDirty && samePath(document.uri.fsPath, full))
    if (editing) {
      const text = editing.getText()
      return { text, hash: hashOf(text) }
    }
    let stat: fs.Stats
    try {
      stat = fs.statSync(full)
    } catch {
      return null
    }
    const stamp = `${stat.mtimeMs}:${stat.size}`
    const kept = this.texts.get(full)
    if (kept?.stamp === stamp) return kept
    const bytes = fs.readFileSync(full)
    const read = { stamp, text: decode(bytes), hash: hashOf(bytes) }
    this.texts.set(full, read)
    return read
  }

  private startText(hash: string): string {
    const kept = this.starts.get(hash)
    if (kept !== undefined) return kept
    const text = this.folder ? readVersion(this.folder, hash) : null
    if (text !== null) this.starts.set(hash, text)
    return text ?? ""
  }

  /** The lines a file changes, kept by its start and its text, since the view is built again as the author types. */
  private readonly count = (before: string, after: string) => {
    const key = `${hashOf(before)}:${hashOf(after)}`
    const kept = this.counts.get(key)
    if (kept) return kept
    if (this.counts.size > 500) this.counts.clear()
    const counted = lineChanges(before, after)
    this.counts.set(key, counted)
    return counted
  }

  private errorsIn(full: string): number {
    return vscode.languages.getDiagnostics(vscode.Uri.file(full)).filter(({ severity }) => severity === vscode.DiagnosticSeverity.Error).length
  }

  /**
   * Whose submissions moved a file's live version on, for one whose live version isn't the one it started from. The bot
   * answers once for each pair of versions, and until it does, the panel names nobody.
   */
  private byFor(file: string, start: string | null, live: string | null): string[] {
    if (live === null || live === start) return []
    const key = `${file}\n${start}\n${live}`
    const known = this.by.get(key)
    if (known) return known
    if (!this.asked.has(key)) {
      this.asked.add(key)
      this.bot.changes(file, start).then(
        (names) => {
          this.by.set(key, names)
          this.schedule()
        },
        (error: unknown) => this.ends.output.warn(`Dual Input couldn't ask its submission bot who changed ${file}: ${reason(error)}`),
      )
    }
    return []
  }

  private async byOf(file: string, start: string | null, live: string): Promise<string[]> {
    const key = `${file}\n${start}\n${live}`
    const known = this.by.get(key) ?? (await this.bot.changes(file, start).catch(() => []))
    this.by.set(key, known)
    return known
  }

  /** A file of the profiles folder, by its path there, or null for any other. */
  private fileOf(uri: vscode.Uri): string | null {
    if (!this.folder || uri.scheme !== "file") return null
    const relative = path.relative(this.folder, uri.fsPath)
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) return null
    const file = relative.split(path.sep).join("/")
    return /^(?:aircraft|modules)\//i.test(file) ? file : null
  }

  /** The files with edits in an editor not yet saved, which staying current leaves alone. */
  private held(): Set<string> {
    return new Set(vscode.workspace.textDocuments.filter(({ isDirty }) => isDirty).flatMap(({ uri }) => this.fileOf(uri) ?? []))
  }

  // The panel's calls -----------------------------------------------------------------------------------------------

  /** One of the panel's calls on the author's changes, whose failure the author sees, since they asked for it. */
  heard(call: ChangesCall): void {
    const doing: Record<ChangesCall["kind"], string> = {
      go: "show your changes",
      open: "open the file",
      diff: "compare the file",
      describe: "keep your words",
      update: "bring in the changes",
      link: "start linking Discord",
      submit: "submit the file",
      withdraw: "withdraw the submission",
      discard: "discard your changes",
      card: "open the link",
    }
    this.answer(call).catch((error: unknown) => {
      void vscode.window.showErrorMessage(`Dual Input couldn't ${doing[call.kind]}: ${reason(error)}`)
      this.post()
    })
  }

  private async answer(call: ChangesCall): Promise<void> {
    switch (call.kind) {
      case "go":
        this.page = call.to
        return this.post()
      case "describe":
        // The panel holds what it shows as the author types, so the words are kept for its next view and nothing's posted.
        if (this.page?.kind === "file") this.words.set(this.page.path, call.words)
        return
      case "open":
        return this.open(call.path)
      case "diff":
        return this.diff(call.path)
      case "update":
        return this.whilePending(call.path, "bringing-in", () => this.bringIn(call.path))
      case "link":
        return this.link(call.start)
      case "submit":
        return this.whilePending(call.path, "submitting", () => this.submit(call.path, call.words))
      case "withdraw":
        return this.inTurn(() => this.withdraw(call.path))
      case "discard":
        return this.inTurn(() => this.discard(call.path))
      case "card":
        if (call.url) await vscode.env.openExternal(vscode.Uri.parse(linkToOpen(call.url, await (this.discordApp ??= discordAppInstalled()))))
        return
    }
  }

  /**
   * Runs a Submit or a Bring in of a file in a turn of the folder's record, with the file's page showing it on its button
   * from the press until it's done. A Submit can take seconds, and a second press meanwhile would send the bot a second
   * version of the submission, so a press on a file with either on its way does nothing.
   */
  private async whilePending(file: string, pending: Pending, work: () => Promise<void>): Promise<void> {
    if (this.pending.has(file)) return
    this.pending.set(file, pending)
    this.post()
    try {
      await this.inTurn(work)
    } finally {
      this.pending.delete(file)
      this.post()
    }
  }

  private ready(): { folder: string; state: State } {
    if (!this.folder || !this.state) throw new Error("this window has no profiles folder")
    return { folder: this.folder, state: this.state }
  }

  /** Opens a file, at its first clash when it has one. */
  private async open(file: string): Promise<void> {
    const { folder } = this.ready()
    const first = clashesIn(this.textOf(folder, file)?.text ?? "").first
    const at = first === null ? undefined : new vscode.Range(first, 0, first, 0)
    await vscode.window.showTextDocument(vscode.Uri.file(fullPath(folder, file)), { selection: at })
  }

  /** VS Code's diff of the version a file started from, a new file's being empty, and the file. */
  private async diff(file: string): Promise<void> {
    const { folder, state } = this.ready()
    const start = vscode.Uri.from({ scheme: START_SCHEME, path: `/${file}`, query: startOf(state.files[file], this.textOf(folder, file)?.hash ?? "") ?? "" })
    await vscode.commands.executeCommand("vscode.diff", start, vscode.Uri.file(fullPath(folder, file)), `${path.posix.basename(file)} (Started from ↔ Yours)`)
  }

  /**
   * "Bring in Mia's changes": the language server merges the version the file started from, its live version, and the
   * author's, the file takes the merge as an edit they can undo, and the live version becomes its start. A clash stays in
   * the file between conflict markers, which the notice's button goes to. The record keeps the author's text from before,
   * and the start it had, which an undo of the merge goes back to.
   */
  private async bringIn(file: string): Promise<void> {
    const { folder, state } = this.ready()
    const uri = vscode.Uri.file(fullPath(folder, file))
    const document = await vscode.workspace.openTextDocument(uri)
    const mine = document.getText()
    const record = state.files[file]
    const start = startOf(record, hashOf(mine))
    const live = state.live[file] ?? null
    // A page drawn before the last check offered what that check settled, so the check shows where the file stands.
    if (live === null || live === start) return this.checkNow(folder)
    const by = await this.byOf(file, start, live)
    const liveText = readVersion(folder, live) ?? (await fetchVersion(fetch, live))
    // Serve labels a clash's live side `Live version (Mia's changes)`, or `Live version` alone for an empty label.
    const merged = await this.ends.merge({ base: start === null ? "" : this.startText(start), live: liveText, mine, liveLabel: whose(by) ?? "" })
    await replaceText(document, merged.text)
    keepVersion(folder, live, liveText)
    state.files[file] = { ...restarted(record, live), merged: { from: hashOf(mine), start } }
    writeState(folder, state)
    pruneVersions(folder, state)
    this.post()
    // VS Code settles a notification's promise only as it closes, which may be never, and every later call on the folder
    // waits for this turn, so the turn doesn't wait for it.
    void notify(appliedNotice(by, merged.clashes))
      .then((pressed) => (pressed === null ? undefined : this.open(file)))
      .catch((error: unknown) => void vscode.window.showErrorMessage(`Dual Input couldn't open the file: ${reason(error)}`))
  }

  /**
   * Linking Discord: the bot's page in the browser starts Discord's sign-in, and the browser hands the code back through
   * the `vscode://` link, which `handleUri` trades for the token, with the nonce kept as the linking started. Stopping
   * only stops the panel waiting, so a linking finished in the browser afterward still links. "Switch account" starts a
   * linking with an account linked, which keeps submitting until the new account's token replaces it.
   */
  private async link(start: boolean): Promise<void> {
    const before = async () => ((await this.ends.secrets.get(TOKEN)) ? "linked" : "unlinked")
    if (!start) {
      if (this.account === "linking") this.account = await before()
      return this.post()
    }
    const linking = newLinking(Date.now())
    await this.ends.secrets.store(LINKING, JSON.stringify(linking))
    this.account = "linking"
    this.post()
    if (!(await vscode.env.openExternal(vscode.Uri.parse(this.bot.linkPage(linking.nonce))))) {
      this.account = await before()
      this.post()
    }
  }

  /**
   * Sends a file, saved first, with the version it started from and the author's words, and keeps what was sent. The
   * profiles' CI checks that a file is as the formatter writes it, with LF line endings. package.json's `files.eol`
   * gives a new profile LF ones, but one made outside VS Code, or before the extension set that, can have Windows' CRLF
   * ones, so a file with CRLF ones goes to LF first, and the file holds what was sent.
   */
  private async submit(file: string, words: string): Promise<void> {
    const { folder, state } = this.ready()
    const uri = vscode.Uri.file(fullPath(folder, file))
    const document = await vscode.workspace.openTextDocument(uri)
    if (document.eol === vscode.EndOfLine.CRLF) {
      const edit = new vscode.WorkspaceEdit()
      edit.set(uri, [vscode.TextEdit.setEndOfLine(vscode.EndOfLine.LF)])
      if (!(await vscode.workspace.applyEdit(edit))) throw new Error("VS Code didn't take its LF line endings")
    }
    if (document.isDirty && !(await document.save())) throw new Error("VS Code didn't save it")
    const read = this.textOf(folder, file)
    if (!read) throw new Error(`${file} isn't in the profiles folder`)
    const content = read.text.replaceAll("\r\n", "\n")
    const base = startOf(state.files[file], read.hash)
    const answer = await this.bot.submit({ file, content, base, description: words })
    if (!answer.ok) return this.refused(file, answer.refusal, "submit")
    state.files[file] = { start: base, sent: hashOf(content), sentFrom: base }
    writeState(folder, state)
    this.words.delete(file)
    await this.fetchWaiting()
    this.post()
  }

  private async withdraw(file: string): Promise<void> {
    const own = this.waiting.find((one) => one.file === file && one.mine)
    if (own) {
      const answer = await this.bot.withdraw(own.submission)
      if (!answer.ok) return this.refused(file, answer.refusal, "withdraw your submission of")
    }
    await this.fetchWaiting()
    this.post()
  }

  /**
   * After the bot refused a call, the extension finds out what stands in the way, so the panel shows it, and says the
   * bot's sentence when the file's page would show nothing new, as when the profiles' site hasn't published the newer
   * version the bot found.
   */
  private async refused(file: string, refusal: Refusal, doing: string): Promise<void> {
    const shown = () => JSON.stringify([this.last?.files.find(({ path: one }) => one === file)?.stands, this.last?.account])
    const before = shown()
    const after = afterRefusal(refusal)
    if (after === "relink") await this.forget()
    if (after === "sources" && this.folder) await this.checkNow(this.folder)
    if (after === "waiting") await this.fetchWaiting()
    this.post()
    if (shown() === before) void vscode.window.showWarningMessage(`Dual Input couldn't ${doing} ${this.titleOf(file)}: ${refusal.message}`)
  }

  /**
   * Asks, then puts a file back to its live version, so a file whose live version moved on while the author worked comes
   * back current rather than to the old version it started from. A file taken out of the profiles has no live version,
   * so it goes back to its start, and a new file has nothing to go back to, so the panel offers none.
   */
  private async discard(file: string): Promise<void> {
    const { folder, state } = this.ready()
    const start = startOf(state.files[file], this.textOf(folder, file)?.hash ?? "")
    if (!start || !(await ask(discardDialog(this.titleOf(file))))) return
    const back = state.live[file] ?? start
    const text = readVersion(folder, back) ?? (await fetchVersion(fetch, back))
    await writeText(folder, file, text)
    keepVersion(folder, back, text)
    state.files[file] = { start: back }
    writeState(folder, state)
    pruneVersions(folder, state)
    this.words.delete(file)
    this.post()
  }

  /** A file's name, as `Cessna 172 Skyhawk`, which the dialogs call it by, or its file's name for one with none. */
  private titleOf(file: string): string {
    return this.last?.files.find(({ path: one }) => one === file)?.name ?? path.posix.basename(file)
  }

  // The browser's hand-back -----------------------------------------------------------------------------------------

  /**
   * A `vscode://dual-input.dualinput-profiles/` link, which VS Code hands the extension that registered for it: `/link`
   * from the bot's page once Discord is linked, and `/open` from a card's "Open in VS Code" (documented,
   * https://code.visualstudio.com/api/references/vscode-api#window.registerUriHandler). The bot names both in
   * src/bot/src/link.ts and src/bot/src/open.ts, so change them together.
   */
  async handleUri(uri: vscode.Uri): Promise<void> {
    const query = new URLSearchParams(uri.query)
    if (uri.path === "/link") {
      try {
        // Only a linking this PC started trades a code, so a link someone else made links nobody here to their account.
        const linking = lastingLinking(await this.ends.secrets.get(LINKING), Date.now())
        if (!linking) throw new Error("no linking started in VS Code is waiting for this link")
        const { token, name } = await this.bot.trade(query.get("code") ?? "", linking.nonce)
        // The name goes in first, since every window reads it as it hears of the token.
        if (name) await this.ends.secrets.store(CONTRIBUTOR, name)
        else await this.ends.secrets.delete(CONTRIBUTOR)
        await this.ends.secrets.store(TOKEN, token)
        await this.ends.secrets.delete(LINKING)
      } catch (error) {
        // A failed trade leaves the token there was, if any.
        this.account = (await this.ends.secrets.get(TOKEN)) ? "linked" : "unlinked"
        this.post()
        void vscode.window.showErrorMessage(`Dual Input couldn't link Discord: ${reason(error)}`)
        return
      }
      return this.tokenChanged()
    }
    if (uri.path === "/open") {
      try {
        await this.inTurn(() => this.openSubmission(query.get("submission") ?? ""))
      } catch (error) {
        void vscode.window.showErrorMessage(`Dual Input couldn't open the submission: ${reason(error)}`)
      }
    }
  }

  /**
   * "Open in VS Code": the submission's newest version goes into the author's profiles folder, asking first when it would
   * replace changes of theirs, and the version it started from becomes the file's start. Someone else's shows on the
   * panel as theirs and opened, and the author's own, opened on another PC, as theirs to change.
   */
  private async openSubmission(id: string): Promise<void> {
    const folder = this.folder ?? savedFolder()
    if (!folder) {
      const get = "Get Dual Input's profiles"
      // As with the notice after "Bring in", the turn doesn't wait for this one to close.
      void Promise.resolve(vscode.window.showInformationMessage("Get Dual Input's profiles first, then open the submission again.", get))
        .then((pressed) => (pressed === get ? this.getProfiles() : undefined))
        .catch((error: unknown) => void vscode.window.showErrorMessage(`Dual Input couldn't get the profiles: ${reason(error)}`))
      return
    }
    const answer = await this.bot.version(id)
    if (!answer.ok) {
      void vscode.window.showWarningMessage(`Dual Input couldn't open the submission: ${answer.refusal.message}`)
      return
    }
    const { file, content, base } = answer.value
    if (!isFilePath(file)) throw new Error(`the bot named ${file}, which isn't a profile or a module`)
    const state = readState(folder)
    if (!state) throw new Error(`${folder} isn't a profiles folder`)
    const waiting = await this.bot.waiting()
    const submission = waiting.find((one) => one.submission === id)
    const mine = submission?.mine ?? false
    const hash = hashOf(content)
    const record = state.files[file]
    const now = currentText(folder, file)
    if (now !== null && hashOf(now) !== hash && hashOf(now) !== startOf(record, hashOf(now))) {
      if (!(await ask(openDialog(nameAndMaker(now).name ?? path.posix.basename(file), mine ? null : (submission?.submitter ?? "someone"))))) return
    }
    if (base !== null) keepVersion(folder, base, readVersion(folder, base) ?? (await fetchVersion(fetch, base)))
    await writeText(folder, file, content)
    state.files[file] = { start: base, ...(mine ? { sent: hash, sentFrom: base } : { opened: { submission: id, hash } }) }
    writeState(folder, state)
    pruneVersions(folder, state)
    if (folder !== this.folder) return openFolder(folder)
    this.state = state
    this.waiting = waiting
    this.ends.waiting(this.lastWaiting())
    this.page = { kind: "file", path: file }
    this.post()
    await vscode.window.showTextDocument(vscode.Uri.file(fullPath(folder, file)))
  }

  // Getting the profiles ------------------------------------------------------------------------------------------------

  /**
   * "Get Dual Input's profiles": the author picks where, `Documents\Dual Input\` unless they choose another, and the
   * extension makes `Profiles\` there, downloads every profile and module into it, names it in `dualInput.profilesFolder`,
   * and opens it. The folder is always named `Profiles`, since the language knows a profile by `profiles/aircraft/` in
   * its path (record/areas/profiles/09-getting-and-submitting.md, "Getting the profiles").
   */
  async getProfiles(): Promise<void> {
    const documents = await documentsFolder()
    const suggested = path.join(documents, "Dual Input")
    const here = "Get the profiles"
    const elsewhere = "Choose another folder…"
    const picked = await vscode.window.showInformationMessage(
      `Get Dual Input's profiles into ${suggested}?`,
      { modal: true, detail: "Dual Input makes a Profiles folder there, downloads every profile and module into it, and opens it." },
      here,
      elsewhere,
    )
    let parent = suggested
    if (picked === elsewhere) {
      const chosen = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, canSelectMany: false, defaultUri: vscode.Uri.file(documents), openLabel: "Get the profiles here" })
      if (!chosen?.[0]) return
      parent = chosen[0].fsPath
    } else if (picked !== here) return
    const folder = path.join(parent, "Profiles")
    fs.mkdirSync(folder, { recursive: true })
    // The folder can be this window's, as when the author gets the profiles again into the same place, so the download
    // takes a turn of the folder's record, as a check does.
    const mine = this.folder !== null && samePath(this.folder, folder)
    const { failed } = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Getting Dual Input's profiles" }, (progress) =>
      this.inTurn(async () => {
        let percent = 0
        const checked = await stayCurrent(folder, fetch, mine ? this.held() : new Set(), (done, total) => {
          const next = Math.floor((done / total) * 100)
          progress.report({ message: `${done} of ${total}`, increment: next - percent })
          percent = next
        })
        if (mine) this.state = checked.state
        return checked
      }),
    )
    for (const { path: file, why } of failed) this.ends.output.warn(`Dual Input couldn't get ${file}: ${why}`)
    if (failed.length > 0) void vscode.window.showWarningMessage(`Dual Input couldn't get ${failed.length === 1 ? "1 file" : `${failed.length} files`}. It tries again each time you open the profiles.`)
    await vscode.workspace.getConfiguration("dualInput").update(FOLDER_SETTING, folder, vscode.ConfigurationTarget.Global)
    await openFolder(folder)
  }

  /** "Open the profiles": the folder getting them made, or the offer to get them when there's none. */
  async openProfiles(): Promise<void> {
    const folder = savedFolder()
    if (folder) return openFolder(folder)
    const get = "Get Dual Input's profiles"
    if ((await vscode.window.showInformationMessage("Dual Input's profiles aren't on this PC yet.", get)) === get) await this.getProfiles()
  }
}

/** The folder `dualInput.profilesFolder` names, while it's still a profiles folder. */
function savedFolder(): string | null {
  const folder = vscode.workspace.getConfiguration("dualInput").get<string>(FOLDER_SETTING, "")
  return folder && readState(folder) !== null ? folder : null
}

/** Opens a folder, in a window of its own when this one has a folder open, so the author's other work stays as it was. */
async function openFolder(folder: string): Promise<void> {
  await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(folder), { forceNewWindow: (vscode.workspace.workspaceFolders?.length ?? 0) > 0 })
}

/**
 * The author's Documents folder. Windows can move it, as OneDrive's backup does, and keeps where it is as `Personal`
 * under the user's shell folders in the registry, so it's read from there.
 */
async function documentsFolder(): Promise<string> {
  try {
    const { stdout } = await promisify(execFile)("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders", "/v", "Personal"])
    const value = /Personal\s+REG_(?:EXPAND_)?SZ\s+(.+)/.exec(stdout)?.[1]?.trim()
    if (value) return value.replace(/%([^%]+)%/g, (whole, name: string) => process.env[name] ?? whole)
  } catch {
    // The registry's answer is missing or unreadable, so the usual place stands in.
  }
  return path.join(os.homedir(), "Documents")
}

/** A file's text as an open editor holds it, or as the folder does, or null when there's no such file. */
function currentText(folder: string, file: string): string | null {
  const full = fullPath(folder, file)
  const open = vscode.workspace.textDocuments.find((document) => samePath(document.uri.fsPath, full))
  if (open) return open.getText()
  try {
    return fs.readFileSync(full, "utf8")
  } catch {
    return null
  }
}

/**
 * Writes a file's text to the folder, so the file holds exactly the text its record names by hash. A save through an
 * editor would format it, since package.json turns `editor.formatOnSave` on for profiles, and VS Code formats an
 * extension's save as it does the author's, skipping only an automatic one, so the file could end up other than the
 * text (read in VS Code 1.148.0, workbench.desktop.main.js, `$trySaveDocument` and the save participants' `reason`).
 * An editor that holds edits not yet saved is reverted first, and one without any reads the file again as it changes.
 */
async function writeText(folder: string, file: string, text: string): Promise<void> {
  const full = fullPath(folder, file)
  const editing = vscode.workspace.textDocuments.find((document) => document.isDirty && samePath(document.uri.fsPath, full))
  if (editing) {
    // VS Code reverts only the active editor's file, so the file's editor becomes the active one first.
    await vscode.window.showTextDocument(editing)
    await vscode.commands.executeCommand("workbench.action.files.revert")
    if (editing.isDirty) throw new Error("VS Code didn't put the open file back to its saved text")
  }
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, text)
}

/** Replaces a document's whole text as an edit the author can undo, then saves it. */
async function replaceText(document: vscode.TextDocument, text: string): Promise<void> {
  const edit = new vscode.WorkspaceEdit()
  edit.replace(document.uri, new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length)), text)
  if (!(await vscode.workspace.applyEdit(edit))) throw new Error("VS Code didn't take the edit")
  if (!(await document.save())) throw new Error("VS Code didn't save it")
}

/** Shows a modal dialog of submit-words.ts, with VS Code's own Cancel, and says whether the author pressed its button. */
async function ask(dialog: Dialog): Promise<boolean> {
  const options = { modal: true, detail: dialog.detail }
  const pressed = dialog.icon === "warning" ? await vscode.window.showWarningMessage(dialog.message, options, dialog.button) : await vscode.window.showInformationMessage(dialog.message, options, dialog.button)
  return pressed === dialog.button
}

/** Shows a notification of submit-words.ts, and returns its button once pressed, or null once it closes without one. */
async function notify(notice: Notice): Promise<string | null> {
  const buttons = notice.button ? [notice.button] : []
  const pressed = notice.icon === "warning" ? await vscode.window.showWarningMessage(notice.message, ...buttons) : await vscode.window.showInformationMessage(notice.message, ...buttons)
  return pressed ?? null
}

/** Whether two paths name one file, as Windows compares them, ignoring case. */
function samePath(a: string, b: string): boolean {
  return path.normalize(a).toLowerCase() === path.normalize(b).toLowerCase()
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
