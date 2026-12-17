//! The tools, each an extension feature an author has, driving the server's own `serve` with
//! the commands the Dual Input panel sends and giving back the views `serve` sends
//! (record/areas/profiles/08-the-mcp-server.md, "The tools"). A tool adds no guard or result its
//! feature lacks, since anything beyond the feature's own is a design call of its own.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

use rmcp::model::{
    CallToolRequestParams, CallToolResponse, CallToolResult, ContentBlock, JsonObject,
    ListToolsResult, PaginatedRequestParams, ServerCapabilities, ServerConfig, SubscriptionFilter,
    Tool,
};
use rmcp::service::{NotificationContext, RequestContext, SubscriptionContext};
use rmcp::{ErrorData as McpError, RoleServer, ServerHandler};
use serde_json::{Value, json};
use tokio::sync::Mutex;

use crate::files::{Files, uri_of};
use crate::serve::{Serve, State};

/// What the server tells the AI of itself. The docs are the one copy of how a profile is written, and the
/// project memory of how Dual Input works, so this links to each one's index for AI tools.
/// src/docs-site/app/llms.txt serves the docs', and the memory's repository makes its own.
const INSTRUCTIONS: &str = "Dual Input's MCP server helps you build a Dual Input profile for an aircraft, \
through the author's own running Dual Input. Before you write or change a profile, read how in Dual Input's \
docs: https://docs.dualinput.app/llms.txt lists the pages, and those under Profile authors are the ones for \
profiles. The docs are enough to get started. How Dual Input works underneath, down to the sync engine, is in \
its project memory: https://memory.dualinput.app/llms.txt lists the parts, and each part's page links to the \
notes about it. We recommend reading about sync there before you start on a profile, and going back when \
something surprises you. How much you read is up to you. Edit the profile's .yaml files with your own tools: writing a file reloads nothing. Run tries one entry's write in the sim from the files as they are, so try as many \
versions as you like; Build puts the profile into the session, and the Sync log says what each synced \
change did. Every tool but status, build, format, tests, and check_test works only in a session's flight, \
in an aircraft the profile covers; status says what's missing, so tell the author, who starts the session \
from Dual Input's EFB app.";

/// How long a tool waits for `serve`'s first view, which comes once it has the core's slices.
const VIEW_WITHIN: Duration = Duration::from_secs(5);

/// How long a tool waits for `serve` to have the bundle of the files as they stand, or a Run,
/// a Record, or a Play `serve` holds for it to go. `HOLD_AT_MOST` in
/// tools/profile-builder/src/serve/sim.rs is 5s, so change both together.
const SETTLED_WITHIN: Duration = Duration::from_secs(7);

/// How long a Run's readings must hold still before the tool answers: the 1s `authoring` watches
/// for the aircraft putting the value back after the Run's last action, `REVERT_WINDOW` in
/// src/features/authoring/core/src/live.rs, and a little more, so change both together.
const QUIET_FOR: Duration = Duration::from_millis(1_200);

/// The longest a Run's answer waits for its steps to end, as a stepping write keeps the
/// aircraft's pace.
const RUN_WITHIN: Duration = Duration::from_secs(20);

/// The longest Build's answer waits for `serve` to stop reporting its bundle as loading, which it
/// does 10s after the build at the latest, `LOADING` in tools/profile-builder/src/serve/sim.rs,
/// with room past it for the build's time, which `serve` keeps to the second.
const LOADS_WITHIN: Duration = Duration::from_secs(12);

#[derive(Clone)]
pub(crate) struct Server {
    serve: Arc<Serve>,
    files: Arc<Mutex<Files>>,
    /// `serve` holds one panel for this client, which Run, Panels, and the recorder each drive,
    /// and an AI tool can call tools at once, so one of them has it at a time.
    panel: Arc<Mutex<()>>,
}

impl Server {
    pub(crate) fn new(serve: Serve) -> Server {
        Server {
            serve: Arc::new(serve),
            files: Arc::new(Mutex::new(Files::default())),
            panel: Arc::new(Mutex::new(())),
        }
    }
}

fn file_schema(rest: Value) -> Arc<JsonObject> {
    let mut properties = json!({ "file": { "type": "string", "description": "The full path of a profile's or a module's .yaml file, under a folder that holds profiles/aircraft/" } });
    let mut required = vec![json!("file")];
    if let Value::Object(more) = rest {
        for (k, v) in more {
            if v.get("optional").is_none() {
                required.push(json!(k));
            }
            let mut v = v;
            if let Value::Object(o) = &mut v {
                o.remove("optional");
            }
            properties[k] = v;
        }
    }
    let schema = json!({ "type": "object", "properties": properties, "required": required });
    Arc::new(schema.as_object().cloned().unwrap_or_default())
}

fn no_arguments() -> Arc<JsonObject> {
    Arc::new(
        json!({ "type": "object", "properties": {} })
            .as_object()
            .cloned()
            .unwrap_or_default(),
    )
}

