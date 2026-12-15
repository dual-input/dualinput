//! The features that need the sim, through the server, with the author's core faked behind the
//! connection's channels (record/areas/profiles/04-the-extension-in-the-sim.md, "Cases"): what
//! `serve` sends `authoring`, the boxes and the panel's view it makes of the slice, the code
//! lenses, the panel's commands, the picker's Sync, a new socket, and the views as the
//! extension's types read them.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::time::{Duration, Instant};

use messages::authoring::{
    Action, AuthoringSlice, BundleState, CockpitPanel, FieldItem, FieldKind, FieldList, FieldValue,
    Fields, Got, Outcome, Planned, Preview, RunResult, RunState, Seen, SessionProfile, Status,
    Value as Wire, Watched,
};
use messages::clients::{CoreSlice, FromClient, ToClient};
use messages::tape::{StoppedBy, Stopping, TapeOff, TapeSlice, TapeState, TapeStopped};
use serde_json::{Value, json};
use tokio::sync::mpsc::error::TryRecvError;

use super::{PATIENCE, Session};
use crate::serve::connection::{Down, Up};
use crate::serve::facts;
use crate::serve::sim::{
    Filtered, Inputs, PanelState, RUN_PILOT_FLYING_TITLE, Saved, folded, panel_view,
};
use crate::serve::view::{Mcp, Recorder};
use crate::serve::worker::{Bundle, Failure};

/// A profile with an entry of each kind a box and Run show: a value, a `Bool`, an entry the pilot
/// flying owns, a counting map, an instrument, and an event, and a `displays:`.
const PROFILE: &str = "maker: M
name: Test
status: experimental

aircraft:
  variants:
    a: test-aircraft

displays: GNS_DISABLED

state:
  battery:
    name: Battery
    read: L('BATTERY')
    write: L('BATTERY')
  on_ground:
    name: On the ground
    read: A('SIM ON GROUND', 'Bool')
    write: none
  throttle:
    name: Throttle
    read: L('THROTTLE')
    write: L('THROTTLE')
    owner: pilot_flying
  com:
    name: COM frequency
    read:
      inc: K('COM_INC')
      dec: K('COM_DEC')
      wrap: false
      range: [0, 100]
    write:
      inc: K('COM_INC')
      dec: K('COM_DEC')
    default: 0
  radio:
    name: Radio
    read: instrument('KX155B_9', 'freq')
    write: none
  ap_master:
    name: Autopilot master
    on: K('AP_MASTER')
    write: K('AP_MASTER')
";

const FILE: &str = "aircraft/test.yaml";

/// The bundle the session pinned, which no case's open text builds.
const PINNED: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

/// The line, from 0, of the first line of `text` that holds `part`.
fn line_of(text: &str, part: &str) -> usize {
    text.lines()
        .position(|l| l.contains(part))
        .unwrap_or_else(|| panic!("no line holds {part}"))
}

impl Session {
    /// Hands the server something from the core, as the connection's thread does.
    fn tell(&self, down: Down) {
        self.core.tell.send(down).expect("the server listens");
    }

    /// The next message the server sends the core that `wanted` takes, keeping the others.
    fn heard_by_core(&mut self, what: &str, wanted: impl Fn(&FromClient) -> bool) -> FromClient {
        let held = self
            .core
            .held
            .iter()
            .position(|u| matches!(u, Up::Send(m) if wanted(m)));
        if let Some(Up::Send(m)) = held.and_then(|at| self.core.held.remove(at)) {
            return m;
        }
        let until = Instant::now() + PATIENCE;
        loop {
            match self.core.heard.try_recv() {
                Ok(Up::Send(m)) if wanted(&m) => return m,
                Ok(other) => self.core.held.push_back(other),
                Err(TryRecvError::Empty) if Instant::now() < until => {
                    std::thread::sleep(Duration::from_millis(5));
                }
                Err(e) => panic!("the server sent the core no {what}: {e}"),
            }
        }
    }

    /// The arguments of the next command `name` the server sends the core that `wanted` takes.
    fn command(&mut self, name: &str, wanted: impl Fn(&Value) -> bool) -> Value {
        let found = self.heard_by_core(
            name,
            |m| matches!(m, FromClient::Command { name: n, args, .. } if n == name && wanted(args)),
        );
        match found {
            FromClient::Command { args, .. } => args,
            _ => unreachable!("heard_by_core gave a command"),
        }
    }

    /// The commands `name` the server sends the core within `window`.
    fn commands(&mut self, name: &str, window: Duration) -> Vec<Value> {
        let until = Instant::now() + window;
        while Instant::now() < until {
            match self.core.heard.try_recv() {
                Ok(up) => self.core.held.push_back(up),
                Err(_) => std::thread::sleep(Duration::from_millis(5)),
            }
        }
        let mut found = Vec::new();
        self.core.held.retain(|up| match up {
            Up::Send(FromClient::Command { name: n, args, .. }) if n == name => {
                found.push(args.clone());
                false
            }
            _ => true,
        });
        found
    }

    /// Waits until the server has handled every message before it, which it reads in order.
    fn settle(&mut self) {
        self.request("workspace/symbol", json!({ "query": "" }))
            .expect("answers");
    }

    /// A socket to a core of `version`: its hello and watch, and the core's slice `core`, and
    /// with this release's version, the `authoring.open` that follows; it says whether that came.
    fn connect(&mut self, version: &str) -> bool {
        self.open_socket(version);
        version == messages::VERSION && {
            self.command("authoring.open", |_| true);
            true
        }
    }

    /// A new socket's hello and watch, and the core's slice `core`, after which a core of this
    /// release hears the server's last `authoring.open` and `authoring.panel`. What the core heard
    /// on a socket before goes, so nothing of it is taken for the new one's.
    fn open_socket(&mut self, version: &str) {
        while self.core.heard.try_recv().is_ok() {}
        self.core.held.clear();
        self.tell(Down::Opened);
        let hello = self.heard_by_core("hello", |m| matches!(m, FromClient::Hello(_)));
        let FromClient::Hello(hello) = hello else {
            unreachable!()
        };
        assert_eq!(
            (
                hello.component.as_str(),
                hello.version.as_str(),
                hello.hash.as_str()
            ),
            ("profile-extension", messages::VERSION, messages::HASH)
        );
        let watch = self.heard_by_core("watch", |m| matches!(m, FromClient::Watch { .. }));
        assert_eq!(
            watch,
            FromClient::Watch {
                slices: vec!["authoring".into(), "core".into(), "tape".into()]
            }
        );
        let core = CoreSlice {
            version: version.into(),
            hash: messages::HASH.into(),
            username: None,
        };
        self.tell(Down::Heard(ToClient::State {
            slice: "core".into(),
            value: serde_json::to_value(core).expect("encodes"),
        }));
    }

    fn slice(&self, slice: &AuthoringSlice) {
        self.tell(Down::Heard(ToClient::State {
            slice: "authoring".into(),
            value: serde_json::to_value(slice).expect("encodes"),
        }));
    }

    fn tape(&self, slice: &TapeSlice) {
        self.tell(Down::Heard(ToClient::State {
            slice: "tape".into(),
            value: serde_json::to_value(slice).expect("encodes"),
        }));
    }

    fn view(&mut self, wanted: impl Fn(&Value) -> bool) -> Value {
        self.wait("dualInput/panel", wanted)
    }

    fn execute(&mut self, command: &str, arguments: Value) -> Result<Value, String> {
        self.request(
            "workspace/executeCommand",
            json!({ "command": command, "arguments": arguments }),
        )
    }

    fn lenses(&mut self, rel: &str) -> Value {
        let uri = self.uri(rel);
        self.request(
            "textDocument/codeLens",
            json!({ "textDocument": { "uri": uri } }),
        )
        .expect("answers")
    }

    /// The server's next request of the client `method`.
    pub(super) fn asked_for(&mut self, method: &str) -> Value {
        let until = Instant::now() + PATIENCE;
        loop {
            if let Some(at) = self.asked.iter().position(|r| r.method == method) {
                return self.asked.remove(at).expect("it's there").params;
            }
            match self.receive(until) {
                Some(lsp_server::Message::Notification(n)) => self.inbox.push_back(n),
                Some(_) => {}
                None => panic!("the server asked for no {method}"),
            }
        }
    }

    /// The open text's bundle the server sends `authoring`, once it builds.
    fn bundle(&mut self) -> Value {
        self.command("authoring.open", |a| a.get("bundle").is_some())["bundle"].clone()
    }
}

/// A session's status in its flight, alone and the pilot flying, with the open text's bundle
/// loaded.
fn flying() -> Status {
    Status {
        version: messages::VERSION.into(),
        session: true,
        in_flight: true,
        aircraft: Some("test-aircraft".into()),
        title: Some("Test Aircraft".into()),
        package: Some("D:\\MSFS\\Packages\\Community\\test-package".into()),
        profile: Some(SessionProfile {
            maker: "M".into(),
            name: "Test".into(),
            hash: PINNED.into(),
            local: true,
        }),
        uncovered: false,
        crew: false,
        flying: true,
        pilot_flying: Some("James".into()),
        bundle: BundleState::Loaded {
            hash: PINNED.into(),
        },
    }
}

fn slice(status: Status) -> AuthoringSlice {
    AuthoringSlice {
        status,
        ..AuthoringSlice::default()
    }
}

fn watched(name: &str, got: Got) -> Watched {
    Watched {
        name: name.into(),
        got,
    }
}

fn number(n: f64) -> Got {
    Got::Value {
        value: Wire::Number(n),
    }
}

/// A server on `PROFILE`, open in its editor, connected to a core of this release.
fn connected(name: &str) -> Session {
    let mut s = Session::start(name, &[(FILE, PROFILE)], json!({}));
    s.open(FILE, PROFILE);
    s.settle();
    assert!(
        s.connect(messages::VERSION),
        "the core heard the server's open"
    );
    s
}

/// `PROFILE` with a second variant, `b`, and `on_ground` given `variants: <variants>`, with a
/// blank line and a heading's comment between it and the next entry.
fn two_variants(variants: &str) -> String {
    PROFILE
        .replace(
            "    a: test-aircraft\n",
            "    a: test-aircraft\n    b: test-aircraft-b\n",
        )
        .replace(
            "    write: none\n  throttle:",
            &format!("    write: none\n    variants: {variants}\n\n  # The engine.\n  throttle:"),
        )
}

/// The fold `serve` sends for `on_ground` in `two_variants`' text: its key's line, its own last,
/// the `variants:` line, and the line above the next entry's key.
fn on_ground_fold(text: &str) -> Value {
    json!({
        "line": line_of(text, "  on_ground:"),
        "last": line_of(text, "    variants:"),
        "through": line_of(text, "  throttle:") - 1,
    })
}

#[test]
fn the_filter_lens_shows_the_picked_variants_entries_and_folds_the_rest() {
    let text = two_variants("[b]");
    let mut s = Session::start("sim-filter", &[(FILE, &text)], json!({}));
    s.open(FILE, &text);
    s.settle();
    let uri = s.uri(FILE);
    let filter = |lenses: &Value| -> Vec<(String, Value)> {
        titles(lenses)
            .into_iter()
            .filter(|(title, _)| title.starts_with("$(filter)"))
            .collect()
    };
    assert_eq!(
        filter(&s.lenses(FILE)),
        [(
            "$(filter)\u{a0}Showing all entries".to_string(),
            json!([uri, ["a", "b"], [], []])
        )],
        "with no session, in a profile of two variants"
    );
    s.execute("dualInput.showVariants", json!([uri, ["a"]]))
        .expect("filters");
    let folds = s.wait("dualInput/folds", |_| true);
    assert_eq!(
        folds["folds"],
        json!([on_ground_fold(&text)]),
        "an entry of `b` alone folds, and one of every variant stays"
    );
    assert_eq!(folds["out"], json!([]), "nothing leaves `a` out");
    assert_eq!(
        filter(&s.lenses(FILE))[0].0,
        "$(filter)\u{a0}Showing entries for a"
    );
    s.execute("dualInput.showVariants", json!([uri, ["a", "b"]]))
        .expect("shows all");
    let cleared = s.wait("dualInput/folds", |_| true);
    assert_eq!(cleared["folds"], json!([]), "every variant shows them all");
    assert_eq!(
        filter(&s.lenses(FILE))[0].0,
        "$(filter)\u{a0}Showing all entries"
    );
    let one = PROFILE;
    s.open("aircraft/one.yaml", one);
    s.settle();
    assert!(
        filter(&s.lenses("aircraft/one.yaml")).is_empty(),
        "no lens in a profile of one variant"
    );

    // A filter forgets a variant renamed since, and with none of its variants left, shows all.
    s.execute("dualInput.showVariants", json!([uri, ["a"]]))
        .expect("filters");
    s.wait("dualInput/folds", |f| f["folds"] != json!([]));
    let renamed = text.replace("    a: test-aircraft\n", "    a2: test-aircraft\n");
    s.change(FILE, &renamed, 2);
    s.wait("dualInput/folds", |f| f["folds"] == json!([]));
    assert_eq!(
        filter(&s.lenses(FILE))[0].0,
        "$(filter)\u{a0}Showing all entries"
    );
}

