//! `serve`'s side of the features that need the sim: live values on `read:` and `on:` lines, Run,
//! the display picker, and the instrument inspector, through the core's feature `authoring`
//! (record/areas/profiles/04-the-extension-in-the-sim.md).
//!
//! `serve` sends `authoring` the open files' names, the open text's bundle of the session's
//! profile, what the panel shows, and each Run, and turns the slice `authoring` it watches into the
//! editor's: each open file's boxes, the Dual Input panel's view, and the code lenses. The extension
//! only draws them, so another editor would need only a client of its own.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use lsp_server::{Request, RequestId};
use lsp_types::{InitializeParams, Position};
use messages::authoring::{
    self as wire, AuthoringSlice, BundleState, Got, Open, OpenBundle, OpenName, Outcome, Panel,
    command,
};
use messages::backend::{Older, older};
use messages::clients::{CORE, CoreSlice, FromClient, Hello, ToClient, component};
use messages::state_sync::{self, SyncLog};
use messages::tape::{self as tape, TapeOff, TapeSlice, TapeState, TapeStopped};
use profile_engine::variant_item;
use profile_language::{Edit, Pos, Workspace, closure};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::connection::{Down, Link, Up};
use super::convert::{Lines, path_of, uri_of};
use super::displays;
use super::facts::{self, EntryKind, Facts};
use super::inspector::{self, Inspecting};
use super::sync_log::SyncLogRows;
use super::variants;
use super::view::{
    Body, BoxKind, BuildView, LineBox, Mcp, NotLoaded, PickerView, Preview, Recorder, RecorderOff,
    Refusal, Revert, RunView, Seen, ServerView, Status, Stopped, StoppedBy, Stopping, Takes,
    Update, action, box_text, given, reading, shown, typed,
};
use super::worker::{Bundle, Failure, Job};
use super::{PAUSE, Server, full, locate};

/// The extension's own commands, which the server's code lenses and completion items name, and
/// which the server doesn't list among its own, since the extension registers them.
/// src/apps/profile-extension/src/extension.ts registers all five, so change them together.
const RUN: &str = "dualInput.run";
const PICK: &str = "dualInput.pickDisplays";
const ADD: &str = "dualInput.addAircraft";
const FILTER: &str = "dualInput.filterVariants";
const INSPECT: &str = "dualInput.pickFromCockpit";

/// The longest a Run, a Record, or a Play waits for the core to have the bundle of the text as it
/// stands, after which it goes, and `authoring` or the recorder's rule answers it with what it
/// holds, such as that the bundle is still being read. `RUN_WITHIN` in
/// src/apps/mcp-server/src/tools.rs waits past it, so change both together.
const HOLD_AT_MOST: Duration = Duration::from_secs(5);

/// What waits for the core to have the bundle of the open text as it stands.
enum Held {
    Run(wire::Run),
    /// Record or Play, by `tape`'s command, which would otherwise record or play the bundle from
    /// before the edit.
    Tape(&'static str),
}

// The lenses' titles take VS Code's own icons, outlined as the Dual Input panel's lucide icons
// are, since a lens draws no other. A no-break space after each icon keeps a gap that a plain
// space after an icon lost in VS Code 1.147, where "Pick displays" touched its icon.
pub(super) const RUN_TITLE: &str = "$(play)\u{a0}Run";
pub(super) const RUN_PILOT_FLYING_TITLE: &str = "$(play)\u{a0}Run · pilot flying only";
pub(super) const PICK_TITLE: &str = "$(inspect)\u{a0}Pick displays";
/// The lens on a `read: instrument(...)` line that opens the instrument inspector on it, and the
/// item in the completion list inside `instrument(` that does the same.
pub(super) const INSPECT_TITLE: &str = "$(inspect)\u{a0}Pick from the cockpit";
pub(super) const INSPECT_ITEM: &str = "Pick from the cockpit…";

/// The lens that adds the loaded aircraft, named by its `A:TITLE`.
pub(super) fn add_title(title: &str) -> String {
    format!("$(add)\u{a0}Add {title}")
}

/// The lens that filters a profile's entries by variant, saying what the file shows: every entry,
/// or the entries of the variants the filter names (record/areas/build/plan.md, "22k Filtering a
/// profile by variant").
pub(super) fn filter_title(shown: &[&str]) -> String {
    if shown.is_empty() {
        "$(filter)\u{a0}Showing all entries".into()
    } else {
        format!("$(filter)\u{a0}Showing entries for {}", shown.join(", "))
    }
}

/// An entry's or an item's lines, from 0: its key's, its own last, where its fold and its dimming
/// end, and the last of its lines with the blank and comment lines after it, where the extension's
/// test of whether a cursor is in it ends, so a cursor on a line just typed below the entry, with
/// nothing on it yet, holds the entry's fold.
pub(super) type Span = (usize, usize, usize);

/// What a filter does to a profile's entries, and to its imports and displays written as a key,
/// `- gns-430:`: those it folds, and those it shows marked as left out of a variant it shows.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub(super) struct Filtered {
    pub(super) fold: Vec<Span>,
    pub(super) out: Vec<Span>,
}

/// What a filter showing the variants `shown` does, by each entry's and item's `variants` as
/// written, which is what sets a variant apart: it folds each that names none of them and leaves
/// none of them out, and marks as left out each whose `-<id>` names one, as `-ifd_passengers` under
/// the IFD's filter. One with no `variants` is every variant's, and so is one that only leaves
/// variants out, wherever the filter shows a variant it doesn't leave out. Picking a preset's
/// variant and its folder's together shows what loads in the preset (user, 2026-12-04).
///
/// An entry whose `variants` names a variant the profile lacks stays shown, so text typed into
/// `variants`, which reads as such a variant until it's done, as `g1000 @tes` does, folds nothing
/// under the cursor, and a list left misspelled stays in sight beside the checker's error.
///
/// The extension's dev page draws the docs' pictures of the filter by the same rule, `filtered` in
/// src/apps/profile-extension/dev/scenes.ts, so change both together.
pub(super) fn folded(facts: &Facts, shown: &BTreeSet<String>) -> Filtered {
    let ids = variant_ids(facts);
    let entries = facts
        .entries
        .iter()
        .map(|e| (&e.variants, (e.line, e.end, e.last)));
    let listed = facts
        .imports
        .iter()
        .chain(facts.displays.iter().flat_map(|(_, d)| d))
        .map(|i| (&i.variants, (i.line, i.end, i.last)));
    let mut filtered = Filtered::default();
    for (variants, lines) in entries.chain(listed) {
        let split: Vec<(&str, bool)> = variants.iter().map(|v| variant_item(v)).collect();
        if split.is_empty() || !split.iter().all(|(id, _)| ids.contains(id)) {
            continue;
        }
        let names = |out: bool| {
            split
                .iter()
                .filter(move |(_, o)| *o == out)
                .map(|(id, _)| *id)
        };
        if names(true).any(|id| shown.contains(id)) {
            filtered.out.push(lines);
        } else if names(false).next().is_some() && !names(false).any(|id| shown.contains(id)) {
            filtered.fold.push(lines);
        }
    }
    filtered.fold.sort_unstable();
    filtered.out.sort_unstable();
    filtered
}

/// The IDs `variants:` gives a profile's variants.
fn variant_ids(facts: &Facts) -> BTreeSet<&str> {
    facts
        .variants
        .iter()
        .flat_map(|(_, v)| v.iter().map(|(id, _)| id.as_str()))
        .collect()
}

/// The variants a profile's filter shows as its text stands: those it names that the profile
/// still has, or none when that's none of them or all of them, which shows every entry. A filter
/// kept as the author set it would fold by a variant renamed or deleted since, with no lens left to
/// clear it once the profile has one variant.
fn shown_by(filter: Option<&BTreeSet<String>>, facts: &Facts) -> Option<BTreeSet<String>> {
    let ids = variant_ids(facts);
    let shown: BTreeSet<String> = filter?
        .iter()
        .filter(|id| ids.contains(id.as_str()))
        .cloned()
        .collect();
    (!shown.is_empty() && shown.len() < ids.len()).then_some(shown)
}

/// What `serve` holds of the sim.
pub(crate) struct Sim {
    link: Link,
    socket: Option<Socket>,
    slice: Option<AuthoringSlice>,
    /// The recorder's slice, which the core's platform unit `tape` keeps.
    tape: Option<TapeSlice>,
    /// Each command sent on this socket and not yet answered, by its ID.
    asked: BTreeMap<u32, &'static str>,
    next: u32,
    /// Each open file's facts, from its text as typing last paused, and the open files edited
    /// since, whose boxes wait for the next pause, since the editor moves the boxes it drew with
    /// the edits.
    facts: BTreeMap<PathBuf, Facts>,
    stale: BTreeSet<PathBuf>,
    /// The names the open files watch, as `authoring.open` last carried them.
    names: Vec<OpenName>,
    names_due: Option<Instant>,
    bundle_due: Option<Instant>,
    building: bool,
    /// The texts of the newest bundle, built or failed, and what came of it.
    built_from: Option<BTreeMap<String, String>>,
    built: Option<Result<Bundle, Failure>>,
    /// What this socket last got of the bundle: its hash, or its error.
    sent: Option<String>,
    /// A Run, a Record, or a Play asked for before the core had the bundle of the open text as it
    /// stands, held until it has, with when it was asked for.
    held: Option<(Held, Instant)>,
    /// What the last Run sent was planned to send, as the panel showed it when the Run went, which
    /// the MCP server's Run tool gives, since `authoring` plans the entry again once it moves.
    ran: Option<wire::Preview>,
    /// Why the MCP server's last setup failed, which its island shows until one works.
    mcp_failed: Option<String>,
    /// A count of every edit to the files, which the session's program is held against.
    edits: u64,
    program: Option<(u64, (String, String), Option<Program>)>,
    /// The last program `program()` found, whose files a Sync log link searches once the session
    /// ends, since the log's rows outlast it.
    last_program: Option<Program>,
    panel: PanelState,
    /// The value field of each entry Run left, by its file and key, as the author left it, which
    /// Run's field starts from when it comes back to the entry, so moving away and back finds what
    /// was typed while this server runs (user, 2026-12-03).
    fields: BTreeMap<(PathBuf, String), String>,
    /// The entry the cursor settled in while a Run was under way, which Run moves to once it ends.
    following: Option<(PathBuf, String)>,
    /// While the slice hasn't reported a Run `serve` sent, the number of the last Run it had
    /// reported, 0 before any, so the Run sent counts as under way before the slice says it is.
    awaiting: Option<u32>,
    /// The file the author last opened, typed in, or named in a panel's command, which the status
    /// line is about while the panel shows neither Run nor the picker.
    last_file: Option<PathBuf>,
    boxes: BTreeMap<PathBuf, Vec<LineBox>>,
    view: Option<Value>,
    lenses: Lenses,
    /// Whether the open text's bundle has loaded in the session's flight, from which the Run
    /// lenses show until the flight ends or the socket closes.
    loaded: bool,
    /// Whether the editor takes `workspace/codeLens/refresh` and `workspace/applyEdit`.
    refresh: bool,
    apply: bool,
    /// A count of the requests it makes of the editor, which their IDs carry.
    requests: u64,
    /// The Sync log's rows, which outlast the socket, so a core that restarts keeps them.
    log: SyncLogRows,
    /// Each profile's filter: the variants its entries show, as the author picked them, where a
    /// profile with none shows them all, and what `serve` last sent the extension to fold and to
    /// mark.
    filters: BTreeMap<PathBuf, BTreeSet<String>>,
    folds: BTreeMap<PathBuf, Filtered>,
}