fn tools() -> Vec<Tool> {
    let string = |description: &str| json!({ "type": "string", "description": description });
    vec![
        Tool::new("status", "Where Dual Input stands. `status.kind` says whether Dual Input runs and where its session stands, `in-flight` once the session's flight has started; there, `runs` says whether the file a tool last named is the session's profile or a module it imports, where Run and Panels act. `aircraft` is the loaded aircraft: `path` as a profile's variants name it, below SimObjects\\Airplanes\\, its folder alone, as `bksq-aircraft-baronpropress`, for an aircraft built the MSFS 2020 way, or its folder and preset, as `asobo_c172sp_g1000/presets/asobo/c172sp_avionics_passengers_skis`; `title` its A:TITLE as the sim gives it; and `package` its package's folder on this PC, where its files are, with the aircraft in SimObjects\\Airplanes\\ under it, null outside a session or for an aircraft streamed with no folder on disk. `profile` is the bundle the session runs, `local` when it came from the local folder Build writes to; a build whose hash equals that bundle's changes nothing in the session. `differs` says whether the files on disk differ from that bundle, false with no session. `inSim` says whether the session runs the bundle in the local folder of the profile of the file a tool last named: `yes`; `loading` for up to 10s after its build; `no`; or null outside the session's flight, for a profile the session doesn't fly, or after a build that failed. When it's `no`, `whyNot` says why, where Dual Input knows: `uncovered`, the profile's variants cover none of the loaded `aircraft`; `unreadable`, Dual Input couldn't read the bundle, with the first `error` it found; or `other-build`, the author's Dual Input and this server come from different code, though both are `version`. With `whyNot` null, nothing knows why, and the author's Dual Input log may say. `recorder` is the recorder's state; off, its `why` of `unsaved` means the files differ from the bundle the session runs, so build first.", no_arguments()),
        Tool::new("values", "Each read: or on: line's live value or error in a profile's file, from the files as they are on disk: each row its line, the line's text, the entry it's in, and its value as `kind` says, `value`, `firing` with how many times the event fired as ×N, or `error`. To read a name the profile doesn't watch yet, put it on a read: or on: line in your working copy first.", file_schema(json!({ "entry": { "type": "string", "description": "Only this entry's lines, by its key", "optional": true } }))),
        Tool::new("run", "Runs one entry's write in the sim with a value, from the files as they are on disk, as Run does in VS Code. Writing the file first reloads nothing, so edit and run as often as you like. It answers once the write's last action has gone and the entry's readings hold still: `sent` is what the write sent, each action with how many times and how far apart, and each wait a write function put between them; `outcome` is `taken`, `refused` with why, or `reverted` once something put the value back, such as the aircraft or the pilot's hardware control; and `live` is the readings of the entry's read: or on: names, each with `of` naming which of them it's for when there are several, as a counting entry's `inc` and `dec`.", file_schema(json!({ "entry": string("The entry's key"), "value": string("The value, such as 0.5 or 1; a step count such as +3 or -2 for a counting entry; empty for an event entry") }))),
        Tool::new("build", "Builds the profile into Dual Input's local folder, as a save does in VS Code, which reloads it in the session, and gives its errors and warnings, and its bundle's hash. In the session's flight it waits while the session loads the bundle, up to 10s, and gives `inSim` and `whyNot` for the file's profile as status does.", file_schema(json!({}))),
        Tool::new("format", "Lays out a file in the profile format's layout, on disk, and says how many lines it changed; a file that doesn't parse stays as it is, and the answer gives its errors.", file_schema(json!({}))),
        Tool::new("tests", "The file's test notes, which the author checks off on a test flight in VS Code's Testing panel. A test note is a comment that starts with @test, as `# @test the key holds START`, or `// @test` in a write function, on its own line or after a value. Each gives its `line`, from 1, its `text` after @test, the `entry` and the `field` it's about, which are what it sits after or right above, each null where it touches neither, and whether it's `checked`. To leave the author a note to test, write one in the file, and once one has passed, take its comment out.", file_schema(json!({}))),
        Tool::new("check_test", "Checks one of the file's test notes off, as the author does in VS Code's Testing panel, which shows it checked within a second, and gives the file's test notes as the tests tool does. `checked` false unchecks it. Each note checks apart, so where several notes say the same text, `line` picks one.", file_schema(json!({ "text": string("The note's text after @test, as the tests tool gives it"), "line": { "type": "integer", "description": "The note's line, as the tests tool gives it, needed where several notes say the same text", "optional": true }, "checked": { "type": "boolean", "description": "False to uncheck the note", "optional": true } }))),
        Tool::new("sync_log", format!("The Sync log's newest {LOG_PAGE} rows since this server started, or since the last `play`, which clears them: each synced change on this PC, with every step state sync took and its verdict, newest last. `earlier` counts the rows before them, which the same call with `before` set to the first row's `id` gives. A field that's null, false, or empty is left out. `time` is in milliseconds since 1970; a `cause` of `local-change` is a change on this PC, a Run's among them; a playback's rows have `playback: true` in their `cause`; a verdict of `sent` means state sync sent the change to the session, whether or not anyone else is in it; and a note of `near` on a row that never landed means the write moved the entry close to its value but not onto it, which may be a difference between how the entry is written and how it's read: `wrote` is the value written, and `reads` the one it ended up at. If it always ends up there, its write function calls `expect()` with the value it will read, and where `function` is left out, its `write:` has to become a write function first, since a write line takes no `expect()`."), Arc::new(json!({ "type": "object", "properties": { "entry": string("Only this entry's rows"), "before": { "type": "integer", "description": "Only the rows before the row with this `id`, to page back from an answer's first row" } } }).as_object().cloned().unwrap_or_default())),
        Tool::new("panels", "The instruments in the cockpit's panels, for a profile's `displays:`. Each row's `key` is what `displays:` takes, `fullKey` the instrument's key as its panel names it, `ticked` whether `displays:` names it, and `panels` how many of the cockpit's panels hold it; a `shared` group is an identifier several instruments share, so each of its rows takes its full key.", file_schema(json!({}))),
        Tool::new("instrument_paths", "The fields an instrument's own JavaScript holds, which a read: line's `instrument(key, path)` reads, with their live values, as the instrument inspector lists them, leaving out the common fields no profile reads, such as those Asobo's base classes assign and `eventBus`. Each row has its `path`, which `instrument()` takes, and its `depth` in the tree: a `field` has a `value`, whose `kind` is `number`, `boolean`, `text`, which `instrument()` reads with 'string', `empty` for null or undefined, which can take a value later, and which `instrument()` reads as an error unless the call ends in `.fallback(value)`, as `.fallback('')` on a read of text, or `object` for an object with nothing a path reaches, as a Map, or a text longer than `instrument()` reads, given by its length; an `object` row's own rows follow it a level deeper while it's `open`. An object of more than 50 rows is `big` and comes closed, so ask again with `open` set to its path to see inside. `cut` says the list stopped at its ceiling, short of the instrument's end. A path with a number in it picks by position in a list, which an update to the aircraft can move onto another entry.", file_schema(json!({ "instrument": string("The instrument's full key, as the panels tool's `fullKey`"), "open": { "type": "string", "description": "The path of a closed object to open", "optional": true } }))),
        Tool::new("record", "Starts the recorder, which records the cockpit's changes while the author moves the controls. It works only alone in a session, after preflight, with the files built into the session.", file_schema(json!({}))),
        Tool::new("stop", "Stops the recorder's recording or playback, and gives the recorder's state, whose `stopped` says what else stopped the last one, such as a build's reload or someone joining, or null.", file_schema(json!({}))),
        Tool::new("play", "Clears the Sync log, then plays the recording back as a crew member's changes, through state sync, and the Sync log says what each did. During a recording, it stops the recording first and plays it.", file_schema(json!({}))),
    ]
}