#[test]
fn a_filter_folds_no_entry_whose_variants_name_a_variant_the_profile_lacks() {
    let shown = BTreeSet::from(["a".to_string()]);
    let folds = |variants: &str| {
        folded(
            &facts::read(&two_variants(variants)).expect("parses"),
            &shown,
        )
        .fold
    };
    let text = two_variants("[b]");
    let on_ground = (
        line_of(&text, "  on_ground:"),
        line_of(&text, "    variants:"),
        line_of(&text, "  throttle:") - 1,
    );
    assert_eq!(folds("[b]"), [on_ground]);
    assert_eq!(
        folds("b @tes"),
        [],
        "text being typed after `b` reads as one variant the profile lacks"
    );
    assert_eq!(folds("[b, c]"), [], "`c` isn't one of the profile's");
    assert_eq!(folds("[a, b]"), [], "`a` is shown");
}

/// The filter reads each list as written: an entry that leaves a shown variant out shows marked
/// as left out of it, one that leaves out only variants the filter hides shows as every other
/// variant's, and one that names a hidden variant alone folds, whatever that variant inherits.
#[test]
fn a_filter_marks_what_leaves_a_shown_variant_out() {
    let shown = BTreeSet::from(["a".to_string()]);
    let filtered = |variants: &str| {
        folded(
            &facts::read(&two_variants(variants)).expect("parses"),
            &shown,
        )
    };
    let text = two_variants("[b]");
    let on_ground = (
        line_of(&text, "  on_ground:"),
        line_of(&text, "    variants:"),
        line_of(&text, "  throttle:") - 1,
    );
    let marked = Filtered {
        fold: Vec::new(),
        out: vec![on_ground],
    };
    assert_eq!(filtered("-a"), marked);
    assert_eq!(filtered("[b, -a]"), marked);
    assert_eq!(filtered("-b"), Filtered::default());
    assert_eq!(
        filtered("[b, -c]"),
        Filtered::default(),
        "`c` isn't one of the profile's"
    );
}

/// An import or a display written as a key folds as an entry does when its `variants` names no
/// variant the filter shows, and a bare one, every variant's, never does.
#[test]
fn a_filter_folds_an_import_or_a_display_written_as_a_key_as_an_entry() {
    let shown = BTreeSet::from(["a".to_string()]);
    let text = two_variants("[b]").replace(
        "displays: GNS_DISABLED\n",
        "import:\n  - radio\n  - gns:\n      variants: b\n  - gtn:\n      variants: [a]\ndisplays:\n  - GNS_DISABLED:\n      variants:\n        - b\n\n  - KX155B\n",
    );
    let found = folded(&facts::read(&text).expect("parses"), &shown).fold;
    let gns = line_of(&text, "  - gns:");
    let display = line_of(&text, "  - GNS_DISABLED:");
    let on_ground = (
        line_of(&text, "  on_ground:"),
        line_of(&text, "    variants: [b]"),
        line_of(&text, "  throttle:") - 1,
    );
    assert_eq!(
        found,
        [
            (gns, gns + 1, gns + 1),
            (display, display + 2, display + 3),
            on_ground
        ]
    );
}

#[test]
fn a_filter_given_before_its_file_opens_folds_once_it_opens() {
    // The extension hands back each saved filter as a new server starts, before or after the
    // client opens the file, so the server keeps a filter for a file whose text it doesn't have.
    let text = two_variants("[b]");
    let mut s = Session::start("sim-filter-restored", &[(FILE, &text)], json!({}));
    let uri = s.uri(FILE);
    s.execute("dualInput.showVariants", json!([uri, ["a"]]))
        .expect("keeps the filter");
    s.open(FILE, &text);
    let folds = s.wait("dualInput/folds", |_| true);
    assert_eq!(folds["folds"], json!([on_ground_fold(&text)]));
    assert!(
        titles(&s.lenses(FILE))
            .iter()
            .any(|(title, _)| title == "$(filter)\u{a0}Showing entries for a"),
        "the lens says what the file shows"
    );
}

#[test]
fn serve_sends_each_read_and_on_lines_name_with_how_its_line_reads_it() {
    let mut s = Session::start("sim-names", &[(FILE, PROFILE)], json!({}));
    s.open(FILE, PROFILE);
    s.settle();
    s.open_socket(messages::VERSION);
    let open = s.command("authoring.open", |_| true);
    assert_eq!(
        open["names"],
        json!([
            { "name": "L('BATTERY')", "reads": "value" },
            { "name": "A('SIM ON GROUND', 'Bool')", "reads": "value" },
            { "name": "L('THROTTLE')", "reads": "value" },
            { "name": "K('COM_INC')", "reads": "occurrences" },
            { "name": "K('COM_DEC')", "reads": "occurrences" },
            { "name": "instrument('KX155B_9', 'freq')", "reads": "value" },
            { "name": "K('AP_MASTER')", "reads": "occurrences" },
        ])
    );
    assert_eq!(open.get("bundle"), None, "no session names a profile yet");
    // A line typed later goes once typing pauses, and a file closed takes its names with it.
    let typed = PROFILE.replace(
        "  ap_master:\n",
        "  strobe:\n    name: Strobe\n    read: L('STROBE')\n    write: L('STROBE')\n  ap_master:\n",
    );
    assert_ne!(typed, PROFILE);
    s.change(FILE, &typed, 2);
    let open = s.command("authoring.open", |a| a.to_string().contains("STROBE"));
    assert_eq!(
        open["names"][6],
        json!({ "name": "L('STROBE')", "reads": "value" })
    );
    s.notify(
        "textDocument/didClose",
        json!({ "textDocument": { "uri": s.uri(FILE) } }),
    );
    let open = s.command("authoring.open", |a| a["names"] == json!([]));
    assert_eq!(open["names"], json!([]));
}

#[test]
fn each_name_gets_its_box_on_its_line_and_a_files_boxes_go_only_when_they_change() {
    let mut s = connected("sim-boxes");
    let mut values = slice(flying());
    values.names = vec![
        watched("L('BATTERY')", number(1.0)),
        watched("A('SIM ON GROUND', 'Bool')", number(1.0)),
        watched("L('THROTTLE')", number(0.250_000_1)),
        watched(
            "K('COM_INC')",
            Got::Fired {
                times: 3,
                last: None,
            },
        ),
        watched("K('COM_DEC')", Got::Waiting),
        watched(
            "instrument('KX155B_9', 'freq')",
            Got::Error {
                error: "no panel holds `KX155B_9`".into(),
            },
        ),
        watched(
            "K('AP_MASTER')",
            Got::Fired {
                times: 1,
                last: Some(0.0),
            },
        ),
    ];
    s.slice(&values);
    let uri = s.uri(FILE);
    let shown = s.wait("dualInput/values", |p| {
        p["uri"] == uri.as_str() && p["boxes"].as_array().is_some_and(|b| !b.is_empty())
    });
    let at = |part: &str| line_of(PROFILE, part);
    assert_eq!(
        shown["boxes"],
        json!([
            { "line": at("L('BATTERY')"), "text": "1", "kind": "value" },
            { "line": at("SIM ON GROUND"), "text": "true", "kind": "value" },
            { "line": at("read: L('THROTTLE')"), "text": "0.25", "kind": "value" },
            { "line": at("inc: K('COM_INC')"), "text": "×3", "kind": "firing" },
            { "line": at("KX155B_9"), "text": "no panel holds `KX155B_9`", "kind": "error" },
            { "line": at("on: K('AP_MASTER')"), "text": "×1, last 0", "kind": "firing" },
        ])
    );
    s.slice(&values);
    assert!(
        s.gather("dualInput/values", Duration::from_millis(500))
            .is_empty(),
        "the same boxes again send nothing"
    );
    // In another aircraft, which the profile doesn't cover, its names failing say nothing, so
    // only the values show.
    let mut elsewhere = values.clone();
    elsewhere.status.aircraft = Some("other-aircraft".into());
    s.slice(&elsewhere);
    let other = s.wait("dualInput/values", |p| p["uri"] == uri.as_str());
    let kinds: Vec<&Value> = other["boxes"]
        .as_array()
        .expect("boxes")
        .iter()
        .map(|b| &b["kind"])
        .collect();
    assert!(
        !kinds.is_empty() && !kinds.contains(&&json!("error")),
        "{other}"
    );
}

#[test]
fn an_entry_only_for_another_variant_shows_no_error_box() {
    // The profile covers the loaded aircraft as `a`, and the radio is only `b`'s, whose aircraft has
    // the instrument the loaded one lacks, so its name failing says nothing, and the battery's
    // value, which every variant has, still shows.
    let text = PROFILE
        .replace(
            "    a: test-aircraft\n",
            "    a: test-aircraft\n    b: test-aircraft-b\n",
        )
        .replace(
            "    read: instrument('KX155B_9', 'freq')\n    write: none\n",
            "    read: instrument('KX155B_9', 'freq')\n    write: none\n    variants: b\n",
        );
    let mut s = Session::start("sim-boxes-only", &[(FILE, &text)], json!({}));
    s.open(FILE, &text);
    s.settle();
    assert!(s.connect(messages::VERSION));
    let mut values = slice(flying());
    values.names = vec![
        watched("L('BATTERY')", number(1.0)),
        watched(
            "instrument('KX155B_9', 'freq')",
            Got::Error {
                error: "no panel holds `KX155B_9`".into(),
            },
        ),
    ];
    s.slice(&values);
    let uri = s.uri(FILE);
    let shown = s.wait("dualInput/values", |p| {
        p["uri"] == uri.as_str() && p["boxes"].as_array().is_some_and(|b| !b.is_empty())
    });
    assert_eq!(
        shown["boxes"],
        json!([{ "line": line_of(&text, "L('BATTERY')"), "text": "1", "kind": "value" }])
    );
}