/// A socket to the core, and the core's slice `core` once it comes.
struct Socket {
    core: Option<CoreSlice>,
}

/// What the panel shows, as `serve` holds it.
#[derive(Clone, Debug, PartialEq)]
pub(crate) enum PanelState {
    Nothing,
    Run {
        file: PathBuf,
        key: String,
        /// The value field's text.
        field: String,
    },
    Picker {
        file: PathBuf,
        active: Option<String>,
        /// The rows the author ticked or unticked, by full key.
        ticks: BTreeMap<String, bool>,
    },
    /// The instrument inspector.
    Inspector(Box<Inspecting>),
    /// Adding the loaded aircraft to the profile `file`.
    Add {
        file: PathBuf,
    },
}

/// The session's profile in the workspace, and every file its program holds.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Program {
    pub(crate) root: PathBuf,
    pub(crate) rel: String,
    pub(crate) files: BTreeSet<PathBuf>,
}

/// What the code lenses show, which the editor asks again for when it changes.
#[derive(Clone, Debug, Default, PartialEq)]
struct Lenses {
    /// Whether the Run lenses show: once the open text's bundle has loaded in the session's
    /// flight.
    runs: bool,
    /// Whether the picker and the instrument inspector can open: in the session's flight.
    picks: bool,
    flying: bool,
    program: Option<(PathBuf, String)>,
    /// The loaded aircraft's path and `A:TITLE`, while the sim is in a flight, which the lens
    /// that adds it shows in any profile.
    aircraft: Option<(String, String)>,
}

impl Sim {
    pub(crate) fn new(link: Link, params: &InitializeParams) -> Sim {
        let workspace = params.capabilities.workspace.as_ref();
        Sim {
            link,
            socket: None,
            slice: None,
            tape: None,
            asked: BTreeMap::new(),
            next: 0,
            facts: BTreeMap::new(),
            stale: BTreeSet::new(),
            names: Vec::new(),
            names_due: None,
            bundle_due: None,
            building: false,
            built_from: None,
            built: None,
            sent: None,
            held: None,
            ran: None,
            mcp_failed: None,
            edits: 0,
            program: None,
            last_program: None,
            panel: PanelState::Nothing,
            fields: BTreeMap::new(),
            following: None,
            awaiting: None,
            last_file: None,
            boxes: BTreeMap::new(),
            view: None,
            lenses: Lenses::default(),
            loaded: false,
            refresh: workspace
                .and_then(|w| w.code_lens.as_ref())
                .and_then(|c| c.refresh_support)
                .unwrap_or(false),
            apply: workspace.and_then(|w| w.apply_edit).unwrap_or(false),
            requests: 0,
            log: SyncLogRows::default(),
            filters: BTreeMap::new(),
            folds: BTreeMap::new(),
        }
    }

    /// Whether the socket's core is of this release, without which `serve` sends it nothing more.
    fn ready(&self) -> bool {
        self.socket
            .as_ref()
            .and_then(|s| s.core.as_ref())
            .is_some_and(|c| c.version == messages::VERSION)
    }

    /// The slice, while the core serves this client. `authoring` builds it for each client, so
    /// it's always this one's own.
    fn ours(&self) -> Option<&AuthoringSlice> {
        self.slice.as_ref().filter(|_| self.ready())
    }

    pub(crate) fn next_due(&self) -> Option<Instant> {
        let bundle = self.bundle_due.filter(|_| !self.building);
        let held = self.held.as_ref().map(|(_, at)| *at + HOLD_AT_MOST);
        [self.names_due, bundle, held].into_iter().flatten().min()
    }
}

impl Server {
    /// Tells the connection the core's data folder, whose `port.json` names the core's port.
    pub(super) fn point_at_core(&self) {
        match self.settings.data() {
            Ok(folder) => {
                super::mcp::refresh(&folder);
                let _ = self.sim.link.up.send(Up::Folder(folder));
            }
            Err(e) => eprintln!("{e}, so the sim's features are off"),
        }
    }

    fn up(&self, message: FromClient) {
        // The connection's thread ends only with the server.
        let _ = self.sim.link.up.send(Up::Send(message));
    }

    fn command(&mut self, name: &'static str, args: &impl Serialize) {
        if !self.sim.ready() {
            return;
        }
        self.sim.next += 1;
        let id = self.sim.next;
        self.sim.asked.insert(id, name);
        let args = serde_json::to_value(args).expect("authoring's commands should encode");
        self.up(FromClient::Command {
            id,
            name: name.into(),
            args,
        });
    }

