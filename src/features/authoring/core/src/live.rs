//! What authoring holds while it serves a client in this pilot's flight: the names it watches,
//! the open text's bundle in an engine of its own, Run, its preview and its revert notice, the
//! outline of the display picker's and the instrument inspector's row, and the inspector's list
//! (record/areas/profiles/04-the-extension-in-the-sim.md, "What
//! `authoring` does").

use std::collections::BTreeMap;
use std::time::Duration;

use clients::To;
use kernel::{Cx, Job, JobId};
use messages::authoring::{
    self as wire, BundleState, OUTLINE, OpenBundle, OpenName, Outcome, Panel, Preview,
};
use messages::session::Phase;
use messages::sync::Value;
use profile_engine::{
    KeyValue, LEVEL, Name, Owner, Profile, Resolved, Shown, key_names, read_name,
};
use profile_loader::Profiles;
use sandbox::Sandbox;
use session::Session;
use sim_variables::{Got, VariablesCx, VariablesEvent};
use sync_engine::{Action, Ctx, Engine, Given, Load, Origin, Out, Planned, Ready, Seen};

use crate::inspecting::{self, Inspecting};
use crate::names::{self, For, Key, Names, Read, key_of};
use crate::{Authoring, PanelSeen};

/// How long after a Run's last action its revert notice watches for the value to come back,
/// which caught 97.4% of the 6,760 reverts fsc-editor saw across 101 variables
/// (record/areas/profiles/04-the-extension-in-the-sim.md, "The panel's Run"), and so how long the
/// slice reports the Run as `going`. `QUIET_FOR` in src/apps/mcp-server/src/tools.rs waits a
/// little past it, so change both together.
const REVERT_WINDOW: Duration = Duration::from_secs(1);

/// What a Run and a preview say while a job reads the open text's new bundle.
const READING: &str = "the open text's new bundle is still being read";

pub(crate) struct Live {
    pub(crate) names: Names,
    /// The `O()` names this client's open files, bundle, or Runs named since authoring last
    /// took them for its checks.
    wants: Vec<Name>,
    /// Why each `O()` name a check found wrong is, by the name as SimConnect takes it, as
    /// authoring last told this client.
    wrong: BTreeMap<String, String>,
    /// The job reading the newest `authoring.open`'s names.
    opening: Option<JobId>,
    bundle: Option<Bundle>,
    state: BundleState,
    /// The open text's bundle as last given, which a profile's load checks again.
    given: Option<OpenBundle>,
    /// The job reading a newer bundle than `bundle`, with that bundle's hash.
    reading: Option<(JobId, String)>,
    panel: Panel,
    preview: Option<Preview>,
    going: Option<Going>,
    /// The instruments outlined in each panel, by the panel's socket.
    outlined: BTreeMap<u64, Vec<String>>,
    /// The number the instrument inspector's walks for this client carry, and its list.
    number: u32,
    inspecting: Inspecting,
}

/// The open text's bundle, loaded.
struct Bundle {
    hash: String,
    shown: Shown,
    profile: Resolved,
    engine: Engine,
    /// Each `O()` the bundle's text writes out, which its checks start from as it loads.
    o_names: Vec<Name>,
}

/// A Run that sent something or has steps still to go, from its taking until `REVERT_WINDOW` after
/// its last action, which the slice reports as under way, so the panel holds its entry until the
/// Run has finished showing.
struct Going {
    run: u32,
    entry: String,
    /// When the Run's last action went, once it has.
    last_action: Option<u64>,
    /// The revert notice's watch, until it sees the value come back, or none for an entry with no
    /// watch or no reading before the Run.
    revert: Option<Revert>,
}

/// The entry's watch, which the revert notice reads every frame of the window.
struct Revert {
    key: Key,
    /// Its reading before the Run.
    before: Value,
    /// Whether the reading has left `before`.
    left: bool,
}

