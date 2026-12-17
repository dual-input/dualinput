//! Authoring, the feature that serves the profile extension's language server, `serve`, which
//! connects to the author's own core as a client: live values on the open files' `read:` and
//! `on:` lines, Run, which writes one entry with a value the author types, the display picker's
//! and the instrument inspector's list of panels and their outline in the sim, and the
//! inspector's walk of one instrument (record/areas/profiles/04-the-extension-in-the-sim.md).
//!
//! It serves every `serve` whose `hello` carries this core's version at once, a VS Code
//! window's and each MCP server's, each with a `Live` of its own and a slice built for it, and
//! acts on what each last sent while this pilot is in a session's flight
//! (record/areas/profiles/08-the-mcp-server.md, "`authoring` serves several clients"). It
//! watches through sim variables, and writes through a sync engine for each client loaded from
//! that client's text, one that runs only the writes it's asked for, so a Run takes the route a
//! synced write takes, and only state sync puts back a change the pilot flying owns.

mod inspecting;
mod live;
mod names;
mod paths;

use std::collections::BTreeMap;

use clients::{ClientJoined, ClientLeft, Clients, ClientsUnit, Sender, To};
use kernel::{Cx, Handle, JobId, Registry, TimerId, View};
use messages::authoring::{
    self as wire, AuthoringSlice, CockpitPanel, Fields, FromInspector, INSPECTOR, NAME, OUTLINE,
    Open, OpenBundle, OpenName, Outcome, Panel, RunResult, RunState, SessionProfile, Status, Walk,
    Walks, Watched, command,
};
use messages::clients::component::{PANEL_BRIDGE, PROFILE_EXTENSION};
use messages::profiles::PIN;
use messages::sync::Value;
use profile_engine::{Name, key_names};
use profile_loader::{ProfileLoaded, Profiles};
use session::{FlightChanged, Session, SessionEnded, SessionStarted};
use sim_service::{
    ANNOUNCE_EVERY, AircraftChanged, SimAwareness, SimCx, SimEvent, SimService, SimUnit,
};
use sim_variables::{VariablesEvent, VariablesUnit};

use crate::live::Live;
use crate::paths::Paths;

/// Authoring's state.
#[derive(Default)]
pub struct Authoring {
    /// Each `profile-extension` client, by its socket.
    clients: BTreeMap<u64, Client>,
    /// Whether `outline`'s rule gives the module to every cockpit panel, as `clients` last heard.
    outlining: bool,
    /// What authoring watches and runs for each client it serves in this pilot's flight, by the
    /// client's socket.
    live: BTreeMap<u64, Live>,
    /// The sim's frames, which carry on each `Live`'s Run, held while any `Live` runs. Authoring
    /// has one connection to the sim, and closing it ends every subscription on it, so one
    /// subscription serves them all, and the connection closes with the last `Live`.
    frames: Option<Handle>,
    /// Each open cockpit panel, which the slice reads here, since a slice can't read `clients`.
    panels: Vec<PanelSeen>,
    /// The wait after authoring's latest recall of every cockpit panel, while the panels told
    /// `none` before it may still be coming back.
    recalling: Option<TimerId>,
    /// How many Runs the clients have sent, which numbers each.
    runs: u32,
    /// How many `Live`s authoring has started, which numbers each, so a walk's list reaches the
    /// client that asked for it.
    lives: u32,
    /// The walks each panel's `inspector` module was last told, by the panel's socket.
    walking: BTreeMap<u64, Vec<Walk>>,
    /// The check of each `O()` name a client names, which belongs to the aircraft, so every client
    /// shares it.
    paths: Paths,
}

/// A `profile-extension` client, and the last `authoring.open` and `authoring.panel` it sent,
/// which it keeps for its socket's life, so a session that starts after it connected starts
/// from them.
struct Client {
    /// The version its `hello` carries.
    version: String,
    names: Vec<OpenName>,
    bundle: Option<OpenBundle>,
    panel: Panel,
    /// Its last Run's result, whose `going` the slice reads from the client's `Live` as it's built.
    last: Option<RunResult>,
}