    /// A message from the connection.
    pub(super) fn heard(&mut self, down: Down) {
        match down {
            Down::Opened => {
                self.sim.socket = Some(Socket { core: None });
                self.sim.sent = None;
                self.up(FromClient::Hello(Hello {
                    component: component::PROFILE_EXTENSION.into(),
                    version: messages::VERSION.into(),
                    hash: messages::HASH.into(),
                    panel: None,
                    instruments: Vec::new(),
                }));
                self.up(FromClient::Watch {
                    slices: vec![wire::NAME.into(), CORE.into(), tape::NAME.into()],
                });
            }
            Down::Heard(ToClient::State { slice, value }) if slice == CORE => {
                let core = match serde_json::from_value::<CoreSlice>(value) {
                    Ok(core) => core,
                    Err(e) => return eprintln!("Dual Input's slice `core` didn't read: {e}"),
                };
                if core.version != messages::VERSION {
                    eprintln!(
                        "Dual Input is {} and this extension is {}, so it sends Dual Input nothing until the one that's behind is updated",
                        core.version,
                        messages::VERSION
                    );
                }
                let was = self.sim.ready();
                if let Some(socket) = self.sim.socket.as_mut() {
                    socket.core = Some(core);
                }
                // A session that starts later, and a core that restarted, start from these
                // (record/areas/profiles/04-the-extension-in-the-sim.md, "The connection").
                if !was && self.sim.ready() {
                    self.send_open();
                    self.send_panel();
                }
            }
            Down::Heard(ToClient::State { slice, value }) if slice == wire::NAME => {
                match serde_json::from_value::<AuthoringSlice>(value) {
                    Ok(next) => {
                        let profile = |s: Option<&AuthoringSlice>| {
                            s.and_then(|s| s.status.profile.as_ref())
                                .map(|p| (p.maker.clone(), p.name.clone()))
                        };
                        if profile(Some(&next)) != profile(self.sim.slice.as_ref()) {
                            self.sim.bundle_due = Some(Instant::now());
                        }
                        let reported = next.last.as_ref().map_or(0, |l| l.run);
                        if self.sim.awaiting.is_some_and(|n| n != reported) {
                            self.sim.awaiting = None;
                        }
                        self.sim.slice = Some(next);
                        self.inspector_panels();
                        self.release_held();
                        self.follow_on();
                    }
                    // A core of another release may shape its slice otherwise, and comes up to 20
                    // times a second, so only this release's failing to read is a fault worth a line.
                    Err(e) if self.sim.ready() => {
                        eprintln!("Dual Input's slice `authoring` didn't read: {e}");
                    }
                    Err(_) => {}
                }
            }
            Down::Heard(ToClient::State { slice, value }) if slice == tape::NAME => {
                match serde_json::from_value::<TapeSlice>(value) {
                    Ok(next) => self.sim.tape = Some(next),
                    Err(e) if self.sim.ready() => {
                        eprintln!("Dual Input's slice `tape` didn't read: {e}");
                    }
                    Err(_) => {}
                }
            }
            Down::Heard(ToClient::Unit { unit, body }) if unit == state_sync::NAME => {
                match serde_json::from_value::<SyncLog>(body) {
                    Ok(log) if self.sim.ready() => {
                        let wall = SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX));
                        self.sim.log.heard(log, Instant::now(), wall);
                    }
                    Ok(_) => {}
                    Err(e) if self.sim.ready() => {
                        eprintln!("state sync's Sync log message didn't read: {e}");
                    }
                    Err(_) => {}
                }
            }
            Down::Heard(ToClient::Answer { id, error }) => {
                let name = self.sim.asked.remove(&id).unwrap_or("a command");
                if let Some(error) = error {
                    eprintln!("Dual Input didn't take {name}: {error}");
                    // A Run the core didn't take is never reported, so it stops holding Run's
                    // entry.
                    if name == command::RUN {
                        self.sim.awaiting = None;
                    }
                }
            }
            Down::Heard(_) => {}
            Down::Closed => {
                self.sim.socket = None;
                self.sim.slice = None;
                self.sim.tape = None;
                self.sim.asked.clear();
                self.sim.awaiting = None;
            }
        }
        self.note_loaded();
        self.show_sim();
    }

    /// Notes whether the open text's bundle has loaded in the session's flight.
    ///
    /// Each lens takes a line of height, so a Run lens that goes while the open text doesn't build
    /// moves every line below it, the one being typed among them. Once a bundle has loaded in the
    /// flight, a later refusal comes from the open text mid-edit, such as a write half typed, or
    /// from the session's profile loading again after a save, so the Run lenses stay until the
    /// flight ends or the socket closes, and Run's panel says why a Run refuses. A refusal before
    /// then holds, as for a profile that covers none of the aircraft, so the Run lenses wait for a
    /// load (record/areas/profiles/log.md, "2026-12-01: Code lenses stay while a profile is typed,
    /// through a build that fails and YAML that doesn't parse").
    fn note_loaded(&mut self) {
        let (in_flight, loaded) = self.sim.ours().map_or((false, false), |s| {
            (
                s.status.in_flight,
                matches!(s.status.bundle, BundleState::Loaded { .. }),
            )
        });
        self.sim.loaded = in_flight && (self.sim.loaded || loaded);
    }

    /// The newest bundle's hash, or its build's error, which tells a bundle this socket had from
    /// one it hasn't.
    fn bundle_key(&self) -> Option<String> {
        self.sim.built.as_ref().map(|built| match built {
            Ok(b) => b.hash.clone(),
            Err(f) => format!("{}: {}", f.place, f.message),
        })
    }

    /// `authoring.open`: the open files' names, and the open text's bundle when this socket
    /// hasn't had it.
    fn send_open(&mut self) {
        if !self.sim.ready() {
            return;
        }
        let key = self.bundle_key();
        let bundle = match (&self.sim.built, &key) {
            (Some(built), Some(_)) if self.sim.sent != key => Some(match built {
                Ok(b) => OpenBundle::Built {
                    text: b.text.clone(),
                },
                Err(f) => OpenBundle::Failed {
                    error: format!("{}: {}", f.place, f.message),
                },
            }),
            _ => None,
        };
        if bundle.is_some() {
            self.sim.sent = key;
        }
        let open = Open {
            names: self.sim.names.clone(),
            bundle,
        };
        self.command(command::OPEN, &open);
    }

    /// `authoring.panel`: Run's entry with the value field's text, or the picker's row.
    fn send_panel(&mut self) {
        let panel = match &self.sim.panel {
            PanelState::Nothing => Panel::Nothing,
            PanelState::Run { file, key, field } => Panel::Run {
                entry: key.clone(),
                typed: self
                    .sim
                    .facts
                    .get(file)
                    .and_then(|f| f.entry(key))
                    .and_then(|e| given(field, takes(e.kind))),
            },
            PanelState::Picker { active, .. } => Panel::Picker {
                active: active.clone(),
            },
            PanelState::Inspector(inspecting) => inspecting.panel(),
            // Adding an aircraft reads only the status `authoring` already sends.
            PanelState::Add { .. } => Panel::Nothing,
        };
        self.command(command::PANEL, &panel);
    }

    /// A file opened, closed, or changed, on disk or in its editor. Its names and the open
    /// text's bundle are due as typing pauses, or at once as a file opens or closes.
    pub(super) fn sim_edited(&mut self, file: &Path, edited: bool, now: bool) {
        self.sim.edits += 1;
        if self.open.contains_key(file) {
            self.sim.stale.insert(file.to_path_buf());
            if edited {
                self.sim.last_file = Some(file.to_path_buf());
            }
        } else {
            self.sim.facts.remove(file);
            self.sim.stale.remove(file);
            self.sim.boxes.remove(file);
        }
        let at = if now {
            Instant::now()
        } else {
            Instant::now() + PAUSE
        };
        self.sim.names_due = Some(at);
        self.sim.bundle_due = Some(at);
    }

    pub(super) fn fire_sim(&mut self) {
        let now = Instant::now();
        if self.sim.names_due.is_some_and(|t| t <= now) {
            self.sim.names_due = None;
            self.names_paused();
        }
        if !self.sim.building && self.sim.bundle_due.is_some_and(|t| t <= now) {
            self.sim.bundle_due = None;
            self.build_bundle();
        }
        self.release_held();
    }

    /// Reads a file's facts from its open text now, if it's open and its YAML parses.
    fn fresh(&mut self, file: &Path) {
        if self.sim.facts.contains_key(file) && !self.sim.stale.contains(file) {
            return;
        }
        if let Some(found) = self.open.get(file).and_then(|t| facts::read(t)) {
            self.sim.facts.insert(file.to_path_buf(), found);
            self.sim.stale.remove(file);
        }
    }

    /// Typing paused: each open file's facts again, and `authoring.open` when their names changed.
    fn names_paused(&mut self) {
        let stale: Vec<PathBuf> = self.sim.stale.iter().cloned().collect();
        for file in stale {
            // A file whose YAML doesn't parse keeps the names and boxes its last text gave.
            self.fresh(&file);
        }
        let mut names: Vec<OpenName> = Vec::new();
        for facts in self.sim.facts.values() {
            for w in &facts.watches {
                let name = OpenName {
                    name: w.text.clone(),
                    reads: w.reads,
                };
                if !names.contains(&name) {
                    names.push(name);
                }
            }
        }
        if names != self.sim.names {
            self.sim.names = names;
            self.send_open();
        }
        self.show_sim();
    }

    /// Builds the open text's bundle of the session's profile on the second thread, unless its
    /// program's texts are those the last build had.
    fn build_bundle(&mut self) {
        let Some(program) = self.program() else {
            return;
        };
        let all = self.texts(&program.root, false);
        let ws = Workspace {
            files: all.iter().map(|(k, v)| (k.as_str(), *v)).collect(),
        };
        let texts: BTreeMap<String, String> = closure(&ws, &program.rel)
            .into_iter()
            .filter_map(|rel| all.get(&rel).map(|t| (rel, t.to_string())))
            .collect();
        if self.sim.built_from.as_ref() == Some(&texts) {
            return;
        }
        self.sim.building = true;
        let job = Job::Bundle {
            root: program.root,
            rel: program.rel,
            texts,
        };
        if self.worker.send(job).is_err() {
            eprintln!("The server's second thread stopped, so Run has no bundle");
        }
    }

    /// The open text's bundle came back from the second thread.
    pub(super) fn bundled(
        &mut self,
        texts: BTreeMap<String, String>,
        bundle: Result<Bundle, Failure>,
    ) {
        self.sim.building = false;
        match &bundle {
            Ok(b) => eprintln!("The open text built for Run: {}", b.hash),
            Err(f) => eprintln!(
                "The open text doesn't build, so Run is off: {}: {}",
                f.place, f.message
            ),
        }
        self.sim.built_from = Some(texts);
        self.sim.built = Some(bundle);
        // An edit that leaves the bundle as it was, such as a comment's, sends nothing.
        if self.bundle_key() != self.sim.sent {
            self.send_open();
        }
        // The texts may have changed while it built, which the next build's check tells.
        self.sim.bundle_due.get_or_insert_with(Instant::now);
        self.show_sim();
    }

    /// The session's profile in the workspace, found by the maker and model the slice names it
    /// by, with every file of its program, as of the last edit.
    fn program(&mut self) -> Option<Program> {
        let profile = self.sim.slice.as_ref()?.status.profile.as_ref()?;
        let wanted = (profile.maker.clone(), profile.name.clone());
        if let Some((edits, key, found)) = &self.sim.program
            && *edits == self.sim.edits
            && *key == wanted
        {
            return found.clone();
        }
        let found = self.find_program(&wanted.0, &wanted.1);
        if found.is_some() {
            self.sim.last_program.clone_from(&found);
        }
        self.sim.program = Some((self.sim.edits, wanted, found.clone()));
        found
    }

    fn find_program(&self, maker: &str, model: &str) -> Option<Program> {
        let mut roots: BTreeSet<PathBuf> = self.roots.iter().cloned().collect();
        roots.extend(self.open.keys().filter_map(|p| locate(p).map(|(r, _)| r)));
        for root in roots {
            let texts = self.texts(&root, false);
            for (rel, text) in &texts {
                if !rel.starts_with("aircraft/") {
                    continue;
                }
                // A profile whose open text doesn't parse is found by its text on disk.
                let disk = self.disk.get(&full(&root, rel)).map(String::as_str);
                let named = [Some(*text), disk].into_iter().flatten().any(|t| {
                    facts::read(t).is_some_and(|f| {
                        f.maker.as_deref() == Some(maker) && f.model.as_deref() == Some(model)
                    })
                });
                if !named {
                    continue;
                }
                let ws = Workspace {
                    files: texts.iter().map(|(k, v)| (k.as_str(), *v)).collect(),
                };
                let files = closure(&ws, rel).iter().map(|r| full(&root, r)).collect();
                return Some(Program {
                    root: root.clone(),
                    rel: rel.clone(),
                    files,
                });
            }
        }
        None
    }

    /// The file the panel is about: Run's entry's, the picker's, the inspector's, or the profile
    /// the aircraft is being added to, or else the one the author last worked in.
    fn panel_file(&self) -> Option<&Path> {
        match &self.sim.panel {
            PanelState::Run { file, .. }
            | PanelState::Picker { file, .. }
            | PanelState::Add { file } => Some(file),
            PanelState::Inspector(inspecting) => Some(&inspecting.file),
            PanelState::Nothing => self.sim.last_file.as_deref(),
        }
    }

    /// The slice came, and with it perhaps the cockpit's panels, which an inspector opened on a
    /// line waits for, to open on the fields of the instrument the line names.
    fn inspector_panels(&mut self) {
        let ready = self.sim.ready();
        let (PanelState::Inspector(inspecting), Some(slice)) =
            (&mut self.sim.panel, self.sim.slice.as_ref())
        else {
            return;
        };
        if ready && inspecting.panels(&slice.panels) {
            self.send_panel();
        }
    }

    /// Whether the panel's file is the session's profile or a module it imports.
    fn runs(&mut self) -> bool {
        let file = self.panel_file().map(Path::to_path_buf);
        self.program()
            .is_some_and(|p| file.is_none_or(|f| p.files.contains(&f)))
    }

    pub(super) fn show_sim(&mut self) {
        self.show_boxes();
        self.show_folds();
        self.show_view();
        self.show_lenses();
        self.show_log();
    }

    /// The Sync log's rows that changed, sent to the extension, which keeps its own copy for the
    /// view (record/areas/profiles/06-the-sync-log.md, "What `serve` keeps").
    fn show_log(&mut self) {
        if let Some(update) = self.sim.log.update() {
            let value = serde_json::to_value(&update).expect("the Sync log's rows should encode");
            self.notify("dualInput/syncLog", value);
        }
    }

    /// One of the Sync log's commands: Clear, and opening an entry's line from a link.
    pub(super) fn sync_log_command(&mut self, command: &str, args: &[Value]) -> Result<(), String> {
        match command {
            "dualInput.syncLog.clear" => {
                self.sim.log.clear();
                self.show_log();
                Ok(())
            }
            "dualInput.syncLog.reveal" => {
                let key = args
                    .first()
                    .and_then(Value::as_str)
                    .ok_or_else(|| format!("{command} takes an entry's key"))?;
                self.reveal(key)
            }
            other => Err(format!("{other} isn't a command this server runs")),
        }
    }

    /// Opens the line of the entry `key` in the editor, from the open files first, then from the
    /// files of the session's profile, as Go to Definition finds an entry, or once the session
    /// ends, from the files of the last profile a session had.
    fn reveal(&mut self, key: &str) -> Result<(), String> {
        let mut files: Vec<PathBuf> = self.sim.facts.keys().cloned().collect();
        if let Some(program) = self.program().or_else(|| self.sim.last_program.clone()) {
            files.extend(program.files);
        }
        for file in files {
            let Some(text) = self.text_of(&file) else {
                continue;
            };
            let Some(entry) = facts::read(&text).and_then(|f| f.entry(key).cloned()) else {
                continue;
            };
            let at = Position::new(entry.line as u32, entry.column as u32);
            self.sim.requests += 1;
            let id = RequestId::from(format!("showDocument-{}", self.sim.requests));
            let params = json!({
                "uri": uri_of(&file),
                "takeFocus": true,
                "selection": { "start": at, "end": at },
            });
            self.send(Request::new(id, "window/showDocument".into(), params).into());
            return Ok(());
        }
        Err(format!(
            "no open file or file of the session's profile holds `{key}`"
        ))
    }

    /// Each open file's boxes, sent when they changed.
    fn show_boxes(&mut self) {
        let mut changed: Vec<(PathBuf, Vec<LineBox>)> = Vec::new();
        let files: BTreeSet<PathBuf> = self
            .sim
            .facts
            .keys()
            .chain(self.sim.boxes.keys())
            .cloned()
            .collect();
        for file in files {
            if self.sim.stale.contains(&file) {
                continue;
            }
            let boxes = match (self.sim.ours(), self.sim.facts.get(&file)) {
                (Some(slice), Some(facts)) => {
                    let mut shown = boxes(slice, facts);
                    // A profile for another aircraft, or an entry whose `variants` doesn't load
                    // in the loaded aircraft, names what its own aircraft has, so the loaded one
                    // refusing those names says nothing an author can act on.
                    match loaded(&file, facts, slice) {
                        Loaded::Unknown => {}
                        Loaded::Carried(carried) => shown.retain(|b| {
                            b.kind != BoxKind::Error || entry_loads(facts, b.line, &carried)
                        }),
                        Loaded::Other => shown.retain(|b| b.kind != BoxKind::Error),
                    }
                    shown
                }
                _ => Vec::new(),
            };
            if self
                .sim
                .boxes
                .get(&file)
                .map_or(boxes.is_empty(), |b| *b == boxes)
            {
                continue;
            }
            changed.push((file, boxes));
        }
        for (file, boxes) in changed {
            self.notify(
                "dualInput/values",
                json!({ "uri": uri_of(&file), "boxes": boxes }),
            );
            if self.open.contains_key(&file) {
                self.sim.boxes.insert(file, boxes);
            } else {
                self.sim.boxes.remove(&file);
            }
        }
    }

    /// The Dual Input panel's view, as things stand.
    fn view(&mut self) -> ServerView {
        let file = self.panel_file().map(Path::to_path_buf);
        self.view_with_build_of(file.as_deref())
    }

    /// The panel's view, with the status island's build of `of`: its own when it's a profile, or
    /// the session's profile's when it's a module that profile imports. The panel shows its own
    /// file's, and the MCP server's tools ask for the file they name.
    fn view_with_build_of(&mut self, of: Option<&Path>) -> ServerView {
        let runs = self.runs();
        let file = self.panel_file().map(Path::to_path_buf);
        let program = self.program();
        let session = program.as_ref().map(|p| full(&p.root, &p.rel));
        let written = session.as_ref().and_then(|p| self.written.get(p));
        // A save's reload unloads the session's profile until the core has read the new bundle,
        // and the slice names no profile meanwhile, so the program found before it stands in for
        // the build while this pilot is in the flight, which the sim runs no bundle of yet.
        let in_flight = self.sim.ours().is_some_and(|s| s.status.in_flight);
        let flown = program.or_else(|| self.sim.last_program.clone().filter(|_| in_flight));
        let flown_file = flown.as_ref().map(|p| full(&p.root, &p.rel));
        let profile = match of {
            Some(f) if is_profile(f) => Some(f.to_path_buf()),
            _ if flown
                .as_ref()
                .is_some_and(|p| of.is_none_or(|f| p.files.contains(f))) =>
            {
                flown_file.clone()
            }
            _ => None,
        };
        let saved = profile.as_ref().map(|p| Saved {
            hash: self.written.get(p).map(String::as_str),
            errors: self.errors.get(p).copied().unwrap_or(0),
            built_at: self.built_at.get(p).map(String::as_str),
            building: self.building.contains_key(p),
            session: flown_file.as_ref() == Some(p),
        });
        let mcp = self.mcp_view();
        panel_view(&Inputs {
            socket: self.sim.socket.as_ref().map(|s| s.core.as_ref()),
            slice: self.sim.slice.as_ref(),
            tape: self.sim.tape.as_ref(),
            runs,
            built: self.sim.built.as_ref(),
            written: written.map(String::as_str),
            panel: &self.sim.panel,
            facts: file.as_ref().and_then(|f| self.sim.facts.get(f)),
            rel: file.as_ref().and_then(|f| locate(f)).map(|(_, rel)| rel),
            saved,
            mcp: &mcp,
        })
    }

    /// The Dual Input panel's view, sent when it changed.
    fn show_view(&mut self) {
        let value = serde_json::to_value(self.view()).expect("the panel's view should encode");
        if self.sim.view.as_ref() != Some(&value) {
            self.notify("dualInput/panel", value.clone());
            self.sim.view = Some(value);
        }
    }

    /// The last Run's result, as `authoring` last gave it in this client's slice, and what the
    /// Run sent was planned to send, or `null` before the first.
    pub(super) fn last_run(&self) -> Value {
        // How long the Run's plan takes, its waits included, so the MCP server's Run tool answers
        // only once its last action has gone.
        let takes = super::sync_log::takes(self.sim.ran.as_ref());
        match self.sim.ours().and_then(|s| s.last.as_ref()) {
            Some(last) => {
                json!({ "result": last, "sent": self.sim.ran, "takesMs": takes.as_millis() })
            }
            None => Value::Null,
        }
    }

    /// What the MCP server's status tool gives beyond the status line: the aircraft, by the path a
    /// profile's variants name, its title, and its package's folder on disk, where an AI reads
    /// its files; the profile that covers it; whether the open text differs from the bundle the
    /// session runs, which the status line shows only with a crew; whether that's settled, since
    /// an edit's bundle builds only once typing pauses; and whether the session runs the bundle
    /// in the local folder of `of`'s profile, or else the panel's file's, as the status island
    /// says it.
    pub(super) fn tools_status(&mut self, of: Option<&Path>) -> Value {
        let panel = self.panel_file().map(Path::to_path_buf);
        let build = self.view_with_build_of(of.or(panel.as_deref())).build;
        let (in_sim, why_not) = in_sim(build.as_ref(), SystemTime::now());
        let slice = self.sim.ours();
        let status = slice.map(|s| &s.status);
        let profile = status.and_then(|s| s.profile.as_ref());
        let differs =
            matches!((&self.sim.built, profile), (Some(Ok(b)), Some(p)) if b.hash != p.hash);
        json!({
            "aircraft": status.filter(|s| s.aircraft.is_some()).map(|s| json!({
                "path": s.aircraft,
                "title": s.title,
                "package": s.package,
            })),
            "profile": profile,
            "differs": differs,
            "settled": self.bundle_settled(),
            "inSim": in_sim,
            "whyNot": why_not,
        })
    }

    /// The MCP server's island: set up once its launcher is in the data folder's `mcp\`.
    fn mcp_view(&self) -> Mcp {
        if let Some(why) = &self.sim.mcp_failed {
            return Mcp::Failed { why: why.clone() };
        }
        match self
            .settings
            .data()
            .ok()
            .and_then(|d| super::mcp::launcher(&d))
        {
            Some(launcher) => Mcp::SetUp {
                launcher: launcher.to_string_lossy().into_owned(),
            },
            None => Mcp::NotSetUp,
        }
    }

    /// The island's Set up: the MCP server's programs into the data folder's `mcp\`, giving the
    /// launcher's path.
    pub(super) fn set_up_mcp(&mut self) -> Result<String, String> {
        let result = self
            .settings
            .data()
            .and_then(|data| super::mcp::set_up(&data))
            .map(|launcher| launcher.to_string_lossy().into_owned());
        self.sim.mcp_failed = result.as_ref().err().cloned();
        self.show_sim();
        result
    }

    fn lenses(&mut self) -> Lenses {
        let (in_flight, flying) = self
            .sim
            .ours()
            .map_or((false, false), |s| (s.status.in_flight, s.status.flying));
        let aircraft = self
            .sim
            .ours()
            .and_then(|s| Some((s.status.aircraft.clone()?, s.status.title.clone()?)));
        Lenses {
            runs: self.sim.loaded,
            picks: in_flight,
            flying,
            program: self.program().map(|p| (p.root, p.rel)),
            aircraft,
        }
    }

    /// Asks the editor for the code lenses again when what they show changed, control passing
    /// included.
    fn show_lenses(&mut self) {
        let now = self.lenses();
        if now == self.sim.lenses {
            return;
        }
        self.sim.lenses = now;
        self.ask_lenses();
    }

    /// `dualInput.showVariants`: the variants a profile's entries show, from the filter's picker,
    /// where every one, or none, shows them all.
    ///
    /// The extension also hands back each filter it saved as a new server starts, which can come
    /// before the file's text or while its YAML doesn't parse. With no facts to judge it by, the
    /// filter is kept as given, and `shown_by` reads it against the facts once they come.
    pub(super) fn show_variants(&mut self, args: &[Value]) -> Result<(), String> {
        let usage = "dualInput.showVariants takes a profile's URI and the variants to show";
        let file = args
            .first()
            .and_then(Value::as_str)
            .and_then(path_of)
            .ok_or(usage)?;
        let picked: BTreeSet<String> = args
            .get(1)
            .cloned()
            .and_then(|a| serde_json::from_value(a).ok())
            .ok_or(usage)?;
        self.fresh(&file);
        let filters = match self.sim.facts.get(&file) {
            Some(facts) => shown_by(Some(&picked), facts).is_some(),
            None => !picked.is_empty(),
        };
        if filters {
            self.sim.filters.insert(file, picked);
        } else {
            self.sim.filters.remove(&file);
        }
        self.show_folds();
        self.ask_lenses();
        Ok(())
    }

    fn ask_lenses(&mut self) {
        if self.sim.refresh {
            self.sim.requests += 1;
            let id = RequestId::from(format!("codeLens-{}", self.sim.requests));
            self.send(Request::new(id, "workspace/codeLens/refresh".into(), Value::Null).into());
        }
    }

    /// The entries each filtered profile folds, and those it marks as left out, sent to the
    /// extension as `dualInput/folds` when they changed, and empty lists once for a profile whose
    /// filter cleared. A file edited since typing last paused waits for the pause, as its boxes do.
    fn show_folds(&mut self) {
        let files: BTreeSet<PathBuf> = self
            .sim
            .filters
            .keys()
            .chain(self.sim.folds.keys())
            .cloned()
            .collect();
        for file in files {
            if self.sim.stale.contains(&file) {
                continue;
            }
            let folds = self
                .sim
                .facts
                .get(&file)
                .map_or_else(Filtered::default, |facts| {
                    shown_by(self.sim.filters.get(&file), facts)
                        .map_or_else(Filtered::default, |shown| folded(facts, &shown))
                });
            let none = folds == Filtered::default();
            if self.sim.folds.get(&file).map_or(none, |f| *f == folds) {
                if none {
                    self.sim.folds.remove(&file);
                }
                continue;
            }
            let lines = |all: &[Span]| -> Vec<Value> {
                all.iter()
                    .map(|(line, end, last)| json!({ "line": line, "last": end, "through": last }))
                    .collect()
            };
            self.notify(
                "dualInput/folds",
                json!({ "uri": uri_of(&file), "folds": lines(&folds.fold), "out": lines(&folds.out) }),
            );
            if none {
                self.sim.folds.remove(&file);
            } else {
                self.sim.folds.insert(file, folds);
            }
        }
    }

    /// The code lenses of a file: Run above each entry that writes, once a bundle has loaded in
    /// the session's flight, and Pick displays above `displays:`, each only in the session's
    /// profile and the modules it imports; and in any profile, while an aircraft the profile
    /// doesn't name by its own path is loaded in a flight, the lens that adds it, above
    /// `variants:`, or `aircraft:` in a profile with no `variants:` yet
    /// (record/areas/profiles/07-adding-an-aircraft.md, "The lens"). Text whose YAML doesn't parse
    /// has its lenses where the outline reads its keys, so a key half typed costs only its own.
    pub(super) fn code_lenses(&mut self, uri: &str) -> Value {
        let lenses = self.lenses();
        let Some(file) = path_of(uri) else {
            return json!([]);
        };
        let in_program = self.program().is_some_and(|p| p.files.contains(&file));
        let sim = lenses.picks && in_program;
        let profile = is_profile(&file);
        let adds = lenses.aircraft.as_ref().filter(|_| profile);
        let Some(text) = self.text_of(&file).filter(|_| sim || profile) else {
            return json!([]);
        };
        let facts = facts::read_any(&text);
        let lines = Lines::new(&text);
        let uri = uri_of(&file);
        let at = |line: usize, column: usize, length: usize| {
            json!({
                "start": lines.lsp(Pos::new(line + 1, column + 1)),
                "end": lines.lsp(Pos::new(line + 1, column + 1 + length)),
            })
        };
        let mut out = Vec::new();
        if let Some((path, title)) = adds {
            let named = facts.variants.as_ref().map_or(&[][..], |(_, v)| &v[..]);
            let key = match (&facts.variants, facts.aircraft) {
                (Some((line, _)), _) => Some((*line, "variants")),
                (None, Some(line)) => Some((line, "aircraft")),
                (None, None) => None,
            };
            if let Some((line, word)) = key.filter(|_| !variants::has_own(named, path)) {
                let indent = lines.indentation(line).end.character as usize;
                out.push(json!({
                    "range": at(line, indent, word.len()),
                    "command": { "title": add_title(title), "command": ADD, "arguments": [uri] },
                }));
            }
        }
        // A profile of more than one variant filters its entries by them.
        if let Some((line, named)) = facts
            .variants
            .as_ref()
            .filter(|(_, v)| profile && v.len() > 1)
        {
            let ids: Vec<&str> = named.iter().map(|(id, _)| id.as_str()).collect();
            let filter = shown_by(self.sim.filters.get(&file), &facts);
            let shown: Vec<&str> = ids
                .iter()
                .copied()
                .filter(|id| filter.as_ref().is_some_and(|f| f.contains(*id)))
                .collect();
            let loaded: Vec<&str> = lenses
                .aircraft
                .as_ref()
                .map(|(path, _)| {
                    let each = named.iter().map(|(id, p)| (id.as_str(), p.as_slice()));
                    profile_engine::carried(each, path)
                        .into_iter()
                        .map(|c| c.id)
                        .collect()
                })
                .unwrap_or_default();
            let indent = lines.indentation(*line).end.character as usize;
            out.push(json!({
                "range": at(*line, indent, "variants".len()),
                "command": {
                    "title": filter_title(&shown),
                    "command": FILTER,
                    "arguments": [uri, ids, shown, loaded],
                },
            }));
        }
        if !sim {
            return Value::Array(out);
        }
        for e in facts.entries.iter().filter(|e| e.writes && lenses.runs) {
            // A pilot monitoring's change to an entry the pilot flying owns, state sync puts back
            // (record/areas/sync/05-units.md, "Who sends, and putting back").
            let title = if e.pilot_flying && !lenses.flying {
                RUN_PILOT_FLYING_TITLE
            } else {
                RUN_TITLE
            };
            out.push(json!({
                "range": at(e.line, e.column, e.key.chars().count()),
                "command": { "title": title, "command": RUN, "arguments": [uri, e.key] },
            }));
        }
        if let Some((line, _)) = &facts.displays {
            out.push(json!({
                "range": at(*line, 0, "displays".len()),
                "command": { "title": PICK_TITLE, "command": PICK, "arguments": [uri] },
            }));
        }
        for read in &facts.instrument_reads {
            out.push(json!({
                "range": at(read.line, read.column, "instrument".len()),
                "command": { "title": INSPECT_TITLE, "command": INSPECT, "arguments": [uri, read.line] },
            }));
        }
        Value::Array(out)
    }

    /// The completion list's item inside a `read:` line's `instrument(`, which opens the
    /// instrument inspector on the line, with the lenses' rule: only in the session's flight, in
    /// its profile or a module it imports.
    pub(super) fn inspector_item(
        &mut self,
        file: &Path,
        text: &str,
        at: Position,
    ) -> Option<Value> {
        let picks = self.lenses().picks;
        if !picks || !self.program().is_some_and(|p| p.files.contains(file)) {
            return None;
        }
        let line = at.line as usize;
        let read = facts::read_any(text)
            .instrument_reads
            .into_iter()
            .find(|r| r.line == line)?;
        let cursor = Lines::new(text).pos(at).column - 1;
        let chars: Vec<char> = text.split('\n').nth(line)?.chars().collect();
        let open = read.column + chars.get(read.column..)?.iter().position(|c| *c == '(')? + 1;
        // Inside the call: after its `(`, and before any `)` that closes it.
        let inside = cursor >= open && chars.get(open..cursor)?.iter().all(|c| *c != ')');
        inside.then(|| {
            let here = json!({ "line": at.line, "character": at.character });
            json!({
                "label": INSPECT_ITEM,
                "kind": 18,
                "sortText": "0",
                "textEdit": { "range": { "start": here, "end": here }, "newText": "" },
                "command": { "title": INSPECT_ITEM, "command": INSPECT, "arguments": [uri_of(file), line] },
            })
        })
    }

    /// One of the panel's commands, which the extension sends for the panel's calls and for the
    /// lenses' clicks.
    pub(super) fn panel_command(&mut self, command: &str, args: &[Value]) -> Result<(), String> {
        let text = |n: usize| args.get(n).and_then(Value::as_str).map(str::to_string);
        let file = || {
            text(0)
                .as_deref()
                .and_then(path_of)
                .ok_or_else(|| format!("{command} takes a file's URI"))
        };
        match command {
            "dualInput.panel.open" => {
                let file = file()?;
                self.fresh(&file);
                let facts = self.sim.facts.get(&file).ok_or_else(|| {
                    format!("{} isn't open, or its YAML doesn't parse", file.display())
                })?;
                let key = match args.get(1) {
                    Some(Value::String(key)) => key.clone(),
                    Some(at) => {
                        let at: Position = serde_json::from_value(at.clone())
                            .map_err(|_| format!("{command} takes an entry's key or a position"))?;
                        facts
                            .entry_at(at.line as usize)
                            .map(|e| e.key.clone())
                            .ok_or("There's no entry at the cursor")?
                    }
                    None => return Err(format!("{command} takes an entry's key or a position")),
                };
                if facts.entry(&key).is_none() {
                    return Err(format!("{} has no entry `{key}`", file.display()));
                }
                self.run_on(file, key);
                self.send_panel();
            }
            // The cursor settled in the active editor while Run showed.
            "dualInput.panel.follow" => {
                let file = file()?;
                let at: Position = args
                    .get(1)
                    .cloned()
                    .and_then(|at| serde_json::from_value(at).ok())
                    .ok_or_else(|| format!("{command} takes a file's URI and a position"))?;
                self.follow(file, at.line as usize);
            }
            "dualInput.panel.pick" => {
                let file = file()?;
                self.fresh(&file);
                self.sim.last_file = Some(file.clone());
                self.put_panel(PanelState::Picker {
                    file,
                    active: None,
                    ticks: BTreeMap::new(),
                });
                self.send_panel();
            }
            "dualInput.panel.addAircraft" => {
                let file = file()?;
                // The palette offers it in a module too, which has no `aircraft:`.
                if !is_profile(&file) {
                    return Err(format!(
                        "{} isn't an aircraft's profile, so an aircraft can't be added to it",
                        file.display()
                    ));
                }
                self.fresh(&file);
                self.sim.last_file = Some(file.clone());
                self.put_panel(PanelState::Add { file });
                self.send_panel();
            }
            "dualInput.panel.add" => self.add(args.first())?,
            // Typing in Run's field, as running it, is the author at work on its entry, which wins
            // over where the cursor settled before, as a lens does.
            "dualInput.panel.typed" => {
                if let PanelState::Run { field, .. } = &mut self.sim.panel {
                    *field = text(0).unwrap_or_default();
                    self.sim.following = None;
                    self.send_panel();
                }
            }
            "dualInput.panel.run" => self.run(text(0).unwrap_or_default()),
            "dualInput.panel.move" => match &mut self.sim.panel {
                PanelState::Picker { active, .. } => {
                    *active = text(0);
                    self.send_panel();
                }
                PanelState::Inspector(inspecting) => {
                    inspecting.active = text(0);
                    self.send_panel();
                }
                _ => {}
            },
            // The instrument inspector, on the `read:` line from 0 that the lens or the
            // completion item names, or for the MCP server's tool, on a file alone. The lens and
            // the item read the line from the text as it stands, YAML that doesn't parse
            // included, so it's found in the same reading: in the facts of the last text that
            // parsed, it can be another entry's line, whose `read:` a pick would then write.
            "dualInput.panel.inspector" => {
                let file = file()?;
                self.fresh(&file);
                let read = match args.get(1).and_then(Value::as_u64) {
                    Some(line) => {
                        let text = self
                            .text_of(&file)
                            .ok_or_else(|| format!("{} doesn't read", file.display()))?;
                        let read = facts::read_any(&text)
                            .instrument_reads
                            .into_iter()
                            .find(|r| r.line as u64 == line)
                            .ok_or("There's no `read: instrument(` line there")?;
                        Some(read)
                    }
                    None => None,
                };
                self.sim.last_file = Some(file.clone());
                self.put_panel(PanelState::Inspector(Box::new(Inspecting::new(
                    file,
                    read.as_ref(),
                ))));
                self.send_panel();
                self.inspector_panels();
            }
            // An instrument's fields, by its full key, or back to the list of instruments.
            "dualInput.panel.inspect" | "dualInput.panel.instruments" => {
                let key = if command == "dualInput.panel.inspect" {
                    Some(text(0).ok_or("dualInput.panel.inspect takes an instrument's key")?)
                } else {
                    None
                };
                if let PanelState::Inspector(inspecting) = &mut self.sim.panel {
                    inspecting.inspect(key);
                    self.send_panel();
                }
            }
            "dualInput.panel.expand" => {
                let open = args.get(1).and_then(Value::as_bool);
                if let (PanelState::Inspector(inspecting), Some(path), Some(open)) =
                    (&mut self.sim.panel, text(0), open)
                {
                    inspecting.chosen.insert(path, open);
                    self.send_panel();
                }
            }
            "dualInput.panel.showCommon" => {
                let shown = args.first().and_then(Value::as_bool);
                if let (PanelState::Inspector(inspecting), Some(shown)) =
                    (&mut self.sim.panel, shown)
                {
                    inspecting.common = shown;
                    self.send_panel();
                }
            }
            "dualInput.panel.pickField" => self.pick_field(&text(0).unwrap_or_default())?,
            "dualInput.panel.tick" => {
                let groups = self.picker_groups();
                if let (PanelState::Picker { ticks, .. }, Some(row)) =
                    (&mut self.sim.panel, text(0))
                {
                    displays::tick(&groups, &row, ticks);
                }
            }
            "dualInput.panel.write" => self.sync()?,
            "dualInput.panel.leave" => {
                self.put_panel(PanelState::Nothing);
                self.send_panel();
            }
            "dualInput.panel.record" => self.hold_or_send(Held::Tape(tape::command::RECORD)),
            "dualInput.panel.stop" => self.send_tape(tape::command::STOP),
            "dualInput.panel.play" => self.hold_or_send(Held::Tape(tape::command::PLAY)),
            other => return Err(format!("{other} isn't a command this server runs")),
        }
        self.show_sim();
        Ok(())
    }

    /// Puts `panel` in the panel's place. Run leaves its entry's value field in `fields`, and the
    /// entry the cursor settled in during a Run is dropped, so a lens's entry wins over it.
    fn put_panel(&mut self, panel: PanelState) {
        if let PanelState::Run { file, key, field } = std::mem::replace(&mut self.sim.panel, panel)
        {
            self.sim.fields.insert((file, key), field);
        }
        self.sim.following = None;
    }

    /// Shows Run on the entry `key`, its value field as the author last left it there.
    fn run_on(&mut self, file: PathBuf, key: String) {
        self.put_panel(PanelState::Nothing);
        let field = self
            .sim
            .fields
            .remove(&(file.clone(), key.clone()))
            .unwrap_or_default();
        self.sim.last_file = Some(file.clone());
        self.sim.panel = PanelState::Run { file, key, field };
    }

    /// The cursor settled at `line` of `file` while Run showed, so Run follows it to an entry
    /// with a Run lens there: one that writes, in the session's profile or a module it imports.
    /// Any other line keeps the entry Run shows, as a heading's, a blank one, a top-level key's,
    /// or an entry's that writes nothing, so the island never empties as the cursor passes between
    /// entries (user, 2026-12-03).
    fn follow(&mut self, file: PathBuf, line: usize) {
        if !matches!(self.sim.panel, PanelState::Run { .. }) {
            return;
        }
        self.fresh(&file);
        let runs = self.program().is_some_and(|p| p.files.contains(&file));
        let key = self
            .sim
            .facts
            .get(&file)
            .and_then(|f| f.own_entry_at(line))
            .filter(|e| e.writes && runs)
            .map(|e| e.key.clone());
        if let Some(key) = key {
            self.sim.following = Some((file, key));
            self.follow_on();
        }
    }

    /// Moves Run to the entry the cursor settled in once no Run is under way: none held for the
    /// bundle, none sent that the slice hasn't reported, and none on the entry Run shows whose
    /// actions or revert window the slice reports going. A Run then finishes showing on its own
    /// entry, its revert notice included (user, 2026-12-03); a lens that took Run off the entry
    /// left nothing of it to show.
    fn follow_on(&mut self) {
        let held = matches!(self.sim.held, Some((Held::Run(_), _)));
        let shown = match &self.sim.panel {
            PanelState::Run { key, .. } => Some(key.as_str()),
            _ => None,
        };
        let going = self
            .sim
            .ours()
            .and_then(|s| s.last.as_ref())
            .is_some_and(|l| l.going && shown == Some(l.entry.as_str()));
        if held || going || self.sim.awaiting.is_some() {
            return;
        }
        let Some((file, key)) = self.sim.following.take() else {
            return;
        };
        if let PanelState::Run {
            file: on, key: at, ..
        } = &self.sim.panel
            && (on, at) == (&file, &key)
        {
            return;
        }
        self.run_on(file, key);
        self.send_panel();
    }

    /// Runs the panel's entry with the value field's text, while Run can run in its file.
    fn run(&mut self, text: String) {
        let PanelState::Run { file, key, field } = &mut self.sim.panel else {
            return;
        };
        *field = text.clone();
        let (file, key) = (file.clone(), key.clone());
        self.sim.following = None;
        self.send_panel();
        let Some(entry) = self.sim.facts.get(&file).and_then(|f| f.entry(&key)) else {
            return;
        };
        let Some(given) = given(&text, takes(entry.kind)) else {
            return;
        };
        let in_flight = self.sim.ours().is_some_and(|s| s.status.in_flight);
        if !in_flight || !self.runs() {
            return;
        }
        self.hold_or_send(Held::Run(wire::Run { entry: key, given }));
    }

    /// Sends a Run, a Record, or a Play once the core has the bundle of the open text as it
    /// stands. An edit's bundle builds once typing pauses, and one right after the edit would
    /// run, record, or play the bundle from before it, so it waits for the new one, which then
    /// builds at once.
    fn hold_or_send(&mut self, asked: Held) {
        if self.bundle_settled() {
            return self.send_held(asked);
        }
        if self.sim.bundle_due.is_some() {
            self.sim.bundle_due = Some(Instant::now());
        }
        self.sim.held = Some((asked, Instant::now()));
    }

    fn send_held(&mut self, asked: Held) {
        match asked {
            Held::Run(run) => self.send_run(run),
            Held::Tape(command) => self.send_tape(command),
        }
    }

    /// One of `tape`'s commands, only while the recorder's view, from the text as it stands, has
    /// its button on, as the island draws them, since the island's view can trail an edit by the
    /// bundle's build, and the MCP server's tools have no buttons. The island's `Recorder`, in
    /// src/apps/profile-extension/panel/src/recorder.tsx, turns each button on from the same
    /// states, so change both together.
    fn send_tape(&mut self, command: &'static str) {
        let recorder = self.view().recorder;
        // A Play during a recording is a Stop and then a Play, which the core takes as one command.
        // While the open text is unsaved or its save hasn't loaded, Play is off once the recording
        // stops, so only the Stop goes, and the island shows Play off, as after pressing Stop.
        let command = match (command, &recorder) {
            (tape::command::PLAY, Recorder::Recording { plays: false, .. }) => tape::command::STOP,
            _ => command,
        };
        let on = match command {
            tape::command::RECORD => {
                matches!(recorder, Recorder::Empty | Recorder::Recorded { .. })
            }
            tape::command::PLAY => {
                matches!(
                    recorder,
                    Recorder::Recorded { .. } | Recorder::Recording { .. }
                )
            }
            _ => matches!(
                recorder,
                Recorder::Recording { .. }
                    | Recorder::PuttingBack { .. }
                    | Recorder::Playing { .. }
            ),
        };
        if !on {
            return;
        }
        // A Play empties the Sync log before the core hears it, so the rows of its putting back
        // are the log's first, which the view's filter of a playback's catch-up can hide.
        if command == tape::command::PLAY && self.settings.clear_on_play {
            self.sim.log.clear();
            self.show_log();
        }
        self.command(command, &Value::Null);
    }

    /// Whether the core has the bundle of the open text as it stands: nothing waits to build or
    /// is building, the socket has the newest bundle, and `authoring` has loaded it, or refused
    /// one, which a Run then hears again.
    fn bundle_settled(&self) -> bool {
        if self.sim.bundle_due.is_some() || self.sim.building || self.sim.sent != self.bundle_key()
        {
            return false;
        }
        match (self.sim.ours().map(|s| &s.status.bundle), &self.sim.built) {
            (Some(BundleState::Loaded { hash }), Some(Ok(built))) => *hash == built.hash,
            (Some(BundleState::Loaded { .. }), _) => false,
            _ => true,
        }
    }

    /// Sends what's held once the core has the bundle of the text as it stands, or once it has
    /// waited `HOLD_AT_MOST`.
    fn release_held(&mut self) {
        let Some((_, at)) = &self.sim.held else {
            return;
        };
        if (self.bundle_settled() || at.elapsed() >= HOLD_AT_MOST)
            && let Some((asked, _)) = self.sim.held.take()
        {
            self.send_held(asked);
        }
    }

    fn send_run(&mut self, asked: wire::Run) {
        // The Sync log notes the local change state sync reads after it.
        let preview = self
            .sim
            .ours()
            .and_then(|s| s.run.as_ref())
            .filter(|r| r.entry == asked.entry)
            .map(|r| r.preview.clone());
        self.sim
            .log
            .ran(&asked.entry, Instant::now(), preview.as_ref());
        self.sim.ran = preview;
        self.sim.awaiting = self
            .sim
            .ours()
            .map(|s| s.last.as_ref().map_or(0, |l| l.run));
        self.command(command::RUN, &asked);
    }

    /// The picker's groups, from the panels the slice lists and the picker's file's `displays`.
    fn picker_groups(&self) -> Vec<super::view::PickerGroup> {
        let PanelState::Picker { file, ticks, .. } = &self.sim.panel else {
            return Vec::new();
        };
        let panels = self.sim.ours().map_or(&[][..], |s| &s.panels[..]);
        let named = self
            .sim
            .facts
            .get(file)
            .map(Facts::displays_named)
            .unwrap_or_default();
        displays::groups(panels, &named, ticks)
    }

    /// The picker's Sync: the ticked rows written into the file's `displays`, through the editor,
    /// and the picker left.
    fn sync(&mut self) -> Result<(), String> {
        let PanelState::Picker { file, .. } = &self.sim.panel else {
            return Ok(());
        };
        let file = file.clone();
        self.fresh(&file);
        let text = self
            .text_of(&file)
            .ok_or_else(|| format!("couldn't read {}", file.display()))?;
        let listed = self
            .sim
            .facts
            .get(&file)
            .and_then(|f| f.displays.clone())
            .map(|(_, d)| d)
            .unwrap_or_default();
        let named: Vec<String> = listed.iter().map(|d| d.name.clone()).collect();
        let picked = displays::written(&self.picker_groups(), &named);
        let written = displays::scoped(picked, &listed);
        if let Some(edit) = displays::edit(&text, &written)? {
            self.apply_edit(&file, &text, vec![edit], "Sync displays")?;
        }
        self.put_panel(PanelState::Nothing);
        self.send_panel();
        Ok(())
    }

    /// The inspector's pick: the field's `instrument()`, with `'string'` for text and the line's
    /// `.fallback()` when the field reads its kind, in place of the value of the `read:` line the
    /// inspector opened on, through the editor, and the island left.
    fn pick_field(&mut self, path: &str) -> Result<(), String> {
        let PanelState::Inspector(inspecting) = &self.sim.panel else {
            return Ok(());
        };
        let (file, entry, instrument) = (
            inspecting.file.clone(),
            inspecting.entry.clone(),
            inspecting.instrument.clone(),
        );
        let entry =
            entry.ok_or("the inspector opened on no `read:` line, so a pick has nowhere to go")?;
        let instrument = instrument.ok_or("no instrument's fields show to pick from")?;
        self.fresh(&file);
        let text = self
            .text_of(&file)
            .ok_or_else(|| format!("couldn't read {}", file.display()))?;
        let read = self
            .sim
            .facts
            .get(&file)
            .and_then(|f| f.instrument_reads.iter().find(|r| r.entry == entry))
            .cloned()
            .ok_or_else(|| format!("`{entry}` has no `read: instrument(` line to write into"))?;
        let ours = self.sim.ours();
        let panels = ours.map_or(&[][..], |s| &s.panels[..]);
        let fields = ours.and_then(|s| s.fields.as_ref());
        let name = inspector::picked(panels, &instrument, path, fields, read.fallback.as_ref())
            .ok_or_else(|| format!("`{path}` isn't a field the inspector lists"))?;
        if let Some(edit) = inspector::edit(&text, &read, &name)? {
            self.apply_edit(&file, &text, vec![edit], "Pick from the cockpit")?;
        }
        self.put_panel(PanelState::Nothing);
        self.send_panel();
        Ok(())
    }

    /// Add's write: the loaded aircraft's preset's path or its folder into the variant the author
    /// named, through the editor, and the island left. A path the profile already names, and a
    /// preset into the variant that already covers it through its folder, write nothing, since
    /// the island offers neither.
    fn add(&mut self, adding: Option<&Value>) -> Result<(), String> {
        #[derive(Deserialize)]
        struct Adding {
            what: String,
            id: String,
        }
        let PanelState::Add { file } = &self.sim.panel else {
            return Ok(());
        };
        let file = file.clone();
        let adding: Adding = adding
            .cloned()
            .and_then(|a| serde_json::from_value(a).ok())
            .ok_or("dualInput.panel.add takes what to add and the variant's ID")?;
        let id = adding.id.trim().to_string();
        if !profile_engine::is_variant_id(&id) {
            return Err(format!(
                "`{id}` isn't a variant ID, which starts with a letter or _"
            ));
        }
        let loaded = self
            .sim
            .ours()
            .and_then(|s| s.status.aircraft.clone())
            .ok_or("no aircraft is loaded to add")?;
        let path = match adding.what.as_str() {
            "preset" if loaded.contains('/') => loaded.clone(),
            "folder" => variants::folder_of(&loaded).to_string(),
            other => {
                return Err(format!(
                    "`{other}` isn't what Add adds: a preset or a folder"
                ));
            }
        };
        self.fresh(&file);
        let text = self
            .text_of(&file)
            .ok_or_else(|| format!("couldn't read {}", file.display()))?;
        let named = self
            .sim
            .facts
            .get(&file)
            .and_then(|f| f.variants.as_ref())
            .map(|(_, v)| v.clone())
            .unwrap_or_default();
        if !variants::gains_nothing(&named, &loaded, &path, &id)
            && let Some(edit) = variants::edit(&text, &path, &id)?
        {
            self.apply_edit(&file, &text, vec![edit], "Add this aircraft")?;
        }
        self.put_panel(PanelState::Nothing);
        self.send_panel();
        Ok(())
    }

    /// Asks the editor to make `edits` to `file`, whose text is `text`, as one change, which one
    /// undo takes back.
    pub(super) fn apply_edit(
        &mut self,
        file: &Path,
        text: &str,
        edits: Vec<Edit>,
        label: &str,
    ) -> Result<(), String> {
        if !self.sim.apply {
            return Err(format!(
                "this editor takes no edit from its language server, so {label} can't write"
            ));
        }
        let lines = Lines::new(text);
        let edits: Vec<Value> = edits
            .iter()
            .map(|e| json!({ "range": lines.range(e.range), "newText": e.text }))
            .collect();
        self.sim.requests += 1;
        let id = RequestId::from(format!("applyEdit-{}", self.sim.requests));
        let params = json!({
            "label": label,
            "edit": { "changes": { uri_of(file): edits } },
        });
        self.send(Request::new(id, "workspace/applyEdit".into(), params).into());
        Ok(())
    }
}