fn text(value: impl Into<String>) -> Result<CallToolResponse, McpError> {
    Ok(CallToolResult::success(vec![ContentBlock::text(value)]).into())
}

fn failed(why: impl Into<String>) -> Result<CallToolResponse, McpError> {
    Ok(CallToolResult::error(vec![ContentBlock::text(why)]).into())
}

fn shown(value: &Value) -> String {
    serde_json::to_string_pretty(value).unwrap_or_default()
}

/// The most Sync log rows one answer gives, so a long session's log still fits an AI tool's
/// result. Each row carries every step state sync took, and an author's 16 minutes of Runs and
/// playbacks logged 2,284 rows, 1.2 million characters as pretty JSON, which Claude Code saved
/// to a file rather than take as a result. The newest 100 of them, compact and with their empty
/// fields left out, came to 22,966 characters (measured, record/areas/profiles/log.md,
/// "2026-11-29: A 16-minute Sync log came to 1.2 million characters"). The tool's description
/// says how many rows it gives from this, so it changes with it.
const LOG_PAGE: usize = 100;

/// The newest `LOG_PAGE` of `rows` with an ID below `before`, only `entry`'s if it's given, each
/// with its empty fields left out, and `earlier`, how many such rows come before them.
fn log_page(rows: &BTreeMap<u64, Value>, entry: Option<&str>, before: Option<u64>) -> Value {
    let matching: Vec<&Value> = rows
        .range(..before.unwrap_or(u64::MAX))
        .map(|(_, row)| row)
        .filter(|row| entry.is_none_or(|e| row["entry"].as_str() == Some(e)))
        .collect();
    let earlier = matching.len().saturating_sub(LOG_PAGE);
    let page: Vec<Value> = matching[earlier..]
        .iter()
        .map(|row| without_empties((*row).clone()))
        .collect();
    json!({ "earlier": earlier, "rows": page })
}

/// `serve`'s list of test notes as an AI reads a file: each file by its path, and each note's line
/// from 1, as an editor numbers it, without the column VS Code opens the note at.
fn notes_by_path(list: &Value) -> Value {
    let each = |v: &Value| v.as_array().cloned().unwrap_or_default();
    let files: Vec<Value> = each(&list["files"])
        .iter()
        .map(|file| {
            let notes: Vec<Value> = each(&file["notes"])
                .iter()
                .map(|n| {
                    json!({
                        "line": n["line"].as_u64().map(|l| l + 1),
                        "text": n["text"],
                        "entry": n["entry"],
                        "field": n["field"],
                        "checked": n["checked"],
                    })
                })
                .collect();
            json!({ "file": file["path"], "notes": notes })
        })
        .collect();
    json!({ "files": files })
}

/// The note `check_test` names, as `serve`'s `dualInput.tests.check` takes it: its text, and its
/// line where the AI gives one, which the tests tool numbers from 1 and `serve` from 0, as VS Code
/// does.
fn note_pick(text: String, line: Option<&Value>) -> Result<Value, String> {
    let mut pick = json!({ "text": text });
    match line {
        None | Some(Value::Null) => {}
        Some(v) => match whole_number(v).and_then(|line| line.checked_sub(1)) {
            Some(line) => pick["line"] = json!(line),
            None => {
                return Err(format!(
                    "line takes a line from 1, as the tests tool gives it, and got {v}"
                ));
            }
        },
    }
    Ok(pick)
}

/// A whole number a tool takes, as `before` and `line`: a number, or the number as text. An AI tool
/// keeps the list of tools it read from an older release's server when the launcher starts a newer
/// one under it, and sends a parameter that list didn't type, as `before`, as text (measured,
/// record/areas/profiles/log.md, "2026-11-29: A 16-minute Sync log came to 1.2 million
/// characters").
fn whole_number(value: &Value) -> Option<u64> {
    value
        .as_u64()
        .or_else(|| value.as_str()?.trim().parse().ok())
}

/// `value` with each null, false, empty list, and empty object left out of its objects, at any
/// depth, since most of a Sync log row's fields are empty, as each step's `links: []`.
fn without_empties(value: Value) -> Value {
    match value {
        Value::Object(fields) => Value::Object(
            fields
                .into_iter()
                .map(|(key, v)| (key, without_empties(v)))
                .filter(|(_, v)| !is_empty(v))
                .collect(),
        ),
        Value::Array(items) => Value::Array(items.into_iter().map(without_empties).collect()),
        other => other,
    }
}

fn is_empty(value: &Value) -> bool {
    match value {
        Value::Null | Value::Bool(false) => true,
        Value::Array(items) => items.is_empty(),
        Value::Object(fields) => fields.is_empty(),
        _ => false,
    }
}

