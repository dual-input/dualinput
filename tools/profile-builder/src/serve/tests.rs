//! The language server's own cases (record/areas/profiles/03-the-extension.md, "Cases"), each
//! through lsp-server's connection in memory, with a workspace, a local folder, and a data folder
//! of its own in the system's temporary folder, never `%APPDATA%`, and the author's core faked
//! behind the channels the connection's thread would talk over, so no case reaches a core running
//! on the PC.

mod sim;

use std::collections::VecDeque;
use std::path::PathBuf;
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use crossbeam_channel::Sender;
use lsp_server::{Connection, Message, Notification, Request, RequestId, Response};
use profile_build::STACK;
use serde_json::{Value, json};
use tokio::sync::mpsc::UnboundedReceiver;

use super::connection::{Down, Link, Up};
use super::convert::uri_of;
use super::{full, run};
use crate::format::tests::Scratch;

/// How long a case waits for a message before it fails, generous for a debug build's TypeScript.
const PATIENCE: Duration = Duration::from_secs(60);

/// A profile whose one script reads `state.battery_1`.
const PROFILE: &str = "maker: M
name: Test
status: experimental

aircraft:
  variants:
    a: test-aircraft

state:
  battery_1:
    name: Battery 1
    read: L('BATTERY_1')
    write: L('BATTERY_1')
  fuel_pump:
    name: Fuel pump
    read: L('FUEL_PUMP')
    write: |
      (value) => {
        write(L('FUEL_PUMP'), state.battery_1 ? value : 0)
      }
";

/// A profile like `PROFILE` that imports `radio`.
fn importing(name: &str) -> String {
    PROFILE
        .replace("name: Test", &format!("name: {name}"))
        .replace("\nstate:", "\nimport: radio\n\nstate:")
}

const MODULE: &str = "maker: M
name: Radio
state:
  com_power:
    name: COM power
    read: L('COM_POWER')
    write: L('COM_POWER')
";

/// A client of a server of its own, which answers the server's `workspace/configuration`, and
/// the core behind the server's connection.
struct Session {
    connection: Connection,
    next: i32,
    inbox: VecDeque<Notification>,
    /// The server's requests of the client other than `workspace/configuration`, unanswered.
    asked: VecDeque<Request>,
    settings: Value,
    scratch: Scratch,
    /// The folder above `profiles/`.
    workspace: PathBuf,
    server: Option<JoinHandle<Result<(), String>>>,
    core: FakeCore,
    /// What the server's answer to `initialize` says it does.
    capabilities: Value,
}

/// The core's end of the server's connection: what the server sends it, and what it tells the
/// server, as the connection's thread hands both on.
struct FakeCore {
    heard: UnboundedReceiver<Up>,
    /// What it heard that no case has taken yet.
    held: VecDeque<Up>,
    tell: Sender<Down>,
}

impl Session {
    /// A server on a workspace holding `files`, by their paths from `profiles/`, with `settings`
    /// and its own local and data folders.
    fn start(name: &str, files: &[(&str, &str)], settings: Value) -> Session {
        Session::start_at(name, files, settings, "")
    }

    /// A server as `start` gives, with the workspace folder opened at `opened`, its path from
    /// the folder above `profiles/`, as `profiles/aircraft`.
    fn start_at(name: &str, files: &[(&str, &str)], settings: Value, opened: &str) -> Session {
        let scratch = Scratch::new(&format!("serve-{name}"));
        let workspace = scratch.0.join("workspace");
        for (rel, text) in files {
            let path = full(&workspace.join("profiles"), rel);
            std::fs::create_dir_all(path.parent().expect("a folder")).expect("makes folders");
            std::fs::write(&path, text).expect("writes a file");
        }
        let mut settings = settings;
        let folder = |name: &str| Value::from(scratch.0.join(name).to_string_lossy().into_owned());
        settings["localFolder"] = folder("local");
        settings["dataFolder"] = folder("data");
        Session::with_folders(scratch, workspace, settings, opened)
    }

    /// A second server on `other`'s workspace and data folder, with a local folder of its own,
    /// as VS Code's and an AI tool's MCP server's are on one PC.
    fn beside(other: &Session, name: &str) -> Session {
        let scratch = Scratch::new(&format!("serve-{name}"));
        let mut settings = other.settings.clone();
        settings["localFolder"] =
            Value::from(scratch.0.join("local").to_string_lossy().into_owned());
        Session::with_folders(scratch, other.workspace.clone(), settings, "")
    }

    fn with_folders(
        scratch: Scratch,
        workspace: PathBuf,
        settings: Value,
        opened: &str,
    ) -> Session {
        let (client, server) = Connection::memory();
        let (up, heard) = tokio::sync::mpsc::unbounded_channel();
        let (tell, down) = crossbeam_channel::unbounded();
        let thread = std::thread::Builder::new()
            .stack_size(STACK)
            .spawn(move || run(server, Link { up, down }))
            .expect("the server's thread should start");
        let mut session = Session {
            connection: client,
            next: 0,
            inbox: VecDeque::new(),
            asked: VecDeque::new(),
            settings,
            scratch,
            workspace: workspace.clone(),
            server: Some(thread),
            core: FakeCore {
                heard,
                held: VecDeque::new(),
                tell,
            },
            capabilities: Value::Null,
        };
        let params = json!({
            "capabilities": { "workspace": {
                "configuration": true,
                "applyEdit": true,
                "codeLens": { "refreshSupport": true },
            } },
            "workspaceFolders": [{ "uri": uri_of(&opened.split('/').filter(|p| !p.is_empty()).fold(workspace.clone(), |p, part| p.join(part))), "name": "workspace" }],
        });
        let answer = session.request("initialize", params).expect("initializes");
        session.capabilities = answer["capabilities"].clone();
        session.notify("initialized", json!({}));
        // Until the server has the settings, its local folder is `%APPDATA%`'s, so nothing goes
        // to it before they're answered.
        let until = Instant::now() + PATIENCE;
        loop {
            let left = until.saturating_duration_since(Instant::now());
            match session.connection.receiver.recv_timeout(left) {
                Ok(Message::Request(r)) if r.method == "workspace/configuration" => {
                    let answer = Response::new_ok(r.id, json!([session.settings.clone()]));
                    session
                        .connection
                        .sender
                        .send(answer.into())
                        .expect("answers");
                    break;
                }
                Ok(Message::Notification(n)) => session.inbox.push_back(n),
                Ok(_) => {}
                Err(_) => panic!("the server asked for no settings"),
            }
        }
        // A request the server answers after the settings, since it reads its messages in order.
        session
            .request("workspace/symbol", json!({ "query": "" }))
            .expect("answers");
        session
    }

    fn profiles(&self) -> PathBuf {
        self.workspace.join("profiles")
    }

    fn local(&self) -> PathBuf {
        self.scratch.0.join("local")
    }

    fn uri(&self, rel: &str) -> String {
        uri_of(&full(&self.profiles(), rel))
    }

    fn notify(&self, method: &str, params: Value) {
        let message = Notification::new(method.into(), params).into();
        self.connection
            .sender
            .send(message)
            .expect("the server takes messages");
    }

    /// The next message, after answering any `workspace/configuration` of the server's. Its other
    /// requests are kept in `asked` too, for a case to take.
    fn receive(&mut self, until: Instant) -> Option<Message> {
        loop {
            let left = until.saturating_duration_since(Instant::now());
            match self.connection.receiver.recv_timeout(left).ok()? {
                Message::Request(r) if r.method == "workspace/configuration" => {
                    let answer = Response::new_ok(r.id, json!([self.settings.clone()]));
                    self.connection.sender.send(answer.into()).expect("answers");
                }
                Message::Request(r) => {
                    self.asked.push_back(r.clone());
                    return Some(Message::Request(r));
                }
                other => return Some(other),
            }
        }
    }

    fn request(&mut self, method: &str, params: Value) -> Result<Value, String> {
        self.next += 1;
        let id = RequestId::from(self.next);
        let message = Request::new(id.clone(), method.into(), params).into();
        self.connection
            .sender
            .send(message)
            .expect("the server takes messages");
        let until = Instant::now() + PATIENCE;
        loop {
            match self.receive(until) {
                Some(Message::Response(r)) if r.id == id => {
                    return r.response_result.map_err(|e| e.message);
                }
                Some(Message::Notification(n)) => self.inbox.push_back(n),
                Some(_) => {}
                None => panic!("no answer to {method}"),
            }
        }
    }

    /// The next notification of `method` that `wanted` takes.
    fn wait(&mut self, method: &str, wanted: impl Fn(&Value) -> bool) -> Value {
        if let Some(at) = self
            .inbox
            .iter()
            .position(|n| n.method == method && wanted(&n.params))
        {
            return self.inbox.remove(at).expect("it's there").params;
        }
        let until = Instant::now() + PATIENCE;
        loop {
            match self.receive(until) {
                Some(Message::Notification(n)) if n.method == method && wanted(&n.params) => {
                    return n.params;
                }
                Some(Message::Notification(n)) => self.inbox.push_back(n),
                Some(_) => {}
                None => panic!("no {method} came"),
            }
        }
    }

