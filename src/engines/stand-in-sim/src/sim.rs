//! The stand-in's sim, which only its thread touches: the process it watches, each open
//! connection and what the core set up on it, the aircraft, the module's frames, and the
//! signals a scenario plays.

use std::collections::{BTreeMap, BTreeSet};
use std::panic::AssertUnwindSafe;
use std::sync::mpsc;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use sim_client::message::{Data, InputEvent, Message};
use sim_client::{Connection, Op, SimCall, Tag, Up, Value};
use simconnect_types::{
    SIMCONNECT_COMM_BUS_BROADCAST_TO_JS, SIMCONNECT_DATA_REQUEST_FLAG_CHANGED,
    SIMCONNECT_DATATYPE_STRING256, SIMCONNECT_EXCEPTION_CREATE_OBJECT_FAILED,
    SIMCONNECT_EXCEPTION_NAME_UNRECOGNIZED, SIMCONNECT_PERIOD_ONCE,
};
use windows_sys::Win32::Foundation::{E_FAIL, FILETIME, S_OK, WAIT_OBJECT_0, WAIT_TIMEOUT};
use windows_sys::Win32::System::Threading::{
    GetExitCodeProcess, GetProcessTimes, INFINITE, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION,
    PROCESS_SYNCHRONIZE, WaitForMultipleObjects, WaitForSingleObject,
};

use crate::world::{Fired, Input};
use crate::{
    Act, Called, KeyArg, Message as ToThread, Module, Object, Page, Report, Rule, Signal, Then,
    When, World, motion,
};

/// What the sim's open message names, as MSFS 2024's named SunRise 12.2, build 282174.999,
/// and SimConnect 12.2.0.0 on sim releases 1.8.14, 1.8.16, and 1.9.18 (measured,
/// record/areas/build/results/2026-10-18-msfs-packages-and-sdk.txt).
const APPLICATION: &str = "SunRise";
const APPLICATION_VERSION: [u32; 4] = [12, 2, 282_174, 999];
const SIMCONNECT_VERSION: [u32; 4] = [12, 2, 0, 0];

/// Frames a second unless a scenario sets another rate: our module's update rate with the
/// PA-24 parked (measured on MSFS 2024, 2026-10-09, record/areas/architecture/log.md).
const FRAMES: u32 = 89;

/// The sim's freeze events, and the variable each sets.
const FREEZES: [(&str, &str); 3] = [
    (
        "FREEZE_LATITUDE_LONGITUDE_SET",
        "IS LATITUDE LONGITUDE FREEZE ON",
    ),
    ("FREEZE_ALTITUDE_SET", "IS ALTITUDE FREEZE ON"),
    ("FREEZE_ATTITUDE_SET", "IS ATTITUDE FREEZE ON"),
];

pub(crate) struct Sim {
    up: Box<dyn FnMut(Up) + Send>,
    /// The sim's pages, which hear each CommBus call the core makes for JavaScript and each
    /// `H:` event.
    pages: Box<dyn FnMut(Page) + Send>,
    module: Box<dyn Module>,
    module_stopped: bool,
    /// The stand-in's own clock, which the module reads its time from.
    started: Instant,
    /// The process the bench named as the sim's, until it's found and has exited.
    watched: Option<u32>,
    /// The sim's process, by its ID and a handle to it, once found, until it exits.
    process: Option<(u32, Object)>,
    /// Whether the quit message went out, after which the sim answers no new connection.
    quit: bool,
    conns: BTreeMap<Connection, Conn>,
    /// Each unit's last connection that's gone, for `Act::Stale`.
    gone: BTreeMap<u32, Connection>,
    world: World,
    /// The SimObject titles a create fails on.
    lacking: BTreeSet<String>,
    /// The last `AircraftLoaded` path, which the `AircraftLoaded` state answers with.
    aircraft_path: String,
    rejected: BTreeSet<String>,
    open_reply: Duration,
    frame_every: Option<Duration>,
    /// Frames a second, which each `Frame` event carries.
    frame_rate: u32,
    next_frame: Instant,
    /// When the last frame ran, which times how far the aircraft moves in this one.
    last_frame: Option<Instant>,
    /// The flags of the last `Pause_EX1` a scenario played, 0 when nothing pauses the sim. A
    /// paused aircraft stays where it is.
    paused: u32,
    /// Which report slot's next report goes up late, and how late, when a scenario asked for
    /// a late one.
    late_report: Option<(String, Duration)>,
    /// The aircraft's variables a scenario follows frame by frame.
    track: Vec<String>,
    /// What's due later, such as a held-back open message or a played signal, in order.
    due: Vec<(Instant, Due)>,
    opened: Vec<Connection>,
    calls: Vec<Called>,
    /// Each `K:` event a profile names that the module fired, in order, with its values.
    keys: Vec<(String, Vec<KeyArg>)>,
    /// The rules a scenario scripted for the aircraft.
    rules: Vec<Rule>,
    /// How many more by-type requests have their last answer held back.
    hold_polls: u32,
}

enum Due {
    OpenReply(Connection),
    Signal(Signal),
    /// A rule acting, with the value that set it off.
    Then(Then, Option<f64>),
    /// An `Every` rule's next turn, by its place in the rules.
    Every(usize),
    /// A report the module made a while ago, by its area's name.
    Area(String, Vec<u8>),
}

/// How many input events one page of the list holds, so a scenario sees the list come in
/// several sends, as the SDK says a long one does.
const INPUT_PAGE: usize = 100;