impl ServerHandler for Server {
    // `enable_tool_list_changed` says the tools can change, though they don't while this server
    // runs, since Claude Code hears that they changed, as `on_initialized` and `listen` say,
    // only from a server that says they can.
    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(
            ServerCapabilities::builder()
                .enable_tools()
                .enable_tool_list_changed()
                .build(),
        )
        .with_instructions(INSTRUCTIONS)
    }

    // The launcher can start another release's server, with other tools, in this one's place
    // under the same AI tool, and Claude Code keeps the tools it read until a server says they
    // changed. This server can't tell whether its client read another server's tools, so it says
    // they changed at each opening: a 2025-11-25 client's once it's initialized, and a 2026-07-28
    // client's once it listens for changes (measured, record/areas/profiles/log.md, "2026-11-29:
    // Claude Code reads a server's tools again when told they changed, if the server said they
    // can").
    async fn on_initialized(&self, context: NotificationContext<RoleServer>) {
        let _ = context.peer.notify_tool_list_changed().await;
    }

    fn accepted_subscription_filter(
        &self,
        _requested: &SubscriptionFilter,
    ) -> Option<SubscriptionFilter> {
        Some(SubscriptionFilter::builder().tools_list_changed().build())
    }

    async fn listen(&self, context: SubscriptionContext) -> Result<(), McpError> {
        let _ = context.sink().notify_tool_list_changed().await;
        context.cancelled().await;
        Ok(())
    }

    async fn list_tools(
        &self,
        _request: Option<PaginatedRequestParams>,
        _context: RequestContext<RoleServer>,
    ) -> Result<ListToolsResult, McpError> {
        Ok(ListToolsResult::with_all_items(tools()))
    }

    async fn call_tool(
        &self,
        request: CallToolRequestParams,
        _context: RequestContext<RoleServer>,
    ) -> Result<CallToolResponse, McpError> {
        // MCP answers a tool it doesn't list with a protocol error, not a tool's result.
        if !tools().iter().any(|t| t.name == request.name) {
            return Err(McpError::invalid_params(
                format!("there's no tool {}", request.name),
                None,
            ));
        }
        let args = request.arguments.unwrap_or_default();
        let arg = |name: &str| args.get(name).and_then(Value::as_str).map(str::to_string);
        let file = arg("file").map(PathBuf::from);
        let fresh = match self.files.lock().await.sync(&self.serve, file.as_deref()) {
            Ok(fresh) => fresh,
            Err(why) => return failed(why),
        };
        match (request.name.as_ref(), file) {
            ("status", _) => self.status().await,
            ("sync_log", _) => {
                // A `before` read as none would give the newest page again, which an AI paging
                // back would take for the rows before it.
                let before = match args.get("before") {
                    None | Some(Value::Null) => None,
                    Some(v) => match whole_number(v) {
                        Some(id) => Some(id),
                        None => {
                            return failed(format!(
                                "before takes a row's id, such as 150, and got {v}"
                            ));
                        }
                    },
                };
                self.sync_log(arg("entry"), before).await
            }
            (name, None) => failed(format!("{name} takes a file")),
            ("values", Some(file)) => self.values(&file, fresh, arg("entry")).await,
            ("build", Some(file)) => self.build(&file).await,
            ("format", Some(file)) => self.format(&file).await,
            ("tests", Some(file)) => self.tests(&file, None).await,
            ("check_test", Some(file)) => {
                let Some(note) = arg("text") else {
                    return failed("check_test takes the note's text, as the tests tool gives it");
                };
                // An AI tool holding an older release's list of tools sends a parameter that list
                // didn't type as text, as it sent the Sync log's `before`.
                let checked = match args.get("checked") {
                    None | Some(Value::Null) => true,
                    Some(v) => match v.as_bool().or_else(|| v.as_str()?.trim().parse().ok()) {
                        Some(checked) => checked,
                        None => return failed(format!("checked takes true or false, and got {v}")),
                    },
                };
                match note_pick(note, args.get("line")) {
                    Ok(pick) => self.tests(&file, Some((pick, checked))).await,
                    Err(why) => failed(why),
                }
            }
            (name, Some(file)) => {
                let _panel = self.panel.lock().await;
                match name {
                    "run" => {
                        let entry = arg("entry").unwrap_or_default();
                        self.run(&file, &entry, &arg("value").unwrap_or_default())
                            .await
                    }
                    "panels" => self.panels(&file).await,
                    "instrument_paths" => {
                        let instrument = arg("instrument").unwrap_or_default();
                        self.instrument_paths(&file, &instrument, arg("open")).await
                    }
                    button => self.recorder(button).await,
                }
            }
        }
    }
}

/// The panel's view, as `serve` last sent it.
fn view_of(s: &State) -> Option<Value> {
    s.view.clone()
}

impl Server {
    async fn view(&self) -> Option<Value> {
        self.serve.until(VIEW_WITHIN, view_of).await
    }

    /// Why a tool that touches the sim can't, from the status line's view, or none in the flight.
    async fn not_in_flight(&self) -> Option<String> {
        let Some(view) = self.view().await else {
            return Some("Dual Input's profile server has said nothing of the sim yet; try again in a moment".into());
        };
        let status = &view["status"];
        let why = match status["kind"].as_str().unwrap_or_default() {
            "in-flight" => return None,
            "not-running" => "Dual Input isn't running on this PC; ask the author to start it and fly a session".into(),
            "no-session" => "Dual Input holds no session; ask the author to host one from Dual Input's EFB app, since live values, Run, the panels, the Sync log, and the recorder work only in a session's flight".into(),
            "not-in-flight" => "the session's flight hasn't started; ask the author to load a flight".into(),
            "no-profile" => format!(
                "no profile covers the loaded aircraft, {}; its profile's variants have to cover it",
                status["title"].as_str().unwrap_or("the aircraft")
            ),
            other => format!("Dual Input says {other}"),
        };
        Some(why)
    }

    /// Why Run and Panels can't act in `file`, which the status line's view says once `serve`
    /// has taken it: none once the view shows what `opened` looks for, in a file of the session's
    /// profile, or of a module it imports.
    async fn not_in_profile(&self, file: &Path, opened: impl Fn(&Value) -> bool) -> Option<String> {
        let view = self
            .serve
            .until(Duration::from_secs(2), |s| {
                s.view
                    .as_ref()
                    .filter(|v| opened(v) || v["status"]["runs"] == false)
                    .cloned()
            })
            .await;
        view.is_some_and(|v| !opened(&v)).then(|| {
            format!(
                "{} isn't the profile the session flies, nor a module it imports, so nothing in it runs in the sim",
                file.display()
            )
        })
    }