    /// Each notification of `method` that comes within `window`, those already in hand first.
    fn gather(&mut self, method: &str, window: Duration) -> Vec<Value> {
        let mut found: Vec<Value> = Vec::new();
        self.inbox.retain(|n| {
            let take = n.method == method;
            if take {
                found.push(n.params.clone());
            }
            !take
        });
        let until = Instant::now() + window;
        while let Some(message) = self.receive(until) {
            if let Message::Notification(n) = message {
                if n.method == method {
                    found.push(n.params);
                } else {
                    self.inbox.push_back(n);
                }
            }
        }
        found
    }

    fn open(&self, rel: &str, text: &str) {
        let document = json!({ "uri": self.uri(rel), "languageId": "dualinput-profile", "version": 1, "text": text });
        self.notify("textDocument/didOpen", json!({ "textDocument": document }));
    }

    fn change(&self, rel: &str, text: &str, version: i32) {
        self.notify(
            "textDocument/didChange",
            json!({
                "textDocument": { "uri": self.uri(rel), "version": version },
                "contentChanges": [{ "text": text }],
            }),
        );
    }

    /// A save with the protocol's reason: 1 the author's, 2 after a delay, 3 as the focus moves.
    fn save(&self, rel: &str, reason: i32) {
        let document = json!({ "uri": self.uri(rel) });
        self.notify(
            "textDocument/willSave",
            json!({ "textDocument": document, "reason": reason }),
        );
        self.notify("textDocument/didSave", json!({ "textDocument": document }));
    }

    fn build(&mut self, profile: &str) -> Value {
        let uri = self.uri(profile);
        self.wait("dualInput/build", |p| p["profile"] == uri.as_str())
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        if self.request("shutdown", Value::Null).is_ok() {
            self.notify("exit", Value::Null);
        }
        if let Some(thread) = self.server.take() {
            let _ = thread.join();
        }
    }
}

fn sha256_hex(bytes: &[u8]) -> String {
    profile_engine::hash(bytes)
}

#[test]
fn a_workspace_folder_that_comes_after_initialize_has_its_profiles_read() {
    let mut s = Session::start("folders", &[("aircraft/test.yaml", PROFILE)], json!({}));
    let other = s.scratch.0.join("other");
    let profile = full(&other.join("profiles"), "aircraft/other.yaml");
    std::fs::create_dir_all(profile.parent().expect("a folder")).expect("makes folders");
    std::fs::write(&profile, PROFILE.replace("battery_1", "battery_9")).expect("writes");
    // A symbol names an entry by its `name:` and its key in its container's name.
    let names = |symbols: &Value| -> Vec<String> {
        symbols
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|s| s["containerName"].as_str().map(str::to_string))
            .collect()
    };
    let before = s
        .request("workspace/symbol", json!({ "query": "battery_9" }))
        .expect("answers");
    assert!(!names(&before).iter().any(|n| n.contains("battery_9")));
    s.notify(
        "workspace/didChangeWorkspaceFolders",
        json!({ "event": { "added": [{ "uri": uri_of(&other), "name": "other" }], "removed": [] } }),
    );
    let after = s
        .request("workspace/symbol", json!({ "query": "battery_9" }))
        .expect("answers");
    assert!(
        names(&after).iter().any(|n| n.contains("battery_9")),
        "{after}"
    );
}

#[test]
fn a_manual_save_builds_and_writes_the_bundle_and_an_automatic_one_builds_nothing() {
    let mut s = Session::start("manual", &[("aircraft/test.yaml", PROFILE)], json!({}));
    s.save("aircraft/test.yaml", 2);
    s.save("aircraft/test.yaml", 3);
    s.save("aircraft/test.yaml", 1);
    let build = s.build("aircraft/test.yaml");
    assert_eq!(build["errors"], 0, "{build}");
    assert_eq!(build["trigger"], s.uri("aircraft/test.yaml"));
    let bundle = s.local().join("test.yaml");
    let bytes = std::fs::read(&bundle).expect("the bundle is in the local folder");
    assert_eq!(build["hash"], sha256_hex(&bytes));
    assert_eq!(build["bundle"], bundle.to_string_lossy().as_ref());
    assert!(
        build["builtAt"].as_str().is_some_and(|t| t.ends_with('Z')),
        "{build}"
    );
    // The bundle's file beside it, `test.yaml.new.<process>`, was renamed over it, so none is left.
    let left: Vec<_> = std::fs::read_dir(s.local())
        .expect("the local folder reads")
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with("test.yaml.new"))
        .collect();
    assert!(left.is_empty(), "{left:?}");
    // The two saves VS Code made on its own built nothing: the worker builds in order, so theirs
    // would have come first, and none comes after.
    assert!(
        s.gather("dualInput/build", Duration::from_secs(2))
            .is_empty()
    );
}

#[test]
fn a_modules_save_builds_each_importer_and_writes_only_the_bundles_the_folder_holds() {
    let alpha = importing("Alpha");
    let beta = importing("Beta");
    let files = [
        ("aircraft/alpha.yaml", alpha.as_str()),
        ("aircraft/beta.yaml", beta.as_str()),
        ("modules/radio.yaml", MODULE),
    ];
    let mut s = Session::start("module", &files, json!({}));
    std::fs::create_dir_all(s.local()).expect("makes the local folder");
    std::fs::write(s.local().join("alpha.yaml"), "an old bundle").expect("writes");
    let importers = s
        .request(
            "workspace/executeCommand",
            json!({ "command": "dualInput.importers", "arguments": [s.uri("modules/radio.yaml")] }),
        )
        .expect("lists");
    assert_eq!(
        importers,
        json!([s.uri("aircraft/alpha.yaml"), s.uri("aircraft/beta.yaml")])
    );
    s.save("modules/radio.yaml", 1);
    let a = s.build("aircraft/alpha.yaml");
    let b = s.build("aircraft/beta.yaml");
    assert_eq!(a["trigger"], s.uri("modules/radio.yaml"));
    let written = std::fs::read(s.local().join("alpha.yaml")).expect("alpha's bundle");
    assert_eq!(a["hash"], sha256_hex(&written));
    assert_eq!(
        (b["errors"].clone(), b["hash"].clone()),
        (json!(0), Value::Null)
    );
    assert!(!s.local().join("beta.yaml").exists());
}

#[test]
fn a_build_reads_the_files_as_saved_though_a_module_has_unsaved_changes() {
    let profile = importing("Test");
    let files = [
        ("aircraft/test.yaml", profile.as_str()),
        ("modules/radio.yaml", MODULE),
    ];
    let mut s = Session::start("saved", &files, json!({}));
    s.open(
        "modules/radio.yaml",
        &MODULE.replace("com_power", "unsaved_power"),
    );
    s.save("aircraft/test.yaml", 1);
    let build = s.build("aircraft/test.yaml");
    assert_eq!(build["errors"], 0, "{build}");
    let bundle = std::fs::read_to_string(s.local().join("test.yaml")).expect("the bundle");
    assert!(bundle.contains("com_power:") && !bundle.contains("unsaved_power"));
}

#[test]
fn a_save_with_errors_writes_nothing_and_reports_their_count() {
    let broken = PROFILE
        .replace("    write: L('BATTERY_1')\n", "")
        .replace("maker: M\n", "");
    let mut s = Session::start(
        "errors",
        &[("aircraft/test.yaml", broken.as_str())],
        json!({}),
    );
    s.save("aircraft/test.yaml", 1);
    let build = s.build("aircraft/test.yaml");
    assert_eq!(build["errors"], 2, "{build}");
    assert_eq!(build["hash"], Value::Null);
    assert!(!s.local().join("test.yaml").exists());
}

#[test]
fn with_building_on_save_off_a_save_builds_nothing_and_build_now_builds() {
    let settings = json!({ "buildOnSave": false });
    let mut s = Session::start("off", &[("aircraft/test.yaml", PROFILE)], settings);
    s.save("aircraft/test.yaml", 1);
    s.request(
        "workspace/executeCommand",
        json!({ "command": "dualInput.build", "arguments": [s.uri("aircraft/test.yaml")] }),
    )
    .expect("builds");
    let builds = s.gather("dualInput/build", Duration::ZERO);
    assert_eq!(builds.len(), 1, "{builds:?}");
    assert!(s.local().join("test.yaml").exists());
}

#[test]
fn remove_local_bundle_deletes_the_bundle_announced_at_the_start() {
    let scratch_bundle = "a bundle from Monday";
    let mut s = Session::start("remove", &[("aircraft/test.yaml", PROFILE)], json!({}));
    // The server announced at its start before the folder held a bundle, so this one is written
    // first and announced again by building.
    std::fs::create_dir_all(s.local()).expect("makes the local folder");
    std::fs::write(s.local().join("test.yaml"), scratch_bundle).expect("writes");
    s.request(
        "workspace/executeCommand",
        json!({ "command": "dualInput.removeLocalBundle", "arguments": [s.uri("aircraft/test.yaml")] }),
    )
    .expect("removes");
    let removed = s.build("aircraft/test.yaml");
    assert_eq!(removed["hash"], Value::Null);
    assert!(!s.local().join("test.yaml").exists());
}

