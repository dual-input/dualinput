# Profiles: the MCP server

```text
Purpose:     The MCP server that lets an AI tool, such as Claude Code, help a profile's author build a profile, through the author's own Dual Input.
Depends on:  03-the-extension.md, 04-the-extension-in-the-sim.md, 05-the-recorder.md, 06-the-sync-log.md, ../core/02-clients-and-panel-bridge.md, ../install/01-installing-and-updating.md, ../architecture/02-code-map.md
Decides:     What the AI can do and when; how the server reaches the core, through a `serve` of its own; its tools; how an author sets it up, and how it stays on the core's release; how `authoring` serves several clients at once; the MCP revision and library; and the budgets, known limits, and cases (stage 22o).
```

> **Note**
> From 2026-12-04, in [the tools](#the-tools), Status gives `inSim` and `whyNot` ([profiles log](log.md#2026-12-04-the-status-island-says-why-a-saved-profile-isnt-in-the-sim); user, 2026-12-04).
> `inSim` says whether the session runs the bundle in the local folder of the profile of the file a tool last named, as the status island does: `yes`, `loading` for up to 10s after the build, `no`, or null outside the session's flight, for a profile the session doesn't fly, and after a failed build.
> Where it's `no` and Dual Input knows why, `whyNot` gives the island's reason by its kind: `uncovered` with the loaded `aircraft`, `unreadable` with the first `error`, or `other-build` with the core's `version`.
> Build gives the same two for its file's profile, waiting while it's `loading`.
> `serve` works both out when asked, through `dualInput.status` with the file's URI, rather than from the panel's view, which shows the panel's file's build.

> **Note**
> From 2026-12-05, checking one of two test notes with the same words in one file leaves the other unchecked, so in [the tools](#the-tools), Check test takes a note's `line`, as Tests gives it, to pick between them ([profiles log](log.md#2026-12-05-two-test-notes-with-the-same-words-check-separately-each-check-keyed-by-its-notes-text-entry-field-and-order); user, 2026-12-05).
> Given only text that several notes say, Check test fails and asks for the line.
> Tests tells the AI to uncheck a passed note before taking its comment out, since a check left behind passes to the next note below with the same text, entry, and field.

> **Note**
> From 2026-11-29, [the tools](#the-tools) include Tests and Check test, the Testing panel as tools: Tests takes a file and gives its test notes, each with its line, its text, its entry, and whether it's checked, and Check test checks or unchecks one by its text ([profiles log](log.md#2026-11-29-a-comment-starting-test-lists-in-a-testing-panel-beside-the-sync-log-and-the-checks-are-a-file-on-the-pc-so-the-mcp-server-reads-and-checks-the-same-notes); user, 2026-11-29).
> They work outside a session, as Build and Format do, since a note is the files' own, and a check either makes shows in VS Code's panel within a second.

> **Note**
> From 2026-11-29, the server sets `tools.listChanged` and says its tools changed at each opening, a 2025-11-25 client's once it's initialized and a 2026-07-28 client's once it listens for changes, and Claude Code 2.1.284 and 2.1.330 read the tools again on that notification ([profiles log](log.md#2026-11-29-claude-code-reads-a-servers-tools-again-when-told-they-changed-if-the-server-said-they-can); user, 2026-11-29).
> So in [known limits](#known-limits), the limit that an AI tool may keep a server's list of tools narrows to a session that meets a server from before 2026-11-29: one opened against such a server, or swapped onto one when the core goes back to such a release, keeps its tools until it reconnects.
> No run has swapped a release's server under Claude Code; on a stub, 2.1.330 read the tools again after a second acknowledgment of the subscription it held, as a new server sends one.
> In [the MCP revision and the library](#the-mcp-revision-and-the-library), Claude Code 2.1.330, which opened with `initialize` on 2026-11-27, opened with 2026-07-28's `server/discover` in 8 of its 10 runs on 2026-11-29, so one Claude Code can open either way.
> Its `subscriptions/listen` stays unanswered while it listens, so the launcher sends it to each new server it starts, as it does any request the old one left unanswered.
> In [staying on the core's release](#staying-on-the-cores-release), step 5 answers each waiting request with an error but a `subscriptions/listen`, which waits for the next server, since Claude Code listens again 1s after an error, and each listen would have the launcher try to start a server again ([profiles log](log.md#2026-11-29-the-list_changed-patchs-review-found-the-launcher-would-try-to-start-a-server-each-second-while-none-can)).
> In [cases](#cases), the bench's stand-in AI tool opens at both revisions and checks the notification.

> **Note**
> From 2026-11-29, in [the tools](#the-tools), the Sync log gives the newest 100 rows, as compact JSON with their empty fields left out, with `earlier`, how many rows come before them, and takes `before`, a row's ID to page back from, since 16 minutes of an author's Runs and playbacks came to 1.2 million characters, which Claude Code wouldn't take as one result ([profiles log](log.md#2026-11-29-a-16-minute-sync-log-came-to-12-million-characters-more-than-an-ai-tool-takes-as-one-result-so-the-tool-gives-100-rows-at-a-time); user, 2026-11-29).
> This is the one tool whose result differs from its feature's, since the extension's Sync log shows every row.
> In [known limits](#known-limits), Claude Code kept the list of tools it read from the server before `before` existed, and sent `before` as text, so the tool reads it as a number or as text, and answers a `before` it can't read with an error ([profiles log](log.md#2026-11-29-a-16-minute-sync-log-came-to-12-million-characters-more-than-an-ai-tool-takes-as-one-result-so-the-tool-gives-100-rows-at-a-time)).

> **Note**
> From 2026-11-28, [the tools](#the-tools) include Instrument paths, the instrument inspector as a tool: it takes a file of the session's profile, an instrument's key, and an object to open, and gives back that instrument's rows with their values, as the inspector lists them ([profiles log](log.md#2026-11-28-the-instrument-inspector-shows-an-instruments-fields-as-a-tree-and-names-the-instrument-as-the-display-picker-does); user, 2026-11-28).

> **Note**
> The panel's dev page that [the island](#the-island) and the checks name, `profile-panel`, is `profile-extension` in `tools/lib/dev-pages.ts`, which draws the panel inside a copy of VS Code's window ([profiles log](log.md#2026-11-28-one-dev-page-draws-the-profile-extension-in-a-copy-of-vs-codes-window-which-the-screenshot-tool-pictures)).

> **Note**
> In [how it works](#how-it-works), `src/apps/mcp-server` is a Cargo workspace of its own, with its own `Cargo.lock`, as the desktop app is, since in the root's workspace `rmcp`'s `server` feature gave the loop's crates `getrandom` ([profiles log](log.md#2026-11-27-rmcp-in-the-root-workspace-gives-the-loops-crates-getrandom-so-the-mcp-server-is-a-cargo-workspace-of-its-own)).
> So in [the MCP revision and the library](#the-mcp-revision-and-the-library), its tokio compiles for it alone, at the version the core's edge runs.

> **Note**
> In [the island](#the-island), the set-up state copies the setup with two buttons, Claude Code and JSON, rather than showing the snippet, and a failed setup is one amber line ending in a Try again link; Claude Code's command adds the server at the user's scope ([profiles log](log.md#2026-11-27-the-mcp-servers-island-copies-its-setup-rather-than-showing-it-and-a-failed-setup-says-so-in-one-line); user, 2026-11-27).

> **Note**
> In [the tools](#the-tools), `serve` holds Record and Play until the core has the bundle of the text as it stands, as it holds a Run, and sends each of Record, Stop, and Play only while the recorder's view has its button on, so the rule lives in `serve` as well as in the island's buttons; and Run, Panels, and the recorder's tools take `serve`'s one panel one at a time.
> In [staying on the core's release](#staying-on-the-cores-release), the launcher keeps the newest release's folder at its start as well as `release.txt`'s ([profiles log](log.md#2026-11-27-stage-22os-code-review-found-play-acting-on-text-from-before-an-edit-and-tools-crossing-on-one-panel)).

> **Note**
> In [the tools](#the-tools), Values gives each row the entry it's in, and takes an entry to keep to, since the whole 58P came to about 200 rows an AI could match to entries only by line ([profiles log](log.md#2026-11-28-in-the-sim-claude-code-in-the-claude-desktop-app-ran-each-of-the-mcp-servers-tools-on-the-58p-and-builds-bundle-reached-the-real-local-folder)).
> Status gives the aircraft as its path, its title, and its package's folder on disk, which `authoring`'s status carries from the sim service, where [left out](#left-out) has the AI find the folder from the path, which names only the folder under `SimObjects\Airplanes\` ([profiles log](log.md#2026-11-28-the-mcp-servers-status-gives-the-aircrafts-package-folder-since-its-path-doesnt-find-the-aircraft-on-disk); user, 2026-11-28).

> **Note**
> From 2026-11-28, the `watch:` lines this document names are a state entry's `read:` lines and an event entry's `on:` lines, since a profile holds every entry in one block, `entries:` ([01-format-and-delivery](01-format-and-delivery.md)'s note of 2026-11-28; user, 2026-11-28).

An AI tool such as Claude Code already reads an aircraft's files and drives the sim, and the MCP server gives it Dual Input as well.
The server runs a `serve` of its own, the profile extension's language server, with no VS Code, and drives it as the extension does.
So the AI gets what an author gets in VS Code: the status line, live values, Run, builds and their errors, the Sync log, the display picker's list of panels, and the recorder.
An author sets it up once from the Dual Input panel and pastes a snippet into their AI tool, and from then on it keeps itself on the core's release.

The user asked for it on 2026-11-27, so a profile's author can build a profile for an aircraft with an AI agent's help, and designed it with us that day, a call at a time (user, 2026-11-27).
The reasons below are the ones that decided each part.

## What the author and the AI do

1. In the Dual Input panel, the MCP server's island sets the server up and shows a snippet with the author's own path.
2. The author pastes the snippet into their AI tool's configuration.
   The AI tool then starts the server whenever it needs it.
3. The AI edits the profile's files on disk with its own tools, and uses the server's tools to see what the edits do: it runs an entry with a value, builds the profile into the session, reads the Sync log's verdicts, and records and plays back the cockpit while the author moves the controls.

## How it reaches the core

```text
VS Code ── the extension ── serve ──────────────────────────────┐
AI tool ── dualinput-mcp-launcher ── dualinput-mcp-server ── serve ──┴── the core: authoring
```

- **A `serve` of its own.** The server starts `dualinput-profile-builder serve` from its release's folder and speaks the Language Server Protocol (LSP) to it, as the extension does.
  `serve` already builds a profile from text, checks it, runs an entry, keeps the Sync log's rows, and drives the recorder, and the extension holds only what VS Code draws, so another editor "would need only a client of its own" ([how it works](03-the-extension.md#how-it-works)).
  The MCP server is that client, and everything an AI sees is computed where the extension's is (user, 2026-11-27).
- **Without VS Code.** It works with VS Code closed, since it runs its own `serve`, so an author who moves from VS Code to their AI tool doesn't find it stopped working (user, 2026-11-27).
  A design whose server talked to the core itself would have rebuilt most of `serve`, and the user picked reusing it.
- **A translator.** The server turns each tool call into the commands the Dual Input panel sends, and returns the views `serve` sends back, which are structured already: a Run's view carries the entry, its live readings, each action it sent, a refusal, and the revert, and a Sync log row carries its entry, cause, value, verdict, and steps (read in `tools/profile-builder/src/serve/view.rs` and `sync_log.rs`).
  `serve` gives each value as text, which an AI reads as an author does.
- **Separate programs.** The server isn't a command of the builder, since serving MCP isn't the builder's job, and the builder doesn't ship in every pilot's install (user, 2026-11-27).
- **One TypeScript runtime.** `serve`'s runtime on its main thread answers only completion, signature help, and hovers ([TypeScript in two runtimes](03-the-extension.md#typescript-in-two-runtimes)), which an AI never asks for, so `serve` loads it only for a client whose LSP `initialize` says it takes them, as VS Code's does.

### The files and the workspace

- **The workspace.** Each tool that takes a profile takes the path of its file, and the workspace is the folder that holds `profiles/aircraft/` above it, so the server depends neither on the folder its AI tool starts it in nor on the AI tool naming one.
  `serve` reads its workspace's profiles as it starts and when told of a new workspace through LSP's `workspace/didChangeWorkspaceFolders`, which the server sends the first time a tool names a file in a workspace `serve` hasn't been told of.
- **Text from disk, before each tool.** The AI's edits reach `serve` only when a tool runs, so the server needs no watcher on the files.
  Before each tool, it sends `didChange` with the whole text of each file it has open whose text on disk differs, since `serve` reads an open file's text from its client rather than from disk, and `didChangeWatchedFiles` for any other file under `profiles/` whose last write changed.
- **Run waits for the bundle of that text.** `serve` builds the bundle of the open text 300ms after it changes, and `authoring` runs the bundle it holds (read in `tools/profile-builder/src/serve/sim.rs` and `src/features/authoring/core/src/live.rs`), so `serve` holds `dualInput.panel.run` until `authoring` has loaded the bundle of the text as it stands.
  A Run in VS Code right after typing waits the same way, rather than running the text from before.

## In a session

The tools that touch the sim work only in a session's flight, alone or with a crew, in an aircraft the profile covers, as live values and Run do in VS Code ([in a session](04-the-extension-in-the-sim.md#in-a-session)).
So a Run runs in `authoring`'s engine with the session's profile loaded, exactly as that profile runs on a receiving machine, and what an AI confirms works in the profile (user, 2026-11-27).
The user picked that over letting reads and Runs work in any flight, since a Run outside the session's profile would run differently from the profile itself.

Status works everywhere, and says what's missing: no Dual Input running, no session, or no profile for this aircraft.
The AI tells the author, who knows the session rule from the extension.
Build and Format work everywhere too, as a save does in VS Code, since neither touches the sim.

## The tools

The AI's working copy is the profile's files on disk, which it edits with its own tools.
Writing a file reloads nothing: only Build puts a profile into the session, as a save does in VS Code ([test sessions](02-units.md#test-sessions)).
So an AI trying ten write functions edits the file and runs the entry ten times, with no reload in between, as Run in VS Code runs the open text, saved or not ([what a Run runs](04-the-extension-in-the-sim.md#what-a-run-runs)).

| Tool | Takes | Gives back | Drives, in `serve` |
| --- | --- | --- | --- |
| Status | Nothing | The session, the aircraft and its path, the profile that covers it, and whether the files differ from the bundle the session pinned | The status line's view |
| Values | A profile's file | Each `watch:` line's live value or error | The boxes, `dualInput/values` |
| Run | A file's entry, and a value or a step count | What it sent, the entry's live readings, a refusal, and the revert, from the files as they are | The panel's Run: `dualInput.panel.open` and `.run` |
| Build | A profile's file | Its errors, or the hash of the bundle it wrote into the local folder | `dualInput.build`, and LSP's errors |
| Format | A file | The file in the format's layout | LSP's formatting |
| Sync log | An entry, or nothing | The rows since the server started, each with its steps and verdict | `dualInput/syncLog` |
| Panels | A file of the session's profile | The cockpit's panels and their instruments' keys | The display picker's view, `dualInput.panel.pick` |
| Record, Stop, and Play | A file of the session's profile | The recorder's state | `dualInput.panel.record`, `.stop`, and `.play` |

- **A name the profile doesn't watch yet:** the AI puts it on a `watch:` line in its working copy, and Values reads it.
- **Run's one entry at a time:** the panel's Run holds one entry, so the tool opens the entry, runs it with the value, and waits for the revert's 1s before it answers.
- **The recorder's own rules:** Record, Stop, and Play act only when the recorder's view has that button on, and otherwise answer with the view's reason, such as the profile being unsaved, since `serve` sends `tape`'s commands as they come and the island's buttons are where the rule lives (read in `src/apps/profile-extension/panel/src/recorder.tsx` and `tools/profile-builder/src/serve/sim.rs`).
  Without that, Play after an edit the AI hasn't built would play the pinned bundle, and the AI would think it had tested its edit.
- **No special cases.** Each tool is an extension feature the author already has, and differs only in how it's reached and in naming a file rather than a cursor.
  A pilot monitoring who runs an entry the pilot flying owns gets the refusal the panel shows, "pilot flying only" (read in `src/features/authoring/core/src/live.rs`), so the tool adds nothing for it (user, 2026-11-27).
  A guard or result a tool would add beyond its feature's is a design call of its own, which the review's simplifier looks for (user, 2026-11-27).

## What the AI is told

The server describes itself to the AI in a few lines: what it's for, that the tools touching the sim need a session's flight, and a link to the profile authors' documentation, written by [stage 22e](../build/plan.md#22e-the-docs) so AI tools can read it as well.
The documentation stays the one copy of how a profile is written, and the server carries none of it (user, 2026-11-27).
Which of the MCP revision's fields carries the lines is the stage's to settle.

## Setting it up

The `.vsix` carries the launcher and the server in its `bin\`, beside the builder it carries already ([packing and publishing](03-the-extension.md#packing-and-publishing)).
The MCP server's island copies the three into a folder of their own, so nothing downloads at setup, and the launcher is the only program of ours that ever downloads, when the core's release differs from its own (user, 2026-11-27).

```text
%APPDATA%\DualInput\mcp\
  dualinput-mcp-launcher.exe      what the AI tool runs
  release.txt                     the release the launcher last ran
  0.2.0\                          one folder for each release
    dualinput-mcp-server.exe
    dualinput-profile-builder.exe
```

- The folder sits in Dual Input's data folder, outside Velopack's, since Velopack's Update.exe force-stops every program running from anywhere under its own folder, `current\` and beyond, at each update, when Setup.exe runs over an install, and after each hook (read in velopack, `src/bins/src/commands/apply_windows_impl.rs` and `src/bins/src/shared/util_windows.rs`, `force_stop_package`, [installer frameworks](../install/results/2026-10-18-installer-frameworks.txt)).
  Inside it, every update of Dual Input would end the AI tool's server, at the very update the launcher exists to follow (user, 2026-11-27).
  The desktop app's uninstall hook deletes the data folder ([uninstalling](../install/01-installing-and-updating.md#uninstalling)), so an uninstall still takes it.
- **Inside the Claude desktop app.** An AI tool there runs in the app's package, where Windows sends some writes under AppData to a private copy that other programs can't see.
  From Windows 10 1903, it sends only new files and folders made directly in `Local` or `Roaming` there, and a write inside a folder that already exists goes to the real one (documented, [behind the scenes of a packaged desktop app](https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-behind-the-scenes)).
  The data folder, `%APPDATA%\DualInput\`, is made by Dual Input outside any package, so the bundles Build writes into `profiles\local\` and the launcher's downloads into `mcp\` both reach the real folders.
  That matches what our development machine showed, though no log holds it: a new `%APPDATA%\cargo-msfs\` that `node tools/setup.ts` wrote from inside the app landed in the app's copy, on 2026-10-23, and a new folder that `node tools/build.ts install` made inside the sim's existing `Community` folder from inside the app reached the real one, on 2026-11-05.
  The case in the sim runs Claude Code inside the Claude desktop app, so its Build confirms it.
- The island's button runs `serve`'s command for it, which copies the three from the extension's `bin\` into the extension's release's folder, and writes the launcher at the top, renaming a running launcher aside first, since Windows won't overwrite a running program (unverified; the setup command's test settles it).
  A launcher still running keeps running its old copy until its AI tool starts it again.
  At each start, `serve` copies the three in the same way when the extension's release has no folder yet, so a launcher from a newer extension finds its release there.
- The snippet is a line for Claude Code and a JSON block, each naming the server `dualinput` and running the launcher by its full path, as in this sketch of the `mcpServers` shape that Claude Code's project file takes; other AI tools may name the key differently, which the stage checks (unverified):

  ```json
  { "mcpServers": { "dualinput": { "command": "C:\\Users\\<user>\\AppData\\Roaming\\DualInput\\mcp\\dualinput-mcp-launcher.exe" } } }
  ```

  The author pastes it wherever their AI tool takes it, since we can't know which tool that is (user, 2026-11-27).
  Registering the server in an AI tool for the author, and VS Code's own way for an extension to offer an MCP server, wait until someone asks (user, 2026-11-27).
- The client's own permission prompts gate each tool, so a tool that acts in the sim asks the author unless they've allowed it, and in a mode that runs tools unasked, as Claude Code's auto mode may (unverified), the AI acts without asking; that's the author's choice of mode, and the server has no switch of its own (user, 2026-11-27).

### The island

The island sits under the recorder's island in the Dual Input panel (user, 2026-11-27).
Its states: not set up, with the button; set up, with the snippet and a button that copies it; and failed, with why.
It has no Update button, since the launcher keeps the server on the core's release by itself.
Its words, its layout, and its look come from a draft on the panel's dev page, `profile-panel` in `tools/lib/dev-pages.ts`, refined by eye with the user, as the panel's other islands were ([the recorder's island](05-the-recorder.md#the-recorders-island)).

## Staying on the core's release

`authoring` serves only a client of its own release ([the connection](04-the-extension-in-the-sim.md#the-connection)), and Velopack installs a core's update only once the sim closes ([installing and updating](../install/01-installing-and-updating.md)), so the core can lag the newest release, and the server follows the core rather than the newest release (user, 2026-11-27).

1. The launcher starts the server of the release `release.txt` names.
2. The server reads the core's release from `serve`, which reads it from `clients`' slice `core`.
   When it differs from the server's own, the server writes the release it wants on its standard error and ends, since an exit code can't carry a version.
3. The launcher takes the release's folder if it's there already, as when `serve` copied it in or another session's launcher downloaded it.
   Otherwise it downloads that release's `.vsix` from the release's assets on GitHub, where every release attaches it ([a release](../build/01-the-build.md#a-release)), and takes the server and the builder from its `bin\` into a new folder, which it renames into place, so two launchers downloading at once never write into one folder.
4. It writes the release into `release.txt`, starts that release's server, sends it a 2025-11-25 client's `initialize` if it kept one, and then each request the old one hadn't answered, then every request after.
   The AI tool keeps its connection and sees only a slower answer.
5. If the download fails, such as with no network, or the release's `.vsix` carries no server, the launcher starts no server, answers each waiting request with an error that says so, and tries again at the next request, and the AI tells the author.

The update happens by itself, with no word from the author (user, 2026-11-27).
It can go back a release as well as forward, since it fetches the core's.
At its start, the launcher deletes each release's folder but the one `release.txt` names, and skips one whose programs still run.
The launcher itself changes only with the extension, whose `serve` copies a newer one in at its start, and an old launcher keeps working with a new server, since only MCP's own messages pass between the two.

## `authoring` serves several clients

`authoring` serves one client, the last `profile-extension` of its release to connect, with one `Live`: the names it watches for that client, a sync engine loaded from that client's bundle for Run, its panel, and the Run in progress (read in `src/features/authoring/core/src/lib.rs`, `served`).
Its slice reaches every client alike, naming the window it serves, so a second window reads "another VS Code window has the sim".
With an MCP server for each AI session beside a VS Code window, the clients would take the sim from each other.

- **A `Live` for each client** of the core's release, with its own watches, its own engine and bundle, and its own results (user, 2026-11-27).
  The extension's bundle is its open text, and an MCP server's is the files on disk, so each runs what its own client sees.
  `sim-variables` keeps one watch in the sim for each name, however many watches name it (read in `src/platform/sim-variables/src/watches.rs`), so two clients watching one name cost the sim one watch.
- **One subscription to the sim's frames.** A `Live` carries on a Run's later steps and watches for its revert on each frame, and `authoring` has one connection to the sim, whose close ends every subscription on it (read in `src/features/authoring/core/src/live.rs` and `src/platform/sim-service/src/calls.rs`, `close`).
  So `authoring` holds the frames while any `Live` runs, hands each frame to every `Live`, and closes the connection when the last `Live` ends, rather than each `Live` closing it as it ends and cutting the others' Runs short.
- **A slice built for each client.** `clients` builds `authoring`'s slice once for each client that shows it, from that client's `Live`, and sends it only when it changed for that client, so no client receives another's values or results (user, 2026-11-27).
  `clients` already keeps what it last sent each client, and builds an ordinary slice once a round for all of them (read in `src/platform/clients/src/state.rs`, `send_slices`), so a slice built for each client changes only how that slice is built.
  The user asked whether one shared slice carrying every client's part, under each client's ID, was good design or the path of least resistance; it was the second, since every client would get every other's values 20 times a second, and the user picked the slice built for each client.
- **Every window gets the sim.** "Another VS Code window has the sim" goes, and with it the window's ID in `authoring.open` and in the slice, and the order of joining that picked the window served, since a client's own slice says whose it is.
  Two clients with the display picker open outline two panels in the cockpit at once, which is rare, and harmless.

```rust
// a sketch, beside 02-clients-and-panel-bridge's
me.client_state_for(NAME, Authoring::slice);   // built for each client that shows it, from its socket
fn slice(me: &Authoring, socket: u64, view: &View) -> AuthoringSlice { /* that client's Live */ }
```

## The MCP revision and the library

- **The newest revision, 2026-07-28, and 2025-11-25 beside it.** 2026-07-28 drops the `initialize` handshake and the session's ID, and each request carries its own protocol version and its client's identity in `_meta` (documented, [the 2026-07-28 specification](https://blog.modelcontextprotocol.io/posts/2026-07-28/)).
  Claude Code, in both the 2.1.284 on our development machine's path and the 2.1.330 the Claude desktop app runs, opens with `initialize` at 2025-11-25 (measured, 2026-11-27, [profiles log](log.md#2026-11-27-claude-code-21284-and-21330-open-with-mcp-2025-11-25s-initialize-so-the-mcp-server-speaks-both-revisions)).
  So the server speaks both, whichever its client opens with, to keep in step with a field that moves fast while the AI tool it's for still speaks the revision before (user, 2026-11-27).
  The launcher keeps a 2025-11-25 client's `initialize` and replays it to each new server it starts, dropping that server's answer, and a 2026-07-28 client has nothing to replay.
- **`rmcp`, the official Rust SDK,** at 3.12.0 of 2026-11-26, with its `server` and `transport-io` features (documented, [rmcp's releases](https://github.com/modelcontextprotocol/rust-sdk/releases), [docs.rs](https://docs.rs/rmcp/latest/rmcp/)).
  It follows the spec for us, whose newest revision changed how every request is made, so we don't track each revision by hand.
  Its tokio adds no runtime to the build, since the core's edge runs on tokio ([the code map](../architecture/02-code-map.md#apps-the-sim-package-and-tools)).
  The 2026-07-28 post has Rust's SDK speaking that revision "in beta", and `Cargo.lock` pins the version.
- **The launcher uses no MCP library.** It reads only each message's ID, to know which requests are waiting, and its method, to keep an `initialize`.

## How it works

| Part | Where | What it holds |
| --- | --- | --- |
| `dualinput-mcp-launcher` | `src/apps/mcp-launcher` | MCP's stdio with the AI tool; starting the server of `release.txt`'s release and passing messages both ways; each request until its answer passes, and a 2025-11-25 client's `initialize`; the server's wanted release, read from its standard error; downloading a release's `.vsix` and taking its server and builder; deleting old releases' folders |
| `dualinput-mcp-server` | `src/apps/mcp-server` | `rmcp`, the tools, its own `serve` and the LSP it speaks to it, the text from disk before each tool, the lines it describes itself in, and its end when the core's release differs |
| `serve` | `tools/profile-builder` | The setup command and the copy at its start; Run held until `authoring` has the bundle of the text as it stands; `workspace/didChangeWorkspaceFolders`; the runtime for completion loaded only for a client that takes completion; and no window in its status |
| `authoring` | `src/features/authoring/core` | A `Live` for each client, one subscription to the frames, its slice built for each client, and no window or order of joining |
| `clients` | `src/platform/clients` | Slices built for each client |
| The message crate | `src/engines/messages` | `authoring`'s `Open` and `AuthoringSlice` without the window |
| The extension | `src/apps/profile-extension` | The island and its states on the panel's dev page, the launcher and the server in its `.vsix`, and no "another window" state in the status line |
| The build | `tools/build.ts` and `tools/lib/vsix.ts` | Building the two programs and packing them into the `.vsix` |

The launcher and the server are two programs so the launcher, which has to stay the same, never ships inside one that changes every release, and each is named for what it is, since `mcp` beside `mcp-server` wouldn't say which is which (user, 2026-11-27).
They sit in `src/apps/`, beside the profile extension, as new parts of Dual Input, and each crate there is named `dualinput-` and its folder ([apps, the sim package, and tools](../architecture/02-code-map.md#apps-the-sim-package-and-tools)).
The launcher downloads the `.vsix` that every release attaches rather than files of its own, so the release workflow changes nowhere for it.

## Budgets

| Budget | Why |
| --- | --- |
| The launcher and the server add at most 10ms to a tool call beyond `serve`'s own work, in a release build on our development machine | The AI's loop of edit and Run should cost what Run costs in VS Code |
| The two programs add at most 5 MB to the `.vsix` | The `.vsix` is 6.0 MB, packing the 17.8 MB builder compressed ([scripts](03-the-extension.md#scripts)), and every author downloads it |
| With two clients connected, each running the 58P's profile, an input's handler in the core stays within 1ms | A second `Live` mustn't cost the core's loop its budget ([budgets](../core/01-loop-and-edge.md#budgets)) |

## Known limits

- An AI tool that speaks only a revision older than 2025-11-25 can't use the server.
- The programs sit in a roaming folder, which a domain account's roaming profile copies between PCs; a home PC has none.
- The first setup needs the extension, since its `.vsix` carries the programs; after that VS Code can stay closed.
- The launcher changes only with the extension, so an author who never opens VS Code again keeps an old launcher, which keeps working.
- With the core on another release and no network, the server can't start, so every tool fails, Build and Format among them, until the download goes through.
- A crewmate's change is tested only by Record and Play, which need the author to move the controls, and work only alone in a session ([when the recorder works](05-the-recorder.md#when-the-recorder-works)).
- An AI tool may keep a server's list of tools, so a release that changes the tools may need the AI tool to read them again; how each tool handles that is unverified.
- Each AI session runs its own server and its own `serve`, with one TypeScript runtime, and one runtime held 43 MB once it had answered the 58P's requests ([TypeScript in two runtimes](03-the-extension.md#typescript-in-two-runtimes)).
- The launcher trusts the `.vsix` it downloads as VS Code trusts one from a release, by HTTPS from GitHub.

## Left out

- Discovering what an aircraft exposes, which waits for a stage with our full attention (user, 2026-11-27).
- Hosting a session from the AI, which would reverse the rule that authoring starts no session (user, 2026-11-27).
- A crewmate's change made up by the AI (user, 2026-11-27).
- Each watched name's values seen since its watch began, since watching names the AI guessed while the author moves a control is what an author does by hand (user, 2026-11-27).
- The aircraft's folder on disk, which the AI finds from the path status gives.

## Cases

- At the stage's start, with a stub server run by Claude Code, [p05-mcp-revision.mjs](../../../experiments/areas/profiles/p05-mcp-revision.mjs): the revision Claude Code's first request names, which was 2025-11-25.
- The server's own tests: a 2025-11-25 client's `initialize` and a 2026-07-28 client's requests both answered; each tool becomes `serve`'s commands and gives back its view; a tool that touches the sim, outside a session's flight, says why; Record, Stop, and Play answer with the recorder's reason when its button is off; a profile's path names its workspace, sent once as a new workspace folder; an edit on disk reaches `serve` before the next tool; and Build and Format work outside a session.
- The launcher's own tests, against a local file server: it passes requests and answers through; it starts `release.txt`'s release; on the server's end with a wanted release, it takes the folder already there, or downloads the `.vsix`, takes the two programs into a folder renamed into place, starts the new server, replays a 2025-11-25 client's `initialize` to it and drops its answer, and sends it the unanswered request; a failed download starts no server, answers with an error, and tries again at the next request; and it deletes old releases' folders but one in use.
- `clients`' own tests: a slice built for each client is built once for each client that shows it, and sent only when it changed for that client.
- `serve`'s own tests: the setup command copies the three programs, renames a running launcher aside, and gives the snippet's path; its start copies them when the extension's release has no folder; a Run right after an edit runs the edit; a new workspace folder's profiles are read; and a client that takes no completion loads one runtime.
- On the bench, in the `authoring` scenario: two clients, each with its own names and bundle, both get their values and Runs, a Run's result reaches only its client, a stepping Run carries on when the other client leaves, and the handler budget holds; and an MCP server, driven by a stand-in AI tool, runs each tool against a bench core alone in a session.
- On the panel's dev page, by eye with the user: the island in each of its states.
- In the sim on the 58P, alone in a session: Claude Code in the Claude desktop app, set up from the island's snippet, runs each tool once: Status; Values on the profile's file; Run after an edit, with no reload; Build, which reloads the session; Format; the Sync log; Panels; and Record, Stop, and Play while the author moves a control.

## What this changes elsewhere

- [04-the-extension-in-the-sim](04-the-extension-in-the-sim.md) gains a note of stage 22o: `authoring` serves every client of its release at once, each with a `Live` of its own and a slice built for it, and every window gets the sim.
- [07-adding-an-aircraft](07-adding-an-aircraft.md) gains a note of stage 22o: the island shows in every VS Code window.
- [03-the-extension](03-the-extension.md) gains a note of stage 22o: the `.vsix` carries the launcher and the server, and the Dual Input panel gains the MCP server's island.
- [02-clients-and-panel-bridge](../core/02-clients-and-panel-bridge.md) gains a note of stage 22o: a unit can register a slice built for each client.
- [01-the-build](../build/01-the-build.md) gains a note of stage 22o: the `.vsix` carries the launcher and the server, which the launcher takes from a release's `.vsix`.
- [02-code-map](../architecture/02-code-map.md) gains a note of stage 22o: `src/apps/mcp-launcher` and `src/apps/mcp-server`.
- [01-installing-and-updating](../install/01-installing-and-updating.md) gains a note of stage 22o: the data folder holds `mcp\`, the MCP server's programs.
- [The product plan](../product/plan.md) and [03-v1-scope](../product/03-v1-scope.md) take the MCP server into v1, and [stage 22e](../build/plan.md#22e-the-docs)'s documentation for profile authors gives the snippet and the tools.