#[test]
fn the_status_line_says_where_the_session_stands_and_unsaved_edits_show_only_with_a_crew() {
    let other = "maker: X\nname: Other\nstatus: experimental\n\naircraft:\n  variants:\n    x: other-aircraft\n\nstate:\n  lamp:\n    name: Lamp\n    read: L('LAMP')\n    write: L('LAMP')\n";
    let files = [(FILE, PROFILE), ("aircraft/other.yaml", other)];
    let mut s = Session::start("sim-status", &files, json!({}));
    s.open(FILE, PROFILE);
    s.view(|v| v["status"] == json!({ "kind": "not-running" }));
    s.settle();
    assert!(!s.connect("0.0.1"));
    let release = json!({ "kind": "other-release", "extension": messages::VERSION, "dualInput": "0.0.1", "update": "dual-input" });
    s.view(|v| v["status"] == release);
    assert!(
        s.commands("authoring.open", Duration::from_millis(300))
            .is_empty(),
        "a core of another release gets nothing more"
    );
    s.tell(Down::Closed);
    s.view(|v| v["status"]["kind"] == "not-running");

    assert!(s.connect(messages::VERSION));
    let mut status = flying();
    status.session = false;
    status.in_flight = false;
    s.slice(&slice(status.clone()));
    s.view(|v| v["status"]["kind"] == "no-session");
    status.session = true;
    s.slice(&slice(status.clone()));
    s.view(|v| {
        v["status"]["kind"] == "not-in-flight"
            && v["recorder"] == json!({ "kind": "off", "why": "no-flight", "lengthMs": null })
    });
    s.slice(&slice(flying()));
    let view = s.view(|v| v["status"]["kind"] == "in-flight");
    assert_eq!(
        (&view["status"], &view["unpinned"], &view["body"]),
        (
            &json!({ "kind": "in-flight", "aircraft": "M Test", "runs": true, "crew": false }),
            &json!(false),
            &json!({ "kind": "nothing" })
        )
    );

    // The open text's bundle differs from the pinned one, which concerns a crew's Run, and the
    // recorder, which plays the pinned bundle.
    let bundle = s.bundle();
    assert_eq!(bundle["t"], "built", "{bundle}");
    let built = profile_engine::hash(bundle["text"].as_str().expect("a text").as_bytes());
    s.view(|v| v["recorder"] == json!({ "kind": "off", "why": "unsaved", "lengthMs": null }));
    let mut saved = flying();
    saved.profile.as_mut().expect("a profile").hash = built.clone();
    s.slice(&slice(saved));
    s.view(|v| v["recorder"] == json!({ "kind": "empty" }));
    // The recorder's buttons reach the core as `tape`'s commands, each while its button is on,
    // and a Play with nothing recorded doesn't.
    let tape = |state| TapeSlice {
        state,
        off: None,
        stopped: None,
    };
    s.execute("dualInput.panel.play", json!([])).expect("taken");
    assert!(
        s.commands("tape.play", Duration::from_millis(300))
            .is_empty()
    );
    s.execute("dualInput.panel.record", json!([]))
        .expect("taken");
    assert_eq!(s.command("tape.record", |_| true), Value::Null);
    for (state, kind, panel, core) in [
        (
            TapeState::Recording { elapsed_ms: 1_000 },
            "recording",
            "dualInput.panel.stop",
            "tape.stop",
        ),
        (
            TapeState::Recorded { length_ms: 1_000 },
            "recorded",
            "dualInput.panel.play",
            "tape.play",
        ),
    ] {
        s.tape(&tape(state));
        s.view(|v| v["recorder"]["kind"] == kind);
        s.execute(panel, json!([])).expect("taken");
        assert_eq!(s.command(core, |_| true), Value::Null, "{core}");
    }
    // A Play during a recording reaches the core as a Play, which stops the recording and plays
    // it in one step.
    s.tape(&tape(TapeState::Recording { elapsed_ms: 2_000 }));
    s.view(|v| v["recorder"] == json!({ "kind": "recording", "elapsedMs": 2_000 }));
    s.execute("dualInput.panel.play", json!([])).expect("taken");
    assert_eq!(s.command("tape.play", |_| true), Value::Null);
    // A Play right after an edit waits for the edit's bundle, and then plays nothing, since it
    // would play the bundle the session pinned. During a recording it reaches the core as a
    // Stop, as pressing Stop and then Play would.
    s.change(
        FILE,
        &PROFILE.replace("name: Battery", "name: Batteries"),
        2,
    );
    s.execute("dualInput.panel.play", json!([])).expect("taken");
    assert_eq!(s.command("tape.stop", |_| true), Value::Null);
    assert!(
        s.commands("tape.play", Duration::from_millis(300))
            .is_empty()
    );
    // With the recording stopped, the recorder is off, so the core never hears a Play.
    s.tape(&tape(TapeState::Recorded { length_ms: 1_000 }));
    s.view(|v| v["recorder"]["why"] == "unsaved");
    s.execute("dualInput.panel.play", json!([])).expect("taken");
    assert!(
        s.commands("tape.play", Duration::from_millis(500))
            .is_empty()
    );
    s.change(FILE, PROFILE, 3);
    s.view(|v| v["recorder"]["kind"] == "recorded");
    let mut crew = flying();
    crew.crew = true;
    s.slice(&slice(crew.clone()));
    s.view(|v| {
        v["unpinned"] == true
            && v["status"]["crew"] == true
            && v["recorder"] == json!({ "kind": "off", "why": "crew", "lengthMs": 1_000 })
    });
    crew.profile.as_mut().expect("a profile").hash = built;
    s.slice(&slice(crew));
    s.view(|v| v["unpinned"] == false && v["status"]["crew"] == true);

    // A file of another aircraft shows its values, and the status line says Run is off.
    s.open("aircraft/other.yaml", other);
    s.change("aircraft/other.yaml", &other.replace("Lamp", "Lamps"), 2);
    s.view(|v| v["status"]["runs"] == false);
}

#[test]
fn the_mcp_servers_status_names_the_aircraft_by_its_path_its_title_and_its_package_on_disk() {
    let mut s = connected("sim-tools-status");
    s.slice(&slice(flying()));
    s.view(|v| v["status"]["kind"] == "in-flight");
    let status = s.execute("dualInput.status", json!([])).expect("answers");
    assert_eq!(
        status["aircraft"],
        json!({ "path": "test-aircraft", "title": "Test Aircraft", "package": "D:\\MSFS\\Packages\\Community\\test-package" })
    );
    assert_eq!(status["profile"]["hash"], PINNED);
}

#[test]
fn a_run_right_after_an_edit_waits_for_the_core_to_have_the_edits_bundle() {
    let mut s = connected("sim-held-run");
    let mut stale = slice(flying());
    stale.status.bundle = BundleState::Loaded {
        hash: "0".repeat(64),
    };
    s.slice(&stale);
    let uri = s.uri(FILE);
    s.execute("dualInput.panel.open", json!([uri, "battery"]))
        .expect("opens");
    s.command("authoring.panel", |p| p["t"] == "run");
    s.change(
        FILE,
        &PROFILE.replace("write: L('BATTERY')", "write: L('BATTERY_SWITCH')"),
        2,
    );
    s.execute("dualInput.panel.run", json!(["1"]))
        .expect("runs");
    assert!(
        s.commands("authoring.run", Duration::from_millis(300))
            .is_empty(),
        "the Run waits while the core holds the bundle from before the edit"
    );
    let open = s.command("authoring.open", |p| {
        p["bundle"]["text"]
            .as_str()
            .is_some_and(|t| t.contains("BATTERY_SWITCH"))
    });
    let text = open["bundle"]["text"].as_str().expect("the edit's bundle");
    let mut loaded = slice(flying());
    loaded.status.bundle = BundleState::Loaded {
        hash: profile_engine::hash(text.as_bytes()),
    };
    s.slice(&loaded);
    let one = json!({ "t": "value", "value": { "as": "number", "value": 1.0 } });
    assert_eq!(
        s.command("authoring.run", |_| true),
        json!({ "entry": "battery", "given": one })
    );
}

#[test]
fn run_shows_its_entry_and_sends_the_core_what_the_field_holds() {
    let mut s = connected("sim-run");
    s.slice(&slice(flying()));
    let uri = s.uri(FILE);
    s.execute("dualInput.panel.open", json!([uri, "battery"]))
        .expect("opens");
    assert_eq!(
        s.command("authoring.panel", |p| p["t"] == "run"),
        json!({ "t": "run", "entry": "battery" })
    );
    let view = s.view(|v| v["body"]["kind"] == "run");
    assert_eq!(
        view["body"]["run"],
        json!({ "name": "Battery", "key": "battery", "takes": "value", "live": [], "field": "", "seen": [], "preview": { "kind": "waiting" }, "refused": null, "revert": null })
    );
    s.execute("dualInput.panel.typed", json!(["0.5"]))
        .expect("types");
    let half = json!({ "t": "value", "value": { "as": "number", "value": 0.5 } });
    s.command("authoring.panel", |p| p["typed"] == half);

    let mut state = slice(flying());
    state.names = vec![watched("L('BATTERY')", number(0.5))];
    state.run = Some(RunState {
        entry: "battery".into(),
        seen: Seen::Values {
            values: vec![Wire::Number(0.0), Wire::Number(1.0)],
        },
        preview: Preview::Sends {
            actions: vec![Planned::Send {
                action: Action::Set {
                    name: "L('BATTERY')".into(),
                    value: Wire::Number(0.5),
                },
                times: 1,
                every: "1 frame".into(),
            }],
        },
    });
    state.last = Some(RunResult {
        run: 1,
        entry: "battery".into(),
        outcome: Outcome::Reverted {
            to: Wire::Number(0.0),
            after_ms: 120,
        },
        going: false,
    });
    s.slice(&state);
    let view = s.view(|v| v["body"]["run"]["revert"] != Value::Null);
    assert_eq!(
        view["body"]["run"],
        json!({
            "name": "Battery", "key": "battery", "takes": "value",
            "live": [{ "of": null, "value": "0.5" }], "field": "0.5", "seen": ["0", "1"],
            "preview": { "kind": "sends", "actions": [{ "does": "set", "name": "L:BATTERY", "values": ["0.5"], "times": 1, "apart": null }] },
            "refused": null, "revert": { "to": "0", "afterMs": 120 },
        })
    );
    s.execute("dualInput.panel.run", json!(["0.5"]))
        .expect("runs");
    assert_eq!(
        s.command("authoring.run", |_| true),
        json!({ "entry": "battery", "given": half })
    );

    // An event entry at the cursor, whose empty field fires with no value.
    let at = json!({ "line": line_of(PROFILE, "on: K('AP_MASTER')"), "character": 4 });
    s.execute("dualInput.panel.open", json!([uri, at]))
        .expect("opens");
    s.command("authoring.panel", |p| {
        p["entry"] == "ap_master" && p["typed"] == json!({ "t": "nothing" })
    });
    s.view(|v| v["body"]["run"]["takes"] == "event");
    s.execute("dualInput.panel.run", json!([""])).expect("runs");
    assert_eq!(
        s.command("authoring.run", |_| true),
        json!({ "entry": "ap_master", "given": { "t": "nothing" } })
    );

    // A counting entry takes a step count.
    s.execute("dualInput.panel.open", json!([uri, "com"]))
        .expect("opens");
    s.view(|v| v["body"]["run"]["takes"] == "steps");
    for (text, steps) in [("+3", 3), ("-2", -2)] {
        s.execute("dualInput.panel.run", json!([text]))
            .expect("runs");
        assert_eq!(
            s.command("authoring.run", |_| true),
            json!({ "entry": "com", "given": { "t": "steps", "steps": steps } })
        );
    }

    // The pilot flying's entry, while this pilot monitors, and the engine's refusal in its words.
    s.execute("dualInput.panel.open", json!([uri, "throttle"]))
        .expect("opens");
    let mut monitoring = slice(flying());
    monitoring.status.flying = false;
    monitoring.run = Some(RunState {
        entry: "throttle".into(),
        seen: Seen::Many,
        preview: Preview::Refused {
            why: "a state entry with no reading yet".into(),
        },
    });
    s.slice(&monitoring);
    let view = s.view(|v| v["body"]["run"]["refused"] != Value::Null);
    let run = &view["body"]["run"];
    assert_eq!(
        run["refused"],
        json!({ "kind": "pilot-flying-only", "pilotFlying": "James" })
    );
    assert_eq!(run["seen"], "many");
    let place = format!("{FILE}:{}:3", line_of(PROFILE, "  throttle:") + 1);
    assert_eq!(
        run["preview"],
        json!({ "kind": "error", "message": "A state entry with no reading yet", "where": place })
    );
    assert!(
        s.execute(
            "dualInput.panel.open",
            json!([uri, { "line": 0, "character": 0 }])
        )
        .is_err(),
        "no entry holds the file's first line"
    );

    // Text that doesn't build has the build's first error in Run's preview.
    s.bundle();
    let broken = PROFILE.replacen("    write: L('THROTTLE')\n", "", 1);
    s.change(FILE, &broken, 2);
    let failed = s.bundle();
    assert_eq!(failed["t"], "failed", "{failed}");
    let error = failed["error"].as_str().expect("an error");
    assert!(error.starts_with(&format!("{FILE}:")), "{error}");
    // The view with the build's error in its words, since the engine's refusal before it can sit at
    // the same place.
    s.view(|v| {
        let preview = &v["body"]["run"]["preview"];
        preview["where"]
            .as_str()
            .is_some_and(|w| error.starts_with(w))
            && preview["message"]
                .as_str()
                .is_some_and(|m| error.ends_with(m))
    });
}

/// How long a case waits to see that the server sent the core nothing, after the request that
/// would have made it send, which the server answers once it has sent everything it will.
const NOTHING_FOR: Duration = Duration::from_millis(100);

/// Hands the server `slice` with `L('BATTERY')` reading `n` and `K('COM_INC')` fired `n` times,
/// and waits for the view to show `n` on whichever of the two entries Run shows, so the server has
/// handled the slice before the case goes on.
fn slice_seen(s: &mut Session, mut slice: AuthoringSlice, n: u32) {
    slice.names = vec![
        watched("L('BATTERY')", number(f64::from(n))),
        watched(
            "K('COM_INC')",
            Got::Fired {
                times: n,
                last: None,
            },
        ),
    ];
    s.slice(&slice);
    let n = n.to_string();
    s.view(|v| {
        v["body"]["run"]["live"].as_array().is_some_and(|live| {
            live.iter().any(|r| {
                r["value"]
                    .as_str()
                    .is_some_and(|value| value.trim_start_matches('×') == n)
            })
        })
    });
}