#[test]
fn a_workspace_opened_at_profiles_or_its_aircraft_folder_has_its_bundles_announced() {
    for opened in ["profiles", "profiles/aircraft"] {
        let name = format!("opened-{}", opened.replace('/', "-"));
        let mut s = Session::start_at(&name, &[("aircraft/test.yaml", PROFILE)], json!({}), opened);
        // A local folder that moves announces every profile the server read, so a profile it
        // read is one whose bundle a restart finds.
        let local = s.scratch.0.join("held");
        std::fs::create_dir_all(&local).expect("makes the folder");
        std::fs::write(local.join("test.yaml"), "held bytes").expect("writes");
        s.notify(
            "workspace/didChangeConfiguration",
            json!({ "settings": { "dualInput": { "localFolder": local.to_string_lossy() } } }),
        );
        let announced = s.build("aircraft/test.yaml");
        assert_eq!(announced["hash"], sha256_hex(b"held bytes"), "{opened}");
    }
}

#[test]
fn the_start_announces_each_bundle_the_local_folder_holds() {
    let scratch = Scratch::new("serve-announce-local");
    let local = scratch.0.join("held");
    std::fs::create_dir_all(&local).expect("makes the folder");
    std::fs::write(local.join("test.yaml"), "held bytes").expect("writes");
    let settings = json!({ "localFolder": local.to_string_lossy() });
    let mut s = Session::start("announce", &[("aircraft/test.yaml", PROFILE)], json!({}));
    s.notify(
        "workspace/didChangeConfiguration",
        json!({ "settings": { "dualInput": settings } }),
    );
    let announced = s.build("aircraft/test.yaml");
    assert_eq!(announced["hash"], sha256_hex(b"held bytes"));
    assert_eq!(announced["trigger"], s.uri("aircraft/test.yaml"));
    assert_eq!(announced["errors"], 0);
    assert!(announced["builtAt"].is_string());
    let folder = s
        .request(
            "workspace/executeCommand",
            json!({ "command": "dualInput.localFolder", "arguments": [] }),
        )
        .expect("names the folder");
    assert_eq!(folder, local.to_string_lossy().as_ref());
}

#[test]
fn completion_inside_a_script_answers_from_typescript_with_each_entrys_name() {
    let text = PROFILE.replace("state.battery_1 ? value : 0", "state.");
    let mut s = Session::start(
        "script",
        &[("aircraft/test.yaml", text.as_str())],
        json!({}),
    );
    s.open("aircraft/test.yaml", &text);
    let line = text
        .lines()
        .position(|l| l.contains("state."))
        .expect("the line") as u32;
    let character = text
        .lines()
        .nth(line as usize)
        .expect("the line")
        .find("state.")
        .expect("it") as u32
        + 6;
    let position = json!({ "line": line, "character": character });
    let uri = s.uri("aircraft/test.yaml");
    let found = s
        .request(
            "textDocument/completion",
            json!({ "textDocument": { "uri": uri }, "position": position }),
        )
        .expect("completes");
    let items = found["items"].as_array().expect("items");
    let labels: Vec<&str> = items.iter().filter_map(|i| i["label"].as_str()).collect();
    assert!(
        labels.contains(&"battery_1") && labels.contains(&"fuel_pump"),
        "{labels:?}"
    );
    let battery = items
        .iter()
        .find(|i| i["label"] == "battery_1")
        .expect("battery_1")
        .clone();
    let resolved = s
        .request("completionItem/resolve", battery)
        .expect("resolves");
    assert_eq!(
        resolved["documentation"]["value"], "Battery 1",
        "{resolved}"
    );
    assert!(
        resolved["detail"]
            .as_str()
            .is_some_and(|d| d.contains("battery_1: number"))
    );
}

/// TypeScript's type for a pace takes any number, so inside `.every('')` it offers at most `1 frame`,
/// and the paces it doesn't offer go beside its own, each once
/// (record/areas/profiles/03-the-extension.md's note of 2026-11-29).
#[test]
fn completion_inside_every_offers_the_paces_beside_typescripts() {
    let text = PROFILE.replace(
        "write(L('FUEL_PUMP'), state.battery_1 ? value : 0)",
        "write(K('FUEL_PUMP_INC')).repeat(2).every('')",
    );
    let mut s = Session::start("every", &[("aircraft/test.yaml", text.as_str())], json!({}));
    s.open("aircraft/test.yaml", &text);
    let line = text
        .lines()
        .position(|l| l.contains(".every('')"))
        .expect("the line");
    let character = text
        .lines()
        .nth(line)
        .expect("the line")
        .find("'')")
        .expect("it")
        + 1;
    let uri = s.uri("aircraft/test.yaml");
    let found = s
        .request(
            "textDocument/completion",
            json!({ "textDocument": { "uri": uri }, "position": { "line": line, "character": character } }),
        )
        .expect("completes");
    let items = found["items"].as_array().expect("items");
    let n = items
        .iter()
        .find(|i| i["label"] == "<n>ms")
        .unwrap_or_else(|| panic!("no <n>ms in {items:?}"));
    assert_eq!(n["textEdit"]["newText"], "${1:200}ms");
    assert_eq!(n["insertTextFormat"], 2);
    assert_eq!(n["textEdit"]["range"]["start"]["character"], character);
    let one_frame = items.iter().filter(|i| i["label"] == "1 frame").count();
    assert_eq!(one_frame, 1, "{items:?}");
}

/// Inside a script, TypeScript completes a variable's unit from the declarations' `Unit`, and the
/// server lists the quote among its trigger characters, so the list opens as the unit's quote is
/// typed.
#[test]
fn completion_of_a_unit_inside_a_script_answers_from_typescripts_unit_type() {
    let text = PROFILE.replace(
        "write(L('FUEL_PUMP'), state.battery_1 ? value : 0)",
        "write(L('FUEL_PUMP', ''), state.battery_1 ? value : 0)",
    );
    let mut s = Session::start("unit", &[("aircraft/test.yaml", text.as_str())], json!({}));
    let triggers = &s.capabilities["completionProvider"]["triggerCharacters"];
    for quote in ["'", "\""] {
        assert!(
            triggers
                .as_array()
                .is_some_and(|t| t.iter().any(|c| c == quote)),
            "no {quote} in {triggers}"
        );
    }
    s.open("aircraft/test.yaml", &text);
    let line = text
        .lines()
        .position(|l| l.contains("L('FUEL_PUMP', '')"))
        .expect("the line");
    let character = text
        .lines()
        .nth(line)
        .expect("the line")
        .find("'')")
        .expect("it")
        + 1;
    let uri = s.uri("aircraft/test.yaml");
    let found = s
        .request(
            "textDocument/completion",
            json!({ "textDocument": { "uri": uri }, "position": { "line": line, "character": character }, "context": { "triggerKind": 2, "triggerCharacter": "'" } }),
        )
        .expect("completes");
    let items = found["items"].as_array().expect("items");
    for unit in ["Bool", "Feet", "Feet per minute", "Position 16k"] {
        assert!(
            items.iter().any(|i| i["label"] == unit),
            "no {unit} in {items:?}"
        );
    }
}

/// VS Code and each AI tool's MCP server run a server of their own, so a test note checked in one
/// shows checked in the other, and a note reworded starts unchecked.
#[test]
fn a_test_notes_check_reaches_every_server_on_the_pc_and_a_reworded_note_starts_unchecked() {
    let text = PROFILE.replace(
        "  battery_1:\n",
        "  # @test both batteries follow\n  battery_1:\n",
    );
    let mut vs_code = Session::start(
        "tests-a",
        &[("aircraft/test.yaml", text.as_str())],
        json!({}),
    );
    let first = |list: &Value| list["files"][0]["notes"][0].clone();
    let listed = vs_code.wait("dualInput/tests", |l| !first(l).is_null());
    assert_eq!(
        first(&listed),
        json!({ "line": 9, "character": 4, "text": "both batteries follow", "entry": "battery_1", "field": null, "order": 0, "of": 1, "checked": false })
    );
    let mut ai = Session::beside(&vs_code, "tests-b");
    let uri = ai.uri("aircraft/test.yaml");
    let checked = command(
        &mut ai,
        "dualInput.tests.check",
        json!([uri, { "text": "both batteries follow" }, true]),
    )
    .expect("checks");
    assert_eq!(first(&checked)["checked"], true);
    // VS Code's server sees the check at its next look at the checks file.
    vs_code.wait("dualInput/tests", |l| first(l)["checked"] == true);
    let listed = command(&mut ai, "dualInput.tests", json!([uri])).expect("lists");
    assert_eq!(first(&listed)["checked"], true);
    // Delete checked asks the editor to take the checked note's line out, as one edit.
    command(&mut vs_code, "dualInput.tests.deleteChecked", json!([uri])).expect("removes");
    let edit = vs_code.asked_for("workspace/applyEdit");
    assert_eq!(edit["label"], "Delete checked tests");
    assert_eq!(
        edit["edit"]["changes"][uri.as_str()],
        json!([{ "range": { "start": { "line": 9, "character": 0 }, "end": { "line": 10, "character": 0 } }, "newText": "" }])
    );
    let missing = command(
        &mut ai,
        "dualInput.tests.check",
        json!([uri, { "text": "no such note" }, true]),
    );
    assert!(
        missing
            .as_ref()
            .is_err_and(|e| e.contains("has no test note")),
        "{missing:?}"
    );

    vs_code.open(
        "aircraft/test.yaml",
        &text.replace("both batteries follow", "both batteries follow the switch"),
    );
    let reworded = vs_code.wait("dualInput/tests", |l| {
        first(l)["text"] == "both batteries follow the switch"
    });
    assert_eq!(first(&reworded)["checked"], false);
    // A check of a note only VS Code's unsaved text holds stays through the AI's next write,
    // since the AI's server reads the disk, where the note isn't.
    command(
        &mut vs_code,
        "dualInput.tests.check",
        json!([uri, { "text": "both batteries follow the switch" }, true]),
    )
    .expect("checks");
    command(
        &mut ai,
        "dualInput.tests.check",
        json!([uri, { "text": "both batteries follow" }, false]),
    )
    .expect("unchecks");
    let held = command(&mut vs_code, "dualInput.tests", json!([uri])).expect("lists");
    assert_eq!(first(&held)["checked"], true, "{held}");
    let unchecked =
        command(&mut vs_code, "dualInput.tests.uncheckAll", json!([uri])).expect("unchecks");
    assert_eq!(first(&unchecked)["checked"], false);
    assert_eq!(checks_file(&vs_code), json!({ "checked": {} }));
}

