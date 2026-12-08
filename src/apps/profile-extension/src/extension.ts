// The profile extension, VS Code's client of the language server it carries,
// `dualinput-profile-builder serve`, which checks and formats profiles and builds each save into
// Dual Input's local folder. The server owns building and the local folder, so another editor
// needs only a client of its own, and this holds what only VS Code draws: the commands, the
// Output panel, where the server's log and each build's report go, the palette each theme needs
// in the author's settings, the Testing panel, and in a session's flight, the boxes after `read:`
// and `on:` lines, the Dual Input panel, and the Sync log
// (record/areas/profiles/03-the-extension.md, "How it works", 04-the-extension-in-the-sim.md,
// "The connection", and 06-the-sync-log.md, "The Sync log view"). The author's profiles folder,
// getting it, keeping it current, and submitting from it, is in profiles-folder/
// (09-getting-and-submitting.md).

import { spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import fs from "node:fs"
import path from "node:path"

import * as vscode from "vscode"
import { ExecuteCommandRequest, LanguageClient, State } from "vscode-languageclient/node"

import type { FromPanel, ToPanel } from "../panel/src/messages.ts"
import type { FromSyncLog, ToSyncLog } from "../sync-log/src/messages.ts"
import type { SyncLogOptions, Update } from "../sync-log/src/view.ts"
import { type Box, type BoxKind, boxColumn, boxStyle, byKind, KINDS, type Values } from "./boxes.ts"
import { PanelBridge, placeOf, type ServerView } from "./bridge.ts"
import { Follow } from "./follow.ts"
import { webviewPage } from "./page.ts"
import { isForced, type Palette, paletteFor, type Rule, palettes, uiThemeOf, withPalette } from "./palette.ts"
import { type Build, Builds, kindOf, PATTERNS, profileName } from "./builds.ts"
import { Author, type WaitingList } from "./profiles-folder/author.ts"
import { SyncLogMirror } from "./sync-log.ts"
import { logFileName } from "./sync-log-text.ts"
import { syntaxes } from "./syntax.ts"
import type { FromTests, ToTests } from "../tests/src/messages.ts"
import { type TestList, TestsBridge } from "./tests-panel.ts"
import { type Filters, type Fold, type Folds, foldChanges, holding, pickItems, type Selected, shifted, shiftedFolds, withPick } from "./variant-filter.ts"

/** The language's ID, which package.json's `contributes.languages` names too. */
const LANGUAGE = "dualinput-profile"

/**
 * The Dual Input panel's view, which package.json's `views` names too. VS Code gives every view a command that shows
 * and focuses it, `dualInput.view.focus` for this one.
 */
const VIEW = "dualInput.view"

/** The Sync log's view, in the bottom panel, which package.json's `views` names too. */
const SYNC_LOG_VIEW = "dualInput.syncLog"

/** The Testing panel's view, in the bottom panel beside the Sync log, which package.json's `views` names too. */
const TESTS_VIEW = "dualInput.tests"

/** The section of the Sync log's options, as `dualInput.syncLog.clearOnPlay`, which package.json's `configuration` lists. */
const SYNC_LOG_SETTINGS = "dualInput.syncLog"

/** The workspace state's key for each profile's variant filter. */
const FILTERS = "dualInput.variantFilters"

let client: LanguageClient | undefined

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel("Dual Input Profiles", { log: true })
  const watchers = PATTERNS.map((glob) => vscode.workspace.createFileSystemWatcher(glob))
  // The client reads `dualInput.trace.server` by its ID, and logs to the panel it's given. The
  // .vsix carries the server at bin/dualinput-profile-builder.exe, which tools/lib/profile-extension.ts
  // packs it as, so change both together.
  const server = new LanguageClient(
    "dualInput",
    "Dual Input Profiles",
    { command: context.asAbsolutePath(path.join("bin", "dualinput-profile-builder.exe")), args: ["serve"] },
    {
      documentSelector: [{ scheme: "file", language: LANGUAGE }],
      synchronize: { configurationSection: "dualInput", fileEvents: watchers },
      outputChannel: output,
    },
  )
  client = server

  const builds = new Builds()

  // The server writes each URI as VS Code does, as `file:///c%3A/...`, so its URIs, here and in
  // `dualInput.importers`' answer, compare with an editor's as strings.
  server.onNotification("dualInput/build", (build: Build) => builds.record(build))

  /** Runs one of the server's commands on a file, or shows why it couldn't. */
  const execute = async (command: string, uri: vscode.Uri, failed: string): Promise<boolean> => {
    try {
      await server.sendRequest(ExecuteCommandRequest.type, { command, arguments: [server.code2ProtocolConverter.asUri(uri)] })
      return true
    } catch (error) {
      void vscode.window.showErrorMessage(`${failed}: ${error instanceof Error ? error.message : String(error)}`)
      return false
    }
  }

  /** The profiles importing a module, which the server knows from reading every profile in the workspace. */
  const importers = async (module: vscode.Uri): Promise<string[]> => {
    try {
      const found: unknown = await server.sendRequest(ExecuteCommandRequest.type, { command: "dualInput.importers", arguments: [server.code2ProtocolConverter.asUri(module)] })
      return Array.isArray(found) ? found.filter((uri): uri is string => typeof uri === "string") : []
    } catch (error) {
      void vscode.window.showErrorMessage(`Dual Input couldn't list the profiles importing ${profileName(module.toString())}: ${error instanceof Error ? error.message : String(error)}`)
      return []
    }
  }

  /** The profile or module in the active editor, which the palette offers these commands for. */
  const active = (): { document: vscode.TextDocument; kind: "profile" | "module" } | undefined => {
    const document = vscode.window.activeTextEditor?.document
    const kind = document?.languageId === LANGUAGE ? kindOf(document.uri.path) : null
    return document && kind ? { document, kind } : undefined
  }

  /**
   * Sends the server one of its commands for the sim's features, whose answer says only that it was taken, since what
   * follows comes back in `dualInput/panel` and `dualInput/values`. A failure only logs, as the panel's calls run on
   * each key typed.
   */
  const tell = (command: string, args: unknown[]): void => {
    server.sendRequest(ExecuteCommandRequest.method, { command, arguments: args }).then(undefined, (error: unknown) => {
      output.error(`Dual Input's language server didn't take ${command}: ${error instanceof Error ? error.message : String(error)}`)
    })
  }

  /**
   * Shows and focuses the Dual Input panel, on its islands rather than the changes' pages, then tells the server what to
   * open in it. A panel that wasn't open loads as it's shown and asks for the view the server sends next, and with the
   * focus there, Enter in Run's value field runs.
   */
  const openPanel = async (command: string, args: unknown[]): Promise<void> => {
    follow.stop()
    author.leavePages()
    await vscode.commands.executeCommand(`${VIEW}.focus`)
    tell(command, args)
  }

  /**
   * Hands the language server the submissions waiting and the live files, for its variant error that names a waiting
   * submission covering a path of a profile that isn't live. A server that starts again gets the last list at once,
   * since it keeps none of its own. `Listed` in tools/profile-builder/src/serve/covers.rs reads it, so change both
   * together.
   */
  const sendWaiting = ({ waiting, live }: WaitingList): void => {
    if (!server.isRunning()) return
    const listed = { waiting: waiting.map(({ submission, file, paths, submitter, card }) => ({ submission, file, paths, submitter, card })), live }
    server.sendNotification("dualInput/waiting", listed).catch((error: unknown) => output.error(`Dual Input's language server didn't take the submissions waiting: ${error instanceof Error ? error.message : String(error)}`))
  }
  const author = new Author({
    output,
    secrets: context.secrets,
    show: (changes) => bridge.showChanges(changes),
    waiting: sendWaiting,
    merge: async (versions) => {
      const merged = (await server.sendRequest("dualInput/merge", versions)) as { text?: unknown; clashes?: unknown } | null
      if (typeof merged?.text !== "string" || typeof merged.clashes !== "number") throw new Error("the language server's merge gave no text")
      return { text: merged.text, clashes: merged.clashes }
    },
  })
  const syntax = syntaxes(context.extension.packageJSON)
  const bridge = new PanelBridge(
    currentPalette(),
    {
      execute: ({ command, arguments: args }) => tell(command, args),
      reveal: (where) => void reveal(where),
      problems: () => void vscode.commands.executeCommand("workbench.actions.view.problems"),
      copy: (text) => void vscode.env.clipboard.writeText(text),
      changes: (call) => author.heard(call),
    },
    syntax,
  )
  const follow = new Follow({ showsRun: () => bridge.showsRun(), execute: ({ command, arguments: args }) => tell(command, args) })
  // Run follows the active editor's cursor alone, in a profile or a module. A selection that changes in another visible
  // editor moves nothing, and neither does one in a diff's other side, as Source Control's `git:` copy, which is no file
  // `serve` holds.
  const cursorMoved = ({ textEditor }: vscode.TextEditorSelectionChangeEvent): void => {
    const document = textEditor.document
    if (textEditor !== vscode.window.activeTextEditor || document.languageId !== LANGUAGE || document.uri.scheme !== "file") return
    const at = textEditor.selection.active
    follow.moved({ uri: server.code2ProtocolConverter.asUri(document.uri), line: at.line, character: at.character })
  }
  // An option the log's menus set goes into the author's user settings, as the setting's own editor would put it.
  const setOption = (name: keyof SyncLogOptions, on: boolean): void => {
    vscode.workspace
      .getConfiguration(SYNC_LOG_SETTINGS)
      .update(name, on, vscode.ConfigurationTarget.Global)
      .then(undefined, (error: unknown) => output.error(`Dual Input couldn't save the Sync log's ${name} setting: ${error instanceof Error ? error.message : String(error)}`))
  }
  const syncLog = new SyncLogMirror(
    currentPalette(),
    syncLogOptions(),
    { execute: ({ command, arguments: args }) => tell(command, args), exported: (how, text) => void exportLog(how, text), option: setOption },
    syntax,
    String(context.extension.packageJSON.version),
  )
  const boxes = new Boxes(currentPalette())
  const filtered = new Filtered()
  // The Testing panel's tab shows how many of the file's notes are left to check, once its webview has resolved, which
  // VS Code does when the panel first shows.
  let testsView: vscode.WebviewView | undefined
  let testsLeft = 0
  const badge = (): void => {
    if (testsView) testsView.badge = testsLeft > 0 ? { value: testsLeft, tooltip: `${testsLeft} ${testsLeft === 1 ? "test" : "tests"} left to check` } : undefined
  }
  const tests = new TestsBridge(
    currentPalette(),
    {
      execute: async ({ command, arguments: args }, what) => {
        try {
          await server.sendRequest(ExecuteCommandRequest.type, { command, arguments: args })
          return true
        } catch (error) {
          void vscode.window.showErrorMessage(`Dual Input couldn't ${what}: ${error instanceof Error ? error.message : String(error)}`)
          return false
        }
      },
      open: (uri, line, character) => {
        const at = new vscode.Position(line, character)
        void vscode.window.showTextDocument(server.protocol2CodeConverter.asUri(uri), { selection: new vscode.Range(at, at) })
      },
      left: (count) => {
        testsLeft = count
        badge()
      },
    },
    syntax,
  )
  // The panel shows the profile or module last in the editor, and stays on it while another kind of file is. A profile
  // in a diff's other side, as Source Control's `git:` copy, is no file `serve` holds, so the panel stays where it is.
  const focusTests = (editor: vscode.TextEditor | undefined): void => {
    const document = editor?.document
    if (document?.languageId === LANGUAGE && document.uri.scheme === "file") tests.focus(document.uri.toString())
  }
  focusTests(vscode.window.activeTextEditor)
  const repaint = (): void => {
    const palette = currentPalette()
    bridge.repaint(palette)
    syncLog.repaint(palette)
    boxes.repaint(palette)
    tests.repaint(palette)
  }
  server.onNotification("dualInput/panel", (view: ServerView) => bridge.show(view))
  server.onNotification("dualInput/values", (values: Values) => boxes.show(values))
  server.onNotification("dualInput/syncLog", (update: Update) => syncLog.show(update))
  server.onNotification("dualInput/folds", (folds: Folds) => void filtered.show(folds))
  server.onNotification("dualInput/tests", (list: TestList) => tests.show(list))
  // The workspace's state keeps each profile's filter through a Reload Window, an update, and a restart of VS Code,
  // and keeps it out of the repository and the profile.
  const savedFilters = (): Filters => context.workspaceState.get<Filters>(FILTERS) ?? {}
  // A new server starts with no filter, so it gets each saved one back, as the picker gives it, and keeps the filter of
  // a profile that isn't open until it opens. It keeps no list of the submissions waiting either, so it gets the last
  // one the bot gave. A stopped server sends nothing more, so the panel and the boxes would show the last state they
  // heard as the sim's, and the Sync log's rows go with it, since a new server numbers its rows afresh. The folds it
  // made go too, and a new server sends the Testing panel's list once it has the settings.
  server.onDidChangeState(({ newState }) => {
    if (newState === State.Running) {
      for (const [uri, shown] of Object.entries(savedFilters())) tell("dualInput.showVariants", [uri, shown])
      sendWaiting(author.lastWaiting())
    }
    if (newState !== State.Stopped) return
    bridge.reset()
    syncLog.reset()
    boxes.clear()
    void filtered.clear()
    tests.show({ files: [] })
  })

  // The client registers the server's own commands, `dualInput.build`, `dualInput.removeLocalBundle`,
  // `dualInput.importers`, `dualInput.localFolder`, `dualInput.showVariants`, the panel's
  // `dualInput.panel.*`, and the Testing panel's `dualInput.tests.*`, with VS Code under those IDs, so the
  // extension's take others, `dualInput.run`, `dualInput.pickDisplays`, `dualInput.addAircraft`,
  // `dualInput.filterVariants`, and `dualInput.pickFromCockpit` among them, which the server's code
  // lenses and completion items name.
  // `COMMANDS` in tools/profile-builder/src/serve.rs lists the server's, so change both together.
  context.subscriptions.push(
    output,
    ...watchers,
    ...watchColors(context, output),
    boxes,
    filtered,
    registerPanel(context, bridge),
    registerSyncLog(context, syncLog),
    registerTests(context, tests, (view) => {
      testsView = view
      badge()
    }),
    vscode.window.onDidChangeActiveTextEditor(focusTests),
    vscode.window.onDidChangeTextEditorSelection(cursorMoved),
    // Another editor becoming active moves no cursor, so a move still settling in the one before is dropped.
    vscode.window.onDidChangeActiveTextEditor(() => follow.stop()),
    { dispose: () => follow.stop() },
    vscode.window.onDidChangeActiveColorTheme(repaint),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("dualInput.colors")) repaint()
      if (event.affectsConfiguration(SYNC_LOG_SETTINGS)) syncLog.choose(syncLogOptions())
    }),
    // A `▶ Run` lens's command, with the file's URI and the entry's key, as the server wrote them.
    vscode.commands.registerCommand("dualInput.run", (uri: unknown, key: unknown) => {
      if (typeof uri === "string" && typeof key === "string") void openPanel("dualInput.panel.open", [uri, key])
    }),
    // The Dual Input panel's title bar shows the Sync log from a button of VS Code's own, since an author reading the
    // panel in the side bar can miss a view in the bottom panel.
    vscode.commands.registerCommand("dualInput.showSyncLog", () => vscode.commands.executeCommand(`${SYNC_LOG_VIEW}.focus`)),
    // "Run entry" names the entry by the cursor's place, which the server reads its entry from.
    vscode.commands.registerCommand("dualInput.runEntry", () => {
      const editor = vscode.window.activeTextEditor
      if (editor?.document.languageId !== LANGUAGE) return
      const converter = server.code2ProtocolConverter
      void openPanel("dualInput.panel.open", [converter.asUri(editor.document.uri), converter.asPosition(editor.selection.active)])
    }),
    // The "Pick displays" lens passes its file's URI, and from the palette, the command takes the active editor's file.
    vscode.commands.registerCommand("dualInput.pickDisplays", (uri: unknown) => {
      const document = active()?.document
      const file = typeof uri === "string" ? uri : document && server.code2ProtocolConverter.asUri(document.uri)
      if (file) void openPanel("dualInput.panel.pick", [file])
    }),
    // The "Pick from the cockpit" lens on a `read: instrument(...)` line, and the completion list's item inside its
    // `instrument(`, pass the file's URI and the line, counted from 0, which the instrument inspector opens on.
    vscode.commands.registerCommand("dualInput.pickFromCockpit", (uri: unknown, line: unknown) => {
      if (typeof uri === "string" && typeof line === "number") void openPanel("dualInput.panel.inspector", [uri, line])
    }),
    // The lens that adds the loaded aircraft passes its file's URI, and from the palette, as in a profile with no
    // `aircraft:` yet, the command takes the active editor's file.
    vscode.commands.registerCommand("dualInput.addAircraft", (uri: unknown) => {
      const document = active()?.document
      const file = typeof uri === "string" ? uri : document && server.code2ProtocolConverter.asUri(document.uri)
      if (file) void openPanel("dualInput.panel.addAircraft", [file])
    }),
    // The filter's lens passes the profile's URI, its variants, those it shows, and those the loaded aircraft carries, as
    // the server wrote them, and the picker's choice is saved and goes back to the server, which sends the folds.
    vscode.commands.registerCommand("dualInput.filterVariants", async (uri: unknown, ids: unknown, shown: unknown, loaded: unknown) => {
      if (typeof uri !== "string" || !isTexts(ids) || !isTexts(shown)) return
      const picked = await vscode.window.showQuickPick(pickItems(ids, shown, isTexts(loaded) ? loaded : []), {
        canPickMany: true,
        title: "Filter entries by variant",
        placeHolder: "Selecting none or all shows every entry",
      })
      if (!picked) return
      const labels = picked.map((item) => item.label)
      context.workspaceState.update(FILTERS, withPick(savedFilters(), uri, labels, ids)).then(undefined, (error: unknown) => {
        output.error(`Dual Input couldn't save ${profileName(uri)}'s filter: ${error instanceof Error ? error.message : String(error)}`)
      })
      tell("dualInput.showVariants", [uri, labels])
    }),
    vscode.commands.registerCommand("dualInput.buildNow", async () => {
      const file = active()
      if (!file) return
      // Saving a changed file reaches the server's `willSave` as a manual save, which builds when
      // `dualInput.buildOnSave` is on, so a second build here would repeat it. Saving an unchanged
      // file sends the server nothing, so "Build now" builds that one itself. That VS Code gives an
      // extension's save the manual reason is unverified; the Output panel showing one build per
      // "Build now" on a changed file settles it.
      const builtBySave = file.document.isDirty && vscode.workspace.getConfiguration("dualInput", file.document.uri).get<boolean>("buildOnSave", true)
      if (!(await file.document.save())) {
        void vscode.window.showErrorMessage(`Dual Input couldn't save ${profileName(file.document.uri.path)}, so it built nothing`)
        return
      }
      // A save of a module nothing imports builds nothing and says so only in the Output panel, so
      // "Build now" asks the server itself, whose refusal says why.
      const unimported = builtBySave && file.kind === "module" && (await importers(file.document.uri)).length === 0
      if (!builtBySave || unimported) await execute("dualInput.build", file.document.uri, `Dual Input didn't build ${profileName(file.document.uri.path)}`)
    }),
    // The server reports a removed bundle in a `dualInput/build` notification of its own, with no
    // hash, before it answers, so the next removal from a module offers that profile no more.
    vscode.commands.registerCommand("dualInput.removeBundle", async () => {
      const file = active()
      if (!file) return
      const profile = file.kind === "profile" ? file.document.uri.toString() : await pickImporter(builds, await importers(file.document.uri))
      if (!profile) return
      await execute("dualInput.removeLocalBundle", vscode.Uri.parse(profile), `Dual Input didn't remove ${profileName(profile)}'s bundle`)
    }),
    vscode.commands.registerCommand("dualInput.openLocalFolder", () => openLocalFolder(server, output)),
    author,
    vscode.window.registerUriHandler({ handleUri: (uri) => author.handleUri(uri) }),
    vscode.commands.registerCommand("dualInput.getProfiles", () =>
      author.getProfiles().catch((error: unknown) => void vscode.window.showErrorMessage(`Dual Input couldn't get the profiles: ${error instanceof Error ? error.message : String(error)}`)),
    ),
    vscode.commands.registerCommand("dualInput.openProfiles", () =>
      author.openProfiles().catch((error: unknown) => void vscode.window.showErrorMessage(`Dual Input couldn't open the profiles: ${error instanceof Error ? error.message : String(error)}`)),
    ),
    vscode.commands.registerCommand("dualInput.restartServer", async () => {
      try {
        if (server.needsStop()) await server.stop()
        await server.start()
      } catch {
        // The client has shown the failure and logged it to the Output panel.
      }
    }),
  )
  // The client tells the server of each language change, so the open profiles are refreshed before
  // it starts. A server that fails to start leaves the commands working, and the client shows the
  // failure and logs it to the Output panel.
  void refreshOptions(output).then(() => server.start().catch(() => undefined))
  // In the author's profiles folder, VS Code starting there brings the folder up to the profiles' site.
  void author.start()
}