impl Live {
    /// A `Live` numbered `number`, which no other `Live` of the core's run shares.
    pub(crate) fn start(names: &[OpenName], number: u32, cx: &Cx) -> Live {
        let mut live = Live {
            number,
            inspecting: Inspecting::default(),
            names: Names::default(),
            wants: Vec::new(),
            wrong: BTreeMap::new(),
            opening: None,
            bundle: None,
            state: BundleState::None,
            given: None,
            reading: None,
            panel: Panel::Nothing,
            preview: None,
            going: None,
            outlined: BTreeMap::new(),
        };
        live.open(names, cx);
        live
    }

    /// Stops every watch and clears the outline. `Authoring` holds the frames for every `Live`,
    /// so ending one leaves the others' Runs going.
    pub(crate) fn end(mut self, cx: &Cx) {
        self.names.end(cx);
        self.outline(None, &[], cx);
    }

    /// Whether `job` is this `Live`'s read of a bundle.
    pub(crate) fn reads(&self, job: JobId) -> bool {
        self.reading
            .as_ref()
            .is_some_and(|(reading, _)| *reading == job)
    }

    /// Whether `job` is this `Live`'s read of an open's names.
    pub(crate) fn opens(&self, job: JobId) -> bool {
        self.opening == Some(job)
    }

    pub(crate) fn bundle_state(&self) -> &BundleState {
        &self.state
    }

    pub(crate) fn preview(&self) -> Option<&Preview> {
        self.preview.as_ref()
    }

    /// The open files' names, which an open sends each time the author's typing pauses. Read on
    /// the loop, they took that input to a handler's 1ms and past it, so a job reads them, as
    /// `load` reads a bundle, and its result only starts their watch. The 58P's 230 names took
    /// 426 to 586µs of an input of 817 to 1,070µs (record/areas/profiles/log.md, "2026-11-28: An
    /// open's names are read in a job, off the loop").
    ///
    /// Until a `Live`'s first read lands, the slice shows the client's names as waiting, and
    /// after it, the last read's names until the next lands. A newer open's job takes the place
    /// of an older one's.
    pub(crate) fn open(&mut self, names: &[OpenName], cx: &Cx) {
        if let Some(job) = self.opening.take() {
            cx.cancel_job(job);
        }
        let bytes = postcard::to_stdvec(names).expect("postcard should encode the open's names");
        let job = cx.job(Job::bytes(bytes).then(names::read), Authoring::names_read);
        self.opening = Some(job);
    }

    /// The job's read of an open's names, which the names' watch starts from.
    pub(crate) fn names_read(&mut self, job: JobId, result: Result<Vec<u8>, String>, cx: &Cx) {
        if self.opening.take_if(|opening| *opening == job).is_none() {
            return;
        }
        let read = result.and_then(|bytes| {
            postcard::from_bytes::<Read>(&bytes)
                .map_err(|e| format!("the job's result didn't decode: {e}"))
        });
        match read {
            Ok(read) => {
                self.names.open(read, cx);
                let opened = self.names.opened().iter().filter_map(|o| o.name.clone());
                self.wants.extend(opened);
            }
            Err(error) => tracing::error!(error, "authoring couldn't read an open's names"),
        }
    }

    /// Whether the slice shows the client's names as waiting: a job is reading them, and the last
    /// read, if one landed, held none, as before a `Live`'s first read lands.
    pub(crate) fn unread(&self) -> bool {
        self.opening.is_some() && self.names.opened().is_empty()
    }