/// Runs one of the server's commands, as the extension and the MCP server do.
fn command(s: &mut Session, name: &str, args: Value) -> Result<Value, String> {
    s.request(
        "workspace/executeCommand",
        json!({ "command": name, "arguments": args }),
    )
}

/// The checks file in `s`'s data folder.
fn checks_file(s: &Session) -> Value {
    let file = s.scratch.0.join("data").join("test-checks-2.json");
    serde_json::from_str(&std::fs::read_to_string(file).expect("the checks file")).expect("JSON")
}

/// Three notes that say the same: two about `battery_1`, and one about `fuel_pump`.
fn same_words() -> String {
    PROFILE
        .replace(
            "  battery_1:\n",
            "  # @test confirm this works\n  # @test confirm this works\n  battery_1:\n",
        )
        .replace(
            "  fuel_pump:\n",
            "  # @test confirm this works\n  fuel_pump:\n",
        )
}

/// Each note's line and whether it's checked, in the order of their lines.
fn checked_lines(list: &Value) -> Vec<(u64, bool)> {
    list["files"][0]["notes"]
        .as_array()
        .expect("notes")
        .iter()
        .map(|n| (n["line"].as_u64().expect("a line"), n["checked"] == true))
        .collect()
}

/// Two notes with the same words check apart, since a note's check is kept by its text, entry,
/// field, and order among the notes with all three the same, and an edit above it leaves it on
/// its note.
#[test]
fn notes_with_the_same_words_check_apart_and_an_edit_above_one_leaves_its_check() {
    let text = same_words();
    let mut s = Session::start(
        "same-words",
        &[("aircraft/test.yaml", text.as_str())],
        json!({}),
    );
    let listed = s.wait("dualInput/tests", |l| {
        l["files"][0]["notes"]
            .as_array()
            .is_some_and(|n| n.len() == 3)
    });
    let orders: Vec<(Value, Value, Value)> = listed["files"][0]["notes"]
        .as_array()
        .expect("notes")
        .iter()
        .map(|n| (n["entry"].clone(), n["order"].clone(), n["of"].clone()))
        .collect();
    assert_eq!(
        orders,
        [
            (json!("battery_1"), json!(0), json!(2)),
            (json!("battery_1"), json!(1), json!(2)),
            (json!("fuel_pump"), json!(0), json!(1)),
        ]
    );
    let uri = s.uri("aircraft/test.yaml");
    let words = "confirm this works";
    // The panel sends the note's key, and the MCP server its text and line.
    let second = json!({ "text": words, "entry": "battery_1", "field": null, "order": 1, "of": 2 });
    let checked =
        command(&mut s, "dualInput.tests.check", json!([uri, second, true])).expect("checks");
    assert_eq!(
        checked_lines(&checked),
        [(9, false), (10, true), (15, false)]
    );
    let fuel = json!({ "text": words, "line": 15 });
    let checked =
        command(&mut s, "dualInput.tests.check", json!([uri, fuel, true])).expect("checks");
    assert_eq!(
        checked_lines(&checked),
        [(9, false), (10, true), (15, true)]
    );
    let several = command(
        &mut s,
        "dualInput.tests.check",
        json!([uri, { "text": words }, true]),
    );
    assert!(
        several
            .as_ref()
            .is_err_and(|e| e.contains("3 test notes") && e.contains("give the line")),
        "{several:?}"
    );
    let unchecked =
        command(&mut s, "dualInput.tests.check", json!([uri, second, false])).expect("unchecks");
    assert_eq!(
        checked_lines(&unchecked),
        [(9, false), (10, false), (15, true)]
    );
    command(&mut s, "dualInput.tests.check", json!([uri, second, true])).expect("checks");

    // Two lines above the notes move each note's line, and each check stays on its note.
    let above = text.replace(
        "status: experimental\n",
        "status: experimental\n# one\n# two\n",
    );
    s.open("aircraft/test.yaml", &above);
    let moved = s.wait("dualInput/tests", |l| {
        l["files"][0]["notes"][0]["line"] == 11
    });
    assert_eq!(checked_lines(&moved), [(11, false), (12, true), (17, true)]);
    command(&mut s, "dualInput.tests.deleteChecked", json!([uri])).expect("removes");
    let edit = s.asked_for("workspace/applyEdit");
    let lines: Vec<&Value> = edit["edit"]["changes"][uri.as_str()]
        .as_array()
        .expect("edits")
        .iter()
        .map(|e| &e["range"]["start"]["line"])
        .collect();
    assert_eq!(lines, [&json!(12), &json!(17)]);
}

/// The user found that a checked note deleted by hand passed its check to the next note with the
/// same words, entry, and field, which took its order, and showed a note nobody tested as passed
/// (user, 2026-12-06). So a check holds only while as many notes say the same, which deleting or
/// adding one changes, and an undo brings back.
#[test]
fn deleting_or_adding_a_note_with_the_same_words_checks_no_other_and_an_undo_brings_checks_back() {
    let text = same_words();
    let mut s = Session::start(
        "delete-same",
        &[("aircraft/test.yaml", text.as_str())],
        json!({}),
    );
    s.wait("dualInput/tests", |l| {
        l["files"][0]["notes"]
            .as_array()
            .is_some_and(|n| n.len() == 3)
    });
    let uri = s.uri("aircraft/test.yaml");
    let words = "confirm this works";
    let first = json!({ "text": words, "entry": "battery_1", "field": null, "order": 0, "of": 2 });
    let fuel = json!({ "text": words, "entry": "fuel_pump", "field": null, "order": 0, "of": 1 });
    command(&mut s, "dualInput.tests.check", json!([uri, first, true])).expect("checks");
    command(&mut s, "dualInput.tests.check", json!([uri, fuel, true])).expect("checks");
    // Delete checked only asks the editor for the edit, and the checks stay for an undo.
    command(&mut s, "dualInput.tests.deleteChecked", json!([uri])).expect("removes");
    s.asked_for("workspace/applyEdit");
    assert_eq!(
        checks_file(&s),
        json!({ "checked": { uri.to_lowercase(): [first, fuel] } })
    );

    // The first note deleted by hand, as an author does while fixing its entry, leaves the one
    // below it unchecked, though it takes the first one's order.
    let by_hand = text.replacen("  # @test confirm this works\n", "", 1);
    s.open("aircraft/test.yaml", &by_hand);
    let left = s.wait("dualInput/tests", |l| {
        l["files"][0]["notes"]
            .as_array()
            .is_some_and(|n| n.len() == 2)
    });
    assert_eq!(checked_lines(&left), [(9, false), (14, true)]);
    // An undo brings the checks back. The lists from before the delete had three notes too, so
    // the wait names the list it wants.
    s.change("aircraft/test.yaml", &text, 2);
    s.wait("dualInput/tests", |l| {
        checked_lines(l) == [(9, true), (10, false), (15, true)]
    });
    let added = text.replace(
        "  battery_1:\n",
        "  # @test confirm this works\n  battery_1:\n",
    );
    s.change("aircraft/test.yaml", &added, 3);
    let three = s.wait("dualInput/tests", |l| {
        l["files"][0]["notes"]
            .as_array()
            .is_some_and(|n| n.len() == 4)
    });
    assert_eq!(
        checked_lines(&three),
        [(9, false), (10, false), (11, false), (16, true)]
    );
}