#[test]
fn run_follows_the_cursor_into_each_entry_it_can_run_once_a_run_has_finished() {
    // A blank line and a heading below the battery, which sit above the next entry.
    let profile = PROFILE.replace(
        "    write: L('BATTERY')\n",
        "    write: L('BATTERY')\n\n  # On the ground.\n",
    );
    let mut s = Session::start("sim-follow", &[(FILE, profile.as_str())], json!({}));
    s.open(FILE, &profile);
    s.settle();
    assert!(
        s.connect(messages::VERSION),
        "the core heard the server's open"
    );
    s.slice(&slice(flying()));
    let text = s.bundle()["text"]
        .as_str()
        .expect("the open text's bundle")
        .to_string();
    // The core has the open text's bundle, so a Run goes at once.
    let mut loaded = slice(flying());
    loaded.status.bundle = BundleState::Loaded {
        hash: profile_engine::hash(text.as_bytes()),
    };
    let uri = s.uri(FILE);
    let at = |line: usize| json!([uri, { "line": line, "character": 4 }]);
    let inside = |part: &str| at(line_of(&profile, part));
    let half = json!({ "t": "value", "value": { "as": "number", "value": 0.5 } });

    s.execute("dualInput.panel.open", json!([uri, "battery"]))
        .expect("opens");
    s.execute("dualInput.panel.typed", json!(["0.5"]))
        .expect("types");
    slice_seen(&mut s, loaded.clone(), 701);
    s.commands("authoring.panel", NOTHING_FOR);

    // Another entry that writes, whose field starts empty.
    s.execute("dualInput.panel.follow", inside("write: L('THROTTLE')"))
        .expect("follows");
    assert_eq!(
        s.commands("authoring.panel", NOTHING_FOR),
        [json!({ "t": "run", "entry": "throttle" })]
    );

    // Top-level keys, blank lines, a heading below an entry that writes, and an entry that writes
    // nothing keep it.
    for line in [
        line_of(&profile, "displays:"),
        line_of(&profile, "state:") - 1,
        line_of(&profile, "state:"),
        line_of(&profile, "# On the ground.") - 1,
        line_of(&profile, "# On the ground."),
        line_of(&profile, "read: A('SIM ON GROUND'"),
    ] {
        s.execute("dualInput.panel.follow", at(line))
            .expect("follows");
    }
    assert_eq!(
        s.commands("authoring.panel", NOTHING_FOR),
        Vec::<Value>::new()
    );

    // Back in the first entry, its field holds what was typed there.
    s.execute("dualInput.panel.follow", inside("read: L('BATTERY')"))
        .expect("follows");
    assert_eq!(
        s.commands("authoring.panel", NOTHING_FOR),
        [json!({ "t": "run", "entry": "battery", "typed": half })]
    );

    // While a Run's actions or its revert window go, Run stays on its entry, and follows the
    // cursor once the Run has finished.
    let mut going = loaded.clone();
    going.last = Some(RunResult {
        run: 1,
        entry: "battery".into(),
        outcome: Outcome::Taken,
        going: true,
    });
    slice_seen(&mut s, going.clone(), 702);
    s.execute("dualInput.panel.follow", inside("inc: K('COM_INC')"))
        .expect("follows");
    assert_eq!(
        s.commands("authoring.panel", NOTHING_FOR),
        Vec::<Value>::new(),
        "the Run is under way"
    );
    if let Some(last) = going.last.as_mut() {
        last.going = false;
    }
    s.slice(&going);
    s.command("authoring.panel", |p| p["entry"] == "com");

    // A Run the slice hasn't reported yet holds Run too, until the slice reports it.
    s.execute("dualInput.panel.run", json!(["+3"]))
        .expect("runs");
    s.command("authoring.run", |r| r["entry"] == "com");
    s.commands("authoring.panel", NOTHING_FOR);
    s.execute("dualInput.panel.follow", inside("read: L('BATTERY')"))
        .expect("follows");
    slice_seen(&mut s, going.clone(), 703);
    assert_eq!(
        s.commands("authoring.panel", NOTHING_FOR),
        Vec::<Value>::new(),
        "the slice still reports the Run before"
    );
    going.last = Some(RunResult {
        run: 2,
        entry: "com".into(),
        outcome: Outcome::Taken,
        going: false,
    });
    s.slice(&going);
    s.command("authoring.panel", |p| p["entry"] == "battery");

    // Typing in Run's field while a Run is under way drops the entry the cursor settled in
    // meanwhile, since the author went back to work on Run's own.
    going.last = Some(RunResult {
        run: 3,
        entry: "battery".into(),
        outcome: Outcome::Taken,
        going: true,
    });
    slice_seen(&mut s, going.clone(), 704);
    s.execute("dualInput.panel.follow", inside("write: L('THROTTLE')"))
        .expect("follows");
    s.execute("dualInput.panel.typed", json!(["1"]))
        .expect("types");
    s.commands("authoring.panel", NOTHING_FOR);
    if let Some(last) = going.last.as_mut() {
        last.going = false;
    }
    slice_seen(&mut s, going.clone(), 705);
    assert_eq!(
        s.commands("authoring.panel", NOTHING_FOR),
        Vec::<Value>::new(),
        "the typing won over the cursor"
    );

    // A lens drops it too, and a Run of an entry other than the one Run shows holds nothing.
    if let Some(last) = going.last.as_mut() {
        last.going = true;
    }
    slice_seen(&mut s, going.clone(), 706);
    s.execute("dualInput.panel.follow", inside("write: L('THROTTLE')"))
        .expect("follows");
    s.execute("dualInput.panel.open", json!([uri, "com"]))
        .expect("opens");
    assert_eq!(
        s.commands("authoring.panel", NOTHING_FOR),
        [json!({ "t": "run", "entry": "com", "typed": { "t": "steps", "steps": 3 } })],
        "the lens's entry, with the steps typed there before"
    );
    s.execute("dualInput.panel.follow", inside("write: L('THROTTLE')"))
        .expect("follows");
    assert_eq!(
        s.commands("authoring.panel", NOTHING_FOR),
        [json!({ "t": "run", "entry": "throttle" })],
        "the battery's Run is under way, and Run shows the COM"
    );

    // While the panel shows anything but Run, the cursor moves nothing.
    s.execute("dualInput.panel.pick", json!([uri]))
        .expect("picks");
    s.commands("authoring.panel", NOTHING_FOR);
    s.execute("dualInput.panel.follow", inside("write: L('THROTTLE')"))
        .expect("follows");
    assert_eq!(
        s.commands("authoring.panel", NOTHING_FOR),
        Vec::<Value>::new()
    );
}

/// Each lens's title and its command's arguments.
fn titles(lenses: &Value) -> Vec<(String, Value)> {
    lenses
        .as_array()
        .expect("lenses")
        .iter()
        .map(|l| {
            (
                l["command"]["title"].as_str().expect("a title").to_string(),
                l["command"]["arguments"].clone(),
            )
        })
        .collect()
}

#[test]
fn lenses_come_with_a_flight_and_say_pilot_flying_only_to_the_pilot_monitoring() {
    let mut s = connected("sim-lenses");
    assert_eq!(s.lenses(FILE), json!([]), "no lens before the flight");
    s.slice(&slice(flying()));
    s.asked_for("workspace/codeLens/refresh");
    let uri = s.uri(FILE);
    let run = |key: &str| ("$(play)\u{a0}Run".to_string(), json!([uri, key]));
    let pick = ("$(inspect)\u{a0}Pick displays".to_string(), json!([uri]));
    let radio = line_of(PROFILE, "instrument('KX155B_9'");
    let inspect = (
        "$(inspect)\u{a0}Pick from the cockpit".to_string(),
        json!([uri, radio]),
    );
    assert_eq!(
        titles(&s.lenses(FILE)),
        [
            run("battery"),
            run("throttle"),
            run("com"),
            run("ap_master"),
            pick.clone(),
            inspect.clone()
        ]
    );
    let lenses = s.lenses(FILE);
    let battery = line_of(PROFILE, "  battery:");
    assert_eq!(
        lenses[0]["range"],
        json!({ "start": { "line": battery, "character": 2 }, "end": { "line": battery, "character": 9 } })
    );
    assert_eq!(lenses[0]["command"]["command"], "dualInput.run");
    assert_eq!(lenses[4]["command"]["command"], "dualInput.pickDisplays");
    assert_eq!(lenses[5]["command"]["command"], "dualInput.pickFromCockpit");
    assert_eq!(
        lenses[5]["range"],
        json!({ "start": { "line": radio, "character": 10 }, "end": { "line": radio, "character": 20 } })
    );

    // Control passes to the crewmate.
    let mut monitoring = flying();
    monitoring.flying = false;
    s.slice(&slice(monitoring.clone()));
    s.asked_for("workspace/codeLens/refresh");
    let found = titles(&s.lenses(FILE));
    assert_eq!(
        found[1],
        (
            "$(play)\u{a0}Run · pilot flying only".to_string(),
            json!([uri, "throttle"])
        )
    );
    assert_eq!(found[0], run("battery"));

    // Out of the flight there's no lens.
    monitoring.in_flight = false;
    s.slice(&slice(monitoring));
    s.asked_for("workspace/codeLens/refresh");
    assert_eq!(s.lenses(FILE), json!([]));
}

/// Each lens's title and the line it stands on, from 0.
fn places(lenses: &Value) -> Vec<(String, u64)> {
    lenses
        .as_array()
        .expect("lenses")
        .iter()
        .map(|l| {
            (
                l["command"]["title"].as_str().expect("a title").to_string(),
                l["range"]["start"]["line"].as_u64().expect("a line"),
            )
        })
        .collect()
}

#[test]
fn run_lenses_stay_through_text_that_doesnt_build_once_a_bundle_loaded_in_the_flight() {
    let mut s = connected("sim-lenses-build");
    let refresh = "workspace/codeLens/refresh";
    let refused = |why: &str| Status {
        bundle: BundleState::Refused { why: why.into() },
        ..flying()
    };
    let covers_none = "this profile covers none of the session's aircraft, `test-aircraft`";
    let run = |found: &[(String, u64)]| found.iter().filter(|(t, _)| t.contains("Run")).count();

    // A refusal before a bundle has loaded in the flight holds, so there's no Run lens.
    s.slice(&slice(refused(covers_none)));
    s.asked_for(refresh);
    let found = places(&s.lenses(FILE));
    assert_eq!((found.len(), run(&found)), (2, 0), "{found:?}");

    s.slice(&slice(flying()));
    s.asked_for(refresh);
    let loaded = places(&s.lenses(FILE));
    assert_eq!(run(&loaded), 4, "{loaded:?}");

    // A write half typed doesn't build, and authoring refuses its bundle. Control passing after it
    // changes a title, which tells the refusal was taken.
    s.bundle();
    let broken = PROFILE.replace("write: L('BATTERY')", "write: L('BATT");
    s.change(FILE, &broken, 2);
    let failed = s.bundle();
    assert_eq!(failed["t"], "failed", "{failed}");
    let error = failed["error"].as_str().expect("an error");
    let mut monitoring = refused(&format!("the open text doesn't build: {error}"));
    s.slice(&slice(monitoring.clone()));
    monitoring.flying = false;
    s.slice(&slice(monitoring.clone()));
    s.asked_for(refresh);
    let throttle = line_of(PROFILE, "  throttle:") as u64;
    let pilot_flying_only: Vec<(String, u64)> = loaded
        .iter()
        .map(|(t, l)| {
            let title = if *l == throttle {
                RUN_PILOT_FLYING_TITLE
            } else {
                t
            };
            (title.to_string(), *l)
        })
        .collect();
    assert_eq!(places(&s.lenses(FILE)), pilot_flying_only);

    // Leaving the flight ends it, so the next flight's Run lenses wait for a bundle of its own.
    monitoring.in_flight = false;
    s.slice(&slice(monitoring));
    s.asked_for(refresh);
    assert_eq!(s.lenses(FILE), json!([]));
    s.slice(&slice(refused(covers_none)));
    s.asked_for(refresh);
    assert_eq!(run(&places(&s.lenses(FILE))), 0);

    // So does a socket that closes, as a core that restarts closes it.
    s.slice(&slice(flying()));
    s.asked_for(refresh);
    s.tell(Down::Closed);
    s.asked_for(refresh);
    s.open_socket(messages::VERSION);
    s.slice(&slice(refused(covers_none)));
    s.asked_for(refresh);
    assert_eq!(run(&places(&s.lenses(FILE))), 0);
}