/// Whether `file` is an aircraft's profile, under `profiles/aircraft/`, the only kind of file
/// with `aircraft:`, and so the only kind an aircraft can be added to.
fn is_profile(file: &Path) -> bool {
    locate(file).is_some_and(|(_, rel)| rel.starts_with("aircraft/"))
}

/// What the aircraft `slice` says is loaded is to a file.
enum Loaded<'a> {
    /// Nothing the file says: no aircraft is loaded, or the file isn't a profile, as a module any
    /// aircraft's profile may import.
    Unknown,
    /// The profile's variants that cover it, the most specific first.
    Carried(Vec<&'a str>),
    /// None of the profile's variants covers it.
    Other,
}

fn loaded<'a>(file: &Path, facts: &'a Facts, slice: &AuthoringSlice) -> Loaded<'a> {
    let Some(path) = slice
        .status
        .aircraft
        .as_deref()
        .filter(|_| is_profile(file))
    else {
        return Loaded::Unknown;
    };
    let named = facts.variants.as_ref().map_or(&[][..], |(_, v)| &v[..]);
    let each = named.iter().map(|(id, p)| (id.as_str(), p.as_slice()));
    let carried: Vec<&str> = profile_engine::carried(each, path)
        .into_iter()
        .map(|c| c.id)
        .collect();
    if carried.is_empty() {
        Loaded::Other
    } else {
        Loaded::Carried(carried)
    }
}