/// A check an older release's `serve` kept by text alone carries over to the one note with its
/// text, and goes where several notes say it. That `serve` keeps writing its own file until
/// VS Code reloads it, which leaves the checks by note as they were.
#[test]
fn checks_by_text_carry_over_to_the_one_note_that_says_them_and_an_older_serve_cant_reach_them() {
    let text = same_words().replace(
        "    read: L('FUEL_PUMP')\n",
        "    read: L('FUEL_PUMP') # @test the pump runs\n",
    );
    let mut s = Session::start(
        "carried",
        &[("aircraft/test.yaml", text.as_str())],
        json!({}),
    );
    s.wait("dualInput/tests", |l| {
        l["files"][0]["notes"]
            .as_array()
            .is_some_and(|n| n.len() == 4)
    });
    let uri = s.uri("aircraft/test.yaml");
    let data = s.scratch.0.join("data");
    std::fs::create_dir_all(&data).expect("makes the data folder");
    let by_text = |texts: Value| json!({ "checked": { uri.to_lowercase(): texts } }).to_string();
    std::fs::write(
        data.join("test-checks.json"),
        by_text(json!([
            "the pump runs",
            "confirm this works",
            "a note since deleted"
        ])),
    )
    .expect("writes");
    // The server sees the older `serve`'s write at its next look at the checks.
    let carried = s.wait("dualInput/tests", |l| {
        l["files"][0]["notes"][3]["checked"] == true
    });
    assert_eq!(
        checked_lines(&carried),
        [(9, false), (10, false), (15, false), (18, true)]
    );

    // The first write matches each check to its note, and keeps one no note says, for a
    // `serve` whose unsaved text holds it.
    let first = json!({ "text": "confirm this works", "line": 9 });
    let checked =
        command(&mut s, "dualInput.tests.check", json!([uri, first, true])).expect("checks");
    assert_eq!(
        checked_lines(&checked),
        [(9, true), (10, false), (15, false), (18, true)]
    );
    assert_eq!(
        checks_file(&s),
        json!({
            "checked": { uri.to_lowercase(): [
                { "text": "confirm this works", "entry": "battery_1", "field": null, "order": 0, "of": 2 },
                { "text": "the pump runs", "entry": "fuel_pump", "field": "read", "order": 0, "of": 1 },
            ] },
            "by_text": { uri.to_lowercase(): ["a note since deleted"] },
        })
    );

    // An older `serve` still running writes its file whole, which the new file doesn't read.
    std::fs::write(
        data.join("test-checks.json"),
        by_text(json!(["confirm this works"])),
    )
    .expect("writes");
    let listed = command(&mut s, "dualInput.tests", json!([uri])).expect("lists");
    assert_eq!(
        checked_lines(&listed),
        [(9, true), (10, false), (15, false), (18, true)]
    );
}

/// An expression in a write line's call is TypeScript's, as a script is
/// (record/areas/profiles/03-the-extension.md, the note of stage 25).
#[test]
fn completion_and_hovers_inside_a_write_lines_expression_answer_from_typescript() {
    let text = PROFILE.replace(
        "    write: L('BATTERY_1')\n",
        "    write: L('BATTERY_1', Math.round(value))\n",
    );
    let mut s = Session::start("line", &[("aircraft/test.yaml", text.as_str())], json!({}));
    s.open("aircraft/test.yaml", &text);
    let (line, written) = text
        .lines()
        .enumerate()
        .find(|(_, l)| l.contains("Math.round"))
        .expect("the line");
    let uri = s.uri("aircraft/test.yaml");
    let at = |text: &str, after: usize| json!({ "line": line, "character": written.find(text).expect("it") + after });
    let found = s
        .request(
            "textDocument/completion",
            json!({ "textDocument": { "uri": uri }, "position": at("Math.", 5) }),
        )
        .expect("completes");
    let labels: Vec<&str> = found["items"]
        .as_array()
        .expect("items")
        .iter()
        .filter_map(|i| i["label"].as_str())
        .collect();
    assert!(
        labels.contains(&"round") && labels.contains(&"max"),
        "{labels:?}"
    );
    let hover = s
        .request(
            "textDocument/hover",
            json!({ "textDocument": { "uri": uri }, "position": at("value", 1) }),
        )
        .expect("hovers");
    assert!(
        hover["contents"]["value"]
            .as_str()
            .is_some_and(|v| v.contains("value: number")),
        "{hover}"
    );
    // The name before it is no script's, so it gets the profile's own hover, which says nothing
    // of TypeScript's.
    let name = s
        .request(
            "textDocument/hover",
            json!({ "textDocument": { "uri": uri }, "position": at("BATTERY_1", 1) }),
        )
        .expect("hovers");
    assert!(!name.to_string().contains("typescript"), "{name}");
}

/// A module's script gets TypeScript's hover from a profile that holds it, though the first
/// profile that imports the module excludes its entry and so holds none of the script.
#[test]
fn a_module_script_a_profile_excludes_gets_typescripts_hover_from_another_profile() {
    let module = "maker: M\nname: Radio\nstate:\n  com_power:\n    name: COM power\n    read: L('COM_POWER')\n    write: |\n      (value) => write(L('COM_POWER'), value)\n  com_volume:\n    name: COM volume\n    read: L('COM_VOLUME')\n    write: L('COM_VOLUME')\n";
    let excluding = PROFILE.replace(
        "\nstate:",
        "\nimport:\n  - radio:\n      exclude: com_power\n\nstate:",
    );
    let whole = importing("Whole");
    let mut s = Session::start(
        "excluded-script",
        &[
            ("aircraft/a.yaml", excluding.as_str()),
            ("aircraft/b.yaml", whole.as_str()),
            ("modules/radio.yaml", module),
        ],
        json!({}),
    );
    s.open("modules/radio.yaml", module);
    let uri = s.uri("modules/radio.yaml");
    let (line, written) = module
        .lines()
        .enumerate()
        .find(|(_, l)| l.contains("(value)"))
        .expect("the line");
    let at = json!({ "line": line, "character": written.find("value").expect("it") + 1 });
    let hover = s
        .request(
            "textDocument/hover",
            json!({ "textDocument": { "uri": uri }, "position": at }),
        )
        .expect("hovers");
    assert!(
        hover["contents"]["value"]
            .as_str()
            .is_some_and(|v| v.contains("value: number")),
        "{hover}"
    );
}

#[test]
fn a_typescript_error_shows_after_a_pause_and_a_check_of_text_that_changed_shows_nothing() {
    let baron = include_str!("../../../test-profiles/aircraft/bksq-baronpro.yaml");
    let first = baron.replace(
        "value == state.ap_altitude_hold",
        "value == state.first_missing",
    );
    let second = baron.replace(
        "value == state.ap_altitude_hold",
        "value == state.second_missing",
    );
    let mut s = Session::start(
        "pause",
        &[("aircraft/bksq-baronpro.yaml", baron)],
        json!({}),
    );
    s.open("aircraft/bksq-baronpro.yaml", &first);
    // The check of the first text starts once typing has paused for 300ms, and the second text
    // comes while it runs.
    std::thread::sleep(Duration::from_millis(400));
    s.change("aircraft/bksq-baronpro.yaml", &second, 2);
    let uri = s.uri("aircraft/bksq-baronpro.yaml");
    let typed = |p: &Value| {
        p["uri"] == uri.as_str()
            && p["diagnostics"]
                .as_array()
                .is_some_and(|d| d.iter().any(|d| d["code"] == "TS2339"))
    };
    let shown = s.wait("textDocument/publishDiagnostics", typed);
    let text = shown.to_string();
    assert!(
        text.contains("second_missing") && !text.contains("first_missing"),
        "{text}"
    );
}

#[test]
fn a_modules_errors_show_in_it_and_at_each_import_they_break() {
    let profile = importing("Test");
    let broken = MODULE.replace("    write: L('COM_POWER')\n", "");
    let files = [
        ("aircraft/test.yaml", profile.as_str()),
        ("modules/radio.yaml", broken.as_str()),
    ];
    let mut s = Session::start("module-errors", &files, json!({}));
    s.open("aircraft/test.yaml", &profile);
    let module = s.uri("modules/radio.yaml");
    let in_module = s.wait("textDocument/publishDiagnostics", |p| {
        p["uri"] == module.as_str() && p["diagnostics"].as_array().is_some_and(|d| !d.is_empty())
    });
    assert_eq!(in_module["diagnostics"][0]["code"], "required");
    let uri = s.uri("aircraft/test.yaml");
    let at_import = s.wait("textDocument/publishDiagnostics", |p| {
        p["uri"] == uri.as_str()
    });
    let first = &at_import["diagnostics"][0];
    assert_eq!(first["code"], "module-errors", "{at_import}");
    let line = profile
        .lines()
        .position(|l| l.starts_with("import:"))
        .expect("the import");
    assert_eq!(first["range"]["start"]["line"], line);
}

/// Whether a `publishDiagnostics` is for `uri` and holds an error of `code`.
fn shows(p: &Value, uri: &str, code: &str) -> bool {
    p["uri"] == uri
        && p["diagnostics"]
            .as_array()
            .is_some_and(|d| d.iter().any(|d| d["code"] == code))
}

#[test]
fn a_module_checked_on_its_own_loses_that_checks_errors_once_a_profile_imports_it() {
    let module = MODULE.replace(
        "    write: L('COM_POWER')\n",
        "    write: |\n      (value) => {\n        write(L('COM_POWER'), state.battery_1 ? value : 0)\n      }\n",
    );
    // The profile's own script reads a key it lacks, so its check shows when it has run.
    let profile = PROFILE.replace("state.battery_1 ? value", "state.not_an_entry ? value");
    let files = [
        ("aircraft/test.yaml", profile.as_str()),
        ("modules/radio.yaml", module.as_str()),
    ];
    let mut s = Session::start("module-alone", &files, json!({}));
    let radio = s.uri("modules/radio.yaml");
    s.open("modules/radio.yaml", &module);
    // On its own, the module holds no `battery_1`.
    s.wait("textDocument/publishDiagnostics", |p| {
        shows(p, &radio, "TS2339")
    });
    s.open(
        "aircraft/test.yaml",
        &profile.replace("\nstate:", "\nimport: radio\n\nstate:"),
    );
    let uri = s.uri("aircraft/test.yaml");
    s.wait("textDocument/publishDiagnostics", |p| {
        shows(p, &uri, "TS2339")
    });
    let shown: Vec<Value> = s
        .gather("textDocument/publishDiagnostics", Duration::from_secs(1))
        .into_iter()
        .filter(|p| p["uri"] == radio.as_str())
        .collect();
    let last = shown
        .last()
        .expect("the module's diagnostics are published again");
    assert_eq!(last["diagnostics"], json!([]), "{shown:?}");
}