#[test]
fn every_lens_stays_through_yaml_that_doesnt_parse_on_the_line_its_key_moved_to() {
    let text = PROFILE.replace(
        "    a: test-aircraft\n",
        "    a: test-aircraft\n    b: test-aircraft-b\n",
    );
    let mut s = Session::start("sim-lenses-parse", &[(FILE, &text)], json!({}));
    s.open(FILE, &text);
    s.settle();
    assert!(s.connect(messages::VERSION), "the core heard the open");
    // An aircraft the profile covers by its folder alone, so the lens that adds it shows too.
    s.slice(&slice(Status {
        aircraft: Some("test-aircraft/presets/test/skis".into()),
        title: Some("Test Aircraft Skis".into()),
        ..flying()
    }));
    s.asked_for("workspace/codeLens/refresh");
    let before = places(&s.lenses(FILE));
    let kinds: Vec<&str> = before
        .iter()
        .map(|(t, _)| t.split('\u{a0}').next().expect("an icon"))
        .collect();
    assert_eq!(
        kinds,
        [
            "$(add)",
            "$(filter)",
            "$(play)",
            "$(play)",
            "$(play)",
            "$(play)",
            "$(inspect)",
            "$(inspect)"
        ]
    );

    // A key half typed above `throttle:`, with no `:` yet, which YAML can't parse, has no lens,
    // and each lens below it moves down a line with its key.
    let typed = text.replace("  throttle:\n", "  new_ent\n  throttle:\n");
    assert!(facts::read(&typed).is_none(), "the YAML doesn't parse");
    s.change(FILE, &typed, 2);
    let at = line_of(&text, "  throttle:") as u64;
    let moved: Vec<(String, u64)> = before
        .iter()
        .map(|(t, l)| (t.clone(), if *l >= at { l + 1 } else { *l }))
        .collect();
    assert_eq!(places(&s.lenses(FILE)), moved);

    // Pick from the cockpit finds its line in the same reading, where the facts of the last text
    // that parsed have the radio's `read:` a line higher.
    let uri = s.uri(FILE);
    let radio = line_of(&typed, "instrument('KX155B_9'");
    s.execute("dualInput.panel.inspector", json!([uri, radio]))
        .expect("opens on the radio's read");

    // A key that loses its `:`, as one renamed by backspacing, takes its own entry's lens with
    // it, and only that one: the user accepted it on 2026-12-01.
    let renaming = text.replace("  battery:\n", "  batt\n");
    assert!(facts::read(&renaming).is_none(), "the YAML doesn't parse");
    s.change(FILE, &renaming, 3);
    let battery = line_of(&text, "  battery:") as u64;
    let without: Vec<(String, u64)> = before.into_iter().filter(|(_, l)| *l != battery).collect();
    assert_eq!(places(&s.lenses(FILE)), without);
}

#[test]
fn the_picker_lists_the_cockpits_panels_and_sync_writes_the_ticked_rows_into_displays() {
    let mut s = connected("sim-picker");
    let uri = s.uri(FILE);
    s.execute("dualInput.panel.pick", json!([uri]))
        .expect("picks");
    assert_eq!(
        s.command("authoring.panel", |p| p["t"] == "picker"),
        json!({ "t": "picker" })
    );
    let mut picking = slice(flying());
    picking.panels = vec![
        CockpitPanel {
            name: Some("VCockpit60".into()),
            instruments: vec!["GNS_DISABLED".into(), "KX155B|Index=1".into()],
        },
        CockpitPanel {
            name: Some("VCockpit61".into()),
            instruments: vec!["GNS_DISABLED".into(), "KX155B|Index=2".into()],
        },
    ];
    s.slice(&picking);
    let row = |key: &str, panels: u32, ticked: bool| json!({ "key": key, "fullKey": key, "panels": panels, "ticked": ticked });
    let view = s.view(|v| v["body"]["kind"] == "picker");
    assert_eq!(
        view["body"]["picker"],
        json!({ "groups": [
            { "kind": "single", "row": row("GNS_DISABLED", 2, true) },
            { "kind": "shared", "identifier": "KX155B", "rows": [row("KX155B|Index=1", 1, false), row("KX155B|Index=2", 1, false)] },
        ], "active": "" })
    );
    s.execute("dualInput.panel.move", json!(["KX155B"]))
        .expect("moves");
    assert_eq!(
        s.command("authoring.panel", |p| p.get("active").is_some()),
        json!({ "t": "picker", "active": "KX155B" })
    );
    s.execute("dualInput.panel.tick", json!(["KX155B"]))
        .expect("ticks");
    s.view(|v| {
        v["body"]["picker"]["groups"][1]["rows"][1]["ticked"] == true
            && v["body"]["picker"]["active"] == "KX155B"
    });
    s.execute("dualInput.panel.write", json!([]))
        .expect("syncs");
    let edit = s.asked_for("workspace/applyEdit");
    let line = line_of(PROFILE, "displays:");
    assert_eq!(
        edit["edit"]["changes"][uri.as_str()],
        json!([{
            "range": { "start": { "line": line, "character": 0 }, "end": { "line": line + 1, "character": 0 } },
            "newText": "displays:\n  - GNS_DISABLED\n  - KX155B\n",
        }])
    );
    s.command("authoring.panel", |p| p["t"] == "nothing");
    s.view(|v| v["body"]["kind"] == "nothing");
}

/// The radio's fields as the KX155B_9's panel walked them: a number, an open object over a text,
/// and a big object closed.
fn radio_fields() -> Fields {
    let field = |path: &str, depth, kind, text: &str| FieldItem::Field {
        path: path.into(),
        name: path.rsplit('.').next().unwrap_or(path).into(),
        depth,
        value: FieldValue {
            kind,
            text: text.into(),
        },
        common: false,
    };
    let object = |path: &str, open, big| FieldItem::Object {
        path: path.into(),
        name: path.into(),
        depth: 0,
        open,
        big,
    };
    Fields {
        instrument: "KX155B_9".into(),
        list: Some(FieldList {
            items: vec![
                field("freq", 0, FieldKind::Number, "118.50000000000001"),
                object("settings", true, false),
                field("settings.ident", 1, FieldKind::Text, "IAD"),
                object("mainScreen._instance", false, true),
            ],
            common: 63,
            cut: false,
        }),
    }
}

#[test]
fn the_inspector_opens_on_the_lines_instrument_and_a_pick_writes_its_fields_instrument() {
    let mut s = connected("sim-inspector");
    s.slice(&slice(flying()));
    s.asked_for("workspace/codeLens/refresh");
    let uri = s.uri(FILE);
    let radio = line_of(PROFILE, "instrument('KX155B_9'");
    assert!(
        s.execute("dualInput.panel.inspector", json!([uri, radio - 1]))
            .is_err(),
        "a line with no instrument() has no inspector"
    );
    s.execute("dualInput.panel.inspector", json!([uri, radio]))
        .expect("opens");
    assert_eq!(
        s.command("authoring.panel", |p| p["t"] == "inspector"),
        json!({ "t": "inspector", "opened": [], "closed": [], "common": false })
    );
    // The panels' list names the line's instrument, so the inspector opens on its fields.
    let mut inspecting = slice(flying());
    inspecting.panels = vec![
        CockpitPanel {
            name: Some("VCockpit60".into()),
            instruments: vec!["KR87".into(), "KX155B_9".into()],
        },
        CockpitPanel {
            name: Some("VCockpit61".into()),
            instruments: vec!["KR87".into()],
        },
    ];
    s.slice(&inspecting);
    assert_eq!(
        s.command("authoring.panel", |p| p.get("instrument").is_some()),
        json!({ "t": "inspector", "active": "KX155B_9", "instrument": "KX155B_9", "opened": [], "closed": [], "common": false })
    );
    let waiting = s.view(|v| v["body"]["inspector"]["kind"] == "fields");
    assert_eq!(waiting["body"]["inspector"]["items"], Value::Null);
    inspecting.fields = Some(radio_fields());
    s.slice(&inspecting);
    let view = s.view(|v| v["body"]["inspector"]["items"].is_array());
    assert_eq!(
        view["body"]["inspector"],
        json!({
            "kind": "fields", "instrument": "KX155B_9", "showCommon": false, "commonCount": 63, "at": "freq", "cut": false,
            "items": [
                { "kind": "field", "path": "freq", "name": "freq", "depth": 0, "value": { "kind": "number", "text": "118.5" }, "common": false },
                { "kind": "object", "path": "settings", "name": "settings", "depth": 0, "open": true, "big": false },
                { "kind": "field", "path": "settings.ident", "name": "ident", "depth": 1, "value": { "kind": "text", "text": "IAD" }, "common": false },
                { "kind": "object", "path": "mainScreen._instance", "name": "mainScreen._instance", "depth": 0, "open": false, "big": true },
            ],
        })
    );

    // The author's choices and the common fields go to `authoring`.
    s.execute(
        "dualInput.panel.expand",
        json!(["mainScreen._instance", true]),
    )
    .expect("opens");
    s.execute("dualInput.panel.expand", json!(["settings", false]))
        .expect("closes");
    s.execute("dualInput.panel.showCommon", json!([true]))
        .expect("shows");
    assert_eq!(
        s.command("authoring.panel", |p| p["common"] == true),
        json!({ "t": "inspector", "active": "KX155B_9", "instrument": "KX155B_9", "opened": ["mainScreen._instance"], "closed": ["settings"], "common": true })
    );

    // Back to the instruments, where the list opens on the one left, and moving outlines another.
    s.execute("dualInput.panel.instruments", json!([]))
        .expect("goes back");
    let list = s.view(|v| v["body"]["inspector"]["active"] == "KX155B_9");
    assert_eq!(
        list["body"]["inspector"],
        json!({ "kind": "instruments", "instruments": [{ "key": "KR87", "panels": 2 }, { "key": "KX155B_9", "panels": 1 }], "active": "KX155B_9" })
    );
    s.execute("dualInput.panel.move", json!(["KR87"]))
        .expect("moves");
    assert_eq!(
        s.command("authoring.panel", |p| p["active"] == "KR87"),
        json!({ "t": "inspector", "active": "KR87", "opened": [], "closed": [], "common": true })
    );

    // A pick of a text writes `'string'`, in place of the line's value, and the island closes.
    s.execute("dualInput.panel.inspect", json!(["KX155B_9"]))
        .expect("inspects");
    s.view(|v| v["body"]["inspector"]["items"].is_array());
    assert!(
        s.execute("dualInput.panel.pickField", json!(["settings"]))
            .is_err(),
        "an object isn't a field"
    );
    s.execute("dualInput.panel.pickField", json!(["settings.ident"]))
        .expect("picks");
    let edit = s.asked_for("workspace/applyEdit");
    assert_eq!(edit["label"], "Pick from the cockpit");
    let change = &edit["edit"]["changes"][uri.as_str()][0];
    // The profile's text is ASCII, so a character is a byte.
    let offset = |p: &Value| {
        let line = p["line"].as_u64().expect("a line") as usize;
        let before: usize = PROFILE.split_inclusive('\n').take(line).map(str::len).sum();
        before + p["character"].as_u64().expect("a character") as usize
    };
    let (start, end) = (
        offset(&change["range"]["start"]),
        offset(&change["range"]["end"]),
    );
    let written = format!(
        "{}{}{}",
        &PROFILE[..start],
        change["newText"].as_str().expect("its text"),
        &PROFILE[end..]
    );
    assert_eq!(
        written,
        PROFILE.replace(
            "instrument('KX155B_9', 'freq')",
            "instrument('KX155B_9', 'settings.ident', 'string')"
        )
    );
    s.command("authoring.panel", |p| p["t"] == "nothing");
    s.view(|v| v["body"]["kind"] == "nothing");
}

#[test]
fn the_completion_list_inside_instrument_offers_the_inspector_in_the_flight() {
    let mut s = connected("sim-inspector-completion");
    let typed = PROFILE.replace("instrument('KX155B_9', 'freq')", "instrument('KX");
    s.change(FILE, &typed, 2);
    s.settle();
    let uri = s.uri(FILE);
    let radio = line_of(&typed, "instrument('KX");
    let end = typed.lines().nth(radio).expect("the line").len();
    let items = |s: &mut Session, character: usize| -> Vec<Value> {
        let found = s
            .request(
                "textDocument/completion",
                json!({ "textDocument": { "uri": uri }, "position": { "line": radio, "character": character } }),
            )
            .expect("completes");
        found["items"].as_array().cloned().unwrap_or_default()
    };
    let offers = |items: &[Value]| items.iter().any(|i| i["label"] == "Pick from the cockpit…");
    assert!(!offers(&items(&mut s, end)), "none before the flight");
    s.slice(&slice(flying()));
    s.asked_for("workspace/codeLens/refresh");
    let found = items(&mut s, end);
    let item = &found[0];
    assert_eq!(item["label"], "Pick from the cockpit…");
    assert_eq!(
        item["command"],
        json!({ "title": "Pick from the cockpit…", "command": "dualInput.pickFromCockpit", "arguments": [uri, radio] })
    );
    assert_eq!(item["textEdit"]["newText"], "");
    assert!(!offers(&items(&mut s, 10)), "none before the call's `(`");
}