    /// The open text's bundle, which a job reads and checks off the loop, as the profile loader
    /// reads the pinned one, since a profile the size of the 58P's takes a handler past its 1ms.
    pub(crate) fn load(&mut self, given: Option<OpenBundle>, cx: &Cx) {
        self.given = given;
        let text = match &self.given {
            None => return self.unload(BundleState::None, cx),
            Some(OpenBundle::Failed { error }) => {
                let why = format!("the open text doesn't build: {error}");
                return self.unload(BundleState::Refused { why }, cx);
            }
            Some(OpenBundle::Built { text }) => text.clone(),
        };
        let hash = profile_engine::hash(text.as_bytes());
        let reading = self.reading.as_ref().map(|(_, h)| h);
        if self.bundle.as_ref().map(|b| &b.hash) == Some(&hash) && reading.is_none()
            || reading == Some(&hash)
        {
            return;
        }
        if let Some((job, _)) = self.reading.take() {
            cx.cancel_job(job);
        }
        let job = cx.job(
            Job::bytes(text.into_bytes()).then(checked),
            Authoring::bundle_read,
        );
        self.reading = Some((job, hash));
        self.replan();
    }

    /// The job's read of the open text's bundle: loaded into an engine that runs only the writes
    /// it's asked for, whose watches get every reading sim variables already holds as they
    /// start, since the engine holds an entry's write until its first reading and a still switch
    /// sends none.
    pub(crate) fn bundle_read(&mut self, job: JobId, result: Result<Vec<u8>, String>, cx: &Cx) {
        let Some(hash) = self
            .reading
            .take_if(|(reading, _)| *reading == job)
            .map(|(_, hash)| hash)
        else {
            return;
        };
        let read = result.and_then(|bytes| {
            postcard::from_bytes::<Result<(Profile, Vec<Name>), String>>(&bytes)
                .map_err(|e| format!("the job's result didn't decode: {e}"))?
        });
        let o_names = read.as_ref().map(|(_, o)| o.clone()).unwrap_or_default();
        match read.and_then(|(profile, _)| on_aircraft(profile, cx)) {
            Ok((shown, profile)) => {
                let load = Load {
                    at: cx.now(),
                    ready: Ready::Missed,
                    settle: 0,
                };
                let engine = Engine::load_only_asked(&profile, Sandbox::new(), load);
                self.names.watch_engine(engine.watches(), cx);
                // Every `O()` the bundle names gets its check as it loads, its writes and its
                // write functions' among them, so a Run seldom comes before the check is done.
                self.wants
                    .extend(engine.watches().iter().map(|w| w.name.clone()));
                self.wants.extend(o_names.iter().cloned());
                tracing::info!(hash, "authoring loaded the open text's bundle");
                self.state = BundleState::Loaded { hash: hash.clone() };
                self.bundle = Some(Bundle {
                    hash,
                    shown,
                    profile,
                    engine,
                    o_names,
                });
                self.going = None;
                self.replan();
            }
            Err(why) => {
                tracing::info!(hash, why, "authoring refused the open text's bundle");
                self.unload(BundleState::Refused { why }, cx);
            }
        }
    }

    fn unload(&mut self, state: BundleState, cx: &Cx) {
        if let Some((job, _)) = self.reading.take() {
            cx.cancel_job(job);
        }
        if self.bundle.take().is_some() {
            self.names.end_engine(cx);
        }
        self.state = state;
        self.going = None;
        self.replan();
    }

    /// The session's profile loaded, so a bundle refused for want of it, or one held for the
    /// profile before it, is read again.
    pub(crate) fn profile_loaded(&mut self, cx: &Cx) {
        let session = cx
            .read::<Profiles>()
            .loaded()
            .map(|l| (l.shown.maker.clone(), l.shown.name.clone()));
        let same = self
            .bundle
            .as_ref()
            .is_some_and(|b| Some((b.shown.maker.clone(), b.shown.name.clone())) == session);
        if !same {
            self.bundle = None;
            self.names.end_engine(cx);
            self.load(self.given.clone(), cx);
        }
    }

    pub(crate) fn panel(&mut self, panel: Panel, panels: &[PanelSeen], cx: &Cx) {
        let active = match &panel {
            Panel::Picker { active } | Panel::Inspector { active, .. } => active.clone(),
            _ => None,
        };
        self.inspecting.shown(&panel);
        self.panel = panel;
        self.replan();
        self.outline(active.as_deref(), panels, cx);
    }