impl Client {
    fn served(&self) -> bool {
        self.version == messages::VERSION
    }
}

/// An open cockpit panel, as its `hello` names it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct PanelSeen {
    pub(crate) socket: u64,
    pub(crate) name: Option<String>,
    pub(crate) instruments: Vec<String>,
}

/// Registers authoring. Register it after sim variables, which its `on_variables` registers
/// with.
pub fn register(r: &mut Registry) {
    let mut me = r.unit::<Authoring>(NAME);
    me.on::<ClientJoined>(Authoring::joined)
        .on::<ClientLeft>(Authoring::left)
        .on::<FlightChanged>(|me, _, cx| me.refresh(cx))
        .on::<AircraftChanged>(Authoring::aircraft_changed)
        .on::<SessionStarted>(|me, _, cx| me.refresh(cx))
        .on::<SessionEnded>(|me, _, cx| me.refresh(cx))
        .on::<ProfileLoaded>(Authoring::profile_loaded)
        .on_sim(Authoring::on_sim)
        .on_variables(Authoring::on_variables)
        .command_from(command::OPEN, Authoring::open)
        .command_from(command::PANEL, Authoring::panel)
        .command_from(command::RUN, Authoring::run)
        // An author's tool needs no panel to exist, so a cockpit with none raises no trouble
        // for it.
        .panel_module(OUTLINE, Authoring::outline_rule, |_| false)
        .panel_module(INSPECTOR, Authoring::outline_rule, |_| false)
        .client_messages(INSPECTOR, Authoring::inspected)
        .client_state_for(NAME, Authoring::slice);
}

impl Authoring {
    /// Whether any client is served: one whose `hello` carries the core's version.
    fn serving(&self) -> bool {
        self.clients.values().any(Client::served)
    }

    /// The rule of `outline` and `inspector` both: every instrument of every cockpit panel while a
    /// client is served, so every panel stays, by decision 011's own rule, and the display picker
    /// and the instrument inspector list them all, and the inspector can walk any of them
    /// (record/areas/profiles/04-the-extension-in-the-sim.md, "Every panel stays while the
    /// extension is connected").
    fn outline_rule(view: &View, instruments: &[String]) -> Vec<String> {
        if view.read::<Authoring>().serving() {
            instruments.to_vec()
        } else {
            Vec::new()
        }
    }

    fn joined(me: &mut Authoring, joined: &ClientJoined, cx: &mut Cx) {
        if joined.component == PANEL_BRIDGE {
            me.panels_changed(cx);
            me.send_walks(cx);
            return;
        }
        if joined.component != PROFILE_EXTENSION {
            return;
        }
        if joined.version != messages::VERSION {
            tracing::info!(
                socket = joined.socket,
                version = joined.version,
                "a profile extension of another release connected, so authoring doesn't serve it"
            );
        }
        me.clients.insert(
            joined.socket,
            Client {
                version: joined.version.clone(),
                names: Vec::new(),
                bundle: None,
                panel: Panel::Nothing,
                last: None,
            },
        );
        me.refresh(cx);
    }

    fn left(me: &mut Authoring, left: &ClientLeft, cx: &mut Cx) {
        if left.component == PANEL_BRIDGE {
            me.panels_changed(cx);
            me.walking.remove(&left.socket);
            for live in me.live.values_mut() {
                live.panel_left(left.socket);
            }
            me.send_walks(cx);
            return;
        }
        if me.clients.remove(&left.socket).is_some() {
            me.refresh(cx);
        }
    }

    /// This pilot's aircraft changed, and its components with it, so every `O()` path a client
    /// names is checked again.
    fn aircraft_changed(me: &mut Authoring, _: &AircraftChanged, cx: &mut Cx) {
        me.paths.reset(cx);
        for live in me.live.values_mut() {
            live.recheck();
        }
        me.check_paths(cx);
    }