#[test]
fn a_renamed_profiles_old_file_shows_no_errors() {
    let broken = PROFILE.replace("maker: M\n", "");
    let mut s = Session::start(
        "rename",
        &[("aircraft/old.yaml", broken.as_str())],
        json!({}),
    );
    let (old, new) = (s.uri("aircraft/old.yaml"), s.uri("aircraft/new.yaml"));
    s.open("aircraft/old.yaml", &broken);
    s.wait("textDocument/publishDiagnostics", |p| {
        shows(p, &old, "required")
    });
    // VS Code renames the file on disk, closes the old document and opens the new one, and its
    // watcher reports both files.
    std::fs::rename(
        full(&s.profiles(), "aircraft/old.yaml"),
        full(&s.profiles(), "aircraft/new.yaml"),
    )
    .expect("renames");
    s.notify(
        "textDocument/didClose",
        json!({ "textDocument": { "uri": old } }),
    );
    s.open("aircraft/new.yaml", &broken);
    s.notify(
        "workspace/didChangeWatchedFiles",
        json!({ "changes": [{ "uri": old, "type": 3 }, { "uri": new, "type": 1 }] }),
    );
    s.wait("textDocument/publishDiagnostics", |p| {
        shows(p, &new, "required")
    });
    let shown: Vec<Value> = s
        .gather("textDocument/publishDiagnostics", Duration::from_secs(1))
        .into_iter()
        .filter(|p| p["uri"] == old.as_str())
        .collect();
    assert!(
        !shown.is_empty() && shown.iter().all(|p| p["diagnostics"] == json!([])),
        "{shown:?}"
    );
}

/// A snippet's text with each blank filled: a choice by its first word, a placeholder by its
/// text, and an empty blank by `X`.
fn filled(snippet: &str) -> String {
    let mut out = String::new();
    let mut rest = snippet;
    while let Some(at) = rest.find('$') {
        out.push_str(&rest[..at]);
        rest = &rest[at + 1..];
        if let Some(inner) = rest.strip_prefix('{') {
            let end = inner.find('}').expect("a blank ends");
            let blank = &inner[..end];
            rest = &inner[end + 1..];
            if let Some((_, choices)) = blank.split_once('|') {
                out.push_str(choices.split(',').next().expect("a choice"));
            } else if let Some((_, text)) = blank.split_once(':') {
                out.push_str(text);
            } else {
                out.push('X');
            }
        } else {
            let digits = rest.chars().take_while(char::is_ascii_digit).count();
            rest = &rest[digits..];
        }
    }
    out.push_str(rest);
    out
}

#[test]
fn a_new_profile_written_by_its_snippet_with_its_blanks_filled_builds() {
    let mut s = Session::start("snippet", &[("aircraft/new.yaml", "")], json!({}));
    s.open("aircraft/new.yaml", "");
    let uri = s.uri("aircraft/new.yaml");
    let found = s
        .request(
            "textDocument/completion",
            json!({ "textDocument": { "uri": uri }, "position": { "line": 0, "character": 0 } }),
        )
        .expect("completes");
    let item = &found["items"][0];
    assert_eq!(item["label"], "new profile");
    let text = filled(item["textEdit"]["newText"].as_str().expect("its text"));
    std::fs::write(full(&s.profiles(), "aircraft/new.yaml"), &text).expect("writes");
    s.change("aircraft/new.yaml", &text, 2);
    s.save("aircraft/new.yaml", 1);
    let build = s.build("aircraft/new.yaml");
    assert_eq!(build["errors"], 0, "{build}\n{text}");
    assert!(build["hash"].is_string());
}

/// The case from the C172's profile: Enter on an import list, then completion, which offers the
/// modules the profile doesn't import yet, a subfolder's among them; the nearest module's quick
/// fix for an import written with `modules/` before its path, with the profile's other errors
/// still showing beside it; a hover on an import; and Build on a module nothing imports.
#[test]
fn an_import_completes_on_a_new_line_and_a_missing_one_hides_no_other_error() {
    let garmin = MODULE.replace("com_power", "gps_power");
    let lone = MODULE.replace("com_power", "lone_power");
    let mut s = Session::start(
        "imports",
        &[
            ("aircraft/test.yaml", PROFILE),
            ("modules/radio.yaml", MODULE),
            ("modules/garmin/gns-430.yaml", &garmin),
            ("modules/lone.yaml", &lone),
        ],
        json!({}),
    );
    let uri = s.uri("aircraft/test.yaml");
    let text = PROFILE.replace("\nstate:", "\nimport:\n  - radio\n  \n\nstate:");
    let line = text.lines().position(|l| l == "  ").expect("the new line");
    s.open("aircraft/test.yaml", &text);
    let found = s
        .request(
            "textDocument/completion",
            json!({ "textDocument": { "uri": uri }, "position": { "line": line, "character": 2 } }),
        )
        .expect("answers");
    let items = found["items"].as_array().cloned().unwrap_or_default();
    let labels: Vec<&str> = items.iter().filter_map(|i| i["label"].as_str()).collect();
    assert_eq!(labels, ["garmin/gns-430", "lone"]);
    assert_eq!(items[0]["textEdit"]["newText"], "- garmin/gns-430");

    let old = PROFILE
        .replace("\nstate:", "\nimport:\n  - modules/radio\n\nstate:")
        .replace(
            "    write: L('BATTERY_1')",
            "    write: L('BATTERY_1')\n    owner: captain",
        );
    s.change("aircraft/test.yaml", &old, 2);
    let shown = s.wait("textDocument/publishDiagnostics", |p| {
        p["uri"] == uri.as_str() && p.to_string().contains("module-missing")
    });
    let diagnostics = shown["diagnostics"].as_array().cloned().unwrap_or_default();
    assert!(
        diagnostics.iter().any(|d| d["code"] == "owner"),
        "{diagnostics:?}"
    );
    let missing = diagnostics
        .iter()
        .find(|d| d["code"] == "module-missing")
        .expect("the missing module's error");
    assert_eq!(
        missing["message"],
        "There's no module `modules/radio`, since profiles/modules/modules/radio.yaml doesn't exist. The nearest is `radio`"
    );
    let fixes = s
        .request(
            "textDocument/codeAction",
            json!({ "textDocument": { "uri": uri }, "range": missing["range"], "context": { "diagnostics": [missing] } }),
        )
        .expect("answers");
    assert_eq!(fixes[0]["title"], "Import `radio`, the nearest module");
    assert_eq!(
        fixes[0]["edit"]["changes"][uri.as_str()][0]["newText"],
        "radio"
    );

    let fixed = old.replace("modules/radio", "radio");
    s.change("aircraft/test.yaml", &fixed, 3);
    let at = fixed
        .lines()
        .position(|l| l == "  - radio")
        .expect("the import");
    let hover = s
        .request(
            "textDocument/hover",
            json!({ "textDocument": { "uri": uri }, "position": { "line": at, "character": 5 } }),
        )
        .expect("answers");
    assert_eq!(
        hover["contents"]["value"],
        "`profiles/modules/radio.yaml`, with 1 state entry and 0 event entries"
    );

    let lone = s.uri("modules/lone.yaml");
    let refused = s
        .request(
            "workspace/executeCommand",
            json!({ "command": "dualInput.build", "arguments": [lone] }),
        )
        .expect_err("nothing to build");
    assert!(
        refused.starts_with("No profile imports")
            && refused.ends_with("so there's nothing to build"),
        "{refused}"
    );
}