    /// What Run sends for the value typed, worked out by the engine with nothing sent, or why it
    /// won't, as for an `O()` whose path names no component.
    fn replan(&mut self) {
        let Panel::Run { entry, typed } = &self.panel else {
            self.preview = None;
            return;
        };
        self.preview = Some(match (&mut self.bundle, typed) {
            _ if self.reading.is_some() => Preview::Refused {
                why: READING.into(),
            },
            (None, _) => Preview::Refused {
                why: refusal(&self.state),
            },
            (Some(_), None) => Preview::Waiting,
            (Some(bundle), Some(given)) => match bundle.engine.plan(entry, given_of(given)) {
                Ok(planned) => match wrong_path(&planned, &mut self.wants, &self.wrong) {
                    Some(why) => Preview::Refused { why },
                    None => Preview::Sends {
                        actions: planned.iter().map(planned_of).collect(),
                    },
                },
                Err(why) => Preview::Refused { why },
            },
        });
    }

    /// The `O()` names to check that this client named since the last take.
    pub(crate) fn take_wants(&mut self) -> Vec<Name> {
        std::mem::take(&mut self.wants)
    }

    /// Why each `O()` name the checks found wrong is, which plans the preview again.
    pub(crate) fn wrong_names(&mut self, wrong: BTreeMap<String, String>) {
        self.wrong = wrong;
        self.replan();
    }

    /// Why `name` is wrong, once a check found it so.
    pub(crate) fn problem(&self, name: &Name) -> Option<&str> {
        problem(&self.wrong, name)
    }

    /// The aircraft changed, so every `O()` this client names wants its check again.
    pub(crate) fn recheck(&mut self) {
        self.wrong.clear();
        let opened = self.names.opened().iter().filter_map(|o| o.name.clone());
        self.wants.extend(opened);
        if let Some(bundle) = &self.bundle {
            self.wants
                .extend(bundle.engine.watches().iter().map(|w| w.name.clone()));
            self.wants.extend(bundle.o_names.iter().cloned());
        }
        self.replan();
    }

    /// The values the panel's entry's watch has read, for its buttons.
    pub(crate) fn seen(&self, entry: &str) -> wire::Seen {
        match self
            .bundle
            .as_ref()
            .and_then(|b| watch_of(&b.profile, entry))
        {
            Some(key) => self.names.seen(&key),
            None => wire::Seen::Values { values: Vec::new() },
        }
    }

    /// A reading, a firing, or a failure of a watch: the engine's go to the engine, whose
    /// readings of the panel's entry change what Run sends, as a toggle over a switch that moved.
    pub(crate) fn got(&mut self, event: &VariablesEvent, cx: &Cx) {
        if self.names.got(event) != For::Engine {
            return;
        }
        let (Some(bundle), Some(ctx)) = (self.bundle.as_mut(), engine_ctx(cx)) else {
            return;
        };
        let seen = match &event.got {
            Got::Read(value) => Seen::Value {
                watch: event.place,
                value: value.clone(),
            },
            Got::Fired(value) => Seen::Fired {
                watch: event.place,
                value: *value,
            },
            Got::Failed(_) => Seen::Refused { watch: event.place },
        };
        let outs = bundle.engine.seen(seen, ctx);
        carry_out(outs, cx);
        let ours = match &self.panel {
            Panel::Run { entry, .. } => bundle
                .engine
                .watches()
                .get(event.place)
                .is_some_and(|w| w.entry == *entry),
            _ => false,
        };
        if ours {
            self.replan();
        }
    }