    /// Hands the next check of `O()` paths every name a client named since the last, and starts
    /// it when none is running. Each handler that calls into a `Live` ends here.
    fn check_paths(&mut self, cx: &Cx) {
        for live in self.live.values_mut() {
            for name in live.take_wants() {
                self.paths.want(&name);
            }
        }
        self.paths.start(cx);
    }

    fn panels_changed(&mut self, cx: &Cx) {
        self.panels = cx
            .read::<Clients>()
            .cockpit_panels()
            .map(|p| PanelSeen {
                socket: p.socket,
                name: p.name.map(str::to_string),
                instruments: p.instruments.to_vec(),
            })
            .collect();
    }

    /// Brings `clients`' rule for `outline` and what authoring watches and runs up to date with
    /// the clients, the session, and this pilot's flight. Every change of those ends here.
    fn refresh(&mut self, cx: &mut Cx) {
        let serving = self.serving();
        if serving != self.outlining {
            self.outlining = serving;
            tracing::info!(
                outlining = self.outlining,
                "authoring's rule for every cockpit panel changed"
            );
            clients::panel_rules_changed(cx);
            // A panel told `none` as the profile loaded closed its socket, and comes back on the
            // announcement's new count, which `unheld` gives one announcement period.
            if self.outlining && cx.read::<Session>().held() {
                sim_service::recall_panels(cx);
                if let Some(timer) = self.recalling.take() {
                    cx.cancel_timer(timer);
                }
                self.recalling = Some(cx.timer(ANNOUNCE_EVERY, |me: &mut Authoring, _, _| {
                    me.recalling = None;
                }));
            }
        }
        let session = cx.read::<Session>();
        let in_flight = session.me().is_some_and(|me| session.in_flight(&me));
        let wanted: Vec<u64> = if in_flight {
            self.clients
                .iter()
                .filter(|(_, c)| c.served())
                .map(|(&socket, _)| socket)
                .collect()
        } else {
            Vec::new()
        };
        let gone: Vec<u64> = self
            .live
            .keys()
            .filter(|s| !wanted.contains(s))
            .copied()
            .collect();
        for socket in gone {
            if let Some(live) = self.live.remove(&socket) {
                tracing::info!(socket, "authoring stops serving a profile extension");
                live.end(cx);
            }
        }
        for socket in wanted {
            if self.live.contains_key(&socket) {
                continue;
            }
            let Some(client) = self.clients.get(&socket) else {
                continue;
            };
            tracing::info!(socket, "authoring serves a profile extension in the flight");
            self.lives += 1;
            let mut live = Live::start(&client.names, self.lives, cx);
            live.load(client.bundle.clone(), cx);
            live.panel(client.panel.clone(), &self.panels, cx);
            live.wrong_names(self.paths.wrong());
            self.live.insert(socket, live);
        }
        match (self.live.is_empty(), self.frames) {
            (false, None) => self.frames = Some(cx.sim().frames()),
            (true, Some(_)) => {
                // Closing the connection would drop a round's read, so the round ends first,
                // putting back what each made-up path held.
                self.paths.reset(cx);
                self.frames = None;
                cx.sim().close();
                // The connection took the made-up paths' definitions with it, and a check in the next
                // session that wrote through one would leave every name unchecked.
                self.paths.lost();
            }
            _ => {}
        }
        self.send_walks(cx);
    }

    /// Tells each panel's `inspector` module the walks its instruments' inspectors ask for, where
    /// they changed, every client's at once, since each message replaces the walks before it.
    fn send_walks(&mut self, cx: &Cx) {
        let mut wanted: BTreeMap<u64, Vec<Walk>> = BTreeMap::new();
        for live in self.live.values() {
            if let Some((socket, walk)) = live.walk(&self.panels) {
                wanted.entry(socket).or_default().push(walk);
            }
        }
        for (socket, walks) in inspecting::told(&self.walking, &wanted) {
            clients::send(cx, To::Socket(socket), INSPECTOR, &Walks { walks });
        }
        self.walking = wanted;
    }