/// What a rule can watch for.
enum Trigger<'a> {
    Written(&'a str),
    Sent(&'a str),
    Fired(&'a str),
}

/// A name with no prefix, so a scenario may spell it either way.
fn no_prefix(name: &str) -> &str {
    name.strip_prefix("K:")
        .or_else(|| name.strip_prefix("H:"))
        .or_else(|| name.strip_prefix("B:"))
        .unwrap_or(bare(name))
}

/// A hash of an input event's name, as the sim hands out for each.
fn input_hash(name: &str) -> u64 {
    name.bytes().fold(0xCBF2_9CE4_8422_2325, |hash, byte| {
        (hash ^ u64::from(byte)).wrapping_mul(0x0000_0100_0000_01B3)
    })
}

/// A variable's name as SimConnect takes it, the name a connection's data definition holds.
/// `var_name` in src/engines/sim-client/src/client.rs does the same, so change both together.
fn bare(name: &str) -> &str {
    name.strip_prefix("A:")
        .or_else(|| name.strip_prefix("E:"))
        .unwrap_or(name)
}

/// What the core set up on one connection.
#[derive(Default)]
struct Conn {
    open_replied: bool,
    events: BTreeMap<u32, String>,
    system: BTreeMap<String, u32>,
    flow: bool,
    definitions: BTreeMap<u32, Vec<Datum>>,
    requests: BTreeMap<u32, Request>,
    areas: BTreeMap<u32, String>,
    /// Each area read as it's set, by its request.
    area_reads: BTreeMap<u32, u32>,
    /// The events its groups hear, each by the sim's name, with its group and client event.
    listening: BTreeMap<String, (u32, u32)>,
    /// The input events it subscribed to, by hash.
    inputs: BTreeSet<u64>,
}

struct Datum {
    name: String,
    text: bool,
    datum: u32,
}

struct Request {
    definition: u32,
    object: u32,
    /// The data last sent, for a request that sends only what changed.
    last: Option<Vec<u8>>,
}

impl Sim {
    pub(crate) fn new(
        up: Box<dyn FnMut(Up) + Send>,
        pages: Box<dyn FnMut(Page) + Send>,
        module: Box<dyn Module>,
    ) -> Sim {
        let started = Instant::now();
        Sim {
            up,
            pages,
            module,
            module_stopped: false,
            started,
            watched: None,
            process: None,
            quit: false,
            conns: BTreeMap::new(),
            gone: BTreeMap::new(),
            world: World::default(),
            lacking: BTreeSet::new(),
            aircraft_path: String::new(),
            rejected: BTreeSet::new(),
            open_reply: Duration::ZERO,
            frame_every: Some(Duration::from_secs(1) / FRAMES),
            frame_rate: FRAMES,
            next_frame: started,
            last_frame: None,
            paused: 0,
            late_report: None,
            track: Vec::new(),
            due: Vec::new(),
            opened: Vec::new(),
            calls: Vec::new(),
            keys: Vec::new(),
            rules: Vec::new(),
            hold_polls: 0,
        }
    }

    fn clock(&self) -> u64 {
        self.started.elapsed().as_micros() as u64
    }
}

/// Waits on its messages, the sim's process, and its next frame or signal, as the edge waits
/// on its connections and the sim's process (record/areas/core/03-sim-seam-and-wasm-module.md,
/// "Its thread").
pub(crate) fn run(mut sim: Sim, from: &mpsc::Receiver<ToThread>, wake: &Object) {
    loop {
        while let Ok(message) = from.try_recv() {
            match message {
                ToThread::Call(call) => sim.call(call),
                ToThread::Act(act) => sim.act(act),
                ToThread::Report(to) => {
                    let _ = to.send(sim.report());
                }
                ToThread::Stop => return,
            }
        }
        sim.run_due();
        if sim.frame_every.is_some() && Instant::now() >= sim.next_frame {
            sim.frame();
        }
        let next = sim
            .due
            .iter()
            .map(|(at, _)| *at)
            .chain(sim.frame_every.map(|_| sim.next_frame))
            .min();
        let timeout = next.map_or(INFINITE, |at| {
            at.saturating_duration_since(Instant::now()).as_millis() as u32
        });
        let mut handles = vec![wake.0];
        handles.extend(sim.process.as_ref().map(|(_, process)| process.0));
        // SAFETY: each handle stays open through the wait.
        let woke =
            unsafe { WaitForMultipleObjects(handles.len() as u32, handles.as_ptr(), 0, timeout) };
        if woke == WAIT_OBJECT_0 + 1 {
            sim.exited();
        }
    }
}

impl Sim {
    fn call(&mut self, call: SimCall) {
        match call {
            SimCall::FindProcess => self.find(),
            SimCall::Open { connection, .. } => self.open(connection),
            SimCall::Close { connection } => {
                if self.conns.remove(&connection).is_some() {
                    self.gone.insert(connection.unit, connection);
                    self.world.remove_all(connection);
                }
            }
            SimCall::On {
                connection,
                tag,
                op,
            } => self.on(connection, tag, op),
        }
    }

    fn open(&mut self, connection: Connection) {
        // SimConnect_Open returned E_FAIL until the sim took connections, 109s into its
        // boot (measured on MSFS 2024, 2026-10-09, record/areas/architecture/log.md, "In a
        // flight, a Rust client on SimConnect.dll masks, creates AI objects with liveries, sets
        // input events, reads the camera, and follows the load; the Rust module echoes; Raw
        // Input gets a person's key and button; and the module's clock counts the counter's
        // ticks from near the sim's start").
        if self.process.is_none() {
            self.hand_up(Up::Opened {
                connection,
                result: E_FAIL,
            });
            return;
        }
        // A sim that is shutting down may still return S_OK, which is unverified
        // (record/areas/core/03-sim-seam-and-wasm-module.md, "Connections"). The stand-in
        // plays that case, a connection that never answers, so a bench case shows the core
        // opening nothing after the quit message.
        if self.quit {
            self.hand_up(Up::Opened {
                connection,
                result: S_OK,
            });
            return;
        }
        self.conns.insert(connection, Conn::default());
        self.opened.push(connection);
        self.hand_up(Up::Opened {
            connection,
            result: S_OK,
        });
        let at = Instant::now() + self.open_reply;
        self.schedule(at, Due::OpenReply(connection));
    }

    fn act(&mut self, act: Act) {
        match act {
            Act::Watch { process } => self.watched = Some(process),
            Act::Lose { unit } => {
                let newest = self.conns.keys().rev().find(|c| c.unit == unit).copied();
                if let Some(connection) = newest {
                    self.conns.remove(&connection);
                    self.gone.insert(unit, connection);
                    self.world.remove_all(connection);
                    self.hand_up(Up::Lost { connection });
                }
            }
            Act::Quit => {
                self.quit = true;
                let open: Vec<Connection> = self.conns.keys().copied().collect();
                for connection in open {
                    self.send(connection, &Message::Quit);
                }
            }
            Act::Play(signals) => {
                let mut at = Instant::now();
                for (after, signal) in signals {
                    at += Duration::from_millis(after);
                    self.schedule(at, Due::Signal(signal));
                }
            }
            Act::Reject { name } => {
                self.rejected.insert(bare(&name).to_string());
            }
            Act::OpenReply { delay } => self.open_reply = delay,
            Act::Frames { per_second } => {
                self.frame_every = (per_second > 0).then(|| Duration::from_secs(1) / per_second);
                self.frame_rate = per_second;
                self.next_frame = Instant::now();
                // With its frames stopped, as through a load, the aircraft stands still, and
                // doesn't jump on by the whole stop when they start again.
                self.last_frame = None;
            }
            Act::LateReport { slot, delay } => self.late_report = Some((slot, delay)),
            Act::Track { names } => {
                self.track = names.iter().map(|n| bare(n).to_string()).collect();
            }
            Act::StopModule => self.module_stopped = true,
            Act::Module(module) => {
                self.module = module;
                self.module_stopped = false;
            }
            Act::Set { numbers, texts } => {
                for (name, value) in numbers {
                    self.world.aircraft.set_number(bare(&name), value);
                }
                for (name, value) in texts {
                    self.world.aircraft.set_text(bare(&name), &value);
                }
            }
            Act::SetAvatar { numbers } => {
                for (name, value) in numbers {
                    self.world.avatar.set_number(bare(&name), value);
                }
            }
            Act::Camera(camera) => self.world.set_camera(camera),
            Act::Lack { title } => {
                self.lacking.insert(title);
            }
            Act::Ai(objects) => {
                for ai in objects {
                    let vars = self.world.set_ai(ai.id, ai.kind);
                    for (name, value) in ai.numbers {
                        vars.set_number(bare(&name), value);
                    }
                    for (name, value) in ai.texts {
                        vars.set_text(bare(&name), &value);
                    }
                }
            }
            Act::AiGone { ids } => {
                for id in ids {
                    self.world.remove_ai(id);
                }
            }
            Act::HoldPolls { count } => self.hold_polls = count,
            Act::FrameBurst { count } => {
                for _ in 0..count {
                    self.frame_events();
                }
            }
            Act::ResetVars => self.world.reset_vars(),
            Act::Inputs { events } => {
                for (name, value) in events {
                    let hash = input_hash(&name);
                    self.world.inputs.insert(name, Input { hash, value });
                }
            }
            Act::SetInput { name, value } => self.set_input(&name, value),
            Act::SendEvent { name, data } => self.event_sent(&name, [data, 0, 0, 0, 0], false),
            Act::Rule(rule) => {
                if let When::Every(every) = rule.when {
                    let at = Instant::now() + every;
                    self.schedule(at, Due::Every(self.rules.len()));
                }
                self.rules.push(rule);
            }
            Act::Stale { unit } => {
                if let Some(&connection) = self.gone.get(&unit) {
                    self.hand_up(Up::Message {
                        connection,
                        record: Message::Event {
                            group: u32::MAX,
                            event: 1,
                            data: 0,
                        }
                        .record(),
                        call: None,
                    });
                }
            }
        }
    }

    fn report(&self) -> Report {
        Report {
            opened: self.opened.clone(),
            calls: self.calls.clone(),
            keys: self.keys.clone(),
            variables: self.world.aircraft.variables(),
            avatar: self.world.avatar.variables(),
            inputs: self
                .world
                .inputs
                .iter()
                .map(|(name, input)| (name.clone(), input.value))
                .collect(),
            objects: self.world.made(),
            module_stopped: self.module_stopped,
        }
    }

    /// One of SimConnect's functions, answered as the sim would.
    fn on(&mut self, connection: Connection, tag: Tag, op: Op) {
        let Some(conn) = self.conns.get_mut(&connection) else {
            return;
        };
        self.calls.push(Called {
            connection,
            op: op.clone(),
            before_open_reply: !conn.open_replied,
        });
        match op {
            Op::MapClientEventToSimEvent { event, name } => {
                conn.events.insert(event, name);
            }
            Op::TransmitClientEvent {
                object,
                event,
                data,
                ..
            } => {
                let name = conn.events.get(&event).cloned().unwrap_or_default();
                if let Some((_, var)) = FREEZES.iter().find(|(e, _)| *e == name)
                    && let Some(vars) = self.world.vars_mut(object)
                {
                    vars.set_number(var, f64::from(data));
                }
                if object == 0 {
                    self.move_control(&name, data as i32);
                }
                self.event_sent(&name, [data, 0, 0, 0, 0], false);
            }
            Op::EnumerateInputEvents { request } => self.list_inputs(connection, request),
            Op::GetInputEvent { request, hash } => {
                if let Some(input) = self.world.inputs.values().find(|i| i.hash == hash) {
                    let message = Message::InputValue {
                        request,
                        value: Value::Number(input.value),
                    };
                    self.send(connection, &message);
                }
            }
            Op::SubscribeInputEvent { hash } => {
                conn.inputs.insert(hash);
            }
            Op::AddClientEventToNotificationGroup { group, event, .. } => {
                if let Some(name) = conn.events.get(&event).cloned() {
                    conn.listening.insert(name, (group, event));
                }
            }
            Op::SetNotificationGroupPriority { .. } => {}
            Op::SubscribeToSystemEvent { event, name } => {
                conn.system.insert(name, event);
            }
            Op::SubscribeToFlowEvent => conn.flow = true,
            Op::RequestSystemState { request, state } => {
                let text = if state == "AircraftLoaded" {
                    self.aircraft_path.clone()
                } else {
                    String::new()
                };
                let message = Message::SystemState {
                    request,
                    integer: 0,
                    float: 0.0,
                    text,
                };
                self.send(connection, &message);
            }
            Op::AddToDataDefinition {
                definition,
                name,
                datatype,
                datum,
                ..
            } => {
                if self.rejected.contains(&name) {
                    // Which argument the sim names for an unknown variable is unverified, so
                    // the stand-in names the variable's name, the call's third.
                    let message = Message::Exception {
                        exception: SIMCONNECT_EXCEPTION_NAME_UNRECOGNIZED as u32,
                        send_id: 0,
                        index: 3,
                    };
                    self.send_tagged(connection, &message, tag);
                } else {
                    conn.definitions.entry(definition).or_default().push(Datum {
                        name,
                        text: datatype == SIMCONNECT_DATATYPE_STRING256,
                        datum,
                    });
                }
            }
            Op::RequestDataOnSimObject {
                request,
                definition,
                object,
                period,
                flags,
            } => {
                if period == SIMCONNECT_PERIOD_ONCE {
                    if let Some(data) = self.data(connection, request, definition, object, true) {
                        self.send(connection, &Message::ObjectData(data));
                    }
                } else if flags & SIMCONNECT_DATA_REQUEST_FLAG_CHANGED != 0 {
                    conn.requests.insert(
                        request,
                        Request {
                            definition,
                            object,
                            last: None,
                        },
                    );
                }
            }
            Op::RequestDataOnSimObjectType {
                request,
                definition,
                kind,
                ..
            } => {
                let mut objects = self.world.of_kind(kind);
                let out_of = objects.len() as u32;
                if self.hold_polls > 0 {
                    self.hold_polls -= 1;
                    objects.pop();
                }
                // A poll that finds nothing answers once, with a count of 0
                // (record/areas/traffic-atc/01-traffic-and-atc.md, "Polling").
                if out_of == 0 {
                    let none = Data {
                        request,
                        object: 0,
                        definition,
                        flags: 0,
                        count: 0,
                        entry: 0,
                        out_of: 0,
                        bytes: Vec::new(),
                    };
                    self.send(connection, &Message::ObjectData(none));
                }
                for (entry, object) in (1..).zip(objects) {
                    if let Some(mut data) =
                        self.data(connection, request, definition, object, false)
                    {
                        data.entry = entry;
                        data.out_of = out_of;
                        self.send(connection, &Message::ObjectData(data));
                    }
                }
            }
            Op::SetDataOnSimObject {
                definition,
                object,
                data,
            } => {
                let Some(vars) = self.world.vars_mut(object) else {
                    return;
                };
                let mut at = 0;
                let mut written = Vec::new();
                for d in conn.definitions.get(&definition).into_iter().flatten() {
                    if d.text {
                        let Some(field) = data.get(at..at + 256) else {
                            break;
                        };
                        let end = field.iter().position(|&b| b == 0).unwrap_or(256);
                        vars.set_text(&d.name, &String::from_utf8_lossy(&field[..end]));
                        at += 256;
                    } else {
                        let Some(bytes) = data.get(at..at + 8) else {
                            break;
                        };
                        let value = f64::from_le_bytes(bytes.try_into().unwrap_or([0; 8]));
                        vars.set_number(&d.name, value);
                        written.push((d.name.clone(), value));
                        at += 8;
                    }
                }
                for (name, value) in written {
                    self.trigger(Trigger::Written(&name), Some(value));
                }
            }
            Op::MapClientDataNameToId { name, area } => {
                conn.areas.insert(area, name);
            }
            Op::AddToClientDataDefinition { .. } => {}
            Op::RequestClientData { area, request, .. } => {
                conn.area_reads.insert(request, area);
            }
            Op::SetClientData { area, data, .. } => {
                let name = conn.areas.get(&area).cloned();
                if let Some(name) = name
                    && !self.module_stopped
                    && self.module.slots().contains(&name)
                {
                    let clock = self.clock();
                    self.module.written(&name, &data, clock);
                }
            }
            Op::CallCommBusEvent {
                name,
                broadcast,
                data,
            } => {
                if broadcast & SIMCONNECT_COMM_BUS_BROADCAST_TO_JS != 0 {
                    (self.pages)(Page::CommBus { name, data });
                }
            }
            Op::AICreateSimulatedObject { title, request, .. } => {
                self.create(connection, tag, &title, None, request);
            }
            Op::AICreateNonAtcAircraft {
                title,
                tail,
                request,
                ..
            } => self.create(connection, tag, &title, Some(&tail), request),
            // The sim's AI moves no object the stand-in holds but its own traffic, so a release
            // leaves the object as it is.
            Op::AIReleaseControl { .. } => {}
            Op::AIRemoveObject { object, .. } => self.world.remove(object, connection),
            Op::CameraGet { referential } => {
                let camera = self.world.camera(referential);
                self.send(connection, &Message::Camera(camera));
            }
        }
    }

    /// Creates an object of the SimObject `title`, an aircraft with its tail when `tail` names
    /// one, and hands up its ID under `request`, or an exception tagged with the call for a
    /// title the scenario said the sim lacks.
    fn create(
        &mut self,
        connection: Connection,
        tag: Tag,
        title: &str,
        tail: Option<&str>,
        request: u32,
    ) {
        if self.lacking.contains(title) {
            let message = Message::Exception {
                exception: SIMCONNECT_EXCEPTION_CREATE_OBJECT_FAILED as u32,
                send_id: 0,
                index: 1,
            };
            self.send_tagged(connection, &message, tag);
        } else {
            let object = self.world.create(title, tail, connection);
            self.send(connection, &Message::Assigned { request, object });
        }
    }

    /// A request's values, each after its datum's ID when `tagged`, or `None` for an object the
    /// sim doesn't hold. A by-type read's answer has no tags, as the sim's has none (measured on
    /// MSFS 2024, 2026-11-05, record/areas/avatars/log.md, "A click that took the focus from
    /// the sim left a figure's hand out, and the rest of the session passed").
    fn data(
        &self,
        connection: Connection,
        request: u32,
        definition: u32,
        object: u32,
        tagged: bool,
    ) -> Option<Data> {
        let conn = self.conns.get(&connection)?;
        let datums = conn.definitions.get(&definition)?;
        let vars = self.world.vars(object)?;
        let mut bytes = Vec::new();
        for d in datums {
            if tagged {
                bytes.extend_from_slice(&d.datum.to_le_bytes());
            }
            if d.text {
                let mut field = [0u8; 256];
                let text = vars.text(&d.name);
                let n = text.len().min(255);
                field[..n].copy_from_slice(&text.as_bytes()[..n]);
                bytes.extend_from_slice(&field);
            } else if d.name == "IS USER SIM" {
                // The pilot's own aircraft reads 1, as the sim's does, and every other object 0.
                bytes.extend_from_slice(&f64::from(u8::from(object == 0)).to_le_bytes());
            } else {
                bytes.extend_from_slice(&vars.number(&d.name).to_le_bytes());
            }
        }
        Some(Data {
            request,
            object,
            definition,
            flags: if tagged { 2 } else { 0 },
            count: if tagged { datums.len() as u32 } else { 1 },
            entry: 1,
            out_of: 1,
            bytes,
        })
    }

    /// One frame: the aircraft moves by its velocities, then the module's frame runs, unless
    /// it stopped, then the `Frame` events go up, then each watch whose values changed.
    fn frame(&mut self) {
        self.next_frame += self.frame_every.unwrap_or(Duration::ZERO);
        let now = Instant::now();
        if self.next_frame < now {
            self.next_frame = now;
        }
        // A frame that comes late, as after the thread waited on a busy PC, moves the
        // aircraft by the time that passed, so its speed over the ground stays what its
        // velocity says.
        if let Some(last) = self.last_frame.replace(now)
            && self.paused == 0
        {
            let seconds = (now - last).as_secs_f64();
            motion::fly(&mut self.world.aircraft, seconds);
            self.world.fly_ai(seconds);
        }
        self.world.place_camera();
        if !self.module_stopped {
            let clock = self.clock();
            let (module, world) = (&mut self.module, &mut self.world);
            // A panic in our module stops it in the sim, which marks it DIRTY and runs it no
            // more, while the sim runs on, so the stand-in stops it too
            // (record/areas/build/02-testing.md, "Our WASM module").
            match std::panic::catch_unwind(AssertUnwindSafe(|| module.frame(clock, world))) {
                Ok(writes) => {
                    for (slot, bytes) in writes {
                        let late = self
                            .late_report
                            .as_ref()
                            .filter(|(wanted, _)| *wanted == slot)
                            .map(|&(_, delay)| delay);
                        match late {
                            Some(delay) => {
                                self.late_report = None;
                                self.schedule(Instant::now() + delay, Due::Area(slot, bytes));
                            }
                            None => self.area_written(&slot, &bytes),
                        }
                    }
                }
                Err(_) => self.module_stopped = true,
            }
            for fired in self.world.take_fired() {
                match fired {
                    Fired::H(name) => {
                        self.h_event(&name);
                        self.trigger(Trigger::Fired(&name), None);
                    }
                    Fired::Preset { name, value } => self.call_preset(&name, value),
                    Fired::Key { name, value } => {
                        self.move_control(&name, value);
                        self.event_sent(&name, [value as u32, 0, 0, 0, 0], false);
                    }
                    Fired::Named { name, values } => {
                        // A DWORD each, as SimConnect hands an event on: a negative value as
                        // its two's complement. A component's name has no index in the
                        // stand-in, which models no systems, so it goes as 0.
                        let mut data = [0; 5];
                        for (to, from) in data.iter_mut().zip(&values) {
                            if let KeyArg::Number(n) = from {
                                *to = *n as u32;
                            }
                        }
                        self.move_control(&name, data[0] as i32);
                        // From calculator code, the sim handed a listener an event of two
                        // values as `_EX1`'s message, and one of one value as the legacy
                        // call's (measured on MSFS 2024, 2026-11-27,
                        // record/areas/profiles/log.md, "The Baron took each index event of
                        // its profile through SimConnect and as calculator code").
                        self.event_sent(&name, data, values.len() > 1);
                        self.keys.push((name, values));
                    }
                }
            }
        }
        if !self.track.is_empty() {
            let at = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map_or(0, |d| d.as_micros() as u64);
            let values = self
                .track
                .iter()
                .map(|name| self.world.aircraft.number(name))
                .collect();
            (self.pages)(Page::Track { at, values });
        }
        self.frame_events();
        let changed: Vec<(Connection, u32, u32, u32)> = self
            .conns
            .iter()
            .flat_map(|(&c, conn)| {
                conn.requests
                    .iter()
                    .map(move |(&r, q)| (c, r, q.definition, q.object))
            })
            .collect();
        for (connection, request, definition, object) in changed {
            let Some(data) = self.data(connection, request, definition, object, true) else {
                continue;
            };
            let Some(req) = self
                .conns
                .get_mut(&connection)
                .and_then(|c| c.requests.get_mut(&request))
            else {
                continue;
            };
            if req.last.as_ref() != Some(&data.bytes) {
                req.last = Some(data.bytes.clone());
                self.send(connection, &Message::ObjectData(data));
            }
        }
    }

    /// One `Frame` event on each connection subscribed to it.
    fn frame_events(&mut self) {
        let hearers: Vec<(Connection, u32)> = self
            .conns
            .iter()
            .filter_map(|(&c, conn)| conn.system.get("Frame").map(|&event| (c, event)))
            .collect();
        for (connection, event) in hearers {
            let message = Message::Frame {
                event,
                rate: self.frame_rate as f32,
                speed: 1.0,
            };
            self.send(connection, &message);
        }
    }

    /// The module wrote the area `slot`: each connection that reads it as it's set hears it.
    fn area_written(&mut self, slot: &str, bytes: &[u8]) {
        let readers: Vec<(Connection, u32)> = self
            .conns
            .iter()
            .flat_map(|(&c, conn)| {
                conn.area_reads
                    .iter()
                    .filter(|(_, area)| conn.areas.get(area).map(String::as_str) == Some(slot))
                    .map(move |(&request, _)| (c, request))
            })
            .collect();
        for (connection, request) in readers {
            let data = Data {
                request,
                object: 0,
                definition: 0,
                flags: 0,
                count: 1,
                entry: 1,
                out_of: 1,
                bytes: bytes.to_vec(),
            };
            self.send(connection, &Message::ClientData(data));
        }
    }

    fn schedule(&mut self, at: Instant, due: Due) {
        let place = self.due.partition_point(|(t, _)| *t <= at);
        self.due.insert(place, (at, due));
    }

    fn run_due(&mut self) {
        let now = Instant::now();
        while self.due.first().is_some_and(|(at, _)| *at <= now) {
            let (_, due) = self.due.remove(0);
            match due {
                Due::OpenReply(connection) => {
                    if let Some(conn) = self.conns.get_mut(&connection) {
                        conn.open_replied = true;
                        let open = Message::Open {
                            application: APPLICATION.into(),
                            version: APPLICATION_VERSION,
                            simconnect: SIMCONNECT_VERSION,
                        };
                        self.send(connection, &open);
                    }
                }
                Due::Signal(signal) => self.signal(signal),
                Due::Area(slot, bytes) => self.area_written(&slot, &bytes),
                Due::Then(then, value) => self.then(then, value),
                Due::Every(place) => {
                    if let Some(rule) = self.rules.get(place).cloned()
                        && let When::Every(every) = rule.when
                    {
                        let at = Instant::now() + rule.after;
                        self.schedule(at, Due::Then(rule.then, None));
                        self.schedule(Instant::now() + every, Due::Every(place));
                    }
                }
            }
        }
    }

    /// Sets off each rule watching for `what`, each after its own delay.
    fn trigger(&mut self, what: Trigger, value: Option<f64>) {
        let due: Vec<(Duration, Then)> = self
            .rules
            .iter()
            .filter(|rule| match (&rule.when, &what) {
                (When::Written(a), Trigger::Written(b))
                | (When::Sent(a), Trigger::Sent(b))
                | (When::Fired(a), Trigger::Fired(b)) => no_prefix(a) == no_prefix(b),
                _ => false,
            })
            .map(|rule| (rule.after, rule.then.clone()))
            .collect();
        for (after, then) in due {
            self.schedule(Instant::now() + after, Due::Then(then, value));
        }
    }

    /// A rule's action, with the value that set it off.
    fn then(&mut self, then: Then, value: Option<f64>) {
        match then {
            Then::Set { name, value: to } => {
                let to = to.or(value).unwrap_or(0.0);
                self.world.aircraft.set_number(bare(&name), to);
            }
            Then::Add { name, by } => {
                let name = bare(&name);
                let to = self.world.aircraft.number(name) + by;
                self.world.aircraft.set_number(name, to);
            }
            Then::Flip { name } => {
                let name = bare(&name);
                let to = if self.world.aircraft.number(name) == 0.0 {
                    1.0
                } else {
                    0.0
                };
                self.world.aircraft.set_number(name, to);
            }
            Then::SetInput { name, value: to } => {
                self.set_input(&name, to.or(value).unwrap_or(0.0));
            }
            Then::Fire { name } => self.h_event(&name),
            Then::Send { name, data } => {
                let data = data.or(value.map(|v| v as u32)).unwrap_or(0);
                self.event_sent(&name, [data, 0, 0, 0, 0], false);
            }
        }
    }

    /// An `H:` event reaches the sim's pages.
    fn h_event(&mut self, name: &str) {
        (self.pages)(Page::HEvent {
            name: no_prefix(name).to_string(),
        });
    }

    /// The event `name` fired, as a `K:` event sent by anyone: each connection listening hears
    /// it, and each rule watching for it acts.
    fn event_sent(&mut self, name: &str, data: [u32; 5], ex1: bool) {
        let name = no_prefix(name);
        let hearers: Vec<(Connection, u32, u32)> = self
            .conns
            .iter()
            .filter_map(|(&c, conn)| conn.listening.get(name).map(|&(g, e)| (c, g, e)))
            .collect();
        for (connection, group, event) in hearers {
            let message = if ex1 {
                Message::EventEx1 { group, event, data }
            } else {
                Message::Event {
                    group,
                    event,
                    data: data[0],
                }
            };
            self.send(connection, &message);
        }
        self.trigger(Trigger::Sent(name), Some(f64::from(data[0] as i32)));
    }

    /// An axis event moves the pilot's aircraft's control: each surface's variable takes its
    /// event's value negated, in Position 16k, as each read on the Baron 58P through our
    /// masking probe (measured on MSFS 2024, 2026-10-01,
    /// experiments/areas/flight-controls/results/p01-mask-2026-10-01-20-28-54.txt), and each
    /// brake's takes its event's value plus 16,384, a straight line where the 58P's brakes
    /// followed a curve, reading 8,846 for an event of 0 (measured on MSFS 2024, 2026-11-11,
    /// record/areas/flight-model/log.md, "In the sim the 58P follows a stand-in's path within
    /// centimeters, a figure on the following machine slid along the aircraft, and the brake
    /// events follow a curve").
    fn move_control(&mut self, name: &str, value: i32) {
        let aircraft = &mut self.world.aircraft;
        let value = f64::from(value);
        match no_prefix(name) {
            "AXIS_AILERONS_SET" => aircraft.set_number("AILERON POSITION", -value),
            "AXIS_ELEVATOR_SET" => aircraft.set_number("ELEVATOR POSITION", -value),
            "AXIS_RUDDER_SET" => aircraft.set_number("RUDDER POSITION", -value),
            "AXIS_LEFT_BRAKE_SET" => {
                aircraft.set_number(
                    "BRAKE LEFT POSITION",
                    (value + 16_384.0).clamp(0.0, 32_767.0),
                );
            }
            "AXIS_RIGHT_BRAKE_SET" => {
                aircraft.set_number(
                    "BRAKE RIGHT POSITION",
                    (value + 16_384.0).clamp(0.0, 32_767.0),
                );
            }
            _ => {}
        }
    }

    /// The module called a preset, named as its input event and an operation, such as
    /// `ELECTRICAL_Battery_1_Toggle`: its input event moves by the operation, and a name with
    /// no such input event or operation does nothing, as a bare
    /// write of an input event did nothing on the Baron 58P (measured on MSFS 2024, 2026-08-29,
    /// fsc-editor, `docs/sim-vars/build/v1-log.md`, "2026-08-29 — The arity probes: bare K: pops
    /// one and broadcasts; bare B: writes are per-preset dead air").
    fn call_preset(&mut self, name: &str, value: Option<f64>) {
        self.trigger(Trigger::Fired(name), value);
        let Some((event, operation)) = name.rsplit_once('_') else {
            return;
        };
        let Some(now) = self.world.inputs.get(event).map(|i| i.value) else {
            return;
        };
        let to = match operation.to_ascii_lowercase().as_str() {
            "set" => value.unwrap_or(now),
            "toggle" => 1.0 - now.clamp(0.0, 1.0),
            "on" => 1.0,
            "off" => 0.0,
            "inc" => now + 1.0,
            "dec" => now - 1.0,
            _ => return,
        };
        self.set_input(event, to);
    }

    /// Moves an input event, and tells each connection subscribed to it.
    fn set_input(&mut self, name: &str, value: f64) {
        let Some(input) = self.world.inputs.get_mut(no_prefix(name)) else {
            return;
        };
        input.value = value;
        let hash = input.hash;
        let subscribed: Vec<Connection> = self
            .conns
            .iter()
            .filter(|(_, conn)| conn.inputs.contains(&hash))
            .map(|(&c, _)| c)
            .collect();
        for connection in subscribed {
            let value = Value::Number(value);
            self.send(connection, &Message::InputChanged { hash, value });
        }
    }

    /// `SimConnect_EnumerateInputEvents`' answer, in pages, with each name in capitals, as the
    /// sim listed the Baron 58P's `ELECTRICAL_Battery_1` as `ELECTRICAL_BATTERY_1` (measured
    /// on MSFS 2024, 2026-11-09, record/areas/sync/log.md, "The first session in the sim stopped
    /// on a catch-up that six unread instrument() entries held open").
    fn list_inputs(&mut self, connection: Connection, request: u32) {
        let events: Vec<InputEvent> = self
            .world
            .inputs
            .iter()
            .map(|(name, input)| InputEvent {
                name: name.to_ascii_uppercase(),
                hash: input.hash,
            })
            .collect();
        let out_of = events.len().div_ceil(INPUT_PAGE).max(1) as u32;
        let mut pages = events.chunks(INPUT_PAGE).map(<[_]>::to_vec);
        for entry in 0..out_of {
            let message = Message::InputEvents {
                request,
                entry,
                out_of,
                events: pages.next().unwrap_or_default(),
            };
            self.send(connection, &message);
        }
    }

    /// A played signal, which each connection subscribed to it hears.
    fn signal(&mut self, signal: Signal) {
        if let Signal::AircraftLoaded(path) = &signal {
            self.aircraft_path = path.clone();
        }
        if let Signal::Pause(flags) = &signal {
            self.paused = *flags;
        }
        let hearers: Vec<(Connection, Message)> = self
            .conns
            .iter()
            .filter_map(|(&c, conn)| {
                let system = |name: &str| conn.system.get(name).copied();
                let message = match &signal {
                    Signal::AircraftLoaded(path) => Message::Filename {
                        event: system("AircraftLoaded")?,
                        file: path.clone(),
                    },
                    Signal::FlightLoaded(path) => Message::Filename {
                        event: system("FlightLoaded")?,
                        file: path.clone(),
                    },
                    Signal::Flow(event) if conn.flow => Message::Flow {
                        event: *event,
                        path: String::new(),
                    },
                    Signal::Flow(_) => return None,
                    Signal::Pause(flags) => Message::Event {
                        group: u32::MAX,
                        event: system("Pause_EX1")?,
                        data: *flags,
                    },
                };
                Some((c, message))
            })
            .collect();
        for (connection, message) in hearers {
            self.send(connection, &message);
        }
    }

    fn send(&mut self, connection: Connection, message: &Message) {
        self.hand_up(Up::Message {
            connection,
            record: message.record(),
            call: None,
        });
    }

    /// Hands up an exception already tagged with the call that caused it, as the edge tags
    /// one by its packet ID.
    fn send_tagged(&mut self, connection: Connection, message: &Message, tag: Tag) {
        self.hand_up(Up::Message {
            connection,
            record: message.record(),
            call: Some(tag),
        });
    }

    fn hand_up(&mut self, up: Up) {
        (self.up)(up);
    }

    /// Finds the watched process, as the edge finds the sim's, while it holds none: a
    /// process that has already exited isn't found, as the edge's list of running
    /// processes wouldn't hold it.
    fn find(&mut self) {
        let Some(id) = self.watched.filter(|_| self.process.is_none()) else {
            return;
        };
        // SAFETY: OpenProcess takes access rights, an inherit flag, and an ID.
        let handle = unsafe {
            OpenProcess(
                PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE,
                0,
                id,
            )
        };
        if handle.is_null() {
            return;
        }
        let process = Object(handle);
        // SAFETY: the handle stays open through the call, and a 0ms wait only polls.
        if unsafe { WaitForSingleObject(process.0, 0) } != WAIT_TIMEOUT {
            return;
        }
        let mut times = [FILETIME::default(); 4];
        let [created, exited, kernel, user] = &mut times;
        // SAFETY: the handle stays open through the call, which writes the four times.
        if unsafe { GetProcessTimes(process.0, created, exited, kernel, user) } == 0 {
            return;
        }
        let created = u64::from(times[0].dwHighDateTime) << 32 | u64::from(times[0].dwLowDateTime);
        self.process = Some((id, process));
        self.quit = false;
        self.hand_up(Up::Found {
            process: id,
            created,
        });
    }

    /// Hands up the exit code of the sim's process, and nothing more for the connections it
    /// drops, as a kill of the sim reached the core as its process's exit, with no lost
    /// connection or failed call before it (measured on MSFS 2024, 2026-10-21,
    /// record/areas/core/log.md, "Stage 4's core follows the sim through three boots and five
    /// loads, and replays all of it, but ending a flight sends no BACK_TO_MAIN_MENU, and a
    /// failed open blocks for 4.5s").
    fn exited(&mut self) {
        let Some((id, process)) = self.process.take() else {
            return;
        };
        let mut code = 0;
        // SAFETY: the handle stays open through the call, which writes the code.
        unsafe { GetExitCodeProcess(process.0, &mut code) };
        // The bench may already have named the next sim's stub, which stays watched.
        if self.watched == Some(id) {
            self.watched = None;
        }
        for connection in std::mem::take(&mut self.conns).into_keys() {
            self.gone.insert(connection.unit, connection);
            self.world.remove_all(connection);
        }
        self.hand_up(Up::Exited { code });
    }
}