    /// Runs one entry's write, numbered `run`, and says what came of it.
    pub(crate) fn run(&mut self, run: u32, asked: &wire::Run, cx: &Cx) -> Outcome {
        let refused = |why: String| Outcome::Refused { why };
        // A Run runs the open text, so while a job reads a newer text's bundle, a Run refuses
        // rather than run the older one.
        if self.reading.is_some() {
            return refused(READING.into());
        }
        let Some(bundle) = self.bundle.as_mut() else {
            return refused(refusal(&self.state));
        };
        let entry = asked.entry.as_str();
        let Some(owner) = owner_of(&bundle.profile, entry) else {
            return refused(format!("the profile has no entry `{entry}`"));
        };
        let session = cx.read::<Session>();
        // State sync puts back any change a pilot monitoring makes to an entry the pilot flying
        // owns, so a Run of one would only flicker.
        if owner == Owner::PilotFlying && session.pf() != session.me() {
            return refused(format!(
                "`{entry}` belongs to the pilot flying, so Run waits until you have control"
            ));
        }
        let Some(ctx) = engine_ctx(cx) else {
            return refused("the session hasn't said who flies yet".into());
        };
        // A Run whose actions write an `O()` its check found wrong would land in the variable
        // every wrong path shares, which reads back what it wrote, so it refuses. A check still
        // running holds no Run up: the bundle's load starts the check of every `O()` it writes
        // out, so most are done by the first Run, and the author sees a later verdict in the
        // preview.
        if let Ok(planned) = bundle.engine.plan(entry, given_of(&asked.given))
            && let Some(why) = wrong_path(&planned, &mut self.wants, &self.wrong)
        {
            return refused(why);
        }
        let watch = watch_of(&bundle.profile, entry);
        let before = watch
            .as_ref()
            .and_then(|key| self.names.value(key))
            .cloned();
        let outs = match bundle.engine.write_once(entry, given_of(&asked.given), ctx) {
            Ok(outs) => outs,
            Err(why) => return refused(why),
        };
        let sent = carry_out(outs, cx);
        // A chain that opens with a `wait()` sends nothing yet, and its steps go on later frames.
        let writing = bundle.engine.writing(entry);
        self.going = (sent || writing).then(|| Going {
            run,
            entry: entry.to_string(),
            last_action: (!writing).then(|| cx.now()),
            revert: watch.zip(before).map(|(key, before)| Revert {
                key,
                before,
                left: false,
            }),
        });
        self.replan();
        Outcome::Taken
    }

    /// Whether the Run numbered `run` is under way: its actions still going, or its revert
    /// notice's window still open, even once the notice has seen the value come back.
    pub(crate) fn going(&self, run: u32) -> bool {
        self.going.as_ref().is_some_and(|g| g.run == run)
    }

    /// One of the sim's frames: the engine's due steps go out, and the revert notice reads the
    /// Run's watch, returning the Run's number and its notice once its value came back.
    pub(crate) fn frame(&mut self, cx: &Cx) -> Option<(u32, Outcome)> {
        let ctx = engine_ctx(cx)?;
        let bundle = self.bundle.as_mut()?;
        let outs = bundle.engine.frame(ctx);
        carry_out(outs, cx);
        let going = self.going.as_mut()?;
        let now = cx.now();
        let Some(at) = going.last_action else {
            if !bundle.engine.writing(&going.entry) {
                going.last_action = Some(now);
            }
            return None;
        };
        let since = now.saturating_sub(at);
        if since > REVERT_WINDOW.as_micros() as u64 {
            self.going = None;
            return None;
        }
        let revert = going.revert.as_mut()?;
        let reading = self.names.value(&revert.key)?;
        if !bundle.engine.same(&going.entry, reading, &revert.before) {
            revert.left = true;
            return None;
        }
        if !revert.left {
            return None;
        }
        let notice = (
            going.run,
            Outcome::Reverted {
                to: crate::shown(&revert.before),
                after_ms: (since / 1_000) as u32,
            },
        );
        // The notice is told, and the window runs on, so the Run stays under way until it closes.
        going.revert = None;
        Some(notice)
    }