/// Whether the entry that holds `line`, from 0, loads in an aircraft that carries the variants
/// `carried`: one whose `variants` apply there, or one with none, which is every variant's.
fn entry_loads(facts: &Facts, line: usize, carried: &[&str]) -> bool {
    facts
        .entry_at(line)
        .is_none_or(|e| profile_engine::applies(&e.variants, carried))
}
/// The boxes of one file's watch lines, from the slice.
fn boxes(slice: &AuthoringSlice, facts: &Facts) -> Vec<LineBox> {
    // The slice comes up to 20 times a second, each time with every name the open files watch.
    let got: BTreeMap<&str, &Got> = slice
        .names
        .iter()
        .map(|n| (n.name.as_str(), &n.got))
        .collect();
    facts
        .watches
        .iter()
        .filter_map(|w| {
            let (text, kind) = box_text(got.get(w.text.as_str())?, &w.name)?;
            Some(LineBox {
                line: w.line,
                text,
                kind,
            })
        })
        .collect()
}

fn got<'s>(slice: &'s AuthoringSlice, name: &str) -> Option<&'s Got> {
    slice.names.iter().find(|n| n.name == name).map(|n| &n.got)
}

fn takes(kind: EntryKind) -> Takes {
    match kind {
        EntryKind::State => Takes::Value,
        EntryKind::Counting => Takes::Steps,
        EntryKind::Event => Takes::Event,
    }
}