/**
 * Gives each open profile the editor settings package.json's `configurationDefaults` sets for the language, bracket pair
 * colorization off among them, which a profile VS Code restored at startup lacks. VS Code keeps no extension's defaults
 * for a language between sessions, and a restored profile keeps its bracket colors until it's reopened. A language
 * change makes VS Code read the language's settings again, so each profile goes to plain text and back
 * (record/areas/profiles/03-the-extension.md, "Highlighting").
 */
async function refreshOptions(output: vscode.LogOutputChannel): Promise<void> {
  for (const document of vscode.workspace.textDocuments.filter((open) => open.languageId === LANGUAGE)) {
    try {
      await vscode.languages.setTextDocumentLanguage(document, "plaintext")
      await vscode.languages.setTextDocumentLanguage(document, LANGUAGE)
    } catch (error) {
      output.error(`Dual Input couldn't refresh ${profileName(document.uri.path)}'s editor settings: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}

export function deactivate(): Promise<void> | undefined {
  return client?.needsStop() ? client.stop() : undefined
}

/** The `uiTheme` a theme of each kind declares in its contribution, which `uiThemeOf` reads. */
const UI_THEMES: Record<vscode.ColorThemeKind, string> = {
  [vscode.ColorThemeKind.Light]: "vs",
  [vscode.ColorThemeKind.Dark]: "vs-dark",
  [vscode.ColorThemeKind.HighContrast]: "hc-black",
  [vscode.ColorThemeKind.HighContrastLight]: "hc-light",
}

/** The Sync log's options as the author's settings hold them, each on by default, as package.json's `configuration` has it. */
function syncLogOptions(): SyncLogOptions {
  const section = vscode.workspace.getConfiguration(SYNC_LOG_SETTINGS)
  return { clearOnPlay: section.get("clearOnPlay", true), hidePlaybackCatchUp: section.get("hidePlaybackCatchUp", true) }
}

/** The palette the active theme and `dualInput.colors` give the profile's token colors, which the boxes and the panel take too. */
function currentPalette(): Palette {
  return paletteFor(vscode.workspace.getConfiguration("dualInput").get("colors"), UI_THEMES[vscode.window.activeColorTheme.kind])
}

/**
 * Keeps the palette the active theme's kind calls for, or the one `dualInput.colors` forces, in
 * the author's user settings, now and whenever the theme or that setting changes. The defaults
 * give a theme the light palette by its name alone, so without this a light theme whose name
 * lacks "Light" colors profiles for a dark background.
 *
 * Each check runs after the one before has written, since each writes the whole setting from what
 * it read, and two at once would lose the first one's change.
 */
function watchColors(context: vscode.ExtensionContext, output: vscode.LogOutputChannel): vscode.Disposable[] {
  const all = palettes(context.extension.packageJSON)
  let checked = Promise.resolve()
  const check = (): void => {
    checked = checked.then(() => keepColors(all, output)).catch((error) => output.error(`Dual Input couldn't check the theme's colors: ${error instanceof Error ? error.message : String(error)}`))
  }
  check()
  return [
    vscode.window.onDidChangeActiveColorTheme(check),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("workbench.colorTheme") || event.affectsConfiguration("dualInput.colors")) check()
    }),
  ]
}

/** Writes the palette the theme `workbench.colorTheme` names needs, under its key, if the setting lacks it. */
async function keepColors(all: Record<Palette, Rule[]>, output: vscode.LogOutputChannel): Promise<void> {
  const theme = vscode.workspace.getConfiguration("workbench").get<string>("colorTheme")
  if (!theme) return
  const forced = vscode.workspace.getConfiguration("dualInput").get<string>("colors")
  const active = UI_THEMES[vscode.window.activeColorTheme.kind]
  // The theme picker applies each theme it previews without writing its name to
  // `workbench.colorTheme`, and writes the name once a theme is picked, which the listener on
  // that setting catches (read in VS Code 1.147.0, workbench.desktop.main.js,
  // `writeConfiguration`). A check during a preview would put the previewed theme's palette under
  // the named theme's key, so unless a palette is forced, the check acts only while the active
  // theme is of the kind the named theme declares, when the palette it picks is the named theme's own.
  if (!isForced(forced) && uiThemeOf(theme, vscode.extensions.all.map((extension) => extension.packageJSON)) !== active) return
  const palette = paletteFor(forced, active)
  const editor = vscode.workspace.getConfiguration("editor")
  const next = withPalette(editor.inspect("tokenColorCustomizations")?.globalValue, theme, palette, all)
  if (!next) return
  try {
    await editor.update("tokenColorCustomizations", next.value, vscode.ConfigurationTarget.Global)
  } catch (error) {
    output.error(`Dual Input couldn't write the ${palette} palette for ${theme} into your user settings: ${error instanceof Error ? error.message : String(error)}`)
  }
}

/**
 * Asks which profile's bundle to remove, of the module's importers that have one in the local
 * folder, and returns its URI.
 */
async function pickImporter(builds: Builds, importers: string[]): Promise<string | undefined> {
  const bundled = builds.bundled(importers)
  if (!bundled.length) {
    void vscode.window.showInformationMessage("No profile that imports this module has a bundle in the local folder.")
    return undefined
  }
  const items = bundled.map((build) => ({ label: profileName(build.profile), description: build.hash?.slice(0, 7), profile: build.profile }))
  return (await vscode.window.showQuickPick(items, { placeHolder: "Remove which profile's bundle from the local folder?" }))?.profile
}

/**
 * Shows the local folder in File Explorer, at the path the server's `dualInput.localFolder` gives,
 * since the server owns the folder: the one the `dualInput.localFolder` setting names, or else the
 * one in the core's data folder.
 */
async function openLocalFolder(server: LanguageClient, output: vscode.LogOutputChannel): Promise<void> {
  let folder: unknown
  try {
    folder = await server.sendRequest(ExecuteCommandRequest.type, { command: "dualInput.localFolder", arguments: [] })
  } catch (error) {
    void vscode.window.showErrorMessage(`Dual Input couldn't find the local folder: ${error instanceof Error ? error.message : String(error)}`)
    return
  }
  if (typeof folder !== "string" || !folder) {
    void vscode.window.showErrorMessage("Dual Input couldn't find the local folder: the language server named none.")
    return
  }
  if (!fs.existsSync(folder)) {
    void vscode.window.showInformationMessage(`The local folder, ${folder}, doesn't exist yet. The first save that builds a bundle makes it.`)
    return
  }
  // explorer.exe exits with 1 when it opens a folder, so only a failure to start it is an error.
  spawn("explorer.exe", [folder], { detached: true, stdio: "ignore" })
    .on("error", (error) => output.error(`File Explorer didn't start: ${error.message}`))
    .unref()
}

/**
 * Gives a view its webview's page, which loads `script`: one of the files tools/lib/profile-extension.ts packs into
 * webviews/, which the webview may load and nothing else of the extension's. VS Code drops a hidden webview's page unless
 * the extension asks it to keep the page, which its guide advises against, since a kept page costs a lot of memory
 * (documented, https://code.visualstudio.com/api/extension-guides/webview, "retainContextWhenHidden"). So each page asks
 * for its view each time it loads.
 */
function showPage(context: vscode.ExtensionContext, { webview }: vscode.WebviewView, script: string): void {
  const folder = vscode.Uri.joinPath(context.extensionUri, "webviews")
  webview.options = { enableScripts: true, localResourceRoots: [folder] }
  const file = (name: string) => webview.asWebviewUri(vscode.Uri.joinPath(folder, name)).toString()
  webview.html = webviewPage({ source: webview.cspSource, nonce: randomBytes(16).toString("base64"), script: file(script), style: file("webviews.css") })
}

/** Gives the Dual Input panel's view its webview. */
function registerPanel(context: vscode.ExtensionContext, bridge: PanelBridge): vscode.Disposable {
  return vscode.window.registerWebviewViewProvider(VIEW, {
    resolveWebviewView(view) {
      const { webview } = view
      showPage(context, view, "panel.js")
      const heard = webview.onDidReceiveMessage((message: FromPanel) => bridge.heard(message))
      const detach = bridge.attach((message: ToPanel) => void webview.postMessage(message))
      view.onDidDispose(() => {
        heard.dispose()
        detach()
      })
    },
  })
}

/** Gives the Testing panel's view, in the bottom panel, its webview, and hands the view to `resolved` for its tab's badge. */
function registerTests(context: vscode.ExtensionContext, tests: TestsBridge, resolved: (view: vscode.WebviewView | undefined) => void): vscode.Disposable {
  return vscode.window.registerWebviewViewProvider(TESTS_VIEW, {
    resolveWebviewView(view) {
      const { webview } = view
      showPage(context, view, "tests.js")
      const heard = webview.onDidReceiveMessage((message: FromTests) => tests.heard(message))
      const detach = tests.attach((message: ToTests) => void webview.postMessage(message))
      resolved(view)
      view.onDidDispose(() => {
        heard.dispose()
        detach()
        resolved(undefined)
      })
    },
  })
}

/** Gives the Sync log's view, in the bottom panel, its webview. */
function registerSyncLog(context: vscode.ExtensionContext, mirror: SyncLogMirror): vscode.Disposable {
  return vscode.window.registerWebviewViewProvider(SYNC_LOG_VIEW, {
    resolveWebviewView(view) {
      const { webview } = view
      showPage(context, view, "sync-log.js")
      const heard = webview.onDidReceiveMessage((message: FromSyncLog) => mirror.heard(message))
      const detach = mirror.attach((message: ToSyncLog) => void webview.postMessage(message))
      view.onDidDispose(() => {
        heard.dispose()
        detach()
      })
    },
  })
}

/**
 * The Sync log's Export: its text on the clipboard, or in a file the author picks, named for the time, as
 * `sync-log-2026-11-27-1942.txt`, in the first workspace folder unless they pick another. Either says it's done in the
 * status bar for a few seconds, since the log itself shows nothing of it.
 */
async function exportLog(how: "copy" | "save", text: string): Promise<void> {
  if (how === "copy") {
    await vscode.env.clipboard.writeText(text)
    vscode.window.setStatusBarMessage("Copied the Sync log", 4000)
    return
  }
  const name = logFileName(Date.now())
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri
  const uri = await vscode.window.showSaveDialog({
    defaultUri: folder ? vscode.Uri.joinPath(folder, name) : vscode.Uri.file(name),
    filters: { Text: ["txt"] },
    saveLabel: "Save Sync log",
  })
  if (!uri) return
  try {
    await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(text))
    vscode.window.setStatusBarMessage(`Saved the Sync log to ${path.basename(uri.fsPath)}`, 4000)
  } catch (error) {
    void vscode.window.showErrorMessage(`Dual Input couldn't save the Sync log: ${error instanceof Error ? error.message : String(error)}`)
  }
}

/**
 * Opens the file at a build error's place, as Run's preview names it, as `bksq-baronpro.yaml:270:45`, in the editor
 * that shows the file already, if one does.
 */
async function reveal(where: string): Promise<void> {
  const place = placeOf(where)
  const uri = place && (await findProfile(place.file))
  if (!place || !uri) {
    void vscode.window.showWarningMessage(`Dual Input couldn't find ${where}.`)
    return
  }
  const at = new vscode.Position(place.line, place.character)
  const shown = vscode.window.visibleTextEditors.find((editor) => editor.document.uri.toString() === uri.toString())
  await vscode.window.showTextDocument(uri, { viewColumn: shown?.viewColumn, selection: new vscode.Range(at, at) })
}

/**
 * The profile or module a build error names by its file's name: an open one, since Run builds the open text, or else
 * the first of the workspace's.
 */
async function findProfile(file: string): Promise<vscode.Uri | undefined> {
  if (path.isAbsolute(file)) return vscode.Uri.file(file)
  const name = `/${file.replaceAll("\\", "/").toLowerCase()}`
  const named = (uri: vscode.Uri) => uri.path.toLowerCase().endsWith(name)
  const open = vscode.workspace.textDocuments.find((document) => document.languageId === LANGUAGE && named(document.uri))
  return open?.uri ?? (await vscode.workspace.findFiles(`{${PATTERNS.join(",")}}`)).find(named)
}

/** Whether `value` is a list of texts, as a lens's arguments name variants. */
function isTexts(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string")
}

/** The lines each of an editor's selections runs over, a cursor's among them. */
function selected(editor: vscode.TextEditor): Selected[] {
  return editor.selections.map(({ start, end }) => ({ from: start.line, to: end.line }))
}

/**
 * Folds and dims the entries each filtered profile hides, as `serve` sends them (record/areas/build/plan.md, "22k
 * Filtering a profile by variant"), and the imports and displays written as a key, `- gns-430:`, whose `variants` the
 * filter hides, each of which this class treats as an entry. An entry whose `variants` leaves out a variant the filter
 * shows, as `-ifd_passengers` under the IFD's filter, stays open and dims, as a fold does while the cursor holds it. VS Code can't hide a line, so an entry folds to its key
 * line. Its `editor.fold`
 * folds only in the active editor, so a profile folds as its editor becomes active, and the dimming, a decoration,
 * shows in every editor of the file. A new fold on an entry a selection reaches into, a cursor's among them, waits until
 * every selection has left it.
 */
class Filtered implements vscode.Disposable {
  /** Each filtered profile's entries to fold, by its URI, which the server writes as VS Code does. */
  private readonly files = new Map<string, Fold[]>()
  /** Each filtered profile's entries the filter shows marked as left out, by its URI. */
  private readonly out = new Map<string, Fold[]>()
  /**
   * The key lines the filter folded in each profile, kept in step with its edits, so a change unfolds only those the
   * filter folded, and an entry an author opened stays open until the filter changes.
   */
  private readonly folded = new Map<string, number[]>()
  /**
   * The entries of each profile whose fold waits for every selection to leave them, kept in step with its edits. Only
   * the folds of the profile's latest `dualInput/folds` wait here, so an entry the filter has stopped listing by the
   * time the cursor leaves stays open.
   */
  private readonly held = new Map<string, Fold[]>()
  /** The folds being made, one after another, so each starts from the lines the one before it left. */
  private folding: Promise<void> = Promise.resolve()
  private readonly dim = vscode.window.createTextEditorDecorationType({ opacity: "0.45" })
  private readonly listening: vscode.Disposable[]

  constructor() {
    this.listening = [
      vscode.window.onDidChangeActiveTextEditor((editor) => void (editor && this.fold(editor))),
      vscode.window.onDidChangeVisibleTextEditors((editors) => editors.forEach((editor) => this.shade(editor))),
      vscode.window.onDidChangeTextEditorSelection(({ textEditor }) => this.release(textEditor)),
      vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
        const uri = document.uri.toString()
        const edits = contentChanges.map(({ range, text }) => ({ start: range.start.line, end: range.end.line, breaks: text.split("\n").length - 1 }))
        const lines = this.folded.get(uri)
        if (lines) this.folded.set(uri, edits.reduce(shifted, lines))
        const held = this.held.get(uri)
        if (held) this.held.set(uri, edits.reduce(shiftedFolds, held))
      }),
      // A closed document's folds go with it, so it folds afresh as it opens again.
      vscode.workspace.onDidCloseTextDocument((document) => {
        this.folded.delete(document.uri.toString())
        this.held.delete(document.uri.toString())
      }),
    ]
  }

  /** The server's `dualInput/folds`, whose entries replace the profile's last, and none clears its filter. */
  async show({ uri, folds, out }: Folds): Promise<void> {
    if (folds.length > 0) this.files.set(uri, folds)
    else this.files.delete(uri)
    if (out.length > 0) this.out.set(uri, out)
    else this.out.delete(uri)
    // The next fold of the profile's editor holds again what it must, from these folds.
    this.held.delete(uri)
    for (const editor of vscode.window.visibleTextEditors) if (editor.document.uri.toString() === uri) this.shade(editor)
    const editor = vscode.window.activeTextEditor
    if (editor?.document.uri.toString() === uri) await this.fold(editor)
  }

  async clear(): Promise<void> {
    const uris = new Set([...this.files.keys(), ...this.out.keys()])
    for (const uri of uris) await this.show({ uri, folds: [], out: [] })
  }

  dispose(): void {
    this.dim.dispose()
    for (const listener of this.listening) listener.dispose()
  }

  private fold(editor: vscode.TextEditor): Promise<void> {
    this.folding = this.folding.then(() => this.foldNow(editor)).catch(() => {})
    return this.folding
  }

  private async foldNow(editor: vscode.TextEditor): Promise<void> {
    // `editor.fold` and `editor.unfold` act on whichever editor is active as they run, so an editor the author has left
    // since this fold was asked for folds as it becomes active again.
    if (editor !== vscode.window.activeTextEditor) return
    const uri = editor.document.uri.toString()
    const folds = this.files.get(uri) ?? []
    const { fold, unfold } = foldChanges(this.folded.get(uri) ?? [], folds.map((f) => f.line))
    const { fold: now, hold } = holding(folds.filter((f) => fold.includes(f.line)), selected(editor))
    // A held entry stays out of the folded lines, so the next fold, or the cursor leaving it, folds it. Both are kept
    // before the folds are made, so an edit typed meanwhile moves them, and a `dualInput/folds` that comes meanwhile
    // clears the held entries.
    const lines = folds.filter((f) => !hold.includes(f)).map((f) => f.line)
    if (lines.length > 0) this.folded.set(uri, lines)
    else this.folded.delete(uri)
    if (hold.length > 0) this.held.set(uri, hold)
    else this.held.delete(uri)
    if (unfold.length > 0) await vscode.commands.executeCommand("editor.unfold", { selectionLines: unfold, levels: 1 })
    if (now.length > 0) await vscode.commands.executeCommand("editor.fold", { selectionLines: now.map((f) => f.line), levels: 1 })
    this.shade(editor)
  }

  /** A selection moved: each held entry of the active editor's profile that no selection reaches into any longer folds. */
  private release(editor: vscode.TextEditor): void {
    if (!this.held.has(editor.document.uri.toString())) return
    this.folding = this.folding.then(() => this.releaseNow(editor)).catch(() => {})
  }

  private async releaseNow(editor: vscode.TextEditor): Promise<void> {
    if (editor !== vscode.window.activeTextEditor) return
    const uri = editor.document.uri.toString()
    const { fold, hold } = holding(this.held.get(uri) ?? [], selected(editor))
    if (fold.length === 0) return
    this.folded.set(uri, [...(this.folded.get(uri) ?? []), ...fold.map((f) => f.line)])
    if (hold.length > 0) this.held.set(uri, hold)
    else this.held.delete(uri)
    await vscode.commands.executeCommand("editor.fold", { selectionLines: fold.map((f) => f.line), levels: 1 })
  }

  private shade(editor: vscode.TextEditor): void {
    const { document } = editor
    const uri = document.uri.toString()
    const folds = [...(this.files.get(uri) ?? []), ...(this.out.get(uri) ?? [])].filter((f) => f.line < document.lineCount)
    const ranges = folds.map((f) => new vscode.Range(f.line, 0, Math.min(f.last, document.lineCount - 1), Number.MAX_SAFE_INTEGER))
    editor.setDecorations(this.dim, ranges)
  }
}