    /// Outlines the instruments `active` names in each panel that holds one, all of them for a
    /// key two panels hold, and clears the outline from the panels that held the row before.
    fn outline(&mut self, active: Option<&str>, panels: &[PanelSeen], cx: &Cx) {
        let wanted: BTreeMap<u64, Vec<String>> = active
            .map(|active| {
                panels
                    .iter()
                    .filter_map(|p| {
                        let keys: Vec<String> = p
                            .instruments
                            .iter()
                            .filter(|i| key_names(active, i))
                            .cloned()
                            .collect();
                        (!keys.is_empty()).then_some((p.socket, keys))
                    })
                    .collect()
            })
            .unwrap_or_default();
        for (&socket, instruments) in &wanted {
            if self.outlined.get(&socket) != Some(instruments) {
                send_outline(socket, instruments.clone(), cx);
            }
        }
        for &socket in self.outlined.keys() {
            if !wanted.contains_key(&socket) {
                send_outline(socket, Vec::new(), cx);
            }
        }
        self.outlined = wanted;
    }

    /// A panel's socket closed, and its modules with it.
    pub(crate) fn panel_left(&mut self, socket: u64) {
        self.outlined.remove(&socket);
        self.inspecting.panel_left(socket);
    }

    /// The instrument inspector's walk, while it shows an instrument's fields, with the socket of
    /// the panel that walks it.
    pub(crate) fn walk(&self, panels: &[PanelSeen]) -> Option<(u64, wire::Walk)> {
        inspecting::walk(self.number, &self.panel, panels)
    }

    /// A walk's list from the panel at `socket`, if it's this client's.
    pub(crate) fn walked(
        &mut self,
        socket: u64,
        number: u32,
        instrument: String,
        list: wire::FieldList,
    ) {
        if number == self.number {
            self.inspecting.walked(socket, instrument, list);
        }
    }

    /// The list of `instrument`, once its panel has walked it.
    pub(crate) fn list(&self, instrument: &str) -> Option<wire::FieldList> {
        self.inspecting.list(instrument)
    }
}

fn send_outline(socket: u64, instruments: Vec<String>, cx: &Cx) {
    clients::send(
        cx,
        To::Socket(socket),
        OUTLINE,
        &wire::Outline { instruments },
    );
}

/// Runs at the edge on the open text's bundle: its profile, checked at this core's level, with
/// each `O()` its text writes out, or why it doesn't read. Finding the names reads every `O(` of
/// the text, so it runs here, off the loop, as the check does.
fn checked(bytes: Vec<u8>) -> Result<Vec<u8>, String> {
    let read = profile_engine::read(&bytes, LEVEL)
        .map_err(|report| format!("the bundle doesn't read: {report}"))
        .map(|profile| {
            let names = written_o_names(&String::from_utf8_lossy(&bytes));
            (profile, names)
        });
    postcard::to_stdvec(&read).map_err(|e| e.to_string())
}

/// The open text's profile as this pilot's aircraft has it, for every variant that covers it, as
/// the profile loader resolves the pinned one, unless its profile isn't the one the session
/// flies, by the maker and model the EFB app names it by, so a Run never writes one aircraft's
/// values into another.
fn on_aircraft(profile: Profile, cx: &Cx) -> Result<(Shown, Resolved), String> {
    let Some(loaded) = cx.read::<Profiles>().loaded() else {
        return Err("the session's profile hasn't loaded yet".into());
    };
    let shown = Shown::of(&profile);
    let session = &loaded.shown;
    if shown.maker != session.maker || shown.name != session.name {
        return Err(format!(
            "this profile is for the {} {}, and the session flies the {} {}",
            shown.maker, shown.name, session.maker, session.name
        ));
    }
    let session = cx.read::<Session>();
    let aircraft = session
        .me()
        .and_then(|me| session.member_key(messages::session::STATUS, &me))
        .and_then(|s| s.aircraft)
        .map(|a| a.path)
        .unwrap_or_default();
    let carried: Vec<String> = profile
        .carried(&aircraft)
        .iter()
        .map(|c| c.id.to_string())
        .collect();
    if carried.is_empty() {
        return Err(format!(
            "this profile covers none of the session's aircraft, `{aircraft}`"
        ));
    }
    Ok((shown, profile.resolve(carried)))
}