/// A status with the aircraft loaded in a flight but out of any session, as an author adding a new
/// aircraft is: the Test profile's folder's preset `skis`, which its `a` covers through the folder.
fn loaded_out_of_a_session() -> Status {
    Status {
        session: false,
        in_flight: false,
        aircraft: Some("test-aircraft/presets/test/skis".into()),
        title: Some("Test Aircraft Skis".into()),
        profile: None,
        bundle: BundleState::None,
        ..flying()
    }
}

#[test]
fn the_lens_adds_the_loaded_aircraft_in_any_profile_and_add_writes_its_preset() {
    let mut s = connected("sim-add");
    assert_eq!(s.lenses(FILE), json!([]), "no lens with no aircraft loaded");
    s.slice(&slice(loaded_out_of_a_session()));
    s.asked_for("workspace/codeLens/refresh");
    let uri = s.uri(FILE);
    let lenses = s.lenses(FILE);
    assert_eq!(
        titles(&lenses),
        [(
            "$(add)\u{a0}Add Test Aircraft Skis".to_string(),
            json!([uri])
        )],
        "only the lens that adds it, with no session"
    );
    let variants = line_of(PROFILE, "  variants:");
    assert_eq!(
        lenses[0]["range"],
        json!({ "start": { "line": variants, "character": 2 }, "end": { "line": variants, "character": 10 } })
    );
    assert_eq!(lenses[0]["command"]["command"], "dualInput.addAircraft");

    // The palette offers the command in a module too, which has no `aircraft:`.
    let module = s.uri("modules/test.yaml");
    assert!(
        s.execute("dualInput.panel.addAircraft", json!([module]))
            .is_err(),
        "no island for a module"
    );
    s.execute("dualInput.panel.addAircraft", json!([uri]))
        .expect("opens");
    let view = s.view(|v| v["body"]["kind"] == "add");
    assert_eq!(
        view["body"]["add"],
        json!({
            "title": "Test Aircraft Skis",
            "folder": "test-aircraft",
            "preset": "test-aircraft/presets/test/skis",
            "cover": { "variant": "a", "by": "folder", "path": "test-aircraft" },
            "named": { "preset": null, "folder": "a" },
            "variants": ["a"],
            "suggested": { "preset": "skis", "folder": "aircraft" },
        })
    );
    s.execute(
        "dualInput.panel.add",
        json!([{ "what": "preset", "id": "skis" }]),
    )
    .expect("adds");
    let edit = s.asked_for("workspace/applyEdit");
    let after = line_of(PROFILE, "    a: test-aircraft") + 1;
    assert_eq!(
        edit["edit"]["changes"][uri.as_str()],
        json!([{
            "range": { "start": { "line": after, "character": 0 }, "end": { "line": after, "character": 0 } },
            "newText": "    skis: test-aircraft/presets/test/skis\n",
        }])
    );
    s.view(|v| v["body"]["kind"] == "nothing");

    // A profile that names the aircraft's own path has nothing to add, so no lens adds it; its two
    // variants give it the filter's lens alone.
    let named = PROFILE.replace(
        "    a: test-aircraft\n",
        "    a: test-aircraft\n    skis: test-aircraft/presets/test/skis\n",
    );
    s.change(FILE, &named, 2);
    let lenses = s.lenses(FILE);
    assert!(
        titles(&lenses)
            .iter()
            .all(|(title, _)| title.starts_with("$(filter)")),
        "{lenses}"
    );
}

#[test]
fn a_new_socket_gets_the_last_open_with_its_bundle_and_the_last_panel_again() {
    let mut s = connected("sim-again");
    s.slice(&slice(flying()));
    let bundle = s.bundle();
    assert_eq!(bundle["t"], "built", "{bundle}");
    let uri = s.uri(FILE);
    s.execute("dualInput.panel.open", json!([uri, "battery"]))
        .expect("opens");
    s.execute("dualInput.panel.typed", json!(["1"]))
        .expect("types");
    let panel = s.command("authoring.panel", |p| p.get("typed").is_some());
    assert_eq!(
        panel,
        json!({ "t": "run", "entry": "battery", "typed": { "t": "value", "value": { "as": "number", "value": 1.0 } } })
    );
    // A change that leaves the names and the bundle as they were sends nothing.
    s.change(
        FILE,
        &PROFILE.replace("name: Battery", "name: Battery # the master"),
        2,
    );
    assert!(
        s.commands("authoring.open", Duration::from_millis(800))
            .is_empty()
    );

    // The core restarted, and the new socket hears the last open, its bundle included, and the
    // last panel.
    s.tell(Down::Closed);
    s.open_socket(messages::VERSION);
    let open = s.command("authoring.open", |_| true);
    assert_eq!(open["bundle"], bundle);
    assert_eq!(open["names"].as_array().map(Vec::len), Some(7));
    assert_eq!(s.command("authoring.panel", |_| true), panel);
}

#[test]
fn a_play_empties_the_sync_log_before_the_core_hears_it_unless_its_setting_is_off() {
    use messages::state_sync::{self, SyncLog};
    use messages::sync::{LogStep, Step, Value as Synced};

    for clear_on_play in [true, false] {
        let settings = json!({ "syncLog": { "clearOnPlay": clear_on_play } });
        let name = format!("sim-clear-on-play-{clear_on_play}");
        let mut s = Session::start(&name, &[(FILE, PROFILE)], settings);
        s.open(FILE, PROFILE);
        s.settle();
        assert!(s.connect(messages::VERSION));
        // The open text's bundle goes once the core is in the session's flight.
        s.slice(&slice(flying()));
        let built = profile_engine::hash(s.bundle()["text"].as_str().expect("a text").as_bytes());
        let mut saved = flying();
        saved.profile.as_mut().expect("a profile").hash = built.clone();
        saved.bundle = BundleState::Loaded { hash: built };
        s.slice(&slice(saved));
        s.tape(&TapeSlice {
            state: TapeState::Recorded { length_ms: 1_000 },
            off: None,
            stopped: None,
        });
        s.view(|v| v["recorder"]["kind"] == "recorded");
        let change = LogStep {
            row: 1,
            at: 0,
            entry: "battery".into(),
            step: Step::LocalChange {
                value: Some(Synced::Number(1.0)),
            },
        };
        let log = SyncLog {
            load: 1,
            from: None,
            steps: vec![change],
        };
        s.tell(Down::Heard(ToClient::Unit {
            unit: state_sync::NAME.into(),
            body: serde_json::to_value(log).expect("encodes"),
        }));
        s.wait("dualInput/syncLog", |u| u["rows"][0]["entry"] == "battery");
        s.execute("dualInput.panel.play", json!([])).expect("taken");
        assert_eq!(s.command("tape.play", |_| true), Value::Null);
        // With the setting on, every row before the next one's id goes, the battery's among them.
        let cleared = s.gather("dualInput/syncLog", Duration::from_millis(300));
        let expected = match clear_on_play {
            true => vec![json!({ "rows": [], "first": 1 })],
            false => vec![],
        };
        assert_eq!(cleared, expected, "clearOnPlay {clear_on_play}");
    }
}

/// The status island says a save is building from when its build starts until it's done, and then
/// shows the bundle it built.
#[test]
fn a_save_shows_building_until_its_build_is_done() {
    let mut s = connected("sim-building");
    s.slice(&slice(flying()));
    s.view(|v| v["status"]["runs"] == true);
    s.save(FILE, 1);
    s.view(|v| v["build"]["building"] == true);
    let done = s.view(|v| v["build"]["building"] == false && v["build"]["hash"].is_string());
    assert_eq!(done["build"]["errors"], 0, "{done}");
}

#[test]
fn a_sync_log_link_opens_its_entry_in_a_closed_file_after_the_session_ends() {
    let mut s = connected("sim-reveal");
    s.slice(&slice(flying()));
    s.view(|v| v["status"]["runs"] == true);
    // The views so far go, so the no-session view below is the ended session's.
    s.gather("dualInput/panel", Duration::ZERO);
    let uri = s.uri(FILE);
    s.notify(
        "textDocument/didClose",
        json!({ "textDocument": { "uri": uri } }),
    );
    let mut ended = flying();
    ended.session = false;
    ended.in_flight = false;
    ended.profile = None;
    s.slice(&slice(ended));
    s.view(|v| v["status"]["kind"] == "no-session");
    s.execute("dualInput.syncLog.reveal", json!(["throttle"]))
        .expect("opens");
    let shown = s.asked_for("window/showDocument");
    assert_eq!(shown["uri"], uri.as_str());
    assert_eq!(
        shown["selection"]["start"]["line"],
        json!(line_of(PROFILE, "  throttle:"))
    );
}

/// Views built from each state the panel shows, written as a TypeScript file whose every view
/// `satisfies` the extension's `ServerView`, so `tsc`, which tools/check.ts runs on the
/// extension, fails when one of these types and view.ts's part.
#[test]
fn a_save_the_session_hasnt_loaded_yet_waits_and_edits_not_saved_ask_for_a_save() {
    let facts = facts::read(PROFILE).expect("parses");
    let core = CoreSlice {
        version: messages::VERSION.into(),
        hash: messages::HASH.into(),
        username: None,
    };
    let flight = slice(flying());
    let built: Result<Bundle, Failure> = Ok(Bundle {
        text: "maker: M".into(),
        hash: "b".repeat(64),
        covers: vec!["test-aircraft".into()],
    });
    let empty = TapeSlice::default();
    let recording = TapeSlice {
        state: TapeState::Recording { elapsed_ms: 2_000 },
        off: None,
        stopped: None,
    };
    let recorder = |tape: &TapeSlice, written: Option<&str>| {
        let inputs = Inputs {
            socket: Some(Some(&core)),
            slice: Some(&flight),
            tape: Some(tape),
            runs: true,
            built: Some(&built),
            written,
            panel: &PanelState::Nothing,
            facts: Some(&facts),
            rel: Some(FILE.into()),
            saved: None,
            mcp: &Mcp::NotSetUp,
        };
        panel_view(&inputs).recorder
    };
    let view =
        |written: Option<&str>| serde_json::to_value(recorder(&empty, written)).expect("encodes");
    let saved = "b".repeat(64);
    // During a recording, either reason keeps Play from playing once the recording stops, so
    // `serve` sends a Play pressed then as a Stop.
    for (written, what) in [
        (Some(saved.as_str()), "a save on its way"),
        (None, "unsaved"),
    ] {
        assert_eq!(
            recorder(&recording, written),
            Recorder::Recording {
                elapsed_ms: 2_000,
                plays: false
            },
            "{what}"
        );
    }
    assert_eq!(
        view(Some(&saved)),
        json!({ "kind": "off", "why": "loading", "lengthMs": null }),
        "the open text's bundle is in the local folder, and the session hasn't pinned it yet"
    );
    assert_eq!(
        view(None),
        json!({ "kind": "off", "why": "unsaved", "lengthMs": null })
    );
    assert_eq!(
        view(Some(&"c".repeat(64))),
        json!({ "kind": "off", "why": "unsaved", "lengthMs": null }),
        "the local folder holds an older save"
    );
}

/// `authoring`'s refusal of a bundle an older profile engine can't read, a warning first, as the
/// engine's report lists its findings in the bundle's order.
const UNREAD: &str = "the bundle doesn't read: bundle.yaml:12:7: warning quotes: `L(\"X\")` takes single quotes\nbundle.yaml:270:42: error name-kind: `O` isn't a name\nbundle.yaml:301:9: error name-kind: `O` isn't a name\n";