/// What the panel's view is made from.
pub(crate) struct Inputs<'a> {
    /// The socket, if there is one, with the core's slice `core` once it came.
    pub(crate) socket: Option<Option<&'a CoreSlice>>,
    pub(crate) slice: Option<&'a AuthoringSlice>,
    /// Whether the panel's file is the session's profile or a module it imports.
    pub(crate) runs: bool,
    pub(crate) built: Option<&'a Result<Bundle, Failure>>,
    /// The recorder's slice.
    pub(crate) tape: Option<&'a TapeSlice>,
    /// The hash of the session's profile's bundle in the local folder, as last read.
    pub(crate) written: Option<&'a str>,
    pub(crate) panel: &'a PanelState,
    /// The panel's file's facts and its path from `profiles/`.
    pub(crate) facts: Option<&'a Facts>,
    pub(crate) rel: Option<String>,
    /// The profile whose build the status island shows, or none to show no build.
    pub(crate) saved: Option<Saved<'a>>,
    /// The MCP server's island.
    pub(crate) mcp: &'a Mcp,
}

/// The profile whose build the status island shows, as the server last knew its builds.
pub(crate) struct Saved<'a> {
    /// The hash of its bundle in the local folder.
    pub(crate) hash: Option<&'a str>,
    /// Its last build's count of errors.
    pub(crate) errors: usize,
    /// When its bundle in the local folder was built, as an ISO time.
    pub(crate) built_at: Option<&'a str>,
    /// Whether a build of it is running.
    pub(crate) building: bool,
    /// Whether it's the profile the session flies.
    pub(crate) session: bool,
}