/// What the engine's calls know of the session, or `None` before this core has a control value.
fn engine_ctx(cx: &Cx) -> Option<Ctx> {
    let session = cx.read::<Session>();
    Some(Ctx {
        at: cx.now(),
        me: Origin {
            pilot: session.me()?,
            restart: session.restart()?,
        },
        control: session.control()?,
        // The engine runs no catch-up, so it has no catch-up to say is running.
        catching_up: false,
        preflight_ended: session.preflight().phase == Phase::Ended,
    })
}

/// Carries out the engine's actions through sim variables, in their order, and says whether
/// any went. An engine from `Engine::load_only_asked` returns only actions.
fn carry_out(outs: Vec<Out>, cx: &Cx) -> bool {
    let actions: Vec<sim_variables::Action> = outs
        .into_iter()
        .filter_map(|out| match out {
            Out::Act(action) => Some(action_of(action)),
            _ => None,
        })
        .collect();
    let any = !actions.is_empty();
    if any {
        cx.variables().act(actions);
    }
    any
}

fn action_of(action: Action) -> sim_variables::Action {
    match action {
        Action::Set { name, value } => sim_variables::Action::Set { name, value },
        Action::Key { name, values } => sim_variables::Action::Key { name, values },
        Action::Fire { name } => sim_variables::Action::Fire { name },
    }
}

fn planned_of(planned: &Planned) -> wire::Planned {
    let (action, times, every) = match planned {
        Planned::Send {
            action,
            times,
            every,
        } => (action, *times, every),
        Planned::Wait { pace } => {
            return wire::Planned::Wait {
                pace: pace.to_string(),
            };
        }
    };
    wire::Planned::Send {
        action: match action {
            Action::Set { name, value } => wire::Action::Set {
                name: name.to_string(),
                value: crate::shown(value),
            },
            Action::Key { name, values } => wire::Action::Key {
                name: name.to_string(),
                values: values
                    .iter()
                    .map(|v| match v {
                        KeyValue::Number(n) => wire::Value::Number(*n),
                        KeyValue::Named(component) => wire::Value::Text(component.clone()),
                    })
                    .collect(),
            },
            Action::Fire { name } => wire::Action::Fire {
                name: name.to_string(),
            },
        },
        times,
        every: every.to_string(),
    }
}

/// Why a plan writes an `O()` a check found wrong, after asking for a check of each `O()` it
/// writes.
fn wrong_path(
    planned: &[Planned],
    wants: &mut Vec<Name>,
    wrong: &BTreeMap<String, String>,
) -> Option<String> {
    let names = planned.iter().filter_map(|p| match p {
        Planned::Send {
            action: Action::Set { name, .. },
            ..
        } => Some(name),
        _ => None,
    });
    let mut found = None;
    for name in names {
        wants.push(name.clone());
        if found.is_none() {
            found = problem(wrong, name).map(str::to_string);
        }
    }
    found
}

/// Why `name` is wrong, among the `O()` names a check found wrong.
fn problem<'w>(wrong: &'w BTreeMap<String, String>, name: &Name) -> Option<&'w str> {
    let Name::O { name: path, .. } = name else {
        return None;
    };
    wrong.get(&format!("O:{path}")).map(String::as_str)
}