#[test]
fn a_save_the_sim_doesnt_run_says_why_where_dual_input_knows() {
    let saved = "b".repeat(64);
    let ours = CoreSlice {
        version: messages::VERSION.into(),
        hash: messages::HASH.into(),
        username: None,
    };
    let theirs = CoreSlice {
        hash: "0".repeat(64),
        ..ours.clone()
    };
    let bundle = |hash: &str, covers: &str| -> Result<Bundle, Failure> {
        Ok(Bundle {
            text: "maker: M".into(),
            hash: hash.into(),
            covers: vec![covers.into()],
        })
    };
    let refused = |why: &str| {
        slice(Status {
            bundle: BundleState::Refused { why: why.into() },
            ..flying()
        })
    };
    let why = |core: &CoreSlice,
               slice: &AuthoringSlice,
               built: &Result<Bundle, Failure>,
               in_folder: &str| {
        let inputs = Inputs {
            socket: Some(Some(core)),
            slice: Some(slice),
            tape: None,
            runs: true,
            built: Some(built),
            written: None,
            panel: &PanelState::Nothing,
            facts: None,
            rel: Some(FILE.into()),
            saved: Some(Saved {
                hash: Some(in_folder),
                errors: 0,
                built_at: Some("2026-12-04T14:32:05.000Z"),
                building: false,
                session: true,
            }),
            mcp: &Mcp::NotSetUp,
        };
        serde_json::to_value(panel_view(&inputs)).expect("encodes")["build"]["why"].clone()
    };
    let unread = refused(UNREAD);
    let elsewhere = bundle(&saved, "another-aircraft");
    let here = bundle(&saved, "test-aircraft");

    assert_eq!(
        why(&theirs, &unread, &elsewhere, &saved),
        json!({ "kind": "uncovered", "aircraft": "Test Aircraft" }),
        "a bundle that covers none of the loaded aircraft says so first, since the author fixes it"
    );
    assert_eq!(
        why(&theirs, &unread, &here, &saved),
        json!({ "kind": "unreadable", "error": "`O` isn't a name" }),
        "Dual Input's own first error, past the warning, beats its build"
    );
    assert_eq!(
        why(&theirs, &slice(flying()), &here, &saved),
        json!({ "kind": "other-build", "version": messages::VERSION })
    );
    let other_profile =
        refused("this profile is for the M Other, and the session flies the M Test");
    assert_eq!(
        why(&ours, &other_profile, &here, &saved),
        json!(null),
        "a refusal that isn't the profile engine's says nothing of the sim's load"
    );
    let typed_since = bundle(&"c".repeat(64), "another-aircraft");
    assert_eq!(
        why(&ours, &unread, &typed_since, &saved),
        json!(null),
        "what `authoring` and the variants say of open text typed since the save isn't the saved bundle's"
    );
    assert_eq!(
        why(&theirs, &unread, &typed_since, &saved),
        json!({ "kind": "other-build", "version": messages::VERSION })
    );
    assert_eq!(
        why(
            &theirs,
            &unread,
            &bundle(PINNED, "another-aircraft"),
            PINNED
        ),
        json!(null),
        "the sim runs the bundle in the local folder, so there's nothing to say"
    );
}

#[test]
fn between_two_loads_the_sim_runs_no_bundle_of_the_sessions_profile() {
    let core = CoreSlice {
        version: messages::VERSION.into(),
        hash: messages::HASH.into(),
        username: None,
    };
    // A save's reload: the core has unloaded the profile and not yet read the new bundle.
    let reloading = slice(Status {
        profile: None,
        bundle: BundleState::None,
        ..flying()
    });
    let saved = "b".repeat(64);
    let inputs = Inputs {
        socket: Some(Some(&core)),
        slice: Some(&reloading),
        tape: None,
        runs: false,
        built: None,
        written: None,
        panel: &PanelState::Nothing,
        facts: None,
        rel: Some(FILE.into()),
        saved: Some(Saved {
            hash: Some(&saved),
            errors: 0,
            built_at: Some("2026-12-04T14:32:05Z"),
            building: false,
            session: true,
        }),
        mcp: &Mcp::NotSetUp,
    };
    let view = serde_json::to_value(panel_view(&inputs)).expect("encodes");
    assert_eq!(
        (&view["build"]["sim"], &view["build"]["why"]),
        (&json!(""), &json!(null)),
        "the island reads it as loading, not as a profile the session doesn't fly"
    );
}

#[test]
fn the_mcp_servers_tools_read_a_build_as_in_the_sim_loading_or_not_and_why() {
    use std::time::{Duration, SystemTime, UNIX_EPOCH};

    use crate::serve::sim::in_sim;
    use crate::serve::view::{BuildView, NotLoaded};

    // 2026-12-04T14:32:05Z, the build's time below.
    let built = UNIX_EPOCH + Duration::from_secs(1_796_394_725);
    let build = |hash: &str, sim: Option<&str>, errors: usize| BuildView {
        hash: Some(hash.into()),
        errors,
        built_at: Some("2026-12-04T14:32:05Z".into()),
        building: false,
        sim: sim.map(str::to_string),
        why: Some(NotLoaded::OtherBuild {
            version: "0.2.0".into(),
        }),
    };
    let building = |b: BuildView| BuildView {
        building: true,
        ..b
    };
    let after = |secs| built + Duration::from_secs(secs);
    let at = |b: &BuildView, now: SystemTime| {
        let (in_sim, why_not) = in_sim(Some(b), now);
        (in_sim, why_not["kind"].clone())
    };
    assert_eq!(
        at(&build("b", Some("a"), 0), after(3)),
        (json!("loading"), json!(null)),
        "a Dual Input of another build may yet load it"
    );
    assert_eq!(
        at(&build("b", Some(""), 0), after(3)),
        (json!("loading"), json!(null)),
        "between two loads"
    );
    assert_eq!(
        at(&build("b", Some("a"), 0), after(10)),
        (json!("no"), json!("other-build"))
    );
    assert_eq!(
        at(&build("a", Some("a"), 0), after(3)),
        (json!("yes"), json!(null))
    );
    assert_eq!(
        at(&building(build("a", Some("a"), 2)), after(30)),
        (json!("loading"), json!(null)),
        "a save that's building is on its way, whatever the bundle before it"
    );
    assert_eq!(
        at(&building(build("a", None, 0)), after(30)),
        (json!(null), json!(null)),
        "outside the flight a build isn't on its way to the sim"
    );
    for (b, what) in [
        (
            build("a", None, 0),
            "outside the flight, or a profile it doesn't fly",
        ),
        (build("b", Some("a"), 2), "a build that failed"),
    ] {
        assert_eq!(at(&b, after(30)), (json!(null), json!(null)), "{what}");
    }
    assert_eq!(in_sim(None, after(30)), (json!(null), json!(null)));
}

#[test]
fn the_views_serve_sends_are_the_extensions_types() {
    let facts = facts::read(PROFILE).expect("parses");
    let core = CoreSlice {
        version: messages::VERSION.into(),
        hash: messages::HASH.into(),
        username: None,
    };
    let older = CoreSlice {
        version: "0.0.1".into(),
        ..core.clone()
    };
    let run = |key: &str, field: &str| PanelState::Run {
        file: Path::new("aircraft").join("test.yaml"),
        key: key.into(),
        field: field.into(),
    };
    let built: Result<Bundle, Failure> = Ok(Bundle {
        text: "maker: M".into(),
        hash: "b".repeat(64),
        covers: vec!["test-aircraft".into()],
    });
    let failed: Result<Bundle, Failure> = Err(Failure {
        message: "Cannot find name 'valu'. Did you mean 'value'?".into(),
        place: format!("{FILE}:16:12"),
    });
    let elsewhere: Result<Bundle, Failure> = Ok(Bundle {
        covers: vec!["another-aircraft".into()],
        ..built.clone().expect("built")
    });
    let another_build = CoreSlice {
        hash: "0".repeat(64),
        ..core.clone()
    };
    let unread = slice(Status {
        bundle: BundleState::Refused { why: UNREAD.into() },
        ..flying()
    });

    let mut lever = slice(flying());
    lever.status.crew = true;
    lever.names = vec![watched("L('BATTERY')", number(0.82))];
    lever.run = Some(RunState {
        entry: "battery".into(),
        seen: Seen::Values {
            values: vec![Wire::Number(0.0), Wire::Number(1.0)],
        },
        preview: Preview::Sends {
            actions: vec![Planned::Send {
                action: Action::Key {
                    name: "K('HDG_INC')".into(),
                    values: vec![],
                },
                times: 3,
                every: "2 frames".into(),
            }],
        },
    });
    lever.last = Some(RunResult {
        run: 4,
        entry: "battery".into(),
        outcome: Outcome::Reverted {
            to: Wire::Number(0.0),
            after_ms: 120,
        },
        going: false,
    });
    let mut event = slice(flying());
    event.names = vec![watched(
        "K('AP_MASTER')",
        Got::Fired {
            times: 3,
            last: Some(1.0),
        },
    )];
    let mut counting = slice(flying());
    counting.status.flying = false;
    counting.names = vec![
        watched(
            "K('COM_INC')",
            Got::Fired {
                times: 4,
                last: None,
            },
        ),
        watched(
            "K('COM_DEC')",
            Got::Error {
                error: "the sim refused it".into(),
            },
        ),
    ];
    counting.run = Some(RunState {
        entry: "com".into(),
        seen: Seen::Many,
        preview: Preview::Waiting,
    });
    let mut picking = slice(flying());
    picking.panels = vec![
        CockpitPanel {
            name: Some("VCockpit60".into()),
            instruments: vec![
                "GNS_DISABLED".into(),
                "KX155B|Index=1".into(),
                "KAS297B_1|Index=1".into(),
            ],
        },
        CockpitPanel {
            name: Some("VCockpit61".into()),
            instruments: vec![
                "GNS_DISABLED".into(),
                "KX155B|Index=2".into(),
                "WasmInstrument|wasm_module=Gauge/TDSGTNXiGaugeModule.wasm&wasm_gauge=GTNXI750U1"
                    .into(),
            ],
        },
    ];
    let mut no_session = flying();
    no_session.session = false;
    no_session.in_flight = false;
    let mut waiting = flying();
    waiting.in_flight = false;
    let flight = slice(flying());
    let mut ticks = BTreeMap::new();
    ticks.insert("KX155B|Index=2".to_string(), true);
    let picker = PanelState::Picker {
        file: Path::new("aircraft").join("test.yaml"),
        active: Some("KX155B".into()),
        ticks,
    };
    let nothing = PanelState::Nothing;
    let facts_of = facts::read(PROFILE).expect("parses");
    let radio = facts_of.instrument_reads.first();
    let mut listing =
        crate::serve::inspector::Inspecting::new(Path::new("aircraft").join("test.yaml"), radio);
    listing.active = Some("KX155B|Index=1".into());
    let listing = PanelState::Inspector(Box::new(listing));
    let mut showing =
        crate::serve::inspector::Inspecting::new(Path::new("aircraft").join("test.yaml"), radio);
    showing.inspect(Some("KX155B_9".into()));
    let showing = PanelState::Inspector(Box::new(showing));
    let mut walked = picking.clone();
    walked.fields = Some(radio_fields());
    let away = slice(no_session);
    let before = slice(waiting);
    let skis = slice(loaded_out_of_a_session());
    let adding = PanelState::Add {
        file: Path::new("aircraft").join("test.yaml"),
    };
    let uncovered = slice(Status {
        uncovered: true,
        profile: None,
        ..flying()
    });

    let tape = |state, off, stopped| TapeSlice {
        state,
        off,
        stopped,
    };
    let recording = tape(TapeState::Recording { elapsed_ms: 12_000 }, None, None);
    let recorded = tape(
        TapeState::Recorded { length_ms: 42_000 },
        None,
        Some(TapeStopped {
            what: Stopping::Playback,
            by: StoppedBy::Joined {
                name: "James".into(),
            },
        }),
    );
    let restoring = tape(TapeState::Restoring { length_ms: 42_000 }, None, None);
    let playing = tape(
        TapeState::Playing {
            at_ms: 15_000,
            length_ms: 42_000,
        },
        None,
        None,
    );
    let reloading = tape(
        TapeState::Recorded { length_ms: 42_000 },
        Some(TapeOff::Loading),
        Some(TapeStopped {
            what: Stopping::Recording,
            by: StoppedBy::Reload,
        }),
    );

    let base = |socket, slice, runs, panel| Inputs {
        socket,
        slice,
        tape: None,
        runs,
        built: None,
        written: None,
        panel,
        facts: Some(&facts),
        rel: Some(FILE.into()),
        saved: None,
        mcp: &Mcp::NotSetUp,
    };
    // The profile whose build the status island shows, the session's own, with its bundle in the
    // local folder.
    fn saved(hash: Option<&str>, errors: usize) -> Option<Saved<'_>> {
        Some(Saved {
            hash,
            errors,
            built_at: hash.map(|_| "2026-11-27T14:32:05.000Z"),
            building: false,
            session: true,
        })
    }
    let loading = "c".repeat(64);
    let built_hash = "b".repeat(64);
    let flying_with = |tape| Inputs {
        tape: Some(tape),
        ..base(Some(Some(&core)), Some(&flight), true, &nothing)
    };
    let (lever_run, event_run, counting_run) = (
        run("battery", "0.5"),
        run("ap_master", ""),
        run("com", "+3"),
    );
    let views = [
        ("not running", base(None, None, true, &nothing)),
        (
            "another release",
            base(Some(Some(&older)), None, true, &nothing),
        ),
        (
            "no session",
            base(Some(Some(&core)), Some(&away), true, &nothing),
        ),
        (
            "not in the flight",
            base(Some(Some(&core)), Some(&before), true, &nothing),
        ),
        (
            "in a flight",
            base(Some(Some(&core)), Some(&flight), true, &nothing),
        ),
        (
            "another aircraft's file",
            base(Some(Some(&core)), Some(&flight), false, &nothing),
        ),
        (
            "Run, a lever with a crew and unsaved edits",
            Inputs {
                built: Some(&built),
                ..base(Some(Some(&core)), Some(&lever), true, &lever_run)
            },
        ),
        (
            "Run, an event, not building",
            Inputs {
                built: Some(&failed),
                ..base(Some(Some(&core)), Some(&event), true, &event_run)
            },
        ),
        (
            "Run, a counting entry, pilot flying only",
            base(Some(Some(&core)), Some(&counting), true, &counting_run),
        ),
        (
            "the picker",
            base(Some(Some(&core)), Some(&picking), true, &picker),
        ),
        (
            "the inspector's instruments",
            base(Some(Some(&core)), Some(&picking), true, &listing),
        ),
        (
            "the inspector's fields",
            base(Some(Some(&core)), Some(&walked), true, &showing),
        ),
        (
            "adding an aircraft, with no session",
            base(Some(Some(&core)), Some(&skis), false, &adding),
        ),
        (
            "in a flight, no profile",
            base(Some(Some(&core)), Some(&uncovered), false, &nothing),
        ),
        (
            "a build in the sim",
            Inputs {
                saved: saved(Some(PINNED), 0),
                ..base(Some(Some(&core)), Some(&flight), true, &nothing)
            },
        ),
        (
            "a build building",
            Inputs {
                saved: saved(Some(PINNED), 0).map(|s| Saved {
                    building: true,
                    ..s
                }),
                ..base(Some(Some(&core)), Some(&flight), true, &nothing)
            },
        ),
        (
            "a build loading",
            Inputs {
                saved: saved(Some(&loading), 0),
                ..base(Some(Some(&core)), Some(&flight), true, &nothing)
            },
        ),
        (
            "a failed build",
            Inputs {
                saved: saved(Some(PINNED), 2),
                ..base(Some(Some(&core)), Some(&flight), true, &nothing)
            },
        ),
        (
            "not built yet, with no session",
            Inputs {
                saved: saved(None, 0),
                ..base(Some(Some(&core)), Some(&away), true, &nothing)
            },
        ),
        (
            "a build that covers none of the loaded aircraft",
            Inputs {
                built: Some(&elsewhere),
                saved: saved(Some(&built_hash), 0),
                ..base(Some(Some(&core)), Some(&flight), true, &nothing)
            },
        ),
        (
            "a build Dual Input couldn't read",
            Inputs {
                built: Some(&built),
                saved: saved(Some(&built_hash), 0),
                ..base(Some(Some(&core)), Some(&unread), true, &nothing)
            },
        ),
        (
            "a build, with Dual Input another build",
            Inputs {
                saved: saved(Some(&built_hash), 0),
                ..base(Some(Some(&another_build)), Some(&flight), true, &nothing)
            },
        ),
        ("recording", flying_with(&recording)),
        ("recorded, stopped by a join", flying_with(&recorded)),
        ("restoring", flying_with(&restoring)),
        ("playing", flying_with(&playing)),
        ("recorded, reloading after a save", flying_with(&reloading)),
    ];
    let mut out = String::from(
        "// Written by the test `the_views_serve_sends_are_the_extensions_types` in\n\
         // tools/profile-builder/src/serve/tests/sim.rs, from views `serve` sends in its `dualInput/panel`,\n\
         // so tsc checks that each is a `ServerView` as panel/src/view.ts writes one, and from the Sync log's\n\
         // `dualInput/syncLog` and the boxes in `dualInput/values`, with every step the engine logs,\n\
         // so tsc checks each against sync-log/src/view.ts and boxes.ts, and each word against words.ts.\n\
         // cargo test writes it again, so edit the test, not this file.\n\
         \n\
         import type { Update } from \"../sync-log/src/view.ts\"\n\
         import type { Values } from \"./boxes.ts\"\n\
         import type { ServerView } from \"./bridge.ts\"\n\
         \n\
         export const VIEWS = {\n",
    );
    let mut kinds = Vec::new();
    let mut recorders = Vec::new();
    let mut sims = Vec::new();
    for (name, inputs) in &views {
        let view = serde_json::to_value(panel_view(inputs)).expect("encodes");
        kinds.push((view["status"]["kind"].clone(), view["body"]["kind"].clone()));
        recorders.push(view["recorder"]["kind"].clone());
        if !view["build"].is_null() {
            sims.push((
                view["build"]["sim"].clone(),
                view["build"]["why"]["kind"].clone(),
            ));
        }
        let text = serde_json::to_string_pretty(&view).expect("encodes");
        let indented = text.replace('\n', "\n  ");
        out.push_str(&format!("  {name:?}: {indented} satisfies ServerView,\n"));
    }
    out.push_str("}\n");
    assert_eq!(
        kinds,
        [
            ("not-running", "nothing"),
            ("other-release", "nothing"),
            ("no-session", "nothing"),
            ("not-in-flight", "nothing"),
            ("in-flight", "nothing"),
            ("in-flight", "nothing"),
            ("in-flight", "run"),
            ("in-flight", "run"),
            ("in-flight", "run"),
            ("in-flight", "picker"),
            ("in-flight", "inspector"),
            ("in-flight", "inspector"),
            ("no-session", "add"),
            ("no-profile", "nothing"),
            ("in-flight", "nothing"),
            ("in-flight", "nothing"),
            ("in-flight", "nothing"),
            ("in-flight", "nothing"),
            ("no-session", "nothing"),
            ("in-flight", "nothing"),
            ("in-flight", "nothing"),
            ("in-flight", "nothing"),
            ("in-flight", "nothing"),
            ("in-flight", "nothing"),
            ("in-flight", "nothing"),
            ("in-flight", "nothing"),
            ("in-flight", "nothing"),
        ]
        .map(|(status, body)| (json!(status), json!(body)))
    );
    // The island names the bundle the sim runs only in the session's flight, and why it runs
    // another only where Dual Input knows.
    assert_eq!(
        sims,
        [
            (json!(PINNED), json!(null)),
            (json!(PINNED), json!(null)),
            (json!(PINNED), json!(null)),
            (json!(PINNED), json!(null)),
            (json!(null), json!(null)),
            (json!(PINNED), json!("uncovered")),
            (json!(PINNED), json!("unreadable")),
            (json!(PINNED), json!("other-build")),
        ]
    );
    assert_eq!(
        recorders.get(recorders.len() - 5..),
        Some(&["recording", "recorded", "putting-back", "playing", "off"].map(|k| json!(k))[..])
    );
    let (log, boxes) = sync_log_views();
    let encode = |value: &Value| serde_json::to_string_pretty(value).expect("encodes");
    out.push_str(&format!(
        "\nexport const SYNC_LOG = {} satisfies Update\n",
        encode(&log)
    ));
    out.push_str(&format!(
        "\nexport const BOXES = {} satisfies Values\n",
        encode(&boxes)
    ));
    let file = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../src/apps/profile-extension/src/serve-views.test.ts");
    std::fs::write(file, out).expect("the extension's folder should be writable");
}