    /// What a panel's `inspector` module says: that it started, so it hears its walks again, since
    /// one sent before it started went unheard, or a walk's list.
    fn inspected(me: &mut Authoring, from: Sender, body: FromInspector, cx: &mut Cx) {
        match body {
            FromInspector::Started => {
                me.walking.remove(&from.socket);
                me.send_walks(cx);
            }
            FromInspector::Walked {
                number,
                instrument,
                list,
            } => {
                for live in me.live.values_mut() {
                    live.walked(from.socket, number, instrument.clone(), list.clone());
                }
            }
        }
    }

    /// The client that sent a command, when it's a `profile-extension` of this core's release.
    fn ours(&mut self, from: &Sender) -> Result<&mut Client, String> {
        if from.component != PROFILE_EXTENSION {
            return Err(
                "only the profile extension's language server sends authoring's commands".into(),
            );
        }
        let client = self
            .clients
            .get_mut(&from.socket)
            .ok_or("authoring hasn't heard this client's hello")?;
        if !client.served() {
            return Err(format!(
                "Dual Input is {} and this extension is {}, so update the one that's behind",
                messages::VERSION,
                client.version
            ));
        }
        Ok(client)
    }

    fn open(me: &mut Authoring, from: Sender, open: Open, cx: &mut Cx) -> Result<(), String> {
        let client = me.ours(&from)?;
        client.names = open.names;
        let bundle = open.bundle;
        if bundle.is_some() {
            client.bundle.clone_from(&bundle);
        }
        let names = client.names.clone();
        if let Some(live) = me.live.get_mut(&from.socket) {
            live.open(&names, cx);
            if bundle.is_some() {
                live.load(bundle, cx);
            }
        }
        me.check_paths(cx);
        Ok(())
    }

    fn panel(me: &mut Authoring, from: Sender, panel: Panel, cx: &mut Cx) -> Result<(), String> {
        let client = me.ours(&from)?;
        client.panel = panel.clone();
        if let Some(live) = me.live.get_mut(&from.socket) {
            live.panel(panel, &me.panels, cx);
        }
        me.send_walks(cx);
        me.check_paths(cx);
        Ok(())
    }

    /// A Run, which the command's answer says only that the core took; its result, a refusal
    /// among them, shows in its client's slice.
    fn run(me: &mut Authoring, from: Sender, run: wire::Run, cx: &mut Cx) -> Result<(), String> {
        me.ours(&from)?;
        me.runs += 1;
        let number = me.runs;
        let outcome = match me.live.get_mut(&from.socket) {
            Some(live) => live.run(number, &run, cx),
            None => Outcome::Refused {
                why: "you're not in a session's flight".into(),
            },
        };
        tracing::info!(run = number, entry = run.entry, ?outcome, "a Run");
        if let Some(client) = me.clients.get_mut(&from.socket) {
            client.last = Some(RunResult {
                run: number,
                entry: run.entry,
                outcome,
                going: false,
            });
        }
        me.check_paths(cx);
        Ok(())
    }

    /// A job's read of a client's bundle, which goes to the `Live` that started it.
    fn bundle_read(me: &mut Authoring, job: JobId, result: Result<Vec<u8>, String>, cx: &mut Cx) {
        if let Some(live) = me.live.values_mut().find(|l| l.reads(job)) {
            live.bundle_read(job, result, cx);
        }
        me.check_paths(cx);
    }

    /// A job's read of a client's open names, which goes to the `Live` that started it.
    fn names_read(me: &mut Authoring, job: JobId, result: Result<Vec<u8>, String>, cx: &mut Cx) {
        if let Some(live) = me.live.values_mut().find(|l| l.opens(job)) {
            live.names_read(job, result, cx);
        }
        me.check_paths(cx);
    }