/// Each `O()` the bundle's text writes out with its path in quotes, in a field or a write
/// function, so its check starts as the bundle loads. One a write function builds at run time, or
/// one whose call spans lines, gets its check when a preview or a Run plans it.
fn written_o_names(text: &str) -> Vec<Name> {
    let mut names = Vec::new();
    let mut from = 0;
    while let Some(found) = text[from..].find("O(") {
        let start = from + found;
        from = start + 2;
        let before = text[..start].chars().next_back();
        if before.is_some_and(|c| c.is_alphanumeric() || matches!(c, '_' | '$' | '.')) {
            continue;
        }
        let Some(end) = call_end(&text[start..]) else {
            continue;
        };
        if let Some(name) = read_name(&text[start..start + end])
            && !names.contains(&name)
        {
            names.push(name);
        }
    }
    names
}

/// The length of the call at the start of `text`, through its `)`, with quotes kept whole, or
/// none for one that doesn't close on its line.
fn call_end(text: &str) -> Option<usize> {
    let mut quote = None;
    let mut escaped = false;
    for (at, c) in text.char_indices() {
        match (quote, c) {
            (_, '\n') => return None,
            (Some(_), _) if escaped => escaped = false,
            (Some(_), '\\') => escaped = true,
            (Some(q), c) if c == q => quote = None,
            (Some(_), _) => {}
            (None, '\'' | '"') => quote = Some(c),
            (None, ')') => return Some(at + 1),
            (None, _) => {}
        }
    }
    None
}

fn given_of(given: &wire::Given) -> Given {
    match given {
        wire::Given::Value { value } => Given::Value(crate::value_of(value)),
        wire::Given::Nothing => Given::Nothing,
        wire::Given::Steps { steps } => Given::Steps(*steps),
    }
}

/// Who owns an entry, or none for a key the profile lacks. An event entry is everyone's.
fn owner_of(profile: &Resolved, entry: &str) -> Option<Owner> {
    if let Some(state) = profile.state.iter().find(|e| e.key == entry) {
        return Some(state.owner);
    }
    profile
        .events
        .iter()
        .any(|e| e.key == entry)
        .then_some(Owner::Shared)
}

/// The watch whose value an entry holds: a state entry's name, as the engine watches it. A
/// counting entry's shadow and an event's firings have no value the panel shows.
fn watch_of(profile: &Resolved, entry: &str) -> Option<Key> {
    let state = profile.state.iter().find(|e| e.key == entry)?;
    match &state.read {
        profile_engine::Read::Name(name) => Some(key_of(name, wire::Reads::Value)),
        profile_engine::Read::Count(_) => None,
    }
}

/// The words a Run or a preview refuses with while the open text's bundle isn't loaded.
fn refusal(state: &BundleState) -> String {
    match state {
        BundleState::Refused { why } => why.clone(),
        _ => "the open text's bundle hasn't come yet".into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::names::engine_key;

    #[test]
    fn the_bundles_text_gives_each_o_it_writes_out_once() {
        let text = "state:\n  oat:\n    read: O('A:B:_ButtonAnimVar')\n    write: |\n      (value) => { write(O(\"A:B:_ButtonAnimVar\"), 1); write(O('C:D:x', 'Bool'), value); FOO(1); O(path) }\n";
        let names: Vec<String> = written_o_names(text)
            .iter()
            .map(ToString::to_string)
            .collect();
        assert_eq!(
            names,
            ["O('A:B:_ButtonAnimVar')", "O('C:D:x', 'Bool')"],
            "one name in two quotes is one, another call that ends in O( isn't one, and a path built at run time waits for its plan"
        );
    }

    #[test]
    fn the_engines_key_for_a_state_entrys_watch_is_the_panels() {
        let name = profile_engine::Name::L {
            name: "BEACON".into(),
            unit: None,
        };
        let watch = sync_engine::Watch {
            name: name.clone(),
            watching: sync_engine::Watching::Value,
            entry: "beacon".into(),
        };
        assert_eq!(engine_key(&watch), key_of(&name, wire::Reads::Value));
    }
}