/// The import cases above, on an import written as a key, `- radio:` with `variants:` below it: its
/// fields complete where Enter puts the caret, its `exclude` the module's keys, a missing one's
/// quick fix puts the nearest module in its key's place, its hover names its module, and the module
/// it names twice warns.
#[test]
fn an_import_written_as_a_key_completes_fixes_hovers_and_warns_as_a_bare_one() {
    let garmin = MODULE
        .replace("com_power", "gps_power")
        .replace("COM_POWER", "GPS_POWER");
    let mut s = Session::start(
        "keyed-imports",
        &[
            ("aircraft/test.yaml", PROFILE),
            ("modules/radio.yaml", MODULE),
            ("modules/garmin/gns-430.yaml", &garmin),
        ],
        json!({}),
    );
    let uri = s.uri("aircraft/test.yaml");
    let text = PROFILE.replace("\nstate:", "\nimport:\n  - radio:\n      \n\nstate:");
    let line = text
        .lines()
        .position(|l| l == "      ")
        .expect("the new line");
    s.open("aircraft/test.yaml", &text);
    let found = s
        .request(
            "textDocument/completion",
            json!({ "textDocument": { "uri": uri }, "position": { "line": line, "character": 6 } }),
        )
        .expect("answers");
    let items = found["items"].as_array().cloned().unwrap_or_default();
    let labels: Vec<&str> = items.iter().filter_map(|i| i["label"].as_str()).collect();
    assert_eq!(labels, ["variants", "exclude"]);

    // `exclude` completes the module's keys, from the folder's files.
    let excluding = PROFILE.replace(
        "\nstate:",
        "\nimport:\n  - radio:\n      exclude: \n\nstate:",
    );
    let line = excluding
        .lines()
        .position(|l| l == "      exclude: ")
        .expect("the exclude line");
    s.change("aircraft/test.yaml", &excluding, 2);
    let found = s
        .request(
            "textDocument/completion",
            json!({ "textDocument": { "uri": uri }, "position": { "line": line, "character": 15 } }),
        )
        .expect("answers");
    let items = found["items"].as_array().cloned().unwrap_or_default();
    let labels: Vec<&str> = items.iter().filter_map(|i| i["label"].as_str()).collect();
    assert_eq!(labels, ["com_power"], "{found}");
    // The empty `exclude`'s error comes before the next change, so no wait below catches it.
    s.wait("textDocument/publishDiagnostics", |p| {
        p["uri"] == uri.as_str() && p.to_string().contains("`exclude`")
    });

    let old = PROFILE.replace(
        "\nstate:",
        "\nimport:\n  - modules/radio:\n      variants: a\n  - garmin/gns-430\n  - garmin/gns-430\n\nstate:",
    );
    s.change("aircraft/test.yaml", &old, 3);
    let shown = s.wait("textDocument/publishDiagnostics", |p| {
        p["uri"] == uri.as_str() && p.to_string().contains("module-missing")
    });
    let diagnostics = shown["diagnostics"].as_array().cloned().unwrap_or_default();
    let missing = diagnostics
        .iter()
        .find(|d| d["code"] == "module-missing")
        .expect("the missing module's error");
    let fixes = s
        .request(
            "textDocument/codeAction",
            json!({ "textDocument": { "uri": uri }, "range": missing["range"], "context": { "diagnostics": [missing] } }),
        )
        .expect("answers");
    let edit = &fixes[0]["edit"]["changes"][uri.as_str()][0];
    assert_eq!(edit["newText"], "radio");
    assert_eq!(
        (
            edit["range"]["start"]["character"].as_u64(),
            edit["range"]["end"]["character"].as_u64()
        ),
        (Some(4), Some(17)),
        "the key alone, so its `:` and its `variants` stay"
    );

    let fixed = old.replace("modules/radio", "radio");
    s.change("aircraft/test.yaml", &fixed, 4);
    let shown = s.wait("textDocument/publishDiagnostics", |p| {
        p["uri"] == uri.as_str() && !p.to_string().contains("module-missing")
    });
    let codes: Vec<&str> = shown["diagnostics"]
        .as_array()
        .map(|d| d.iter().filter_map(|d| d["code"].as_str()).collect())
        .unwrap_or_default();
    assert_eq!(codes, ["import-twice"], "{shown}");
    let at = fixed
        .lines()
        .position(|l| l == "  - radio:")
        .expect("the import");
    let hover = s
        .request(
            "textDocument/hover",
            json!({ "textDocument": { "uri": uri }, "position": { "line": at, "character": 5 } }),
        )
        .expect("answers");
    assert_eq!(
        hover["contents"]["value"],
        "`profiles/modules/radio.yaml`, with 1 state entry and 0 event entries"
    );
}

/// Enter at the end of a test note typed without its `#` or `//` writes the comment's marker
/// before its `@test`, beside the new line's indent, among YAML's lines and in a script
/// (record/areas/profiles/03-the-extension.md's note of 2026-11-30).
#[test]
fn enter_after_a_bare_test_note_writes_its_comments_marker() {
    let mut s = Session::start("bare-note", &[("aircraft/test.yaml", PROFILE)], json!({}));
    let uri = s.uri("aircraft/test.yaml");
    // Each note with the line Enter made below it.
    let text = PROFILE
        .replace(
            "    name: Battery 1\n",
            "    name: Battery 1\n    @test the battery holds\n  \n",
        )
        .replace(
            "state.battery_1 ? value : 0)\n",
            "state.battery_1 ? value : 0)\n        @test the pump follows\n        \n",
        );
    s.open("aircraft/test.yaml", &text);
    let mut enter = |line: usize, character: usize| {
        s.request(
            "textDocument/onTypeFormatting",
            json!({
                "textDocument": { "uri": uri },
                "position": { "line": line, "character": character },
                "ch": "\n",
                "options": { "tabSize": 2, "insertSpaces": true },
            }),
        )
        .expect("answers")
    };
    let at = |line: usize, character: usize| json!({ "line": line, "character": character });
    let note = |holding: &str| {
        text.lines()
            .position(|l| l.contains(holding))
            .expect("the note")
    };
    let battery = note("@test the battery");
    assert_eq!(
        enter(battery + 1, 2),
        json!([
            { "range": { "start": at(battery, 4), "end": at(battery, 4) }, "newText": "# " },
            { "range": { "start": at(battery + 1, 0), "end": at(battery + 1, 2) }, "newText": "    " },
        ])
    );
    let pump = note("@test the pump");
    assert_eq!(
        enter(pump + 1, 8),
        json!([{ "range": { "start": at(pump, 8), "end": at(pump, 8) }, "newText": "// " }])
    );
    // Enter after any other line leaves it as it is.
    let name = note("name: Battery 1");
    assert_eq!(enter(name + 1, 4), json!([]));
}

/// Enter after an item of a list in notes starts the next, in the same place indentation goes, and
/// after one left empty it takes the marker away and ends the list.
#[test]
fn enter_goes_on_with_a_list_in_notes_and_ends_it() {
    let mut s = Session::start("note-lists", &[("aircraft/test.yaml", PROFILE)], json!({}));
    let uri = s.uri("aircraft/test.yaml");
    let text = format!("{PROFILE}notes: |\n  1. one\n  \n  - two\n  - \n  \n");
    s.open("aircraft/test.yaml", &text);
    let first = text
        .lines()
        .position(|l| l == "  1. one")
        .expect("the list");
    let mut enter = |line: usize| {
        s.request(
            "textDocument/onTypeFormatting",
            json!({
                "textDocument": { "uri": uri },
                "position": { "line": line, "character": 2 },
                "ch": "\n",
                "options": { "tabSize": 2, "insertSpaces": true },
            }),
        )
        .expect("answers")
    };
    let at = |line: usize, character: usize| json!({ "line": line, "character": character });
    assert_eq!(
        enter(first + 1),
        json!([{ "range": { "start": at(first + 1, 0), "end": at(first + 1, 2) }, "newText": "  2. " }])
    );
    let empty = first + 3;
    assert_eq!(
        enter(empty + 1),
        json!([
            { "range": { "start": at(empty, 0), "end": at(empty, 4) }, "newText": "" },
            { "range": { "start": at(empty + 1, 0), "end": at(empty + 1, 2) }, "newText": "  " },
        ])
    );
}

/// Enter at the end of a TODO typed as `todo` writes its word as the editor colors it, `TODO`,
/// with a colon when text follows, after a value, on a line of its own, and in a script
/// (record/areas/profiles/03-the-extension.md's note of 2026-12-01).
#[test]
fn enter_after_a_todo_writes_its_word_in_capitals() {
    let mut s = Session::start("todo", &[("aircraft/test.yaml", PROFILE)], json!({}));
    let uri = s.uri("aircraft/test.yaml");
    let text = PROFILE
        .replace(
            "    name: Battery 1\n",
            "    name: Battery 1 # todo the name\n    # Todo find the variable\n    \n",
        )
        .replace(
            "state.battery_1 ? value : 0)\n",
            "state.battery_1 ? value : 0)\n        // todo\n        \n",
        );
    s.open("aircraft/test.yaml", &text);
    let mut enter = |line: usize| {
        s.request(
            "textDocument/onTypeFormatting",
            json!({
                "textDocument": { "uri": uri },
                "position": { "line": line, "character": 4 },
                "ch": "\n",
                "options": { "tabSize": 2, "insertSpaces": true },
            }),
        )
        .expect("answers")
    };
    let at = |line: usize, character: usize| json!({ "line": line, "character": character });
    let line_of = |holding: &str| {
        text.lines()
            .position(|l| l.contains(holding))
            .expect("the line")
    };
    for (holding, column, written) in [
        ("# todo the name", 22, "TODO:"),
        ("# Todo find", 6, "TODO:"),
        ("// todo", 11, "TODO"),
    ] {
        let line = line_of(holding);
        assert_eq!(
            enter(line + 1)[0],
            json!({ "range": { "start": at(line, column), "end": at(line, column + 4) }, "newText": written }),
            "{holding}"
        );
    }
    // Enter after any other line leaves it as it is.
    let read = line_of("read: L('BATTERY_1')");
    assert_eq!(enter(read + 1), json!([]));
}

/// The diagnostics of `code` in a `publishDiagnostics`.
fn of_code<'a>(p: &'a Value, code: &str) -> Vec<&'a Value> {
    p["diagnostics"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|d| d["code"] == code)
        .collect()
}

/// The merge the extension asks for when a profile changed while its author worked
/// (record/areas/profiles/09-getting-and-submitting.md, "When a profile changed while you
/// worked"), where `merge`'s own cases hold its parts one at a time.
#[test]
fn the_merge_answers_with_the_merged_text_and_its_count_of_clashes() {
    let mut s = Session::start("merge", &[("aircraft/test.yaml", PROFILE)], json!({}));
    let mine = PROFILE.replace("name: Battery 1", "name: Main battery");
    let live = PROFILE
        .replace("name: Battery 1", "name: Battery one")
        .replace("name: Fuel pump", "name: Electric fuel pump");
    let merged = s
        .request(
            "dualInput/merge",
            json!({ "base": PROFILE, "live": live, "mine": mine, "liveLabel": "Mia's fix" }),
        )
        .expect("merges");
    assert_eq!(merged["clashes"], 1, "{merged}");
    let text = merged["text"].as_str().expect("a text");
    assert!(
        text.contains("<<<<<<< Yours\n    name: Main battery\n=======\n    name: Battery one\n>>>>>>> Live version (Mia's fix)\n")
            && text.contains("name: Electric fuel pump"),
        "{text}"
    );
}