/// The Sync log's `dualInput/syncLog` with a row for each step the engine logs, every cause and
/// each kind of note among them, and a file's boxes in `dualInput/values`, so the extension's types are
/// checked against every word `serve` sends.
fn sync_log_views() -> (Value, Value) {
    use messages::state_sync::{Source, SyncLog};
    use messages::sync::{LogStep, Step, Stopping as Stop, Value as Synced, Withdrawal, Written};

    use crate::serve::sync_log::SyncLogRows;
    use crate::serve::view::{BoxKind, LineBox};

    let one = || Synced::Number(1.0);
    let failed = |error: &str| error.to_string();
    // A row for each step that follows a row's cause, each after a crewmate's change.
    let steps = vec![
        Step::Sent,
        Step::Replaced,
        Step::Withdrawn {
            why: Withdrawal::Lost,
        },
        Step::Withdrawn {
            why: Withdrawal::Undone,
        },
        Step::NotSentDuringPreflight,
        Step::PutBack { value: one() },
        Step::PutBackCarriesOn,
        Step::MatchesSyncedValue,
        Step::NotSent,
        Step::TooLarge { bytes: 5_000 },
        Step::Stopped { why: Stop::Driven },
        Step::Stopped {
            why: Stop::Limit {
                error: failed("the write function ran past 100ms"),
            },
        },
        Step::Stopped {
            why: Stop::Compile {
                error: failed("Unexpected token"),
            },
        },
        Step::ReportedTwice,
        Step::Ignored {
            event: "K('TOGGLE_FLIGHT_DIRECTOR')".into(),
        },
        Step::Lost,
        Step::Won,
        Step::Compared,
        Step::Matches,
        Step::Differs { reading: None },
        Step::AwaitingReading,
        Step::FirstReading { value: one() },
        Step::WaitsFor {
            ahead: vec!["battery".into()],
        },
        Step::NowReads { value: one() },
        Step::AlreadyMatches,
        Step::Writes {
            actions: vec![Written {
                name: "K('AP_MASTER')".into(),
                values: vec![one()],
            }],
        },
        Step::Waits {
            pace: "1500ms".into(),
        },
        Step::Passes { value: one() },
        Step::FunctionFailed {
            error: failed("ReferenceError: valu is not defined"),
        },
        Step::Pending { value: one() },
        Step::ReadBack {
            value: one(),
            landed: false,
        },
        Step::ReadBack {
            value: one(),
            landed: true,
        },
        Step::NeverLanded { reading: None },
        Step::WarningSkipped,
        Step::TokenUsed,
        Step::TokenExpired,
        Step::IgnoreExpired {
            event: "K('TOGGLE_FLIGHT_DIRECTOR')".into(),
        },
        Step::NoValue,
        Step::DroppedRefused,
        Step::ShadowRestored { value: one() },
        Step::SkippedStopped,
    ];
    let step = |row: u32, entry: &str, step: Step| LogStep {
        row,
        at: u64::from(row) * 1_000,
        entry: entry.into(),
        step,
    };
    let entry = |row: u32| format!("entry_{row}");
    let mut arrived = Vec::new();
    let mut row = 0;
    for followed in steps {
        row += 1;
        arrived.push(step(row, &entry(row), Step::Arrived { value: Some(one()) }));
        arrived.push(step(row, &entry(row), followed));
    }
    let (local, caught, passed, near) = (row + 1, row + 2, row + 3, row + 4);
    let mut rows = SyncLogRows::default();
    let now = Instant::now();
    rows.ran(&entry(local), now, None);
    let log = |load, from, steps| SyncLog { load, from, steps };
    rows.heard(log(1, Some(Source::Member("Ana".into())), arrived), now, 0);
    let cause = |row, step: Step| {
        vec![LogStep {
            row,
            at: 0,
            entry: entry(row),
            step,
        }]
    };
    let local_change = Step::LocalChange { value: Some(one()) };
    rows.heard(log(1, None, cause(local, local_change)), now, 0);
    let catch_up = Step::CaughtUp { value: one() };
    rows.heard(
        log(1, Some(Source::Playback), cause(caught, catch_up)),
        now,
        0,
    );
    let control = Step::ControlPassed { value: one() };
    rows.heard(log(1, None, cause(passed, control)), now, 0);
    // A write function's write that ended just off its value.
    let off = || Synced::Number(1.010_742_187_5);
    let missed = [
        Step::Arrived { value: Some(one()) },
        Step::Writes {
            actions: vec![Written {
                name: "B('INSTRUMENT_Heading_Bug_Set')".into(),
                values: vec![one()],
            }],
        },
        Step::Pending { value: one() },
        Step::Passes { value: off() },
        Step::NeverLanded {
            reading: Some(off()),
        },
    ]
    .map(|s| step(near, &entry(near), s));
    rows.heard(log(1, None, missed.into()), now, 0);
    let boxes = vec![LineBox {
        line: 0,
        text: "1".into(),
        kind: BoxKind::Value,
    }];
    // A newer load's step notes each older row still pending or waiting as unloaded.
    let newer = vec![step(1, "battery", Step::LocalChange { value: None })];
    rows.heard(log(2, None, newer), now, 0);
    let update = rows.update().expect("rows");
    let encoded = serde_json::to_value(&update).expect("encodes");
    let notes: Vec<&Value> = encoded["rows"]
        .as_array()
        .expect("rows")
        .iter()
        .flat_map(|r| r["notes"].as_array().expect("notes"))
        .map(|n| &n["kind"])
        .collect();
    assert!(
        ["ran", "unloaded", "near"]
            .iter()
            .all(|k| notes.contains(&&json!(k)))
    );
    let values = json!({ "uri": "file:///c%3A/profiles/aircraft/test.yaml", "boxes": boxes });
    (encoded, values)
}