/**
 * Draws each open file's boxes, as `serve` sends them, into every editor that shows the file. An editor's decorations
 * last only while VS Code shows it, so the boxes are kept by file and drawn again into each editor VS Code shows.
 */
class Boxes implements vscode.Disposable {
  /** Each open file's boxes, by its URI, which the server writes as VS Code does. */
  private readonly files = new Map<string, Box[]>()
  private palette: Palette
  private types: DecorationTypes
  private readonly listening: vscode.Disposable[]

  constructor(palette: Palette) {
    this.palette = palette
    this.types = decorationTypes(palette)
    this.listening = [
      vscode.window.onDidChangeVisibleTextEditors((editors) => editors.forEach((editor) => this.draw(editor))),
      vscode.workspace.onDidCloseTextDocument((document) => this.files.delete(document.uri.toString())),
      vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => this.edited(document, contentChanges)),
    ]
  }

  /**
   * A box drawn after a line's value stays where VS Code's tracking moves it as the line is typed in, so a comment typed
   * after the name lands before the box, and `serve` sends no new boxes while their lines stay the same. So an edit within
   * lines draws the file's boxes again at once, each after its line's value as it now reads. An edit that adds or takes
   * away lines leaves them to `serve`'s next boxes, which come with their lines counted again.
   */
  private edited(document: vscode.TextDocument, changes: readonly vscode.TextDocumentContentChangeEvent[]): void {
    const uri = document.uri.toString()
    if (!this.files.get(uri)?.length) return
    if (changes.some((change) => change.range.start.line !== change.range.end.line || change.text.includes("\n"))) return
    this.drawEach((editor) => editor.document.uri.toString() === uri)
  }

  /** The server's `dualInput/values`, whose boxes replace every box the file had. */
  show({ uri, boxes }: Values): void {
    this.files.set(uri, boxes)
    this.drawEach((editor) => editor.document.uri.toString() === uri)
  }

  clear(): void {
    this.files.clear()
    this.drawEach(() => true)
  }

  /** A decoration type's look is fixed when it's made, so another palette takes new ones, which disposing the old clears. */
  repaint(palette: Palette): void {
    if (palette === this.palette) return
    this.palette = palette
    for (const type of allOf(this.types)) type.dispose()
    this.types = decorationTypes(palette)
    this.drawEach(() => true)
  }

  dispose(): void {
    for (const type of allOf(this.types)) type.dispose()
    for (const listener of this.listening) listener.dispose()
  }

  private drawEach(which: (editor: vscode.TextEditor) => boolean): void {
    for (const editor of vscode.window.visibleTextEditors) if (which(editor)) this.draw(editor)
  }

  /**
   * Each box after its line's value. The boxes come as typing pauses, so they can name a line past the file's end after
   * the author deletes lines, and such a box is skipped.
   */
  private draw(editor: vscode.TextEditor): void {
    const { document } = editor
    const boxes = (this.files.get(document.uri.toString()) ?? []).filter((box) => box.line >= 0 && box.line < document.lineCount)
    const at = (box: Box) => {
      const end = new vscode.Position(box.line, boxColumn(document.lineAt(box.line).text))
      return new vscode.Range(end, end)
    }
    const kinds = byKind(boxes)
    for (const kind of KINDS) {
      editor.setDecorations(
        this.types[kind],
        kinds[kind].map((box) => ({ range: at(box), renderOptions: { after: { contentText: box.text } } })),
      )
    }
  }
}

/** The decoration types for one palette, a box of each kind. */
type DecorationTypes = Record<BoxKind, vscode.TextEditorDecorationType>

function allOf(types: DecorationTypes): vscode.TextEditorDecorationType[] {
  return KINDS.map((kind) => types[kind])
}

function decorationTypes(palette: Palette): DecorationTypes {
  const make = (kind: BoxKind) => vscode.window.createTextEditorDecorationType(boxStyle(kind, palette))
  return { value: make("value"), firing: make("firing"), error: make("error") }
}