/// Whether the core is of this release and its slice for this client has come, which is when
/// `authoring` serves this client.
fn same_release(i: &Inputs) -> bool {
    i.slice.is_some() && matches!(i.socket, Some(Some(core)) if core.version == messages::VERSION)
}

/// The panel's view. Run and the picker show only in the session's flight, in a file of its
/// profile, and otherwise the status line says why nothing does.
pub(crate) fn panel_view(i: &Inputs) -> ServerView {
    let none = AuthoringSlice::default();
    let slice = i.slice.unwrap_or(&none);
    let s = &slice.status;
    let status = match i.socket {
        None => Status::NotRunning,
        Some(Some(core)) if core.version != messages::VERSION => Status::OtherRelease {
            extension: messages::VERSION.into(),
            dual_input: core.version.clone(),
            update: behind(messages::VERSION, &core.version),
        },
        Some(_) if !s.session => Status::NoSession,
        Some(_) if !s.in_flight => Status::NotInFlight,
        Some(_) if s.uncovered => Status::NoProfile {
            title: s
                .title
                .clone()
                .or_else(|| s.aircraft.clone())
                .unwrap_or_default(),
            crew: s.crew,
        },
        Some(_) => Status::InFlight {
            aircraft: s
                .profile
                .as_ref()
                .map(|p| format!("{} {}", p.maker, p.name))
                .or_else(|| s.aircraft.clone())
                .unwrap_or_default(),
            runs: i.runs,
            crew: s.crew,
        },
    };
    let shows = matches!(status, Status::InFlight { runs: true, .. });
    let differs = matches!((i.built, &s.profile), (Some(Ok(b)), Some(p)) if b.hash != p.hash);
    // A Run of unsaved edits runs on this PC alone, since each crewmate's state sync writes with
    // the bundle the session pinned.
    let unpinned = s.crew && differs;
    // A bundle the local folder holds that the session hasn't loaded yet is a save on its way,
    // which the recorder waits for in silence, rather than asking for a save just made. Text that
    // doesn't build isn't the pinned bundle either, and counting it as unsaved keeps the
    // recorder's line from coming and going as the text breaks and mends while you type.
    let saving = matches!((i.built, i.written), (Some(Ok(b)), Some(w)) if b.hash == w);
    let unsaved = (differs && !saving) || matches!(i.built, Some(Err(_)));
    let recorder = recorder(&status, i.tape, unsaved, differs && saving);
    let body = match (shows, i.panel, i.facts) {
        (true, PanelState::Run { key, field, .. }, Some(facts)) => {
            run_view(i, slice, facts, key, field).map_or(Body::Nothing, |run| Body::Run { run })
        }
        // Adding an aircraft works in any profile, with a session or without one, so it shows
        // whatever the status line says, while an aircraft is loaded in a flight; but only while
        // the core is of this release, since the slice's facts come from `authoring`.
        (_, PanelState::Add { .. }, facts) if same_release(i) => match (&s.aircraft, &s.title) {
            (Some(path), Some(title)) => {
                let named = facts
                    .and_then(|f| f.variants.as_ref())
                    .map_or(&[][..], |(_, v)| &v[..]);
                Body::Add {
                    add: variants::view(title, path, named),
                }
            }
            _ => Body::Nothing,
        },
        (true, PanelState::Picker { active, ticks, .. }, facts) => {
            let named = facts.map(Facts::displays_named).unwrap_or_default();
            Body::Picker {
                picker: PickerView {
                    groups: displays::groups(&slice.panels, &named, ticks),
                    active: active.clone().unwrap_or_default(),
                },
            }
        }
        (true, PanelState::Inspector(inspecting), _) => Body::Inspector {
            inspector: inspecting.view(&slice.panels, slice.fields.as_ref()),
        },
        _ => Body::Nothing,
    };
    // The sim runs the bundle the session pinned, which the island compares only in the session's
    // own profile, since another aircraft's profile is never in the sim; between two loads, as
    // through a save's reload, it runs none, which an empty hash says.
    let build = i.saved.as_ref().map(|saved| {
        let sim = (saved.session && matches!(status, Status::InFlight { .. })).then(|| {
            s.profile
                .as_ref()
                .map_or_else(String::new, |p| p.hash.clone())
        });
        let why = match (saved.hash, &sim) {
            (Some(hash), Some(sim)) if hash != sim && saved.errors == 0 => not_loaded(i, s, hash),
            _ => None,
        };
        BuildView {
            hash: saved.hash.map(str::to_string),
            errors: saved.errors,
            built_at: saved.built_at.map(str::to_string),
            building: saved.building,
            sim,
            why,
        }
    });
    ServerView {
        status,
        unpinned,
        body,
        recorder,
        build,
        mcp: i.mcp.clone(),
    }
}