    /// `serve`'s status for tools, once the bundle of the files as they stand has reached the
    /// core, so whether they differ from the session's bundle holds for the files on disk.
    async fn tools_status(&self) -> Value {
        let until = Instant::now() + SETTLED_WITHIN;
        loop {
            let status = self
                .serve
                .command("dualInput.status", json!([]))
                .await
                .unwrap_or(Value::Null);
            if status["settled"] == true || Instant::now() >= until {
                return status;
            }
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
    }

    async fn status(&self) -> Result<CallToolResponse, McpError> {
        // The view once the bundle of the files as they stand has settled, since the recorder's
        // state follows that bundle too. `serve` sends the view that bundle brings before it
        // answers the command, so it's in hand by then.
        let more = self.tools_status().await;
        let Some(view) = self.view().await else {
            return failed(
                "Dual Input's profile server has said nothing yet; try again in a moment",
            );
        };
        // The status line's own `aircraft` is the profile's maker and name, which `profile` holds,
        // so the one `aircraft` here is the loaded aircraft's.
        let mut status = view["status"].clone();
        if let Some(fields) = status.as_object_mut() {
            fields.remove("aircraft");
        }
        text(shown(&json!({
            "status": status,
            "aircraft": more["aircraft"],
            "profile": more["profile"],
            "differs": more["differs"],
            "inSim": more["inSim"],
            "whyNot": more["whyNot"],
            "recorder": view["recorder"],
        })))
    }

    /// The boxes of `file`, waiting for new ones only when its text reached `serve` anew, since
    /// `serve` sends a file's boxes again only once they change.
    async fn values(
        &self,
        file: &Path,
        fresh: bool,
        entry: Option<String>,
    ) -> Result<CallToolResponse, McpError> {
        if let Some(why) = self.not_in_flight().await {
            return failed(why);
        }
        let uri = uri_of(file);
        let asked = Instant::now();
        let stored = |s: &State| s.values.get(&uri).map(|(_, b)| b.clone());
        let held = stored(&self.serve.lock());
        let boxes = match (fresh, held) {
            (false, Some(boxes)) => boxes,
            _ => self
                .serve
                // The boxes come once typing would have paused, 300ms after an edit, and again as
                // values change, so the newest after the ask is the file as it stands.
                .until(Duration::from_secs(3), |s| {
                    s.values
                        .get(&uri)
                        .filter(|(at, _)| *at >= asked)
                        .map(|(_, b)| b.clone())
                })
                .await
                .or_else(|| stored(&self.serve.lock()))
                .unwrap_or(Value::Array(Vec::new())),
        };
        let lines: Vec<String> = std::fs::read_to_string(file)
            .unwrap_or_default()
            .lines()
            .map(str::to_string)
            .collect();
        let shown_boxes: Vec<Value> = boxes
            .as_array()
            .into_iter()
            .flatten()
            .map(|b| {
                let line = b["line"].as_u64().unwrap_or(0) as usize;
                json!({ "line": line + 1, "entry": entry_of(&lines, line), "text": lines.get(line).map(|l| l.trim()), "value": b["text"], "kind": b["kind"] })
            })
            .filter(|row| {
                entry
                    .as_deref()
                    .is_none_or(|e| row["entry"].as_str() == Some(e))
            })
            .collect();
        text(shown(&Value::Array(shown_boxes)))
    }

    /// The last Run's result and what it sent, as `serve` gives them.
    async fn last_run(&self) -> Value {
        self.serve
            .command("dualInput.lastRun", json!([]))
            .await
            .unwrap_or(Value::Null)
    }

    /// Runs `entry` as an author does: opens it, types the value, which `authoring` plans as the
    /// panel's preview, then runs it, and answers once the readings hold still, so a stepping
    /// write's steps and the aircraft's putting the value back are in the answer.
    async fn run(
        &self,
        file: &Path,
        entry: &str,
        value: &str,
    ) -> Result<CallToolResponse, McpError> {
        if let Some(why) = self.not_in_flight().await {
            return failed(why);
        }
        let number = |last: &Value| last["result"]["run"].as_u64().unwrap_or(0);
        let before = number(&self.last_run().await);
        for (command, arguments) in [
            ("dualInput.panel.open", json!([uri_of(file), entry])),
            ("dualInput.panel.typed", json!([value])),
        ] {
            if let Err(why) = self.serve.command(command, arguments).await {
                return failed(why);
            }
        }
        if let Some(why) = self
            .not_in_profile(file, |v| v["body"]["run"]["key"] == entry)
            .await
        {
            return failed(why);
        }
        // `authoring` plans the typed value at its next round, and the Run's note in the Sync
        // log takes the plan the panel shows as the Run goes.
        let typed = |s: &State| {
            s.view
                .as_ref()
                .filter(|v| v["body"]["run"]["key"] == entry && v["body"]["run"]["field"] == value)
                .map(|_| ())
        };
        self.serve.until(Duration::from_secs(2), typed).await;
        tokio::time::sleep(Duration::from_millis(150)).await;
        if let Err(why) = self
            .serve
            .command("dualInput.panel.run", json!([value]))
            .await
        {
            return failed(why);
        }
        let until = Instant::now() + SETTLED_WITHIN;
        let mut last = Value::Null;
        while Instant::now() < until {
            let now = self.last_run().await;
            if number(&now) > before {
                last = now;
                break;
            }
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
        if last.is_null() {
            return failed(format!(
                "Dual Input took no Run of {entry}; check that the value fits the entry, as status says why nothing runs"
            ));
        }
        if last["result"]["outcome"]["t"] == "taken" {
            // A write function's `wait()` can hold the readings still while its later actions are
            // still to go, so the quiet counts from the plan's last action.
            let takes = last["takesMs"]
                .as_u64()
                .map_or(Duration::ZERO, Duration::from_millis)
                .min(RUN_WITHIN);
            tokio::time::sleep(takes).await;
            self.quiet().await;
            let later = self.last_run().await;
            if number(&later) == number(&last) {
                last = later;
            }
        }
        let run = self
            .view()
            .await
            .map(|v| v["body"]["run"].clone())
            .unwrap_or(Value::Null);
        text(shown(
            &json!({ "entry": entry, "outcome": last["result"]["outcome"], "sent": last["sent"], "live": run["live"] }),
        ))
    }

    /// Waits until the open entry's readings have held still for `QUIET_FOR`, or `RUN_WITHIN`.
    async fn quiet(&self) {
        let live = |s: &State| s.view.as_ref().map(|v| v["body"]["run"]["live"].clone());
        let until = Instant::now() + RUN_WITHIN;
        let mut seen = live(&self.serve.lock());
        let mut since = Instant::now();
        while Instant::now() < until && since.elapsed() < QUIET_FOR {
            tokio::time::sleep(Duration::from_millis(50)).await;
            let now = live(&self.serve.lock());
            if now != seen {
                seen = now;
                since = Instant::now();
            }
        }
    }

    async fn build(&self, file: &Path) -> Result<CallToolResponse, McpError> {
        let before = self.serve.lock().builds.len();
        if let Err(why) = self
            .serve
            .command("dualInput.build", json!([uri_of(file)]))
            .await
        {
            return failed(why);
        }
        let build = self
            .serve
            .until(Duration::from_secs(5), |s| {
                s.builds.get(before..).and_then(|b| b.last().cloned())
            })
            .await
            .unwrap_or(Value::Null);
        // A bundle that built reloads in the session's flight, which `serve` reports as `loading`
        // of this file's profile until the session runs it or 10s have passed, and then whether
        // it runs and why not, where Dual Input knows.
        let until = Instant::now() + LOADS_WITHIN;
        let sim = loop {
            let sim = self
                .serve
                .command("dualInput.status", json!([uri_of(file)]))
                .await
                .unwrap_or(Value::Null);
            if sim["inSim"] != "loading" || Instant::now() >= until {
                break sim;
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        };
        text(shown(&json!({
            "build": build,
            "problems": self.problems(None),
            "inSim": sim["inSim"],
            "whyNot": sim["whyNot"],
        })))
    }

    /// The errors and warnings `serve` last published, for `file` or for every file.
    fn problems(&self, file: Option<&str>) -> Vec<Value> {
        self.serve
            .lock()
            .diagnostics
            .iter()
            .filter(|(uri, _)| file.is_none_or(|f| f == uri.as_str()))
            .flat_map(|(uri, d)| {
                d.as_array().into_iter().flatten().map(move |d| {
                    let severity = if d["severity"] == 1 { "error" } else { "warning" };
                    json!({ "file": uri, "line": d["range"]["start"]["line"].as_u64().map(|l| l + 1), "severity": severity, "message": d["message"] })
                })
            })
            .collect()
    }

    async fn format(&self, file: &Path) -> Result<CallToolResponse, McpError> {
        let edits = match self
            .serve
            .request("textDocument/formatting", json!({ "textDocument": { "uri": uri_of(file) }, "options": { "tabSize": 2, "insertSpaces": true } }))
            .await
        {
            Ok(edits) => edits,
            Err(why) => return failed(why),
        };
        let edits = edits.as_array().cloned().unwrap_or_default();
        if edits.is_empty() {
            // `serve` lays out only text that parses, and gives no edits for text that doesn't.
            let uri = uri_of(file);
            let problems: Vec<Value> = self
                .problems(Some(&uri))
                .into_iter()
                .filter(|p| p["severity"] == "error")
                .collect();
            if !problems.is_empty() {
                return failed(format!(
                    "The file has errors, so Format left it as it was:\n{}",
                    shown(&Value::Array(problems))
                ));
            }
            return text("The file is in the format's layout already.");
        }
        let Ok(old) = std::fs::read_to_string(file) else {
            return failed(format!("{} doesn't read", file.display()));
        };
        let new = apply(&old, &edits);
        if let Err(e) = std::fs::write(file, &new) {
            return failed(format!("{} doesn't write: {e}", file.display()));
        }
        let _ = self.files.lock().await.sync(&self.serve, Some(file));
        let (was, now): (Vec<&str>, Vec<&str>) = (old.lines().collect(), new.lines().collect());
        let changed = (0..was.len().max(now.len()))
            .filter(|&n| was.get(n) != now.get(n))
            .count();
        let lines = if changed == 1 { "line" } else { "lines" };
        text(format!(
            "Laid out the file in the format's layout, changing {changed} {lines}."
        ))
    }

    /// The test notes of `file`, after checking or unchecking the one `check` names by its text,
    /// and its line where it gives one. They work outside a session too, since they're the file's
    /// own.
    async fn tests(
        &self,
        file: &Path,
        check: Option<(Value, bool)>,
    ) -> Result<CallToolResponse, McpError> {
        let uri = uri_of(file);
        let answer = match check {
            Some((note, checked)) => {
                self.serve
                    .command("dualInput.tests.check", json!([uri, note, checked]))
                    .await
            }
            None => self.serve.command("dualInput.tests", json!([uri])).await,
        };
        match answer {
            Ok(list) => text(shown(&notes_by_path(&list))),
            Err(why) => failed(why),
        }
    }

    async fn sync_log(
        &self,
        entry: Option<String>,
        before: Option<u64>,
    ) -> Result<CallToolResponse, McpError> {
        if let Some(why) = self.not_in_flight().await {
            return failed(why);
        }
        let page = log_page(&self.serve.lock().rows, entry.as_deref(), before);
        text(serde_json::to_string(&page).unwrap_or_default())
    }

    async fn panels(&self, file: &Path) -> Result<CallToolResponse, McpError> {
        if let Some(why) = self.not_in_flight().await {
            return failed(why);
        }
        if let Err(why) = self
            .serve
            .command("dualInput.panel.pick", json!([uri_of(file)]))
            .await
        {
            return failed(why);
        }
        if let Some(why) = self
            .not_in_profile(file, |v| v["body"]["kind"] == "picker")
            .await
        {
            return failed(why);
        }
        // The core lists the cockpit's panels once the picker opens, so the picker's first view
        // can come before them, and it waits for groups, giving none only for a cockpit with none.
        let picker = |s: &State| {
            s.view
                .as_ref()
                .filter(|v| v["body"]["kind"] == "picker")
                .map(|v| v["body"]["picker"].clone())
        };
        let listed = self
            .serve
            .until(Duration::from_secs(3), |s| {
                picker(s).filter(|p| p["groups"].as_array().is_some_and(|g| !g.is_empty()))
            })
            .await;
        let picker = listed.or_else(|| picker(&self.serve.lock()));
        let _ = self.serve.command("dualInput.panel.leave", json!([])).await;
        match picker {
            Some(picker) => text(shown(&picker["groups"])),
            None => failed("the display picker didn't open; status says why"),
        }
    }

    /// Instrument paths: the inspector opened on `file`, on the instrument `instrument`, with the
    /// closed object `open` opened, and the instrument's rows once its panel has walked them.
    async fn instrument_paths(
        &self,
        file: &Path,
        instrument: &str,
        open: Option<String>,
    ) -> Result<CallToolResponse, McpError> {
        if let Some(why) = self.not_in_flight().await {
            return failed(why);
        }
        let inspector = |s: &State| {
            s.view
                .as_ref()
                .filter(|v| v["body"]["kind"] == "inspector")
                .map(|v| v["body"]["inspector"].clone())
        };
        let answer = async {
            self.serve
                .command("dualInput.panel.inspector", json!([uri_of(file)]))
                .await?;
            if let Some(why) = self
                .not_in_profile(file, |v| v["body"]["kind"] == "inspector")
                .await
            {
                return Err(why);
            }
            // The core lists the cockpit's instruments once the inspector opens, as the panels
            // tool's picker does, and an instrument no panel holds has no list to wait for.
            let listed = self
                .serve
                .until(Duration::from_secs(3), |s| {
                    inspector(s).filter(|i| i["instruments"].as_array().is_some_and(|l| !l.is_empty()))
                })
                .await;
            let held = listed.as_ref().and_then(|i| i["instruments"].as_array()).is_some_and(|l| {
                l.iter()
                    .filter_map(|r| r["key"].as_str())
                    .any(|k| k == instrument || k.split('|').next() == Some(instrument))
            });
            if !held {
                return Err(format!(
                    "no panel of the cockpit holds `{instrument}`; the panels tool lists their instruments"
                ));
            }
            self.serve
                .command("dualInput.panel.inspect", json!([instrument]))
                .await?;
            // The panel lists an object's rows only while every object above it is open, so each
            // object along the path opens, as `mainScreen._instance` before
            // `mainScreen._instance.pageContainer`. A step that's no object's row, as `mainScreen`
            // inside that chain, opens nothing.
            if let Some(path) = &open {
                let mut along = String::new();
                for step in path.split('.') {
                    if !along.is_empty() {
                        along.push('.');
                    }
                    along.push_str(step);
                    self.serve
                        .command("dualInput.panel.expand", json!([along, true]))
                        .await?;
                }
            }
            // The rows come once the instrument's panel has walked it, with `open` open in them.
            let opened = |items: &Value| {
                open.as_ref().is_none_or(|path| {
                    items.as_array().is_some_and(|rows| {
                        rows.iter()
                            .any(|r| r["path"] == path.as_str() && r["open"] == true)
                    })
                })
            };
            let fields = self
                .serve
                .until(SETTLED_WITHIN, |s| {
                    inspector(s).filter(|i| {
                        i["kind"] == "fields" && i["items"].is_array() && opened(&i["items"])
                    })
                })
                .await
                .ok_or_else(|| match &open {
                    Some(path) => format!("`{path}` isn't an object of `{instrument}`'s list"),
                    None => format!("`{instrument}`'s panel sent no list of its fields"),
                })?;
            Ok(json!({ "items": fields["items"], "cut": fields["cut"] }))
        }
        .await;
        let _ = self.serve.command("dualInput.panel.leave", json!([])).await;
        match answer {
            Ok(rows) => text(shown(&rows)),
            Err(why) => failed(why),
        }
    }

    /// Record, Stop, or Play. `serve` holds Record and Play until the core has the bundle of the
    /// files as they stand, and sends each only while the recorder's view has its button on, so
    /// Play right after an edit that isn't built plays nothing, rather than the bundle the
    /// session pinned; the answer is the recorder as it then stands, with its reason when it
    /// didn't act.
    async fn recorder(&self, button: &str) -> Result<CallToolResponse, McpError> {
        let Some(view) = self.view().await else {
            return failed(
                "Dual Input's profile server has said nothing yet; try again in a moment",
            );
        };
        let before = view["recorder"]["kind"].clone();
        if let Err(why) = self
            .serve
            .command(&format!("dualInput.panel.{button}"), json!([]))
            .await
        {
            return failed(why);
        }
        // What the recorder shows once the button acted: a stopped playback or recording is
        // ready to play.
        let acted: &[&str] = match button {
            "record" => &["recording"],
            "stop" => &["recorded", "empty"],
            _ => &["putting-back", "playing"],
        };
        let recorder = |s: &State| s.view.as_ref().map(|v| v["recorder"].clone());
        if let Some(changed) = self
            .serve
            .until(SETTLED_WITHIN, |s| {
                recorder(s).filter(|r| {
                    r["kind"] != before && r["kind"].as_str().is_some_and(|k| acted.contains(&k))
                })
            })
            .await
        {
            return text(shown(&changed));
        }
        let recorder = recorder(&self.serve.lock()).unwrap_or(Value::Null);
        let why = match recorder["why"].as_str() {
            Some("no-flight") => "the recorder works only in a session's flight",
            Some("preflight") => {
                "the recorder waits for preflight's end; ask the author to press Ready"
            }
            Some("crew") => "the recorder works only alone in a session",
            Some("loading") => "the profile is loading; try again in a moment",
            Some("unsaved") => "the files differ from the bundle the session runs; run build first",
            _ => "the recorder can't do that now",
        };
        let kept = recorder["lengthMs"].as_u64().map_or_else(
            || "nothing is recorded yet".to_string(),
            |ms| format!("the recording of {:.1}s is kept", ms as f64 / 1000.0),
        );
        failed(format!("{why} ({kept})"))
    }
}

/// The key of the entry `line` is in, counted from 0: the nearest key above it at an entry's
/// indent, two spaces under `state:`, or none above the first entry.
fn entry_of(lines: &[String], line: usize) -> Option<String> {
    for l in lines.iter().take(line + 1).rev() {
        let key = l
            .strip_prefix("  ")
            .filter(|k| !k.starts_with([' ', '#', '-']));
        if let Some(key) = key.and_then(|k| k.trim_end().strip_suffix(':')) {
            return Some(key.to_string());
        }
        if !l.is_empty() && !l.starts_with(' ') && !l.starts_with('#') {
            return None;
        }
    }
    None
}

/// `text` with LSP's edits applied, whose positions count UTF-16 code units in a line.
fn apply(text: &str, edits: &[Value]) -> String {
    let offset = |line: u64, character: u64| -> usize {
        let mut at = 0;
        for (n, l) in text.split_inclusive('\n').enumerate() {
            if n as u64 == line {
                let mut units = 0u64;
                for (i, c) in l.char_indices() {
                    if units >= character || c == '\n' || c == '\r' {
                        return at + i;
                    }
                    units += c.len_utf16() as u64;
                }
                return at + l.trim_end_matches(['\n', '\r']).len();
            }
            at += l.len();
        }
        text.len()
    };
    let mut spans: Vec<(usize, usize, String)> = edits
        .iter()
        .map(|e| {
            let start = &e["range"]["start"];
            let end = &e["range"]["end"];
            (
                offset(
                    start["line"].as_u64().unwrap_or(0),
                    start["character"].as_u64().unwrap_or(0),
                ),
                offset(
                    end["line"].as_u64().unwrap_or(0),
                    end["character"].as_u64().unwrap_or(0),
                ),
                e["newText"].as_str().unwrap_or_default().to_string(),
            )
        })
        .collect();
    spans.sort_by_key(|span| std::cmp::Reverse(span.0));
    let mut out = text.to_string();
    for (start, end, new) in spans {
        out.replace_range(start..end.max(start), &new);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lsp_edits_apply_by_line_and_utf16_column() {
        let text = "a: 1\nb:   2\n";
        let edits = [
            json!({ "range": { "start": { "line": 1, "character": 2 }, "end": { "line": 1, "character": 5 } }, "newText": " " }),
        ];
        assert_eq!(apply(text, &edits), "a: 1\nb: 2\n");
        let whole = [
            json!({ "range": { "start": { "line": 0, "character": 0 }, "end": { "line": 2, "character": 0 } }, "newText": "c: 3\n" }),
        ];
        assert_eq!(apply(text, &whole), "c: 3\n");
    }

    #[test]
    fn a_watch_lines_entry_is_the_nearest_key_at_an_entrys_indent_above_it() {
        let text = "maker: X\nstate:\n  # Lights\n  beacon:\n    name: Beacon\n    read: L('BEACON')\n\n  com:\n    read:\n      inc: K('COM_INC')\n";
        let lines: Vec<String> = text.lines().map(str::to_string).collect();
        assert_eq!(entry_of(&lines, 5).as_deref(), Some("beacon"));
        assert_eq!(entry_of(&lines, 9).as_deref(), Some("com"));
        assert_eq!(entry_of(&lines, 0), None);
        assert_eq!(entry_of(&[], 3), None);
    }

    /// A log of `count` rows, IDs from 0, the even ones `flaps`'s and the odd ones `gear`'s.
    fn log(count: u64) -> BTreeMap<u64, Value> {
        (0..count)
            .map(|id| {
                let entry = if id % 2 == 0 { "flaps" } else { "gear" };
                (
                    id,
                    json!({ "id": id, "entry": entry, "notes": [], "open": false }),
                )
            })
            .collect()
    }

    fn ids(page: &Value) -> Vec<u64> {
        page["rows"]
            .as_array()
            .expect("rows")
            .iter()
            .filter_map(|row| row["id"].as_u64())
            .collect()
    }

    #[test]
    fn the_sync_log_gives_its_newest_rows_and_counts_the_earlier_ones() {
        let page = log_page(&log(250), None, None);
        assert_eq!(ids(&page), (150..250).collect::<Vec<_>>());
        assert_eq!(page["earlier"], 150);
        let short = log_page(&log(3), None, None);
        assert_eq!(ids(&short), vec![0, 1, 2]);
        assert_eq!(short["earlier"], 0);
    }

    #[test]
    fn before_pages_back_from_a_row() {
        let page = log_page(&log(250), None, Some(150));
        assert_eq!(ids(&page), (50..150).collect::<Vec<_>>());
        assert_eq!(page["earlier"], 50);
        let first = log_page(&log(250), None, Some(50));
        assert_eq!(ids(&first), (0..50).collect::<Vec<_>>());
        assert_eq!(first["earlier"], 0);
    }

    #[test]
    fn an_entry_picks_its_rows_before_the_page_is_cut() {
        let page = log_page(&log(250), Some("gear"), None);
        assert_eq!(
            ids(&page),
            (50..250).filter(|id| id % 2 == 1).collect::<Vec<_>>()
        );
        assert_eq!(page["earlier"], 25);
        // The next page back is the same call with `before` at that page's first row.
        let next = log_page(&log(250), Some("gear"), Some(51));
        assert_eq!(
            ids(&next),
            (0..51).filter(|id| id % 2 == 1).collect::<Vec<_>>()
        );
        assert_eq!(next["earlier"], 0);
    }

    #[test]
    fn check_test_picks_a_note_by_its_text_and_its_line_from_1_as_serves_line_from_0() {
        let pick = |line: Option<Value>| note_pick("a".into(), line.as_ref());
        assert_eq!(pick(None), Ok(json!({ "text": "a" })));
        assert_eq!(pick(Some(Value::Null)), Ok(json!({ "text": "a" })));
        assert_eq!(
            pick(Some(json!(12))),
            Ok(json!({ "text": "a", "line": 11 }))
        );
        assert_eq!(
            pick(Some(json!("12"))),
            Ok(json!({ "text": "a", "line": 11 }))
        );
        assert!(pick(Some(json!(0))).is_err_and(|e| e.contains("line takes a line from 1")));
    }

    #[test]
    fn before_and_line_take_a_whole_number_or_it_as_text() {
        assert_eq!(whole_number(&json!(4)), Some(4));
        assert_eq!(whole_number(&json!("4")), Some(4));
        assert_eq!(whole_number(&json!(" 12 ")), Some(12));
        assert_eq!(whole_number(&json!("four")), None);
        assert_eq!(whole_number(&json!(-1)), None);
    }

    #[test]
    fn a_row_leaves_out_its_empty_fields_at_any_depth() {
        let row = json!({
            "id": 7, "value": "0", "open": false, "notes": [], "verdict": "sent",
            "cause": { "kind": "arrived", "from": null, "playback": true },
            "steps": [{ "ms": 0, "word": "arrived", "detail": null, "also": null, "links": [] }],
        });
        assert_eq!(
            without_empties(row),
            json!({
                "id": 7, "value": "0", "verdict": "sent",
                "cause": { "kind": "arrived", "playback": true },
                "steps": [{ "ms": 0, "word": "arrived" }],
            })
        );
    }

    #[test]
    fn a_test_notes_file_is_its_path_and_its_line_counts_from_1() {
        let list = json!({ "files": [{
            "uri": "file:///c%3A/w/profiles/aircraft/a.yaml",
            "path": "C:\\w\\profiles\\aircraft\\a.yaml",
            "notes": [{ "line": 9, "character": 4, "text": "both follow", "entry": "battery", "field": "read", "checked": true }],
        }] });
        assert_eq!(
            notes_by_path(&list),
            json!({ "files": [{
                "file": "C:\\w\\profiles\\aircraft\\a.yaml",
                "notes": [{ "line": 10, "text": "both follow", "entry": "battery", "field": "read", "checked": true }],
            }] })
        );
    }

    #[test]
    fn every_tool_takes_an_object_and_a_file_where_it_needs_one() {
        for tool in tools() {
            assert_eq!(tool.input_schema["type"], "object", "{}", tool.name);
            let needs = !matches!(tool.name.as_ref(), "status" | "sync_log");
            let required = tool
                .input_schema
                .get("required")
                .and_then(Value::as_array)
                .is_some_and(|r| r.contains(&json!("file")));
            assert_eq!(required, needs, "{}", tool.name);
        }
    }
}