    /// The session's profile loaded, as at each save's reload in a test session, so each
    /// client's bundle is checked against it again.
    fn profile_loaded(me: &mut Authoring, _: &ProfileLoaded, cx: &mut Cx) {
        for live in me.live.values_mut() {
            live.profile_loaded(cx);
        }
        me.check_paths(cx);
    }

    /// A watch's event, which each `Live` takes if the watch is its own.
    fn on_variables(me: &mut Authoring, event: VariablesEvent, cx: &mut Cx) {
        for live in me.live.values_mut() {
            live.got(&event, cx);
        }
        me.check_paths(cx);
    }

    /// What authoring's own connection to the sim brings: each frame, which carries on each
    /// client's Run's later steps and watches for its revert, and the readings and refusals of
    /// the check of `O()` paths, which runs on that connection too.
    fn on_sim(me: &mut Authoring, event: SimEvent, cx: &mut Cx) {
        match event {
            SimEvent::Frame { call, .. } if Some(call) == me.frames => {
                for (socket, live) in &mut me.live {
                    let Some((run, outcome)) = live.frame(cx) else {
                        continue;
                    };
                    let last = me
                        .clients
                        .get_mut(socket)
                        .and_then(|c| c.last.as_mut())
                        .filter(|l| l.run == run);
                    if let Some(last) = last {
                        tracing::info!(run, ?outcome, "a Run's value came back");
                        last.outcome = outcome;
                    }
                }
                me.paths.got(&event, cx);
            }
            SimEvent::Lost if me.frames.is_some() => {
                tracing::info!("authoring's connection to the sim was lost and opens again");
                me.paths.lost();
            }
            // The check takes each reading and refusal of its own as the guard runs, and the arm
            // runs only when one finished a round.
            SimEvent::Values { .. } | SimEvent::Failed { .. } | SimEvent::Exception { .. }
                if me.paths.got(&event, cx) =>
            {
                let wrong = me.paths.wrong();
                for live in me.live.values_mut() {
                    live.wrong_names(wrong.clone());
                }
            }
            _ => {}
        }
        me.check_paths(cx);
    }

    /// The slice `authoring`, as the client at `socket` gets it.
    fn slice(me: &Authoring, socket: u64, view: &View) -> AuthoringSlice {
        let client = me.clients.get(&socket).filter(|c| c.served());
        let live = me.live.get(&socket);
        AuthoringSlice {
            status: status(live, view),
            names: match (live, client) {
                (Some(live), Some(client)) if live.unread() => waiting(&client.names),
                (Some(live), _) => live
                    .names
                    .opened()
                    .iter()
                    .map(|o| Watched {
                        name: o.text.clone(),
                        got: match o.name.as_ref().and_then(|n| live.problem(n)) {
                            Some(why) => wire::Got::Error {
                                error: why.to_string(),
                            },
                            None => {
                                match (live.names.shown(o), unheld(o.name.as_ref(), me, view)) {
                                    (wire::Got::Waiting, Some(key)) => wire::Got::Error {
                                        error: format!("no panel holds `{key}`"),
                                    },
                                    (got, _) => got,
                                }
                            }
                        },
                    })
                    .collect(),
                (None, Some(client)) => waiting(&client.names),
                (None, None) => Vec::new(),
            },
            run: match client.map(|c| &c.panel) {
                Some(Panel::Run { entry, .. }) => Some(RunState {
                    entry: entry.clone(),
                    seen: live.map_or(wire::Seen::Values { values: Vec::new() }, |l| l.seen(entry)),
                    preview: live
                        .and_then(Live::preview)
                        .cloned()
                        .unwrap_or(wire::Preview::Waiting),
                }),
                _ => None,
            },
            last: client.and_then(|c| c.last.clone()).map(|last| RunResult {
                going: live.is_some_and(|l| l.going(last.run)),
                ..last
            }),
            panels: match client.map(|c| &c.panel) {
                Some(Panel::Picker { .. } | Panel::Inspector { .. }) => me
                    .panels
                    .iter()
                    .map(|p| CockpitPanel {
                        name: p.name.clone(),
                        instruments: p.instruments.clone(),
                    })
                    .collect(),
                _ => Vec::new(),
            },
            fields: match client.map(|c| &c.panel) {
                Some(Panel::Inspector {
                    instrument: Some(instrument),
                    ..
                }) => Some(Fields {
                    instrument: instrument.clone(),
                    list: live.and_then(|l| l.list(instrument)),
                }),
                _ => None,
            },
        }
    }
}