/// A clash fails the file's check with `conflict`, in YAML's place, and its three buttons each ask
/// the editor to put the version they keep in the clash's place.
#[test]
fn a_clash_fails_the_check_and_its_buttons_keep_yours_the_live_version_or_both() {
    let clashed = PROFILE.replace(
        "    name: Battery 1\n",
        "<<<<<<< Yours\n    name: Main battery\n=======\n    name: Battery 1\n>>>>>>> Live version (Mia's fix)\n",
    );
    let start = clashed
        .lines()
        .position(|l| l.starts_with("<<<<<<<"))
        .expect("the clash");
    let mut s = Session::start(
        "clash",
        &[("aircraft/test.yaml", clashed.as_str())],
        json!({}),
    );
    let commands = &s.capabilities["executeCommandProvider"]["commands"];
    assert!(
        commands
            .as_array()
            .is_some_and(|c| c.iter().any(|c| c == "dualInput.keepClash")),
        "{commands}"
    );
    s.open("aircraft/test.yaml", &clashed);
    let uri = s.uri("aircraft/test.yaml");
    let shown = s.wait("textDocument/publishDiagnostics", |p| {
        shows(p, &uri, "conflict")
    });
    let errors = of_code(&shown, "conflict");
    assert_eq!(errors.len(), 1, "{shown}");
    assert_eq!(
        errors[0]["message"],
        "Two versions of these lines: pick one"
    );
    assert_eq!(errors[0]["range"]["start"]["line"], start);
    assert!(of_code(&shown, "yaml").is_empty(), "{shown}");

    let lenses = s
        .request(
            "textDocument/codeLens",
            json!({ "textDocument": { "uri": uri } }),
        )
        .expect("answers");
    let buttons: Vec<(Value, Value, Value)> = lenses
        .as_array()
        .expect("lenses")
        .iter()
        .map(|l| {
            (
                l["range"]["start"]["line"].clone(),
                l["command"]["title"].clone(),
                l["command"]["arguments"].clone(),
            )
        })
        .collect();
    assert_eq!(
        buttons,
        [
            (
                json!(start),
                json!("Keep yours"),
                json!([uri, start, "yours"])
            ),
            (
                json!(start),
                json!("Keep the live version"),
                json!([uri, start, "live"])
            ),
            (
                json!(start),
                json!("Keep both"),
                json!([uri, start, "both"])
            ),
        ]
    );
    for (keeps, label, kept) in [
        ("yours", "Keep yours", "    name: Main battery\n"),
        ("live", "Keep the live version", "    name: Battery 1\n"),
        (
            "both",
            "Keep both",
            "    name: Main battery\n    name: Battery 1\n",
        ),
    ] {
        command(&mut s, "dualInput.keepClash", json!([uri, start, keeps])).expect("keeps");
        let edit = s.asked_for("workspace/applyEdit");
        assert_eq!(edit["label"], label);
        // The edit covers the clash from its `<<<<<<<` to the line after its `>>>>>>>`.
        assert_eq!(
            edit["edit"]["changes"][uri.as_str()],
            json!([{
                "range": { "start": { "line": start, "character": 0 }, "end": { "line": start + 5, "character": 0 } },
                "newText": kept,
            }]),
            "{keeps}"
        );
    }
    let missed = command(&mut s, "dualInput.keepClash", json!([uri, 0, "yours"]));
    assert!(
        missed
            .as_ref()
            .is_err_and(|e| e.contains("starts no clash")),
        "{missed:?}"
    );
}

/// A variant whose path another profile in the folder covers is an error at the path, which links
/// the other profile's path, and goes once the other profile covers another aircraft, by the rule
/// `publish` applies to the whole folder.
#[test]
fn a_path_another_profile_covers_is_an_error_that_links_it() {
    let other = PROFILE.replace("a: test-aircraft", "b: TEST-aircraft/presets/test/one");
    let mut s = Session::start(
        "covered",
        &[
            ("aircraft/test.yaml", PROFILE),
            ("aircraft/other.yaml", other.as_str()),
        ],
        json!({}),
    );
    s.open("aircraft/test.yaml", PROFILE);
    let uri = s.uri("aircraft/test.yaml");
    let shown = s.wait("textDocument/publishDiagnostics", |p| {
        shows(p, &uri, "variant-covered")
    });
    let errors = of_code(&shown, "variant-covered");
    assert_eq!(errors.len(), 1, "{shown}");
    assert_eq!(
        errors[0]["message"],
        "aircraft/other.yaml covers this aircraft too, with `TEST-aircraft/presets/test/one`, and two profiles can't cover one aircraft"
    );
    let path = |text: &str, line: usize, path: &str| {
        let character = text
            .lines()
            .nth(line)
            .expect("the line")
            .find(path)
            .expect("the path");
        json!({ "line": line, "character": character })
    };
    let line = PROFILE
        .lines()
        .position(|l| l.contains("test-aircraft"))
        .expect("the variant");
    assert_eq!(
        errors[0]["range"]["start"],
        path(PROFILE, line, "test-aircraft")
    );
    let related = &errors[0]["relatedInformation"][0]["location"];
    assert_eq!(related["uri"], s.uri("aircraft/other.yaml"));
    assert_eq!(related["range"]["start"], path(&other, line, "TEST"));

    // The other profile, changed on disk to cover another aircraft, takes the error away.
    std::fs::write(
        full(&s.profiles(), "aircraft/other.yaml"),
        other.replace("TEST-aircraft/presets/test/one", "another-aircraft"),
    )
    .expect("writes");
    s.notify(
        "workspace/didChangeWatchedFiles",
        json!({ "changes": [{ "uri": s.uri("aircraft/other.yaml"), "type": 2 }] }),
    );
    s.wait("textDocument/publishDiagnostics", |p| {
        p["uri"] == uri.as_str() && p["diagnostics"] == json!([])
    });
}

/// A variant whose path a waiting submission of another file covers is an error that names its
/// submitter and links its card, from the list the extension hands on, and a submission of the
/// file itself is none.
#[test]
fn a_path_a_waiting_submission_covers_is_an_error_that_links_its_card() {
    let mut s = Session::start("waiting", &[("aircraft/test.yaml", PROFILE)], json!({}));
    s.open("aircraft/test.yaml", PROFILE);
    let uri = s.uri("aircraft/test.yaml");
    let card = "https://discord.com/channels/1/2/3";
    s.notify(
        "dualInput/waiting",
        json!({ "waiting": [
            { "submission": "own", "file": "aircraft/test.yaml", "paths": ["test-aircraft"], "submitter": "Ana", "card": null },
            { "submission": "new", "file": "aircraft/c172.yaml", "paths": ["test-aircraft/presets/*/one"], "submitter": "Mia", "card": card },
        ] }),
    );
    let shown = s.wait("textDocument/publishDiagnostics", |p| {
        shows(p, &uri, "variant-covered")
    });
    let errors = of_code(&shown, "variant-covered");
    assert_eq!(errors.len(), 1, "{shown}");
    assert_eq!(
        errors[0]["message"],
        "Mia's submission covers this aircraft and is waiting"
    );
    assert_eq!(errors[0]["codeDescription"]["href"], card);

    // A list without it takes the error away.
    s.notify("dualInput/waiting", json!({ "waiting": [] }));
    s.wait("textDocument/publishDiagnostics", |p| {
        p["uri"] == uri.as_str() && p["diagnostics"] == json!([])
    });
}

/// A waiting submission's error lands only on a profile that isn't live, so a fix to a live
/// profile goes ahead, and one whose card isn't posted yet links nothing.
#[test]
fn a_waiting_submission_leaves_a_live_profile_alone_and_a_card_not_posted_links_nothing() {
    let mut s = Session::start(
        "waiting-live",
        &[("aircraft/test.yaml", PROFILE)],
        json!({}),
    );
    s.open("aircraft/test.yaml", PROFILE);
    let uri = s.uri("aircraft/test.yaml");
    let mia = json!({ "submission": "new", "file": "aircraft/c172.yaml", "paths": ["test-aircraft"], "submitter": "Mia", "card": null });
    s.notify(
        "dualInput/waiting",
        json!({ "waiting": [mia.clone()], "live": ["aircraft/other.yaml"] }),
    );
    let shown = s.wait("textDocument/publishDiagnostics", |p| {
        shows(p, &uri, "variant-covered")
    });
    let errors = of_code(&shown, "variant-covered");
    assert_eq!(errors.len(), 1, "{shown}");
    assert!(errors[0].get("codeDescription").is_none(), "{shown}");

    // The same list, once the profile is live, takes the error away.
    s.notify(
        "dualInput/waiting",
        json!({ "waiting": [mia], "live": ["Aircraft/Test.yaml"] }),
    );
    s.wait("textDocument/publishDiagnostics", |p| {
        p["uri"] == uri.as_str() && p["diagnostics"] == json!([])
    });
}