/// Why the sim runs another bundle than `hash`, the session's profile's in the local folder, where
/// Dual Input knows. The core never offers a bundle that covers none of the loaded aircraft, and
/// never loads one its profile engine can't read, which `authoring` reports of the open text, so
/// both are known only while the open text is the bundle in the local folder. A core of another
/// build may read a bundle as the builder does, and may not, so its build comes last.
fn not_loaded(i: &Inputs, s: &wire::Status, hash: &str) -> Option<NotLoaded> {
    if let Some(Ok(open)) = i.built
        && open.hash == hash
    {
        if let Some(aircraft) = &s.aircraft
            && !profile_engine::covers(&open.covers, aircraft)
        {
            return Some(NotLoaded::Uncovered {
                aircraft: s.title.clone().unwrap_or_else(|| aircraft.clone()),
            });
        }
        if let BundleState::Refused { why } = &s.bundle
            && let Some(error) = first_error(why)
        {
            return Some(NotLoaded::Unreadable { error });
        }
    }
    match i.socket {
        Some(Some(core)) if core.hash != messages::HASH => Some(NotLoaded::OtherBuild {
            version: core.version.clone(),
        }),
        _ => None,
    }
}

/// The first error of a profile engine's report in `authoring`'s refusal of a bundle, as
/// "the bundle doesn't read: bundle.yaml:270:42: error name-kind: `O` isn't a name", whose place is
/// a line of the bundle rather than of a file the author has, so the island gives the words alone.
/// A refusal without one, as for a profile the session doesn't fly, gives none, since it says
/// nothing of whether the core's loader read the bundle. `Diagnostic`'s `Display` in
/// src/engines/profile-engine/src/report.rs writes each error in this form, so change both
/// together.
fn first_error(why: &str) -> Option<String> {
    why.lines().find_map(|line| {
        let (_, finding) = line.split_once(": error ")?;
        let (_, words) = finding.split_once(": ")?;
        Some(words.trim().to_string())
    })
}

/// How long a save the sim doesn't run yet reads as loading, after which the build's reason
/// shows. `LOADING_MS` in src/apps/profile-extension/src/build-state.ts is the status island's same
/// 10s, so change both together.
const LOADING: Duration = Duration::from_secs(10);

/// Whether the session runs a profile's bundle in the local folder, as the status island says it,
/// for the MCP server's tools: `yes`; `loading` while a save builds, which the island calls
/// Building, and for `LOADING` after the build; `no`, with why where Dual Input knows; or null
/// outside the session's flight, for a profile the session doesn't fly, and after a build that
/// failed, whose problems say more.
pub(super) fn in_sim(build: Option<&BuildView>, now: SystemTime) -> (Value, Value) {
    if build.is_some_and(|b| b.building && b.sim.is_some()) {
        return (json!("loading"), Value::Null);
    }
    let Some(build) = build.filter(|b| b.errors == 0) else {
        return (Value::Null, Value::Null);
    };
    let (Some(hash), Some(sim)) = (&build.hash, &build.sim) else {
        return (Value::Null, Value::Null);
    };
    if hash == sim {
        return (json!("yes"), Value::Null);
    }
    let built = build.built_at.as_deref().and_then(crate::utc_secs);
    let until = built.map(|secs| UNIX_EPOCH + Duration::from_secs(secs) + LOADING);
    if until.is_some_and(|until| now < until) {
        return (json!("loading"), Value::Null);
    }
    let why = serde_json::to_value(&build.why).expect("a reason should encode");
    (json!("no"), why)
}

/// The recorder's island: what `tape` runs, or else why it can't act, which is the core's to say
/// but for the open text being unsaved, which only `serve` can tell, or loading, as `saving` says
/// of a save the session hasn't loaded yet (record/areas/profiles/05-the-recorder.md, "When the
/// recorder works").
fn recorder(status: &Status, tape: Option<&TapeSlice>, unsaved: bool, saving: bool) -> Recorder {
    let length = tape.and_then(|t| match t.state {
        TapeState::Recorded { length_ms } => Some(length_ms),
        _ => None,
    });
    let off = |why| Recorder::Off {
        why,
        length_ms: length,
    };
    let Status::InFlight { crew, .. } = status else {
        return off(RecorderOff::NoFlight);
    };
    if let Some(t) = tape {
        match t.state {
            TapeState::Recording { elapsed_ms } => {
                return Recorder::Recording {
                    elapsed_ms,
                    plays: !unsaved && !saving,
                };
            }
            TapeState::Restoring { length_ms } => return Recorder::PuttingBack { length_ms },
            TapeState::Playing { at_ms, length_ms } => {
                return Recorder::Playing { at_ms, length_ms };
            }
            TapeState::Empty | TapeState::Recorded { .. } => {}
        }
    }
    let why = match tape.and_then(|t| t.off) {
        _ if *crew => Some(RecorderOff::Crew),
        // The status line says "In a flight" from the flight's start, so under it the core's "no
        // flight" can only be preflight, which the island says itself.
        Some(TapeOff::NoFlight) => Some(RecorderOff::Preflight),
        Some(TapeOff::Crew) => Some(RecorderOff::Crew),
        Some(TapeOff::Loading) => Some(RecorderOff::Loading),
        None if unsaved => Some(RecorderOff::Unsaved),
        None if saving => Some(RecorderOff::Loading),
        None => None,
    };
    match (why, length, tape) {
        (Some(why), ..) => off(why),
        (None, Some(length_ms), Some(t)) => Recorder::Recorded {
            length_ms,
            stopped: t.stopped.as_ref().map(stopped),
        },
        _ => Recorder::Empty,
    }
}

fn stopped(s: &TapeStopped) -> Stopped {
    Stopped {
        what: match s.what {
            tape::Stopping::Recording => Stopping::Recording,
            tape::Stopping::Playback => Stopping::Playback,
        },
        by: match &s.by {
            tape::StoppedBy::Reload => StoppedBy::Reload,
            tape::StoppedBy::Joined { name } => StoppedBy::Joined { who: name.clone() },
        },
    }
}

fn run_view(
    i: &Inputs,
    slice: &AuthoringSlice,
    facts: &Facts,
    key: &str,
    field: &str,
) -> Option<RunView> {
    let entry = facts.entry(key)?;
    let watches: Vec<_> = facts.watches.iter().filter(|w| w.entry == key).collect();
    let live = watches
        .iter()
        .filter_map(|w| reading(got(slice, &w.text)?, &w.name, w.of.as_deref()))
        .collect();
    let state = slice.run.as_ref().filter(|r| r.entry == key);
    let seen = match state.map(|r| &r.seen) {
        Some(wire::Seen::Many) => Seen::Many,
        Some(wire::Seen::Values { values }) => Seen::Values(values.iter().map(typed).collect()),
        None => Seen::Values(Vec::new()),
    };
    let place = i
        .rel
        .as_ref()
        .map(|rel| format!("{rel}:{}:{}", entry.line + 1, entry.column + 1))
        .unwrap_or_default();
    let preview = match (i.built, state.map(|r| &r.preview)) {
        // A Run of text that doesn't build refuses, and the panel shows the build's first error.
        (Some(Err(f)), _) => Preview::Error {
            message: f.message.clone(),
            place: f.place.clone(),
        },
        (_, Some(wire::Preview::Sends { actions })) => Preview::Sends {
            actions: actions.iter().map(action).collect(),
        },
        (_, Some(wire::Preview::Refused { why })) => Preview::Error {
            message: sentence(why),
            place,
        },
        _ => Preview::Waiting,
    };
    let refused = (entry.pilot_flying && !slice.status.flying).then(|| Refusal::PilotFlyingOnly {
        pilot_flying: slice
            .status
            .pilot_flying
            .clone()
            .unwrap_or_else(|| "The pilot flying".into()),
    });
    let name = watches.first().map(|w| &w.name);
    let revert = slice
        .last
        .as_ref()
        .filter(|l| l.entry == key)
        .and_then(|l| match (&l.outcome, name) {
            (Outcome::Reverted { to, after_ms }, Some(name)) => Some(Revert {
                to: shown(to, name),
                after_ms: *after_ms,
            }),
            _ => None,
        });
    Some(RunView {
        name: entry.name.clone(),
        key: key.to_string(),
        takes: takes(entry.kind),
        live,
        field: field.to_string(),
        seen,
        preview,
        refused,
        revert,
    })
}

/// `authoring`'s words, which run on after a colon, as a sentence of their own.
fn sentence(words: &str) -> String {
    let mut chars = words.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().chain(chars).collect(),
        None => String::new(),
    }
}

/// The side whose release is older, which updates.
fn behind(extension: &str, dual_input: &str) -> Update {
    match older(extension, dual_input) {
        Older::Mine => Update::Extension,
        Older::Theirs => Update::DualInput,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_older_release_updates() {
        assert_eq!(behind("0.3.2", "0.4.0"), Update::Extension);
        assert_eq!(behind("0.4.0", "0.3.2"), Update::DualInput);
    }
}