/// The status line's facts.
fn status(live: Option<&Live>, view: &View) -> Status {
    let session = view.read::<Session>();
    let me = session.me();
    let pf = session.pf();
    let in_flight = me.is_some_and(|me| session.in_flight(&me));
    let aware = view.read::<SimAwareness>();
    let aircraft = aware.aircraft.as_ref().map(|a| a.path.clone());
    // The facts' title is of the aircraft they name, which the sim service reads after the load
    // that set `aircraft`, so a title the facts hold for the aircraft before shows as none. The
    // package's folder comes from the same search as the facts, so it's theirs too.
    let sim = view.read::<SimService>();
    let facts = sim.aircraft_facts().filter(|f| {
        aware.stage.in_a_flight() && f.aircraft.as_ref().map(|a| &a.path) == aircraft.as_ref()
    });
    let title = facts.and_then(|f| f.title.clone());
    let package = facts.and(sim.package_folder()).map(str::to_string);
    Status {
        version: messages::VERSION.into(),
        session: session.held(),
        in_flight,
        aircraft,
        title,
        package,
        uncovered: in_flight && matches!(session.key(PIN), Some(None)),
        profile: view
            .read::<Profiles>()
            .loaded()
            .map(|loaded| SessionProfile {
                maker: loaded.shown.maker.clone(),
                name: loaded.shown.name.clone(),
                hash: messages::hex(&loaded.pin.hash),
                local: loaded.pin.local,
            }),
        crew: session.members().len() > 1,
        flying: me.is_some() && me == pf,
        pilot_flying: pf.map(|pf| session.name_of(&pf)),
        bundle: live.map_or_else(wire::BundleState::default, |l| l.bundle_state().clone()),
    }
}

/// The key of an `instrument()` no open panel's `hello` names, once every panel has been
/// answered, which `clients` does as the profile loads, and since every panel stays while a
/// client is served, every panel the cockpit has is open then. A panel told `none` before a
/// client was served comes back only once it hears the recall's announcement, and until its
/// `hello` arrives, a key it holds would read as no panel's, so the mark waits one announcement
/// period, 2s, after the latest recall.
fn unheld<'n>(name: Option<&'n Name>, me: &Authoring, view: &View) -> Option<&'n str> {
    let Some(Name::Instrument { key, .. }) = name else {
        return None;
    };
    if me.recalling.is_some() {
        return None;
    }
    let held = me
        .panels
        .iter()
        .any(|p| p.instruments.iter().any(|i| key_names(key, i)));
    (view.read::<Profiles>().loaded().is_some() && !held).then_some(key.as_str())
}

/// The names a client's open files name, each once, before `authoring` has read them: before this
/// pilot is in the flight, and in it until a `Live`'s first read lands.
fn waiting(names: &[OpenName]) -> Vec<Watched> {
    let mut out: Vec<Watched> = Vec::new();
    for n in names {
        if !out.iter().any(|w| w.name == n.name) {
            out.push(Watched {
                name: n.name.clone(),
                got: wire::Got::Waiting,
            });
        }
    }
    out
}

/// A value as the slice and the commands carry it.
pub(crate) fn shown(value: &Value) -> wire::Value {
    match value {
        Value::Number(n) => wire::Value::Number(*n),
        Value::Text(t) => wire::Value::Text(t.clone()),
    }
}

pub(crate) fn value_of(value: &wire::Value) -> Value {
    match value {
        wire::Value::Number(n) => Value::Number(*n),
        wire::Value::Text(t) => Value::Text(t.clone()),
    }
}
