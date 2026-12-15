//! The sync engine's own tests, with no core and no sim: each machine is an engine, a frame is a
//! `frame` call, and the test plays the aircraft's readings and the stream's deliveries by hand,
//! from the sync units' cases for the bench (record/areas/sync/05-units.md, "Cases for the
//! bench").

// The timing test reads the clock, which the root's clippy.toml forbids only in code on the loop.
#![allow(clippy::disallowed_methods)]

use profile_engine::{
    Arg, Count, EventEntry, KeyValue, Name, Owner, Read, Resolved, StateEntry, Steps, Write,
};
use sync_engine::{
    Action, Applied, Arrived, CatchUpState, Change, Control, Ctx, Engine, Given, Load, LogStep,
    Origin, Out, Pace, Planned, Ready, Sandbox, Seen, Stamp, Step, Value, VectorClock, Why,
    Withdrawal,
};

const SECOND: u64 = 1_000_000;
/// When each machine's profile loads, 100s after a Ready to fly at 0, so the aircraft has
/// settled unless a test says otherwise.
const START: u64 = 100 * SECOND;
/// A frame at about 60 fps.
const FRAME: u64 = 16_667;

const PF: Origin = Origin {
    pilot: [1; 16],
    restart: 0,
};
const PM: Origin = Origin {
    pilot: [2; 16],
    restart: 0,
};

fn l(name: &str) -> Name {
    Name::L {
        name: name.into(),
        unit: None,
    }
}

fn k(name: &str) -> Name {
    Name::K {
        name: name.into(),
        values: Vec::new(),
    }
}

/// A `K:` action's values, all numbers.
fn numbers(values: &[f64]) -> Vec<KeyValue> {
    values.iter().map(|n| KeyValue::Number(*n)).collect()
}

fn state(key: &str, read: Name, write: Write) -> StateEntry {
    StateEntry {
        key: key.into(),
        name: key.replace('_', " "),
        notes: None,
        read: Read::Name(read),
        tolerance: None,
        write,
        owner: Owner::Shared,
        variants: Default::default(),
        ignore: Vec::new(),
        features: Default::default(),
    }
}

fn event(key: &str, on: Name, write: Write) -> EventEntry {
    EventEntry {
        key: key.into(),
        name: key.replace('_', " "),
        notes: None,
        on,
        write,
        variants: Default::default(),
        ignore: Vec::new(),
        features: Default::default(),
    }
}

fn profile(state: Vec<StateEntry>, events: Vec<EventEntry>) -> Resolved {
    Resolved {
        variants: vec!["base".into()],
        pace: None,
        state,
        events,
        features: Default::default(),
    }
}

/// One machine: its engine, who it is, what it puts out, and the stream's numbering of its own
/// changes.
struct Machine {
    engine: Engine,
    me: Origin,
    pf: Origin,
    at: u64,
    preflight_ended: bool,
    catching_up: bool,
    out: Vec<Out>,
    clock: VectorClock,
}

impl Machine {
    fn new(me: Origin, profile: &Resolved) -> Machine {
        Machine::loaded(me, profile, Ready::At(0))
    }

    fn loaded(me: Origin, profile: &Resolved, ready: Ready) -> Machine {
        Machine::load_with(me, profile, ready, Engine::load)
    }

    /// A machine whose engine runs only the writes it's asked for, as the profile extension's
    /// Run has its own.
    fn only_asked(me: Origin, profile: &Resolved) -> Machine {
        Machine::load_with(me, profile, Ready::At(0), Engine::load_only_asked)
    }

    fn load_with(
        me: Origin,
        profile: &Resolved,
        ready: Ready,
        load_engine: fn(&Resolved, Sandbox, Load) -> Engine,
    ) -> Machine {
        let load = Load {
            at: START,
            ready,
            settle: sync_engine::SETTLE,
        };
        Machine {
            engine: load_engine(profile, Sandbox::new(), load),
            me,
            pf: PF,
            at: START,
            preflight_ended: true,
            catching_up: false,
            out: Vec::new(),
            clock: VectorClock::default(),
        }
    }

    fn cx(&self) -> Ctx {
        Ctx {
            at: self.at,
            me: self.me,
            control: Control {
                generation: 1,
                pf: self.pf.pilot,
            },
            catching_up: self.catching_up,
            preflight_ended: self.preflight_ended,
        }
    }

    /// The watch for `entry`'s name `name`.
    fn watch(&self, name: &Name) -> usize {
        self.engine
            .watches()
            .iter()
            .position(|w| &w.name == name)
            .unwrap_or_else(|| panic!("no watch for {name}"))
    }

    fn read(&mut self, name: &Name, value: f64) {
        let watch = self.watch(name);
        let out = self.engine.seen(
            Seen::Value {
                watch,
                value: Value::Number(value),
            },
            self.cx(),
        );
        self.out.extend(out);
    }

    fn fired(&mut self, name: &Name, value: Option<f64>) {
        let watch = self.watch(name);
        let out = self.engine.seen(Seen::Fired { watch, value }, self.cx());
        self.out.extend(out);
    }

    fn frame(&mut self) {
        self.at += FRAME;
        let out = self.engine.frame(self.cx());
        self.out.extend(out);
    }

    /// Frames until `us` has passed.
    fn wait(&mut self, us: u64) {
        let until = self.at + us;
        while self.at < until {
            self.frame();
        }
    }

    fn arrive(&mut self, entry: &str, value: f64, stamp: Stamp) -> Applied {
        let (applied, out) = self.engine.arrived(
            entry,
            Arrived::Change {
                value: Value::Number(value),
                stamp,
            },
            self.cx(),
        );
        self.out.extend(out);
        applied
    }

    fn arrive_fired(&mut self, entry: &str, value: Option<f64>) -> Applied {
        let (applied, out) = self.engine.arrived(
            entry,
            Arrived::Fired {
                value: value.map(Value::Number),
            },
            self.cx(),
        );
        self.out.extend(out);
        applied
    }

    /// The stream sends each change this machine handed it, numbering it, and returns each with
    /// its stamp, as `CockpitSent` hands state sync the stamp.
    fn send_all(&mut self) -> Vec<(Change, Stamp)> {
        let mut sent = Vec::new();
        for o in std::mem::take(&mut self.out) {
            match o {
                Out::Send(change) => {
                    let number = self.clock.bump(self.me);
                    let stamp = Stamp {
                        origin: self.me,
                        number,
                        clock: self.clock.clone(),
                        pilot_flying: self.pf.pilot,
                    };
                    self.engine.sent(&change.entry, stamp.clone(), self.at);
                    sent.push((change, stamp));
                }
                other => self.out.push(other),
            }
        }
        sent
    }

    /// Takes the outs so far.
    fn take(&mut self) -> Vec<Out> {
        std::mem::take(&mut self.out)
    }

    /// The actions put out so far, which are taken.
    fn acts(&mut self) -> Vec<Action> {
        let mut acts = Vec::new();
        for o in self.take() {
            match o {
                Out::Act(a) => acts.push(a),
                other => self.out.push(other),
            }
        }
        acts
    }

    fn sends(&self) -> Vec<&Change> {
        self.out
            .iter()
            .filter_map(|o| match o {
                Out::Send(c) => Some(c),
                _ => None,
            })
            .collect()
    }

    fn flags(&self) -> usize {
        self.out
            .iter()
            .filter(|o| matches!(o, Out::Flag(_)))
            .count()
    }

    /// A machine whose engine keeps its log from the load.
    fn logging(me: Origin, profile: &Resolved) -> Machine {
        let mut m = Machine::new(me, profile);
        m.engine.keep_log(true);
        m
    }

    /// The log so far, row by row in the order each began: its number, its entry, and its steps.
    fn rows(&mut self) -> Vec<(u32, String, Vec<String>)> {
        rows(&self.engine.take_log())
    }
}

fn rows(log: &[LogStep]) -> Vec<(u32, String, Vec<String>)> {
    let mut rows: Vec<(u32, String, Vec<String>)> = Vec::new();
    for s in log {
        match rows.iter_mut().find(|(row, _, _)| *row == s.row) {
            Some((_, _, steps)) => steps.push(said(&s.step)),
            None => rows.push((s.row, s.entry.clone(), vec![said(&s.step)])),
        }
    }
    rows
}

/// A step in a few words, for the tests' assertions.
fn said(step: &Step) -> String {
    let v = |v: &Value| match v {
        Value::Number(n) => n.to_string(),
        Value::Text(t) => t.clone(),
    };
    let maybe = |o: &Option<Value>| o.as_ref().map_or("none".into(), v);
    match step {
        Step::LocalChange { value } => format!("local change {}", maybe(value)),
        Step::Arrived { value } => format!("arrived {}", maybe(value)),
        Step::CaughtUp { value } => format!("catch-up {}", v(value)),
        Step::ControlPassed { value } => format!("control passed {}", v(value)),
        Step::Sent => "sent".into(),
        Step::Replaced => "replaced".into(),
        Step::Withdrawn { why } => match why {
            Withdrawal::Lost => "withdrawn: lost".into(),
            Withdrawal::Undone => "withdrawn: undone".into(),
        },
        Step::NotSentDuringPreflight => "not sent during preflight".into(),
        Step::PutBack { value } => format!("put back {}", v(value)),
        Step::PutBackCarriesOn => "put back carries on".into(),
        Step::MatchesSyncedValue => "matches its synced value".into(),
        Step::NotSent => "not sent".into(),
        Step::TooLarge { bytes } => format!("too large {bytes}"),
        Step::Stopped { why } => format!("stopped {why:?}"),
        Step::ReportedTwice => "reported twice".into(),
        Step::Ignored { event } => format!("ignored {event}"),
        Step::Lost => "lost".into(),
        Step::Won => "won".into(),
        Step::Compared => "compared".into(),
        Step::Matches => "matches".into(),
        Step::Differs { reading } => format!("differs {}", maybe(reading)),
        Step::AwaitingReading => "waits for a first reading".into(),
        Step::FirstReading { value } => format!("first reading {}", v(value)),
        Step::WaitsFor { ahead } => format!("waits for {}", ahead.join(", ")),
        Step::NowReads { value } => format!("now reads {}", v(value)),
        Step::AlreadyMatches => "already matches".into(),
        Step::Writes { actions } => {
            let actions: Vec<String> = actions
                .iter()
                .map(|a| {
                    let values: Vec<String> = a.values.iter().map(v).collect();
                    [a.name.clone(), values.join(" ")]
                        .join(" ")
                        .trim()
                        .to_string()
                })
                .collect();
            format!("writes {}", actions.join(", ")).trim().to_string()
        }
        Step::Waits { pace } => format!("waits {pace}"),
        Step::Passes { value } => format!("passes {}", v(value)),
        Step::FunctionFailed { .. } => "function failed".into(),
        Step::Pending { value } => format!("pending {}", v(value)),
        Step::ReadBack { value, landed } => {
            format!(
                "read back {}{}",
                v(value),
                if *landed { ", landed" } else { "" }
            )
        }
        Step::NeverLanded { reading } => format!("never landed {}", maybe(reading)),
        Step::WarningSkipped => "warning skipped".into(),
        Step::TokenUsed => "token used".into(),
        Step::TokenExpired => "token expired".into(),
        Step::IgnoreExpired { event } => format!("ignore expired {event}"),
        Step::NoValue => "no value".into(),
        Step::DroppedRefused => "dropped: refused".into(),
        Step::ShadowRestored { value } => format!("shadow restored {}", v(value)),
        Step::SkippedStopped => "skipped: stopped".into(),
    }
}

/// One row as `Machine::rows` gives it, for comparing.
fn row(n: u32, entry: &str, steps: &[&str]) -> (u32, String, Vec<String>) {
    (
        n,
        entry.into(),
        steps.iter().map(|s| (*s).to_string()).collect(),
    )
}

/// A stamp of another machine's, made after it saw `seen`'s changes.
fn stamp(origin: Origin, number: u64, seen: &[(Origin, u64)]) -> Stamp {
    let mut clock = VectorClock::default();
    clock.set(origin, number);
    for (o, n) in seen {
        clock.set(*o, *n);
    }
    Stamp {
        origin,
        number,
        clock,
        pilot_flying: PF.pilot,
    }
}

fn set(name: &Name, value: f64) -> Action {
    Action::Set {
        name: name.clone(),
        value: Value::Number(value),
    }
}

#[test]
fn a_knob_turned_a_detent_a_frame_sends_nothing_back_while_its_reading_lags() {
    let hdg = l("HDG");
    let p = profile(
        vec![state("heading", hdg.clone(), Write::Name(hdg.clone()))],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&hdg, 99.0);
    for (n, value) in [100.0, 101.0, 102.0].into_iter().enumerate() {
        assert_eq!(
            pm.arrive("heading", value, stamp(PF, n as u64 + 1, &[])),
            Applied::Done
        );
        pm.frame();
        // The reading a frame behind the write.
        if value > 100.0 {
            pm.read(&hdg, value - 1.0);
        }
    }
    pm.read(&hdg, 102.0);
    pm.wait(2 * SECOND);
    assert_eq!(
        pm.acts(),
        vec![set(&hdg, 100.0), set(&hdg, 101.0), set(&hdg, 102.0)]
    );
    assert!(
        pm.sends().is_empty(),
        "a lagging reading is a write's read back: {:?}",
        pm.out
    );
    assert_eq!(pm.flags(), 0);

    // A pilot turning it back through 101 a second later is heard.
    pm.read(&hdg, 101.0);
    assert_eq!(pm.sends().len(), 1);
}

#[test]
fn a_stepping_write_counts_its_own_steps_and_aims_again_from_its_count() {
    let hdg = Name::A {
        name: "AUTOPILOT HEADING LOCK DIR".into(),
        unit: "Degrees".into(),
    };
    let write = Write::Steps(Steps {
        inc: k("HEADING_BUG_INC"),
        dec: k("HEADING_BUG_DEC"),
        step: 1.0,
        wrap: Some(true),
        range: Some((0.0, 359.0)),
        pace: None,
    });
    let p = profile(vec![state("heading", hdg.clone(), write)], vec![]);
    let mut pm = Machine::new(PM, &p);
    pm.read(&hdg, 358.0);
    // 358 to 2 is four steps up through 0, the shorter way round.
    assert_eq!(
        pm.arrive("heading", 2.0, stamp(PF, 1, &[])),
        Applied::Stepping
    );
    pm.frame();
    pm.read(&hdg, 359.0);
    // A new value while it steps aims again from its count, 0, not from the lagging reading.
    assert_eq!(
        pm.arrive("heading", 3.0, stamp(PF, 2, &[])),
        Applied::Stepping
    );
    for _ in 0..6 {
        pm.frame();
    }
    for value in [0.0, 1.0, 2.0, 3.0] {
        pm.read(&hdg, value);
    }
    let outs = pm.take();
    let steps = outs
        .iter()
        .filter(
            |o| matches!(o, Out::Act(Action::Key { name, .. }) if *name == k("HEADING_BUG_INC")),
        )
        .count();
    assert_eq!(
        steps, 5,
        "358 to 3 is five steps, and none past it: {outs:?}"
    );
    assert!(outs.iter().any(|o| *o == Out::Stepped("heading".into())));
    assert!(!outs.iter().any(|o| matches!(o, Out::Send(_))), "{outs:?}");
}

#[test]
fn a_toggle_over_a_lamp_that_lights_late_flips_once_and_is_flagged() {
    let beacon = l("BEACON_LAMP");
    let toggle = k("TOGGLE_BEACON_LIGHTS");
    let p = profile(
        vec![state(
            "beacon",
            beacon.clone(),
            Write::Toggle(toggle.clone()),
        )],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&beacon, 0.0);
    pm.arrive("beacon", 1.0, stamp(PF, 1, &[]));
    pm.wait(2 * SECOND);
    pm.read(&beacon, 1.0);
    pm.wait(SECOND);
    let flips = pm
        .out
        .iter()
        .filter(|o| matches!(o, Out::Act(Action::Key { name, .. }) if *name == toggle))
        .count();
    assert_eq!(flips, 1, "a write gets one attempt: {:?}", pm.out);
    assert_eq!(pm.flags(), 1);
}

/// The C172's pitot cover flips only when its preset gets 1 (record/areas/profiles/log.md,
/// 2026-11-27), so its toggle sends the preset's own value, whichever way the cover goes.
#[test]
fn a_toggle_of_a_b_with_its_own_value_sends_that_value_only_where_the_readings_differ() {
    let cover = Name::A {
        name: "COVER ON:2".into(),
        unit: "Bool".into(),
    };
    let preset = Name::B {
        name: "UNKNOWN_COVER_PITOT_Set".into(),
        value: Some(1.0),
    };
    let p = profile(
        vec![state(
            "pitot_cover",
            cover.clone(),
            Write::Toggle(preset.clone()),
        )],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&cover, 1.0);
    pm.arrive("pitot_cover", 0.0, stamp(PF, 1, &[]));
    pm.frame();
    assert_eq!(pm.acts(), vec![set(&preset, 1.0)], "off sends 1 too");
    pm.read(&cover, 0.0);
    pm.arrive("pitot_cover", 1.0, stamp(PF, 2, &[]));
    pm.frame();
    assert_eq!(pm.acts(), vec![set(&preset, 1.0)]);
    pm.read(&cover, 1.0);
    pm.arrive("pitot_cover", 1.0, stamp(PF, 3, &[]));
    pm.frame();
    assert!(pm.acts().is_empty(), "the cover already matches");
}

#[test]
fn write_sends_a_b_with_its_own_value_and_takes_no_other() {
    let x = l("X");
    let preset = Name::B {
        name: "X_Set".into(),
        value: Some(1.0),
    };
    let p = profile(
        vec![state(
            "x",
            x.clone(),
            Write::Function("(value) => { write(B('X_Set', 1)) }".into()),
        )],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&x, 1.0);
    pm.arrive("x", 0.0, stamp(PF, 1, &[]));
    pm.frame();
    assert_eq!(pm.acts(), vec![set(&preset, 1.0)]);

    let p = profile(
        vec![state(
            "x",
            x.clone(),
            Write::Function("(value) => { write(B('X_Set', 1), value) }".into()),
        )],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&x, 1.0);
    let failed = pm.engine.plan("x", number(0.0)).unwrap_err();
    assert!(
        failed.contains("write() sends a B() with its own value, and takes no other"),
        "{failed}"
    );
    pm.arrive("x", 0.0, stamp(PF, 1, &[]));
    pm.frame();
    let out = pm.take();
    assert!(!out.iter().any(|o| matches!(o, Out::Act(_))), "{out:?}");
}

/// A counting read looks its token up by name, and a preset's report carries the input event's
/// value rather than the one sent, so a counted entry's own `B('KNOB_Inc', 1)` steps stay home.
#[test]
fn a_counted_entry_stepping_with_a_b_of_its_own_value_sends_none_of_its_own_steps_back() {
    let inc = Name::B {
        name: "KNOB_Inc".into(),
        value: None,
    };
    let knob = Read::Count(Box::new(Count {
        default: 0.0,
        inc: Some(inc.clone()),
        dec: Some(Name::B {
            name: "KNOB_Dec".into(),
            value: None,
        }),
        step: 1.0,
        set: None,
        count: None,
        wrap: false,
        range: (0.0, 10.0),
    }));
    let write = Write::Steps(Steps {
        inc: Name::B {
            name: "KNOB_Inc".into(),
            value: Some(1.0),
        },
        dec: Name::B {
            name: "KNOB_Dec".into(),
            value: Some(1.0),
        },
        step: 1.0,
        wrap: None,
        range: None,
        pace: None,
    });
    let mut entry = state("knob", l("unused"), write);
    entry.read = knob;
    let p = profile(vec![entry], vec![]);
    let mut pm = Machine::new(PM, &p);
    pm.arrive("knob", 2.0, stamp(PF, 1, &[]));
    pm.wait(SECOND / 10);
    assert_eq!(pm.acts().len(), 2);
    for reported in [5.0, 6.0] {
        pm.fired(&inc, Some(reported));
        pm.wait(SECOND / 10);
    }
    assert!(pm.sends().is_empty(), "{:?}", pm.out);
    assert_eq!(pm.engine.give().entries[0].value, Value::Number(2.0));
}

#[test]
fn a_write_function_that_writes_nothing_is_flagged_and_one_behind_the_battery_in_catch_up_waits_for_it()
 {
    let battery = l("BATTERY");
    let xpdr = l("XPDR");
    let function = r#"(value) => {
      if (state.battery === 0) return
      write(K('SET_XPDR_MODE'), value)
    }"#;
    let p = profile(
        vec![
            state("battery", battery.clone(), Write::Name(battery.clone())),
            state("xpdr", xpdr.clone(), Write::Function(function.into())),
        ],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&battery, 0.0);
    pm.read(&xpdr, 0.0);
    pm.arrive("xpdr", 2.0, stamp(PF, 1, &[]));
    assert!(
        pm.acts().is_empty(),
        "with the battery off the function writes nothing"
    );
    pm.wait(2 * SECOND);
    assert_eq!(
        pm.flags(),
        1,
        "a run that writes nothing is judged by the cockpit"
    );

    // In catch-up's burst, right behind the battery, whose reading hasn't come yet.
    let mut late = Machine::new(PM, &p);
    late.read(&battery, 0.0);
    late.read(&xpdr, 0.0);
    late.catching_up = true;
    let out = late.engine.take(
        &CatchUpState {
            entries: vec![entry("battery", 1.0), entry("xpdr", 2.0)],
        },
        late.cx(),
    );
    late.out.extend(out);
    assert_eq!(
        late.acts(),
        vec![set(&battery, 1.0)],
        "the transponder's function waits for the battery's write to read back"
    );
    late.read(&battery, 1.0);
    late.frame();
    late.frame();
    assert_eq!(
        late.acts(),
        vec![Action::Key {
            name: k("SET_XPDR_MODE"),
            values: numbers(&[2.0])
        }],
        "behind the battery, the function finds it on"
    );
    late.read(&xpdr, 2.0);
    late.wait(2 * SECOND);
    assert_eq!(late.flags(), 0);
}

/// A 58P's two vertical modes: altitude hold's function, which sends one of two events, and
/// vertical speed mode's toggle.
fn vertical_modes() -> (Name, Name, Resolved) {
    let alt = l("ALT_HOLD");
    let vs = l("VS_HOLD");
    let function = r#"(value) => {
      if (value == state.alt) return
      write(value ? K('AP_ALT_HOLD') : K('AP_PITCH_LEVELER_ON'))
    }"#;
    let p = profile(
        vec![
            state("alt", alt.clone(), Write::Function(function.into())),
            state("vs", vs.clone(), Write::Toggle(k("AP_PANEL_VS_HOLD"))),
        ],
        vec![],
    );
    (alt, vs, p)
}

fn key(name: &str) -> Action {
    Action::Key {
        name: k(name),
        values: Vec::new(),
    }
}

#[test]
fn a_toggle_that_arrives_with_another_entrys_write_decides_once_that_write_reads_back() {
    let (alt, vs, p) = vertical_modes();
    let mut pm = Machine::new(PM, &p);
    pm.read(&alt, 0.0);
    pm.read(&vs, 1.0);
    // The pilot flying pressed ALT in vertical speed mode: altitude hold on and vertical speed
    // mode off.
    assert_eq!(pm.arrive("alt", 1.0, stamp(PF, 1, &[])), Applied::Done);
    assert_eq!(pm.arrive("vs", 0.0, stamp(PF, 2, &[])), Applied::Stepping);
    assert_eq!(pm.acts(), vec![key("AP_ALT_HOLD")]);
    pm.frame();
    pm.frame();
    assert!(
        pm.acts().is_empty(),
        "the toggle waits while altitude hold's write is pending"
    );
    // The autopilot turns vertical speed mode off with altitude hold, and both read back in one
    // frame.
    pm.read(&alt, 1.0);
    pm.frame();
    assert!(
        !pm.out.contains(&Out::Stepped("vs".into())),
        "the toggle waits a frame more, for the rest of that frame's readings"
    );
    pm.read(&vs, 0.0);
    pm.frame();
    assert!(
        pm.acts().is_empty(),
        "the toggle finds vertical speed mode already off"
    );
    assert!(pm.out.contains(&Out::Stepped("vs".into())));
    pm.wait(2 * SECOND);
    assert!(
        pm.sends().is_empty(),
        "the mode altitude hold turned off isn't this pilot's change: {:?}",
        pm.out
    );
    assert_eq!(pm.flags(), 0);
}

#[test]
fn a_waiting_toggle_goes_once_the_write_before_it_is_flagged_and_flips_when_it_must() {
    let (alt, vs, p) = vertical_modes();
    let mut pm = Machine::new(PM, &p);
    pm.read(&alt, 0.0);
    pm.read(&vs, 1.0);
    pm.arrive("alt", 1.0, stamp(PF, 1, &[]));
    assert_eq!(pm.arrive("vs", 0.0, stamp(PF, 2, &[])), Applied::Stepping);
    assert_eq!(pm.acts(), vec![key("AP_ALT_HOLD")]);
    // Altitude hold never reads back, as on an aircraft that ignores the event.
    pm.wait(SECOND);
    assert!(pm.acts().is_empty());
    pm.wait(SECOND);
    assert_eq!(pm.flags(), 1, "altitude hold's write never landed");
    assert_eq!(
        pm.acts(),
        vec![key("AP_PANEL_VS_HOLD")],
        "the toggle decides once the write before it is dropped, and the mode still reads on"
    );
}

#[test]
fn a_following_machines_write_of_what_the_pf_owns_keeps_no_toggle_waiting_and_no_value_waits() {
    let (alt, vs, mut p) = vertical_modes();
    let trim = l("TRIM");
    let beacon = l("BEACON");
    let mut trim_entry = state("trim", trim.clone(), Write::Name(k("SET_TRIM")));
    trim_entry.owner = Owner::PilotFlying;
    p.state.push(trim_entry);
    p.state
        .push(state("beacon", beacon.clone(), Write::Name(beacon.clone())));
    let mut pm = Machine::new(PM, &p);
    for name in [&alt, &trim, &beacon] {
        pm.read(name, 0.0);
    }
    pm.read(&vs, 1.0);
    // This machine's own autopilot holds the trim where it wants it, so the write never reads
    // back.
    pm.arrive("trim", 5.0, stamp(PF, 1, &[]));
    assert_eq!(pm.arrive("vs", 0.0, stamp(PF, 2, &[])), Applied::Done);
    assert_eq!(pm.arrive("beacon", 1.0, stamp(PF, 3, &[])), Applied::Done);
    assert_eq!(
        pm.acts(),
        vec![
            Action::Key {
                name: k("SET_TRIM"),
                values: numbers(&[5.0])
            },
            key("AP_PANEL_VS_HOLD"),
            set(&beacon, 1.0)
        ],
        "the toggle doesn't wait on the trim, and the beacon's value doesn't wait on the toggle"
    );
}

#[test]
fn catch_up_has_a_toggle_wait_behind_the_write_before_it_and_what_follows_in_order() {
    let (alt, vs, mut p) = vertical_modes();
    let beacon = l("BEACON");
    p.state
        .push(state("beacon", beacon.clone(), Write::Name(beacon.clone())));
    let mut late = Machine::new(PM, &p);
    late.read(&alt, 0.0);
    late.read(&vs, 1.0);
    late.read(&beacon, 0.0);
    late.catching_up = true;
    let out = late.engine.take(
        &CatchUpState {
            entries: vec![entry("alt", 1.0), entry("vs", 0.0), entry("beacon", 1.0)],
        },
        late.cx(),
    );
    late.out.extend(out);
    assert_eq!(
        late.acts(),
        vec![key("AP_ALT_HOLD")],
        "the toggle waits, and the beacon behind it"
    );
    assert!(!late.out.contains(&Out::CatchUpMade));
    late.read(&alt, 1.0);
    late.read(&vs, 0.0);
    late.frame();
    late.frame();
    assert_eq!(late.acts(), vec![set(&beacon, 1.0)]);
    assert!(late.out.contains(&Out::CatchUpMade));
}

#[test]
fn a_write_waiting_behind_makes_its_entrys_synced_value_as_it_goes_a_local_change_included() {
    let beacon = l("BEACON");
    let selected = l("SELECTED_ALTITUDE");
    let function = r#"(value) => {
      write(K('SET_ALTITUDE'), value)
    }"#;
    let p = profile(
        vec![
            state("beacon", beacon.clone(), Write::Name(beacon.clone())),
            state(
                "selected",
                selected.clone(),
                Write::Function(function.into()),
            ),
        ],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&beacon, 0.0);
    pm.read(&selected, 7_000.0);
    pm.arrive("beacon", 1.0, stamp(PF, 1, &[]));
    assert_eq!(
        pm.arrive("selected", 9_000.0, stamp(PF, 2, &[])),
        Applied::Stepping
    );
    // This pilot turns the selector while the other's 9,000 ft waits, which goes out.
    pm.read(&selected, 8_000.0);
    assert_eq!(pm.sends().len(), 1);
    pm.read(&beacon, 1.0);
    pm.frame();
    pm.frame();
    assert_eq!(
        pm.acts(),
        vec![
            set(&beacon, 1.0),
            Action::Key {
                name: k("SET_ALTITUDE"),
                values: numbers(&[8_000.0])
            }
        ],
        "the waiting write makes this pilot's 8,000 ft, not the 9,000 ft it waited with"
    );
}

fn entry(key: &str, value: f64) -> sync_engine::CatchUpEntry {
    sync_engine::CatchUpEntry {
        key: key.into(),
        value: Value::Number(value),
        stamp: None,
    }
}

#[test]
fn a_value_read_back_within_f32_isnt_flagged() {
    let alt = l("ALT");
    let p = profile(
        vec![state("alt", alt.clone(), Write::Name(alt.clone()))],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&alt, 0.0);
    pm.arrive("alt", 165.0, stamp(PF, 1, &[]));
    pm.frame();
    pm.read(&alt, 165.000002);
    pm.wait(2 * SECOND);
    assert_eq!(pm.flags(), 0);
    assert!(pm.sends().is_empty());
}

#[test]
fn a_reading_that_matches_what_a_write_function_expects_is_its_read_back() {
    let bug = l("BUG");
    // The 58P's heading-bug preset rounds to 1/16,384ths of a turn, so 1° reads back as 46 of
    // them.
    let rounded = 46.0 * 360.0 / 16384.0;
    let heading = |function: &str| {
        profile(
            vec![state(
                "heading_bug",
                bug.clone(),
                Write::Function(function.into()),
            )],
            vec![],
        )
    };
    let expects = heading(
        r#"(value) => {
      write(B('INSTRUMENT_Heading_Bug_Set'), value)
      expect(Math.round(value * 16384 / 360) * 360 / 16384)
    }"#,
    );
    let mut pm = Machine::new(PM, &expects);
    pm.read(&bug, 0.0);
    pm.arrive("heading_bug", 1.0, stamp(PF, 1, &[]));
    pm.frame();
    pm.read(&bug, rounded);
    pm.wait(2 * SECOND);
    assert!(pm.sends().is_empty(), "{:?}", pm.out);
    assert_eq!(pm.flags(), 0);

    // A catch-up's 1° finds the bug already on 46 steps, so the sim reports no change, and the
    // write waits for none.
    pm.catching_up = true;
    let out = pm.engine.take(
        &CatchUpState {
            entries: vec![entry("heading_bug", 1.0)],
        },
        pm.cx(),
    );
    pm.out.extend(out);
    pm.wait(2 * SECOND);
    assert_eq!(pm.flags(), 0, "{:?}", pm.out);
    assert!(pm.sends().is_empty());

    // Without `expect()`, the rounded reading is this pilot's own turn once the write's check
    // gives up on the value it waits for, and what a function returns goes unused, as the
    // rounded value here, and write()'s chain, which a function written `(value) => write(...)`
    // returns.
    for function in [
        "(value) => write(B('INSTRUMENT_Heading_Bug_Set'), value)",
        "(value) => { write(B('INSTRUMENT_Heading_Bug_Set'), value); return Math.round(value * 16384 / 360) * 360 / 16384 }",
    ] {
        let silent = heading(function);
        let mut pm = Machine::new(PM, &silent);
        pm.read(&bug, 0.0);
        pm.arrive("heading_bug", 1.0, stamp(PF, 1, &[]));
        pm.frame();
        let preset = Name::B {
            name: "INSTRUMENT_Heading_Bug_Set".into(),
            value: None,
        };
        assert_eq!(pm.acts(), vec![set(&preset, 1.0)], "{function}");
        pm.read(&bug, rounded);
        pm.wait(2 * SECOND);
        assert_eq!(pm.sends().len(), 1, "{function}");
        assert_eq!(pm.flags(), 1, "{function}");
    }
}

#[test]
fn a_run_that_calls_expect_twice_fails_and_writes_nothing() {
    let bug = l("BUG");
    let function = r#"(value) => {
      write(L('BUG'), value)
      expect(value)
      expect(value + 1)
    }"#;
    let p = profile(
        vec![state("bug", bug.clone(), Write::Function(function.into()))],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&bug, 0.0);
    pm.arrive("bug", 1.0, stamp(PF, 1, &[]));
    assert!(pm.acts().is_empty(), "{:?}", pm.out);
    // One `expect()` on each branch of an `if` is one a run.
    let branches = r#"(value) => {
      write(L('BUG'), value)
      if (value > 180) {
        expect(value - 360)
      } else {
        expect(value)
      }
    }"#;
    let p = profile(
        vec![state("bug", bug.clone(), Write::Function(branches.into()))],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&bug, 0.0);
    pm.arrive("bug", 270.0, stamp(PF, 1, &[]));
    assert_eq!(pm.acts(), vec![set(&bug, 270.0)]);
    pm.read(&bug, -90.0);
    pm.wait(2 * SECOND);
    assert_eq!(pm.flags(), 0);
    assert!(pm.sends().is_empty());
}

#[test]
fn a_write_line_sends_its_expressions_result_and_waits_for_the_value_it_was_given() {
    let baro = l("BARO");
    let line = Write::Line("K('KOHLSMAN_SET', Math.round(value * 16), 0)".into());
    let p = profile(vec![state("baro", baro.clone(), line)], vec![]);
    let mut pm = Machine::new(PM, &p);
    pm.read(&baro, 1000.0);
    pm.arrive("baro", 1013.25, stamp(PF, 1, &[]));
    assert_eq!(
        pm.acts(),
        vec![Action::Key {
            name: Name::K {
                name: "KOHLSMAN_SET".into(),
                values: vec![Arg::Number(16212.0), Arg::Number(0.0)],
            },
            values: numbers(&[16212.0, 0.0]),
        }]
    );
    pm.read(&baro, 1013.25);
    pm.wait(2 * SECOND);
    assert_eq!(pm.flags(), 0);
    assert!(pm.sends().is_empty());
    // A value the cockpit already reads, as a name's, writes nothing.
    pm.arrive("baro", 1013.25, stamp(PF, 2, &[]));
    assert!(pm.acts().is_empty(), "{:?}", pm.out);
}

#[test]
fn a_write_line_waits_for_no_other_entrys_pending_value_as_a_function_does() {
    let x = l("X");
    let y = l("Y");
    let other = state("x", x.clone(), Write::Name(x.clone()));
    for (write, waits) in [
        (Write::Line("L('Y', value * 2)".into()), false),
        (
            Write::Function("(value) => write(L('Y'), value * 2)".into()),
            true,
        ),
    ] {
        let p = profile(vec![other.clone(), state("y", y.clone(), write)], vec![]);
        let mut pm = Machine::new(PM, &p);
        pm.read(&x, 0.0);
        pm.read(&y, 0.0);
        pm.arrive("x", 1.0, stamp(PF, 1, &[]));
        assert_eq!(pm.acts(), vec![set(&x, 1.0)]);
        pm.arrive("y", 3.0, stamp(PF, 2, &[]));
        let acts = pm.acts();
        assert_eq!(acts.is_empty(), waits, "{acts:?}");
    }
}

#[test]
fn a_write_line_places_a_variables_and_a_presets_value() {
    let x = l("X");
    let pct = Name::A {
        name: "X".into(),
        unit: "Percent".into(),
    };
    let egt = Name::B {
        name: "EGT_Bug_Set".into(),
        value: Some(50.0),
    };
    for (line, wanted, act) in [
        ("L('X', Math.round(value))", 2.4, set(&x, 2.0)),
        ("A('X', 'Percent', value * 100)", 0.5, set(&pct, 50.0)),
        ("B('EGT_Bug_Set', value * 100)", 0.5, set(&egt, 50.0)),
    ] {
        let p = profile(
            vec![state("x", x.clone(), Write::Line(line.into()))],
            vec![],
        );
        let mut pm = Machine::new(PM, &p);
        pm.read(&x, 0.0);
        pm.arrive("x", wanted, stamp(PF, 1, &[]));
        assert_eq!(pm.acts(), vec![act], "{line}");
    }
}

#[test]
fn an_event_entrys_write_line_needs_the_events_value() {
    let line = Write::Line("K('Y', value * 2)".into());
    let p = profile(vec![], vec![event("e", k("X"), line)]);
    let mut pm = Machine::new(PM, &p);
    pm.arrive_fired("e", None);
    assert!(pm.acts().is_empty(), "{:?}", pm.out);
    pm.arrive_fired("e", Some(3.0));
    assert_eq!(
        pm.acts(),
        vec![Action::Key {
            name: Name::K {
                name: "Y".into(),
                values: vec![Arg::Number(6.0)],
            },
            values: numbers(&[6.0]),
        }]
    );
}

#[test]
fn two_pilots_changing_one_entry_at_once_end_on_one_value() {
    let bat = l("BAT");
    let p = profile(
        vec![state("battery", bat.clone(), Write::Name(bat.clone()))],
        vec![],
    );
    let mut pf = Machine::new(PF, &p);
    let mut pm = Machine::new(PM, &p);
    for m in [&mut pf, &mut pm] {
        m.read(&bat, 0.5);
    }
    // Within 50ms, neither seeing the other's: the flying machine's wins on both.
    pf.read(&bat, 0.0);
    pm.read(&bat, 1.0);
    let (_, a) = pf.send_all().remove(0);
    let (_, b) = pm.send_all().remove(0);
    assert_eq!(pf.arrive("battery", 1.0, b), Applied::Skipped);
    assert_eq!(pm.arrive("battery", 0.0, a), Applied::Done);
    assert_eq!(pm.acts(), vec![set(&bat, 0.0)]);

    // Again while the pilot monitoring's change is still held: the arrival from the flying
    // machine wins, and the held change is withdrawn.
    pm.read(&bat, 0.0);
    pm.read(&bat, 1.0);
    assert_eq!(pm.sends().len(), 1);
    pm.take();
    pf.read(&bat, 0.25);
    let (_, a) = pf.send_all().remove(0);
    assert_eq!(pm.arrive("battery", 0.25, a), Applied::Done);
    let out = pm.take();
    assert!(out.contains(&Out::Withdraw("battery".into())), "{out:?}");

    // And while the flying machine's change is held: it wins, and goes out after.
    pf.read(&bat, 0.75);
    assert_eq!(pf.sends().len(), 1);
    pm.read(&bat, 0.0);
    let (_, b) = pm.send_all().remove(0);
    assert_eq!(pf.arrive("battery", 0.0, b), Applied::Skipped);
}

#[test]
fn catch_up_writes_in_the_order_the_flying_machine_first_took_each_value() {
    let battery = l("BATTERY");
    let apu = l("APU_MASTER");
    let p = profile(
        vec![
            state("apu", apu.clone(), Write::Name(apu.clone())),
            state("battery", battery.clone(), Write::Name(battery.clone())),
        ],
        vec![],
    );
    let mut pf = Machine::new(PF, &p);
    pf.read(&apu, 0.0);
    pf.read(&battery, 0.0);
    pf.wait(SECOND);
    pf.read(&battery, 1.0);
    pf.wait(SECOND);
    pf.read(&apu, 1.0);
    pf.wait(SECOND);
    pf.read(&battery, 0.0);
    pf.wait(SECOND);
    pf.read(&battery, 1.0);
    let given = pf.engine.give();
    let order: Vec<&str> = given.entries.iter().map(|e| e.key.as_str()).collect();
    assert_eq!(
        order,
        vec!["battery", "apu"],
        "the battery first took on before the APU"
    );

    let mut pm = Machine::loaded(PM, &p, Ready::At(0));
    pm.read(&apu, 0.0);
    pm.read(&battery, 0.0);
    pm.catching_up = true;
    let out = pm.engine.take(&given, pm.cx());
    pm.out.extend(out);
    assert_eq!(pm.acts(), vec![set(&battery, 1.0), set(&apu, 1.0)]);
    let out = pm.take();
    assert!(
        out.contains(&Out::CatchUpMade) && out.contains(&Out::CatchUpDone),
        "{out:?}"
    );
}

#[test]
fn ready_to_fly_after_the_load_settles_30s_after_it_and_nothing_goes_out_before_preflight_ends() {
    let switch = l("SWITCH");
    let p = profile(
        vec![state("switch", switch.clone(), Write::Name(switch.clone()))],
        vec![],
    );
    let mut pm = Machine::loaded(PM, &p, Ready::Yet);
    pm.preflight_ended = false;
    pm.read(&switch, 0.0);
    pm.wait(20 * SECOND);
    assert!(!pm.engine.settled());
    let rtc = pm.at;
    pm.engine.ready_to_fly(rtc);
    pm.wait(5 * SECOND);
    // The aircraft restoring its switches.
    pm.read(&switch, 1.0);
    pm.wait(24 * SECOND);
    assert!(!pm.engine.settled(), "settled only 30s after Ready to fly");
    pm.wait(2 * SECOND);
    assert!(pm.engine.settled());
    assert!(
        pm.sends().is_empty(),
        "nothing is sent before preflight ends"
    );
}

#[test]
fn a_restarted_core_is_settled_at_once_and_its_shadows_take_the_flying_machines() {
    let speed = Read::Count(Box::new(Count {
        default: 80.0,
        inc: Some(k("SPD_INC")),
        dec: Some(k("SPD_DEC")),
        step: 1.0,
        set: None,
        count: None,
        wrap: false,
        range: (0.0, 399.0),
    }));
    let write = Write::Steps(Steps {
        inc: k("SPD_INC"),
        dec: k("SPD_DEC"),
        step: 1.0,
        wrap: None,
        range: None,
        pace: None,
    });
    let mut entry = state("speed", l("unused"), write);
    entry.read = speed;
    let p = profile(vec![entry], vec![]);
    let mut pm = Machine::loaded(PM, &p, Ready::Missed);
    assert!(pm.engine.settled());
    pm.catching_up = true;
    let out = pm.engine.take(
        &CatchUpState {
            entries: vec![sync_engine::CatchUpEntry {
                key: "speed".into(),
                value: Value::Number(250.0),
                stamp: None,
            }],
        },
        pm.cx(),
    );
    assert!(
        !out.iter().any(|o| matches!(o, Out::Act(_))),
        "no steps: {out:?}"
    );
    assert!(
        pm.engine
            .give()
            .entries
            .iter()
            .any(|e| e.value == Value::Number(250.0))
    );

    // A machine that saw its own Ready to fly steps its shadow there instead, and counts the
    // steps as they land, sending none of them back.
    let mut late = Machine::new(PM, &p);
    late.catching_up = true;
    let out = late.engine.take(
        &CatchUpState {
            entries: vec![sync_engine::CatchUpEntry {
                key: "speed".into(),
                value: Value::Number(83.0),
                stamp: None,
            }],
        },
        late.cx(),
    );
    late.out.extend(out);
    late.wait(SECOND / 10);
    let steps = late.acts().len();
    assert_eq!(steps, 3);
    for _ in 0..3 {
        late.fired(&k("SPD_INC"), None);
    }
    assert!(late.sends().is_empty());
    assert_eq!(late.engine.give().entries[0].value, Value::Number(83.0));
}

/// The preflight checklist has each pilot set a counted control to its default, so a knob that
/// loaded at 83 and is turned down to the checklist's 80 stays there when the flight starts, and
/// counting starts from 80. A variable that counts detents starts from where preflight left it.
#[test]
fn a_shadow_stays_at_its_default_until_preflight_ends_however_its_control_turns() {
    let count = |inc: Option<Name>, dec: Option<Name>, count: Option<Name>| {
        Read::Count(Box::new(Count {
            default: 80.0,
            inc,
            dec,
            step: 1.0,
            set: None,
            count,
            wrap: false,
            range: (0.0, 399.0),
        }))
    };
    let write = || {
        Write::Steps(Steps {
            inc: k("SPD_INC"),
            dec: k("SPD_DEC"),
            step: 1.0,
            wrap: None,
            range: None,
            pace: None,
        })
    };
    let detents = l("SPD_DETENTS");
    let mut turned = state("turned", l("unused"), write());
    turned.read = count(Some(k("SPD_INC")), Some(k("SPD_DEC")), None);
    let mut counted = state("counted", l("unused"), write());
    counted.read = count(None, None, Some(detents.clone()));
    let p = profile(vec![turned, counted], vec![]);
    let at_80 = || CatchUpState {
        entries: ["turned", "counted"]
            .map(|key| sync_engine::CatchUpEntry {
                key: key.into(),
                value: Value::Number(80.0),
                stamp: None,
            })
            .into(),
    };
    let values = |m: &Machine| -> Vec<Value> {
        let given = m.engine.give().entries;
        ["turned", "counted"]
            .iter()
            .filter_map(|key| given.iter().find(|e| e.key == *key))
            .map(|e| e.value.clone())
            .collect()
    };

    let mut pm = Machine::logging(PM, &p);
    pm.preflight_ended = false;
    pm.read(&detents, 500.0);
    for _ in 0..3 {
        pm.fired(&k("SPD_DEC"), None);
    }
    pm.read(&detents, 497.0);
    assert_eq!(values(&pm), [Value::Number(80.0), Value::Number(80.0)]);
    // The Sync log still shows an author that their turns reached Dual Input.
    let log = pm.engine.take_log();
    assert_eq!(
        rows(&log)[0],
        row(
            1,
            "turned",
            &["local change none", "not sent during preflight"]
        )
    );

    pm.preflight_ended = true;
    pm.catching_up = true;
    let out = pm.engine.take(&at_80(), pm.cx());
    pm.out.extend(out);
    pm.wait(SECOND / 10);
    assert!(
        pm.acts().is_empty(),
        "the knob stays where the pilot set it"
    );

    pm.catching_up = false;
    pm.fired(&k("SPD_INC"), None);
    pm.read(&detents, 499.0);
    assert_eq!(values(&pm), [Value::Number(81.0), Value::Number(82.0)]);

    // The pilot flying's first turn can arrive before the word that preflight ended. Its step
    // moves the shadow, so the catch-up that follows doesn't step the knob again.
    let mut early = Machine::new(PM, &p);
    early.preflight_ended = false;
    early.arrive("turned", 81.0, stamp(PF, 1, &[]));
    early.wait(SECOND / 10);
    assert_eq!(early.acts().len(), 1);
    early.fired(&k("SPD_INC"), None);
    assert_eq!(values(&early)[0], Value::Number(81.0));
}

/// A knob whose default is the bottom of its range computes a turn down to the value it already
/// has, and the Sync log still shows the turn during preflight.
#[test]
fn a_preflight_turn_held_at_the_end_of_its_range_gets_its_row() {
    let mut entry = state("zoom", l("unused"), Write::None);
    entry.read = Read::Count(Box::new(Count {
        default: 0.0,
        inc: Some(h("ZOOM_OUT")),
        dec: Some(h("ZOOM_IN")),
        step: 1.0,
        set: None,
        count: None,
        wrap: false,
        range: (0.0, 10.0),
    }));
    let p = profile(vec![entry], vec![]);
    let mut pm = Machine::logging(PM, &p);
    pm.preflight_ended = false;
    pm.fired(&h("ZOOM_IN"), None);
    assert_eq!(
        rows(&pm.engine.take_log()),
        [row(
            1,
            "zoom",
            &["local change none", "not sent during preflight"]
        )]
    );
}

#[test]
fn an_entry_the_aircraft_changes_every_3s_on_both_machines_stops_syncing_within_30s() {
    let ticker = l("TICKER");
    let p = profile(
        vec![state("ticker", ticker.clone(), Write::Name(ticker.clone()))],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&ticker, 0.0);
    let mut n = 0;
    let mut stopped = None;
    for tick in 1..=12 {
        pm.wait(3 * SECOND);
        pm.read(&ticker, f64::from(tick));
        n += 1;
        pm.arrive("ticker", f64::from(tick) + 0.5, stamp(PF, n, &[]));
        if pm.out.iter().any(|o| {
            matches!(
                o,
                Out::Stop {
                    why: Why::Driven,
                    ..
                }
            )
        }) {
            stopped = Some(tick * 3);
            break;
        }
    }
    let at = stopped.expect("the entry should stop syncing");
    assert!(at <= 33, "it stopped {at}s in");
    pm.take();
    pm.read(&ticker, 100.0);
    assert!(pm.sends().is_empty(), "a stopped entry sends nothing");
    assert_eq!(
        pm.arrive("ticker", 3.0, stamp(PF, n + 1, &[])),
        Applied::Skipped
    );
}

#[test]
fn a_pilot_flying_entry_moved_on_a_following_machine_is_put_back_and_never_flagged() {
    let throttle = l("THROTTLE_1");
    let mut entry = state(
        "throttle_1",
        throttle.clone(),
        Write::Name(throttle.clone()),
    );
    entry.owner = Owner::PilotFlying;
    let p = profile(vec![entry], vec![]);
    let mut pm = Machine::new(PM, &p);
    pm.read(&throttle, 0.0);
    pm.arrive("throttle_1", 0.8, stamp(PF, 1, &[]));
    pm.frame();
    pm.read(&throttle, 0.8);
    pm.take();
    // The pilot monitoring's hardware moves it for 3s.
    let mut puts = 0;
    for f in 0..180 {
        pm.read(&throttle, 0.5 - f64::from(f) * 0.001);
        puts += pm
            .acts()
            .iter()
            .filter(|a| **a == set(&throttle, 0.8))
            .count();
        pm.frame();
    }
    assert_eq!(puts, 180, "put back at once, each time");
    pm.wait(3 * SECOND);
    assert!(pm.sends().is_empty());
    assert_eq!(pm.flags(), 0);
}

#[test]
fn each_write_that_never_lands_is_flagged_not_only_the_first() {
    let bug = l("HEADING_BUG");
    let p = profile(
        vec![state("heading_bug", bug.clone(), Write::Name(bug.clone()))],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&bug, 0.0);
    pm.arrive("heading_bug", 90.0, stamp(PF, 1, &[]));
    pm.wait(2 * SECOND);
    pm.arrive("heading_bug", 180.0, stamp(PF, 2, &[]));
    pm.wait(2 * SECOND);
    assert_eq!(pm.flags(), 2, "each miss gets its log line: {:?}", pm.out);
}

#[test]
fn a_following_machines_write_of_what_the_pilot_flying_owns_ends_warning_skipped_when_it_never_reads_back()
 {
    let trim = l("ELEVATOR_TRIM");
    let mut trims = state("elevator_trim", trim.clone(), Write::Name(trim.clone()));
    trims.owner = Owner::PilotFlying;
    let p = profile(vec![trims], vec![]);
    let mut pm = Machine::logging(PM, &p);
    pm.read(&trim, 0.0);
    pm.arrive("elevator_trim", -5.0, stamp(PF, 1, &[]));
    pm.read(&trim, -5.0);
    pm.arrive("elevator_trim", -6.0, stamp(PF, 2, &[]));
    pm.wait(2 * SECOND);
    let ends: Vec<String> = pm
        .rows()
        .into_iter()
        .map(|(_, _, steps)| steps.last().cloned().unwrap_or_default())
        .collect();
    assert_eq!(
        ends,
        vec!["read back -5, landed", "warning skipped"],
        "a write that reads back lands, and one that doesn't drops at its check with no warning"
    );
}

#[test]
fn a_pilot_flying_entry_its_own_systems_move_on_a_following_machine_is_never_flagged() {
    let trim = l("ELEVATOR_TRIM");
    let mut trims = state("elevator_trim", trim.clone(), Write::Name(trim.clone()));
    trims.owner = Owner::PilotFlying;
    let p = profile(vec![trims], vec![]);
    let mut pm = Machine::new(PM, &p);
    pm.read(&trim, 0.0);
    pm.arrive("elevator_trim", -5.0, stamp(PF, 1, &[]));
    pm.arrive("elevator_trim", -6.0, stamp(PF, 2, &[]));
    assert_eq!(pm.acts(), vec![set(&trim, -5.0), set(&trim, -6.0)]);
    // Its writes still go pending, so a reading that lags behind them is their read back.
    pm.read(&trim, -5.0);
    pm.read(&trim, -6.0);
    assert!(
        pm.acts().is_empty(),
        "a lagging read back starts no put-back"
    );
    // Its autopilot trims the frozen aircraft faster than putting it back brings it home.
    for f in 0..120 {
        pm.read(&trim, -6.0 - f64::from(f) * 0.1);
        pm.frame();
    }
    pm.wait(2 * SECOND);
    assert_eq!(pm.flags(), 0, "{:?}", pm.out);

    // Nor in a catch-up.
    let mut late = Machine::new(PM, &p);
    late.read(&trim, 0.0);
    late.catching_up = true;
    let out = late.engine.take(
        &CatchUpState {
            entries: vec![entry("elevator_trim", -5.0)],
        },
        late.cx(),
    );
    late.out.extend(out);
    late.read(&trim, -7.0);
    late.wait(2 * SECOND);
    assert_eq!(late.flags(), 0, "{:?}", late.out);
}

#[test]
fn a_machine_that_takes_control_writes_what_the_pf_owns_at_the_old_pfs_last_values() {
    let trim = l("ELEVATOR_TRIM");
    let beacon = l("BEACON");
    let mut entry = state("elevator_trim", trim.clone(), Write::Name(trim.clone()));
    entry.owner = Owner::PilotFlying;
    let p = profile(
        vec![
            entry,
            state("beacon", beacon.clone(), Write::Name(beacon.clone())),
        ],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&trim, 0.0);
    pm.read(&beacon, 0.0);
    pm.arrive("elevator_trim", -5.0, stamp(PF, 1, &[]));
    pm.read(&trim, -5.0);
    // Its own autopilot runs the trim away while it follows.
    pm.read(&trim, -30.0);
    pm.take();

    let out = pm.engine.control_passed(pm.cx());
    assert!(
        out.is_empty(),
        "a machine that goes on following writes nothing: {out:?}"
    );
    pm.pf = PM;
    let out = pm.engine.control_passed(pm.cx());
    assert_eq!(
        out,
        vec![Out::Act(set(&trim, -5.0))],
        "only what the PF owns, and only where it differs"
    );
}

#[test]
fn an_event_entry_doesnt_send_back_what_its_write_fires_and_stops_when_it_comes_too_late() {
    let h = Name::H {
        name: "SOME_KEY_PRESSED".into(),
    };
    let b = Name::B {
        name: "SOME_KEY_PRESS_1".into(),
        value: None,
    };
    let p = profile(
        vec![],
        vec![event("key", h.clone(), Write::Name(b.clone()))],
    );
    let mut pm = Machine::new(PM, &p);
    pm.arrive_fired("key", None);
    assert_eq!(pm.acts(), vec![Action::Fire { name: b.clone() }]);
    pm.frame();
    pm.fired(&h, None);
    assert!(
        pm.sends().is_empty(),
        "the token takes the aircraft's own report"
    );

    // When the aircraft fires it 2s after each write, past the token's 1s, it goes out, and the
    // driven-entry test stops the entry within 30s.
    let mut stopped = false;
    for _ in 0..20 {
        pm.arrive_fired("key", None);
        pm.wait(2 * SECOND);
        pm.fired(&h, None);
        if pm.out.iter().any(|o| {
            matches!(
                o,
                Out::Stop {
                    why: Why::Driven,
                    ..
                }
            )
        }) {
            stopped = true;
            break;
        }
    }
    assert!(stopped, "{:?}", pm.out);
}

#[test]
fn what_an_event_entrys_function_returns_goes_unused() {
    let h = Name::H {
        name: "SOME_KEY_PRESSED".into(),
    };
    // The builder types an event's function to return anything, as `false` here.
    let function = "(value) => { write(H('SOME_KEY_PRESSED')); return false }";
    let p = profile(
        vec![],
        vec![event("key", h.clone(), Write::Function(function.into()))],
    );
    let mut pm = Machine::new(PM, &p);
    pm.arrive_fired("key", None);
    assert_eq!(pm.acts(), vec![Action::Fire { name: h }]);
}

#[test]
fn a_write_function_stuck_in_a_loop_stops_its_entry() {
    let x = l("X");
    let function = "(value) => { while (true) { write(K('X'), value) } }";
    let p = profile(
        vec![state("x", x.clone(), Write::Function(function.into()))],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&x, 0.0);
    assert_eq!(pm.arrive("x", 1.0, stamp(PF, 1, &[])), Applied::Skipped);
    let out = pm.take();
    assert!(
        out.iter().any(|o| matches!(
            o,
            Out::Stop {
                why: Why::Limit(_),
                ..
            }
        )),
        "{out:?}"
    );
    assert!(!out.iter().any(|o| matches!(o, Out::Act(_))));
    assert_eq!(pm.arrive("x", 2.0, stamp(PF, 2, &[])), Applied::Skipped);
}

#[test]
fn a_write_function_that_doesnt_compile_loads_and_stops_its_entry_at_its_first_write() {
    let x = l("X");
    let y = l("Y");
    let p = profile(
        vec![
            state("x", x.clone(), Write::Function("(value) => {".into())),
            state("y", y.clone(), Write::Name(y.clone())),
        ],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&x, 0.0);
    assert_eq!(pm.arrive("x", 1.0, stamp(PF, 1, &[])), Applied::Skipped);
    let out = pm.take();
    assert!(
        out.iter().any(|o| matches!(
            o,
            Out::Stop {
                why: Why::Compile(_),
                ..
            }
        )),
        "{out:?}"
    );
    assert!(!out.iter().any(|o| matches!(o, Out::Act(_))));
    assert_eq!(pm.arrive("x", 2.0, stamp(PF, 2, &[])), Applied::Skipped);
    pm.read(&y, 0.0);
    pm.arrive("y", 1.0, stamp(PF, 3, &[]));
    assert!(!pm.acts().is_empty(), "the other entries still write");
}

#[test]
fn an_input_event_reported_twice_a_frame_apart_goes_out_once() {
    let b = Name::B {
        name: "ELECTRICAL_Battery_1".into(),
        value: None,
    };
    let p = profile(
        vec![],
        vec![event("battery_press", b.clone(), Write::Name(b.clone()))],
    );
    let mut pm = Machine::new(PM, &p);
    pm.fired(&b, Some(1.0));
    pm.frame();
    pm.fired(&b, Some(1.0));
    assert_eq!(pm.sends().len(), 1);
    // The same report 261ms later is a real repeat.
    pm.wait(261_000);
    pm.fired(&b, Some(1.0));
    assert_eq!(pm.sends().len(), 2);

    // At 4 fps, a frame passes 200ms, so a report a frame later goes out too.
    let mut slow = Machine::new(PM, &p);
    slow.fired(&b, Some(1.0));
    slow.at += 250_000;
    let out = slow.engine.frame(slow.cx());
    slow.out.extend(out);
    slow.fired(&b, Some(1.0));
    assert_eq!(slow.sends().len(), 2);
}

#[test]
fn a_token_nothing_uses_expires_after_1s() {
    let ap = k("AP_MASTER");
    let p = profile(
        vec![],
        vec![event("ap_master", ap.clone(), Write::Name(ap.clone()))],
    );
    let mut pm = Machine::new(PM, &p);
    pm.arrive_fired("ap_master", None);
    pm.wait(1_100_000);
    pm.fired(&ap, None);
    assert_eq!(
        pm.sends().len(),
        1,
        "the pilot's press after the token expired goes out"
    );
}

#[test]
fn a_chain_spaces_its_actions_at_its_pace_and_one_that_doesnt_read_fails_its_write() {
    let hdg = l("HDG");
    let function = r#"(value) => {
      write(L('HDG_SET'), value)
      write(K('HDG_INC')).repeat(3).every('2 frames')
      write(H('DONE'))
    }"#;
    let p = profile(
        vec![state(
            "heading",
            hdg.clone(),
            Write::Function(function.into()),
        )],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&hdg, 0.0);
    assert_eq!(
        pm.arrive("heading", 10.0, stamp(PF, 1, &[])),
        Applied::Stepping
    );
    let mut per_frame = vec![pm.acts().len()];
    for _ in 0..5 {
        pm.frame();
        per_frame.push(pm.acts().len());
    }
    assert_eq!(
        per_frame,
        vec![2, 0, 1, 0, 2, 0],
        "two at once, then the chain's two more 2 frames apart, then the last"
    );
    assert!(pm.out.contains(&Out::Stepped("heading".into())));

    let bad = "(value) => { write(K('HDG_INC')).repeat(2).every('1.5 frames') }";
    let p = profile(
        vec![state("heading", hdg.clone(), Write::Function(bad.into()))],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&hdg, 0.0);
    pm.arrive("heading", 10.0, stamp(PF, 1, &[]));
    assert!(
        pm.acts().is_empty(),
        "a pace that doesn't read fails the write"
    );
    pm.wait(2 * SECOND);
    assert_eq!(pm.flags(), 1);
}

#[test]
fn a_k_events_value_goes_where_value_marks_it_or_after_its_values() {
    let baro = l("BARO");
    let named = |component: &str| KeyValue::Named(component.into());
    for (values, sent) in [
        (vec![Arg::Number(2.0), Arg::Value], numbers(&[2.0, 16272.0])),
        (vec![Arg::Number(2.0)], numbers(&[2.0, 16272.0])),
        (vec![Arg::Value, Arg::Number(2.0)], numbers(&[16272.0, 2.0])),
        (
            vec![Arg::Named("BUS_1".into()), Arg::Value],
            vec![named("BUS_1"), KeyValue::Number(16272.0)],
        ),
        (
            vec![Arg::Named("BUS_1".into())],
            vec![named("BUS_1"), KeyValue::Number(16272.0)],
        ),
    ] {
        let name = Name::K {
            name: "KOHLSMAN_SET".into(),
            values: values.clone(),
        };
        let p = profile(
            vec![state("baro", baro.clone(), Write::Name(name.clone()))],
            vec![],
        );
        let mut pm = Machine::new(PM, &p);
        pm.read(&baro, 0.0);
        pm.arrive("baro", 16272.0, stamp(PF, 1, &[]));
        assert_eq!(
            pm.acts(),
            vec![Action::Key { name, values: sent }],
            "{values:?}"
        );
    }
}

#[test]
fn a_write_functions_k_event_sends_a_components_name_and_fails_on_one_that_isnt_plain() {
    let bus = l("BUS");
    let sent = vec![KeyValue::Named("BUS_1".into()), KeyValue::Number(1.0)];
    for (function, wanted) in [
        (
            "(value) => { write(K('LINE_SET', 'BUS_1'), value) }",
            sent.clone(),
        ),
        // A name the function builds, with the function's own value placed after it.
        (
            "(value) => { write(K('LINE_SET', 'BUS_' + value, value)) }",
            sent.clone(),
        ),
        (
            "(value) => { write(K('LINE_SET', 'BUS 1'), value) }",
            Vec::new(),
        ),
        // A text as the event's value would drop out of the integers the sim takes.
        (
            "(value) => { write(K('LINE_SET', 'BUS_1'), 'on') }",
            Vec::new(),
        ),
    ] {
        let p = profile(
            vec![state("bus", bus.clone(), Write::Function(function.into()))],
            vec![],
        );
        let mut pm = Machine::new(PM, &p);
        pm.read(&bus, 0.0);
        pm.arrive("bus", 1.0, stamp(PF, 1, &[]));
        let keys: Vec<KeyValue> = pm
            .acts()
            .into_iter()
            .flat_map(|a| match a {
                Action::Key { values, .. } => values,
                _ => Vec::new(),
            })
            .collect();
        assert_eq!(keys, wanted, "{function}");
    }
}

#[test]
fn a_write_waits_for_the_entrys_first_reading() {
    let toggle = k("TOGGLE_X");
    let x = l("X");
    let p = profile(
        vec![state("x", x.clone(), Write::Toggle(toggle.clone()))],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.arrive("x", 1.0, stamp(PF, 1, &[]));
    assert!(pm.acts().is_empty(), "a toggle never flips blind");
    pm.read(&x, 1.0);
    assert!(
        pm.acts().is_empty(),
        "the first reading matches, so nothing flips"
    );
    pm.arrive("x", 0.0, stamp(PF, 2, &[]));
    assert_eq!(pm.acts().len(), 1);
}

#[test]
fn a_catch_up_write_whose_entry_never_reads_is_made_and_flagged_a_check_later() {
    // An `instrument()` entry that no panel reads gets no first reading and no refusal.
    let x = l("X");
    let p = profile(
        vec![state("x", x.clone(), Write::Toggle(k("TOGGLE_X")))],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.catching_up = true;
    let out = pm.engine.take(
        &CatchUpState {
            entries: vec![entry("x", 1.0)],
        },
        pm.cx(),
    );
    pm.out.extend(out);
    pm.wait(SECOND);
    let out = pm.take();
    assert!(
        !out.contains(&Out::CatchUpMade),
        "the write waits for the entry's first reading: {out:?}"
    );
    pm.wait(SECOND);
    assert_eq!(pm.flags(), 1, "the write never landed");
    let out = pm.take();
    assert!(out.contains(&Out::CatchUpMade), "{out:?}");
    assert!(out.contains(&Out::CatchUpDone), "{out:?}");
    assert!(
        !out.iter().any(|o| matches!(o, Out::Act(_))),
        "a toggle never flips blind: {out:?}"
    );
}

#[test]
fn a_catch_up_answer_for_500_entries_takes_under_64_kb() {
    let entries: Vec<StateEntry> = (0..500)
        .map(|i| {
            let name = l(&format!("BKSQ_SomeSwitchPosition_{i}"));
            state(
                &format!("some_switch_position_{i}"),
                name.clone(),
                Write::Name(name),
            )
        })
        .collect();
    let p = profile(entries, vec![]);
    let mut pf = Machine::new(PF, &p);
    let names: Vec<Name> = pf.engine.watches().iter().map(|w| w.name.clone()).collect();
    for name in &names {
        pf.read(name, 0.0);
        pf.read(name, 1.0);
    }
    let sent = pf.send_all();
    assert_eq!(sent.len(), 500);
    let bytes = postcard::to_stdvec(&pf.engine.give()).unwrap().len();
    println!("budget: a catch-up's answer for 500 entries took {bytes} bytes, against 65,536");
    assert!(bytes < 64 * 1024, "{bytes} bytes");
}

#[test]
#[ignore = "a timing, measured by hand in a release build"]
fn an_engine_call_and_compiling_300_write_functions_take_this_long() {
    // cargo test -p sync-engine --release --test engine -- --ignored --nocapture an_engine_call_and_compiling
    // Each function compiles at its first run, so the slowest arrival holds a compile.
    let entries: Vec<StateEntry> = (0..300)
        .map(|i| {
            let name = l(&format!("SWITCH_{i}"));
            let f = format!(
                "(value) => {{ write(L('SWITCH_{i}'), value); write(H('SWITCH_{i}_CLICK')) }}"
            );
            state(&format!("switch_{i}"), name, Write::Function(f))
        })
        .collect();
    let p = profile(entries, vec![]);
    let started = std::time::Instant::now();
    let mut pm = Machine::new(PM, &p);
    let compile = started.elapsed();
    let names: Vec<Name> = pm.engine.watches().iter().map(|w| w.name.clone()).collect();
    for name in &names {
        pm.read(name, 0.0);
    }
    let mut slowest = std::time::Duration::ZERO;
    for (n, i) in (0..300).cycle().take(3_000).enumerate() {
        let started = std::time::Instant::now();
        pm.arrive(
            &format!("switch_{i}"),
            (n % 2) as f64 + 1.0,
            stamp(PF, n as u64 + 1, &[]),
        );
        pm.frame();
        slowest = slowest.max(started.elapsed());
        pm.take();
    }
    println!(
        "timing: loading 300 write functions took {:.2}ms, against 10ms; the slowest arrival and frame of 3,000, each function's first run compiling it, took {}µs, against 1,000µs",
        compile.as_secs_f64() * 1_000.0,
        slowest.as_micros()
    );
}

fn heading_steps(pace: Option<profile_engine::Pace>) -> (Name, Resolved) {
    let hdg = Name::A {
        name: "AUTOPILOT HEADING LOCK DIR".into(),
        unit: "Degrees".into(),
    };
    let write = Write::Steps(Steps {
        inc: k("HEADING_BUG_INC"),
        dec: k("HEADING_BUG_DEC"),
        step: 1.0,
        wrap: Some(true),
        range: Some((0.0, 359.0)),
        pace,
    });
    (
        hdg.clone(),
        profile(vec![state("heading", hdg, write)], vec![]),
    )
}

fn steps_up(out: &[Out]) -> usize {
    out.iter()
        .filter(
            |o| matches!(o, Out::Act(Action::Key { name, .. }) if *name == k("HEADING_BUG_INC")),
        )
        .count()
}

#[test]
fn a_stepping_write_that_ended_starts_its_next_from_its_last_step_not_a_lagging_reading() {
    let (hdg, p) = heading_steps(None);
    let mut pm = Machine::new(PM, &p);
    pm.read(&hdg, 100.0);
    pm.arrive("heading", 103.0, stamp(PF, 1, &[]));
    pm.frame();
    pm.frame();
    // The reading lags the last step, which went 2 frames ago.
    pm.read(&hdg, 101.0);
    pm.arrive("heading", 104.0, stamp(PF, 2, &[]));
    pm.wait(SECOND / 10);
    let out = pm.take();
    assert_eq!(
        steps_up(&out),
        4,
        "100 to 104 is four steps, and none past it: {out:?}"
    );
}

#[test]
fn a_new_value_already_at_the_count_stops_the_stepping_write_there() {
    let (hdg, p) = heading_steps(None);
    let mut pm = Machine::new(PM, &p);
    pm.read(&hdg, 100.0);
    assert_eq!(
        pm.arrive("heading", 110.0, stamp(PF, 1, &[])),
        Applied::Stepping
    );
    for _ in 0..4 {
        pm.frame();
    }
    // The count is at 105 when the pilot flying's turn back to 105 arrives.
    assert_eq!(
        pm.arrive("heading", 105.0, stamp(PF, 2, &[])),
        Applied::Done
    );
    pm.wait(SECOND / 5);
    let out = pm.take();
    assert_eq!(steps_up(&out), 5, "{out:?}");
    assert!(
        out.contains(&Out::Stepped("heading".into())),
        "the first arrival counts as applied"
    );
}

#[test]
fn a_put_back_during_a_catch_ups_stepping_write_still_makes_the_catch_up() {
    let (hdg, p) = heading_steps(Some(profile_engine::Pace::Frames(2)));
    let mut pm = Machine::new(PM, &p);
    pm.read(&hdg, 0.0);
    pm.catching_up = true;
    let out = pm.engine.take(
        &CatchUpState {
            entries: vec![entry("heading", 6.0)],
        },
        pm.cx(),
    );
    pm.out.extend(out);
    pm.frame();
    pm.frame();
    // The aircraft restores its own heading while the catch-up steps, which is put back.
    pm.read(&hdg, 50.0);
    pm.wait(SECOND);
    let out = pm.take();
    assert!(out.contains(&Out::CatchUpMade), "{out:?}");
}

#[test]
fn value_in_a_functions_k_event_takes_the_functions_value() {
    let baro = l("BARO");
    let function = "(v) => { write(K('KOHLSMAN_SET', 2, value)) }";
    let p = profile(
        vec![state(
            "baro",
            baro.clone(),
            Write::Function(function.into()),
        )],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&baro, 0.0);
    pm.arrive("baro", 16272.0, stamp(PF, 1, &[]));
    let acts = pm.acts();
    assert!(
        matches!(acts.as_slice(), [Action::Key { values, .. }] if *values == numbers(&[2.0, 16272.0])),
        "{acts:?}"
    );
}

/// What `write_once` sends, each action with the frame it went in, counted from the call, through
/// the half second of frames after it.
fn sent_once(m: &mut Machine, entry: &str, given: Given) -> Vec<(u64, Action)> {
    let out = m
        .engine
        .write_once(entry, given, m.cx())
        .expect("the write should go");
    let mut sent = Vec::new();
    for o in out {
        match o {
            Out::Act(a) => sent.push((0, a)),
            other => panic!("a write outside a sync puts out only actions: {other:?}"),
        }
    }
    for frame in 1..=30 {
        m.frame();
        sent.extend(m.acts().into_iter().map(|a| (frame, a)));
    }
    sent
}

/// A plan's actions, each with the frame it goes in, for paces and waits in frames.
fn in_frames(planned: &[Planned]) -> Vec<(u64, Action)> {
    let frames_of = |pace: &Pace| {
        let Pace::Frames(n) = pace else {
            panic!("these tests pace in frames: {planned:?}");
        };
        u64::from(*n)
    };
    let mut at = 0;
    let mut frames = Vec::new();
    for p in planned {
        match p {
            Planned::Send {
                action,
                times,
                every,
            } => {
                for n in 0..*times {
                    if n > 0 {
                        at += frames_of(every);
                    }
                    frames.push((at, action.clone()));
                }
            }
            Planned::Wait { pace } => at += frames_of(pace),
        }
    }
    frames
}

/// The preview of a write, then the write, which sends what the preview showed.
fn previewed_then_sent(m: &mut Machine, entry: &str, given: Given) -> Vec<(u64, Action)> {
    let planned = m
        .engine
        .plan(entry, given.clone())
        .expect("the write should have a plan");
    let sent = sent_once(m, entry, given);
    assert_eq!(
        in_frames(&planned),
        sent,
        "the preview is what the write sends: {planned:?}"
    );
    sent
}

fn number(n: f64) -> Given {
    Given::Value(Value::Number(n))
}

#[test]
fn a_run_of_a_name_or_a_toggle_sends_what_its_preview_shows() {
    let mixture = l("BKSQ_MixtureLeverPosition_1");
    let beacon = l("BEACON");
    let p = profile(
        vec![
            state("mixture", mixture.clone(), Write::Name(mixture.clone())),
            state(
                "beacon",
                beacon.clone(),
                Write::Toggle(k("TOGGLE_BEACON_LIGHTS")),
            ),
        ],
        vec![],
    );
    let mut m = Machine::new(PF, &p);
    m.read(&mixture, 1.0);
    m.read(&beacon, 0.0);
    assert_eq!(
        previewed_then_sent(&mut m, "mixture", number(0.5)),
        vec![(0, set(&mixture, 0.5))]
    );
    m.read(&mixture, 0.5);
    assert_eq!(
        previewed_then_sent(&mut m, "beacon", number(1.0)),
        vec![(0, key("TOGGLE_BEACON_LIGHTS"))],
        "the toggle differs from the reading, so it flips"
    );
    m.read(&beacon, 1.0);
    assert!(
        m.sends().is_empty(),
        "each write's read back is its own, not a local change: {:?}",
        m.out
    );
    assert_eq!(
        previewed_then_sent(&mut m, "beacon", number(1.0)),
        vec![],
        "the toggle matches the reading, so it doesn't flip"
    );
    assert_eq!(
        previewed_then_sent(&mut m, "mixture", number(0.5)),
        vec![],
        "a name writes only a value the cockpit doesn't already read"
    );
}

#[test]
fn a_run_of_a_k_name_given_a_text_fails_and_says_it_takes_a_number() {
    let bus = l("BUS");
    let line = Name::K {
        name: "LINE_SET".into(),
        values: vec![Arg::Named("BUS_1".into())],
    };
    let p = profile(
        vec![state("bus", bus.clone(), Write::Name(line.clone()))],
        vec![event("press", k("PRESS"), Write::Name(line))],
    );
    let mut m = Machine::new(PF, &p);
    m.read(&bus, 1.0);
    for entry in ["bus", "press"] {
        let why = m
            .engine
            .plan(entry, Given::Value(Value::Text("true".into())))
            .expect_err("a text for a K: event's value");
        assert!(why.contains("whose value is a number"), "{entry}: {why}");
    }
    assert_eq!(
        previewed_then_sent(&mut m, "bus", number(0.0)),
        vec![(
            0,
            Action::Key {
                name: Name::K {
                    name: "LINE_SET".into(),
                    values: vec![Arg::Named("BUS_1".into())],
                },
                values: vec![KeyValue::Named("BUS_1".into()), KeyValue::Number(0.0)],
            }
        )],
        "a number goes after the name"
    );
}

#[test]
fn a_runs_stepping_write_steps_from_the_reading_at_its_pace_in_the_frames_after_it() {
    let (hdg, p) = heading_steps(Some(Pace::Frames(2)));
    let mut m = Machine::new(PF, &p);
    m.read(&hdg, 358.0);
    let inc = key("HEADING_BUG_INC");
    assert_eq!(
        previewed_then_sent(&mut m, "heading", number(2.0)),
        vec![
            (0, inc.clone()),
            (2, inc.clone()),
            (4, inc.clone()),
            (6, inc.clone())
        ],
        "358 to 2 is four steps up through 0, and only the first goes in the call"
    );
    // A run again with the reading a step behind starts from the last step, not the reading.
    m.read(&hdg, 1.0);
    assert_eq!(
        previewed_then_sent(&mut m, "heading", number(3.0)),
        vec![(0, inc)]
    );
}

#[test]
fn a_run_is_writing_until_the_frame_of_its_last_action() {
    let (hdg, p) = heading_steps(Some(Pace::Frames(2)));
    let mut m = Machine::new(PF, &p);
    m.read(&hdg, 0.0);
    assert!(!m.engine.writing("heading"));
    m.engine
        .write_once("heading", number(2.0), m.cx())
        .expect("the write should go");
    assert!(m.engine.writing("heading"), "one step of two went");
    m.frame();
    assert!(
        m.engine.writing("heading"),
        "the second step goes 2 frames on"
    );
    m.frame();
    assert_eq!(m.acts().len(), 1, "the second step went");
    assert!(!m.engine.writing("heading"));
    assert!(!m.engine.writing("no_such_entry"));
}

#[test]
fn a_runs_write_function_sees_state_and_spaces_its_chain_at_its_pace() {
    let battery = l("BATTERY");
    let hdg = l("HDG");
    let function = r#"(value) => {
      if (state.battery === 0) return
      write(L('HDG_SET'), value)
      write(K('HDG_INC')).repeat(3).every('2 frames')
      write(H('DONE'))
    }"#;
    let p = profile(
        vec![
            state("battery", battery.clone(), Write::Name(battery.clone())),
            state("heading", hdg.clone(), Write::Function(function.into())),
        ],
        vec![],
    );
    let mut m = Machine::new(PF, &p);
    m.read(&battery, 0.0);
    m.read(&hdg, 0.0);
    assert_eq!(
        previewed_then_sent(&mut m, "heading", number(10.0)),
        vec![],
        "with the battery off the function writes nothing"
    );
    m.read(&battery, 1.0);
    let inc = key("HDG_INC");
    let done = Action::Fire {
        name: Name::H {
            name: "DONE".into(),
        },
    };
    assert_eq!(
        previewed_then_sent(&mut m, "heading", number(10.0)),
        vec![
            (0, set(&l("HDG_SET"), 10.0)),
            (0, inc.clone()),
            (2, inc.clone()),
            (4, inc),
            (4, done)
        ]
    );
}

#[test]
fn a_runs_event_entry_fires_its_write_with_the_value_given_or_with_none() {
    let ap = k("AP_MASTER");
    let command = l("CMD_PULSE");
    let p = profile(
        vec![],
        vec![
            event("ap_master", ap.clone(), Write::Name(ap.clone())),
            event("command", command.clone(), Write::Name(command.clone())),
        ],
    );
    let mut m = Machine::new(PF, &p);
    assert_eq!(
        previewed_then_sent(&mut m, "ap_master", Given::Nothing),
        vec![(0, key("AP_MASTER"))]
    );
    m.fired(&ap, None);
    assert!(
        m.sends().is_empty(),
        "the write's token takes the aircraft's report of it"
    );
    assert_eq!(
        previewed_then_sent(&mut m, "ap_master", number(1.0)),
        vec![(
            0,
            Action::Key {
                name: ap.clone(),
                values: numbers(&[1.0])
            }
        )]
    );
    assert_eq!(
        previewed_then_sent(&mut m, "command", number(1.0)),
        vec![(0, set(&command, 1.0))]
    );
    let error = m.engine.plan("command", Given::Nothing).unwrap_err();
    assert!(error.contains("takes a value"), "{error}");
}

#[test]
fn a_runs_counting_entry_sends_its_step_count_of_inc_or_dec_at_its_pace() {
    let speed = Read::Count(Box::new(Count {
        default: 80.0,
        inc: Some(k("SPD_INC")),
        dec: Some(k("SPD_DEC")),
        step: 1.0,
        set: None,
        count: None,
        wrap: false,
        range: (0.0, 399.0),
    }));
    let write = Write::Steps(Steps {
        inc: k("SPD_INC"),
        dec: k("SPD_DEC"),
        step: 1.0,
        wrap: None,
        range: None,
        pace: None,
    });
    let mut entry = state("speed", l("unused"), write);
    entry.read = speed;
    let mut m = Machine::new(PF, &profile(vec![entry], vec![]));
    let (inc, dec) = (key("SPD_INC"), key("SPD_DEC"));
    assert_eq!(
        previewed_then_sent(&mut m, "speed", Given::Steps(3)),
        vec![(0, inc.clone()), (1, inc.clone()), (2, inc)]
    );
    assert_eq!(
        previewed_then_sent(&mut m, "speed", Given::Steps(-2)),
        vec![(0, dec.clone()), (1, dec)]
    );
    let error = m.engine.plan("speed", number(90.0)).unwrap_err();
    assert!(error.contains("step count"), "{error}");
}

#[test]
fn a_runs_preview_leaves_the_engine_as_it_found_it() {
    let battery = l("BATTERY");
    let (hdg, mut p) = heading_steps(None);
    p.state.push(state(
        "battery",
        battery.clone(),
        Write::Name(battery.clone()),
    ));
    let mut m = Machine::new(PF, &p);
    m.read(&hdg, 100.0);
    m.read(&battery, 0.0);
    let before = m.engine.give();
    let planned = m.engine.plan("heading", number(103.0)).unwrap();
    let times = |p: &Planned| match p {
        Planned::Send { times, .. } => *times,
        Planned::Wait { .. } => 0,
    };
    assert_eq!(planned.iter().map(times).sum::<u64>(), 3);
    assert_eq!(
        m.engine.plan("heading", number(103.0)).unwrap(),
        planned,
        "no step went pending for the next plan to start from"
    );
    m.engine.plan("battery", number(1.0)).unwrap();
    m.wait(SECOND);
    assert!(m.take().is_empty(), "no write started");
    assert_eq!(m.engine.give(), before);
    m.read(&battery, 1.0);
    assert_eq!(
        m.sends().len(),
        1,
        "nothing went pending, so the cockpit reaching the previewed value is this pilot's change"
    );
}

#[test]
fn a_run_that_cant_write_says_why_in_words_for_the_author() {
    let battery = l("BATTERY");
    let lamp = l("LAMP");
    let x = l("X");
    let y = l("Y");
    let z = l("Z");
    let w = l("W");
    let cargo = Name::Z {
        name: "CARGO".into(),
        unit: None,
    };
    let p = profile(
        vec![
            state("battery", battery.clone(), Write::Name(battery.clone())),
            state("lamp", lamp.clone(), Write::None),
            state(
                "throws",
                x.clone(),
                Write::Function("(value) => { null.x }".into()),
            ),
            state(
                "counts",
                z.clone(),
                Write::Function("(value) => { write(K('2:COVER_SET', 2, value)) }".into()),
            ),
            state(
                "loops",
                y.clone(),
                Write::Function("(value) => { while (true) { write(K('Y'), value) } }".into()),
            ),
            state(
                "scoped",
                cargo.clone(),
                Write::Function("(value) => { write(L('1:CARGO'), value) }".into()),
            ),
            state(
                "unsendable",
                w.clone(),
                Write::Function("(value) => { write(B('X=1_Set')) }".into()),
            ),
        ],
        vec![],
    );
    let mut m = Machine::new(PF, &p);
    for name in [&lamp, &x, &y, &z, &cargo, &w] {
        m.read(name, 0.0);
    }
    let why = |m: &mut Machine, entry: &str| {
        let planned = m.engine.plan(entry, number(1.0)).unwrap_err();
        let sent = m.engine.write_once(entry, number(1.0), m.cx()).unwrap_err();
        assert_eq!(planned, sent, "a run fails as its preview does");
        planned
    };
    assert_eq!(why(&mut m, "nope"), "the profile has no entry `nope`");
    let watch_only = why(&mut m, "lamp");
    assert!(watch_only.contains("read-only"), "{watch_only}");
    let unread = why(&mut m, "battery");
    assert!(unread.contains("no reading yet"), "{unread}");
    let threw = why(&mut m, "throws");
    assert!(
        threw.starts_with("`throws`'s write function failed: TypeError"),
        "{threw}"
    );
    let counted = why(&mut m, "counts");
    assert!(
        counted.starts_with("`counts`'s write function failed: Leave out `2:`"),
        "{counted}"
    );
    let scoped = why(&mut m, "scoped");
    assert!(
        scoped.starts_with("`scoped`'s write function failed: `1:` makes this a Z: variable")
            && scoped.contains("Z('CARGO')"),
        "{scoped}"
    );
    let unsendable = why(&mut m, "unsendable");
    assert!(
        unsendable.starts_with(
            "`unsendable`'s write function failed: Dual Input sends an event whose name"
        ) && unsendable.contains("`B('X=1_Set')`"),
        "{unsendable}"
    );
    // Each pass keeps an action, so the loop can reach the memory limit before the time limit.
    let looped = why(&mut m, "loops");
    assert!(
        looped.starts_with("`loops`'s write function stopped: the call"),
        "{looped}"
    );
    m.wait(SECOND);
    assert!(
        !m.take().iter().any(|o| matches!(o, Out::Act(_))),
        "nothing was written"
    );
}

#[test]
fn an_engine_that_runs_only_what_its_asked_puts_back_and_sends_nothing() {
    let trim = l("ELEVATOR_TRIM");
    let beacon = l("BEACON");
    let mut trims = state(
        "elevator_trim",
        trim.clone(),
        Write::Steps(Steps {
            inc: k("ELEV_TRIM_UP"),
            dec: k("ELEV_TRIM_DN"),
            step: 1.0,
            wrap: Some(false),
            range: None,
            pace: None,
        }),
    );
    trims.owner = Owner::PilotFlying;
    let p = profile(
        vec![
            trims,
            state("beacon", beacon.clone(), Write::Name(beacon.clone())),
        ],
        vec![],
    );
    // A following machine after preflight: it takes the pilot flying's trim and reads it back,
    // then its own pilot turns the trim wheel and flips the beacon.
    let follow = |mut pm: Machine| -> (Vec<Out>, Vec<Out>) {
        pm.read(&trim, 0.0);
        pm.read(&beacon, 0.0);
        pm.arrive("elevator_trim", 3.0, stamp(PF, 1, &[]));
        pm.wait(SECOND / 10);
        pm.read(&trim, 3.0);
        let taken = pm.take();
        pm.read(&trim, 0.0);
        pm.read(&beacon, 1.0);
        pm.wait(SECOND / 10);
        (taken, pm.take())
    };
    let (_, synced) = follow(Machine::new(PM, &p));
    let ups = synced
        .iter()
        .filter(|o| **o == Out::Act(key("ELEV_TRIM_UP")))
        .count();
    assert_eq!(
        ups, 3,
        "an engine that syncs steps the trim back: {synced:?}"
    );
    assert!(
        synced.iter().any(|o| matches!(o, Out::Send(_))),
        "and sends the beacon: {synced:?}"
    );
    let (taken, asked) = follow(Machine::only_asked(PM, &p));
    assert!(taken.is_empty(), "it takes no arrival: {taken:?}");
    assert!(
        asked.is_empty(),
        "it puts back and sends nothing: {asked:?}"
    );

    let mut late = Machine::only_asked(PM, &p);
    late.read(&beacon, 0.0);
    late.catching_up = true;
    let state = CatchUpState {
        entries: vec![entry("beacon", 1.0)],
    };
    assert!(
        late.engine.take(&state, late.cx()).is_empty(),
        "it takes no catch-up"
    );
}

#[test]
fn an_engine_that_runs_only_what_its_asked_still_runs_a_write_and_its_steps() {
    let (hdg, p) = heading_steps(None);
    let mut m = Machine::only_asked(PM, &p);
    m.read(&hdg, 100.0);
    let inc = key("HEADING_BUG_INC");
    assert_eq!(
        previewed_then_sent(&mut m, "heading", number(103.0)),
        vec![(0, inc.clone()), (1, inc.clone()), (2, inc)]
    );
    m.read(&hdg, 103.0);
    assert!(m.take().is_empty(), "frame returned only the write's steps");
}

// The Sync log (record/areas/profiles/06-the-sync-log.md, "Cases"): each case's rows, as the
// engine logs them, and the log changing nothing the engine decides.

/// The vertical modes' case of stage 14c and a conflict on the battery, played on `m`, with the
/// outs it put out.
fn a_busy_minute(m: &mut Machine) -> Vec<Out> {
    let alt = l("ALT_HOLD");
    let vs = l("VS_HOLD");
    let bat = l("BAT");
    m.read(&alt, 0.0);
    m.read(&vs, 1.0);
    m.read(&bat, 0.5);
    m.arrive("alt", 1.0, stamp(PF, 1, &[]));
    m.arrive("vs", 0.0, stamp(PF, 2, &[]));
    m.frame();
    m.read(&alt, 1.0);
    m.frame();
    m.read(&vs, 0.0);
    m.frame();
    m.read(&bat, 1.0);
    m.send_all();
    m.read(&bat, 0.0);
    m.arrive("battery", 0.25, stamp(PF, 3, &[]));
    m.wait(2 * SECOND);
    m.take()
}

fn busy_profile() -> Resolved {
    let (_, _, mut p) = vertical_modes();
    let bat = l("BAT");
    p.state
        .push(state("battery", bat.clone(), Write::Name(bat.clone())));
    p
}

#[test]
fn the_log_changes_nothing_the_engine_decides_and_holds_nothing_while_off() {
    let p = busy_profile();
    let mut off = Machine::new(PM, &p);
    let mut on = Machine::logging(PM, &p);
    assert_eq!(a_busy_minute(&mut off), a_busy_minute(&mut on));
    assert!(off.engine.take_log().is_empty());
    assert!(!on.engine.take_log().is_empty());
}

#[test]
fn a_rows_number_is_the_same_whether_the_log_turned_on_at_the_load_or_later() {
    let p = busy_profile();
    let bat = l("BAT");
    let mut early = Machine::logging(PM, &p);
    let mut late = Machine::new(PM, &p);
    for m in [&mut early, &mut late] {
        m.read(&bat, 0.0);
        m.arrive("battery", 1.0, stamp(PF, 1, &[]));
    }
    late.engine.keep_log(true);
    for m in [&mut early, &mut late] {
        m.read(&bat, 1.0);
        m.arrive("battery", 0.0, stamp(PF, 2, &[]));
    }
    let early: Vec<_> = early
        .rows()
        .into_iter()
        .filter(|(n, _, _)| *n == 2)
        .collect();
    let late: Vec<_> = late
        .rows()
        .into_iter()
        .filter(|(n, _, _)| *n == 2)
        .collect();
    assert!(!early.is_empty());
    assert_eq!(early, late);
}

#[test]
fn a_crewmates_toggle_that_lands_is_one_row_from_its_arrival_to_its_read_back() {
    let beacon = l("BEACON");
    let toggle = Write::Toggle(k("TOGGLE_BEACON_LIGHTS"));
    let p = profile(vec![state("beacon", beacon.clone(), toggle)], vec![]);
    let mut pm = Machine::logging(PM, &p);
    pm.read(&beacon, 0.0);
    pm.arrive("beacon", 1.0, stamp(PF, 1, &[]));
    pm.frame();
    pm.read(&beacon, 1.0);
    assert_eq!(
        pm.rows(),
        vec![row(
            1,
            "beacon",
            &[
                "arrived 1",
                "writes K('TOGGLE_BEACON_LIGHTS')",
                "pending 1",
                "read back 1, landed"
            ]
        )],
        "the entry's first reading starts no row"
    );
}

#[test]
fn a_write_that_waits_for_its_first_reading_goes_on_its_row() {
    let beacon = l("BEACON");
    let p = profile(
        vec![state("beacon", beacon.clone(), Write::Name(beacon.clone()))],
        vec![],
    );
    let mut pm = Machine::logging(PM, &p);
    pm.arrive("beacon", 1.0, stamp(PF, 1, &[]));
    pm.read(&beacon, 0.0);
    pm.read(&beacon, 1.0);
    assert_eq!(
        pm.rows(),
        vec![row(
            1,
            "beacon",
            &[
                "arrived 1",
                "waits for a first reading",
                "first reading 0",
                "writes L('BEACON') 1",
                "pending 1",
                "read back 1, landed"
            ]
        )]
    );
}

#[test]
fn a_toggle_that_waits_behind_another_entrys_write_finds_its_value_brought() {
    let (alt, vs, p) = vertical_modes();
    let mut pm = Machine::logging(PM, &p);
    pm.read(&alt, 0.0);
    pm.read(&vs, 1.0);
    pm.arrive("alt", 1.0, stamp(PF, 1, &[]));
    pm.arrive("vs", 0.0, stamp(PF, 2, &[]));
    pm.frame();
    pm.read(&alt, 1.0);
    pm.frame();
    pm.read(&vs, 0.0);
    pm.frame();
    assert_eq!(
        pm.rows(),
        vec![
            row(
                1,
                "alt",
                &[
                    "arrived 1",
                    "writes K('AP_ALT_HOLD')",
                    "pending 1",
                    "read back 1, landed"
                ]
            ),
            row(
                2,
                "vs",
                &[
                    "arrived 0",
                    "waits for alt",
                    "now reads 0",
                    "already matches"
                ]
            ),
        ]
    );
}

#[test]
fn the_conflict_rule_logs_a_lost_change_and_a_won_one_that_withdraws_this_pilots() {
    let bat = l("BAT");
    let p = profile(
        vec![state("battery", bat.clone(), Write::Name(bat.clone()))],
        vec![],
    );
    // The flying machine's change wins over one made without seeing it.
    let mut pf = Machine::logging(PF, &p);
    pf.read(&bat, 0.5);
    pf.read(&bat, 0.0);
    pf.send_all();
    pf.arrive("battery", 1.0, stamp(PM, 1, &[]));
    assert_eq!(
        pf.rows(),
        vec![
            row(1, "battery", &["local change 0", "sent"]),
            row(2, "battery", &["arrived 1", "lost"]),
        ]
    );
    // A crewmate's change that beats one this pilot's stream still holds withdraws it.
    let mut pm = Machine::logging(PM, &p);
    pm.read(&bat, 0.5);
    pm.read(&bat, 1.0);
    pm.arrive("battery", 0.25, stamp(PF, 1, &[]));
    assert_eq!(
        pm.rows(),
        vec![
            row(1, "battery", &["local change 1", "withdrawn: lost"]),
            row(
                2,
                "battery",
                &[
                    "arrived 0.25",
                    "won",
                    "writes L('BAT') 0.25",
                    "pending 0.25"
                ]
            ),
        ]
    );
}

#[test]
fn a_write_that_never_reads_back_ends_never_landed() {
    let bug = l("HEADING_BUG");
    let p = profile(
        vec![state("heading_bug", bug.clone(), Write::Name(bug.clone()))],
        vec![],
    );
    let mut pm = Machine::logging(PM, &p);
    pm.read(&bug, 0.0);
    pm.arrive("heading_bug", 90.0, stamp(PF, 1, &[]));
    pm.wait(2 * SECOND);
    assert_eq!(
        pm.rows(),
        vec![row(
            1,
            "heading_bug",
            &[
                "arrived 90",
                "writes L('HEADING_BUG') 90",
                "pending 90",
                "never landed 0"
            ]
        )]
    );
}

#[test]
fn a_local_change_is_sent_replaced_withdrawn_or_kept_before_ready_and_a_firing_goes_at_once() {
    let bat = l("BAT");
    let h = Name::H {
        name: "SOME_KEY_PRESSED".into(),
    };
    let p = profile(
        vec![state("battery", bat.clone(), Write::Name(bat.clone()))],
        vec![event("key", h.clone(), Write::Name(h.clone()))],
    );
    let mut pf = Machine::logging(PF, &p);
    pf.preflight_ended = false;
    pf.read(&bat, 0.0);
    pf.read(&bat, 1.0);
    pf.preflight_ended = true;
    pf.read(&bat, 0.0);
    pf.read(&bat, 1.0);
    pf.send_all();
    pf.read(&bat, 0.5);
    pf.read(&bat, 1.0);
    pf.fired(&h, None);
    assert_eq!(
        pf.rows(),
        vec![
            row(
                1,
                "battery",
                &["local change 1", "not sent during preflight"]
            ),
            row(2, "battery", &["local change 0", "replaced"]),
            row(3, "battery", &["local change 1", "sent"]),
            row(4, "battery", &["local change 0.5", "withdrawn: undone"]),
            row(5, "battery", &["local change 1", "withdrawn: undone"]),
            row(6, "key", &["local change none", "sent"]),
        ]
    );
}

#[test]
fn a_pm_moving_what_the_pf_owns_is_put_back_and_the_put_backs_reading_matches_its_synced_value() {
    let throttle = l("THROTTLE_1");
    let mut entry = state(
        "throttle_1",
        throttle.clone(),
        Write::Name(throttle.clone()),
    );
    entry.owner = Owner::PilotFlying;
    let p = profile(vec![entry], vec![]);
    let mut pm = Machine::logging(PM, &p);
    pm.read(&throttle, 0.0);
    pm.arrive("throttle_1", 0.8, stamp(PF, 1, &[]));
    pm.read(&throttle, 0.8);
    pm.read(&throttle, 0.5);
    pm.read(&throttle, 0.8);
    assert_eq!(
        pm.rows(),
        vec![
            row(
                1,
                "throttle_1",
                &[
                    "arrived 0.8",
                    "writes L('THROTTLE_1') 0.8",
                    "pending 0.8",
                    "read back 0.8, landed"
                ]
            ),
            row(
                2,
                "throttle_1",
                &[
                    "local change 0.5",
                    "put back 0.8",
                    "writes L('THROTTLE_1') 0.8"
                ]
            ),
            row(
                3,
                "throttle_1",
                &["local change 0.8", "matches its synced value"]
            ),
        ]
    );
}

#[test]
fn an_event_entrys_write_uses_its_token_on_its_row_and_an_unused_one_expires() {
    let h = Name::H {
        name: "SOME_KEY_PRESSED".into(),
    };
    let b = Name::B {
        name: "SOME_KEY_PRESS_1".into(),
        value: None,
    };
    let p = profile(
        vec![],
        vec![event("key", h.clone(), Write::Name(b.clone()))],
    );
    let mut pm = Machine::logging(PM, &p);
    pm.arrive_fired("key", None);
    pm.frame();
    pm.fired(&h, None);
    pm.arrive_fired("key", None);
    pm.wait(2 * SECOND);
    pm.fired(&h, None);
    assert_eq!(
        pm.rows(),
        vec![
            row(
                1,
                "key",
                &["arrived none", "writes B('SOME_KEY_PRESS_1')", "token used"]
            ),
            row(
                2,
                "key",
                &[
                    "arrived none",
                    "writes B('SOME_KEY_PRESS_1')",
                    "token expired"
                ]
            ),
            row(3, "key", &["local change none", "sent"]),
        ]
    );
}

#[test]
fn a_newer_value_that_reads_back_first_replaces_older_rows_and_a_stepping_write_lands_at_its_end() {
    let hdg = l("HDG");
    let p = profile(
        vec![state("heading", hdg.clone(), Write::Name(hdg.clone()))],
        vec![],
    );
    let mut pm = Machine::logging(PM, &p);
    pm.read(&hdg, 99.0);
    for (n, value) in [100.0, 101.0, 102.0].into_iter().enumerate() {
        pm.arrive("heading", value, stamp(PF, n as u64 + 1, &[]));
    }
    pm.read(&hdg, 102.0);
    let ends: Vec<String> = pm
        .rows()
        .into_iter()
        .map(|(_, _, steps)| steps.last().cloned().unwrap_or_default())
        .collect();
    assert_eq!(ends, vec!["replaced", "replaced", "read back 102, landed"]);

    let crs = l("CRS");
    let write = Write::Steps(Steps {
        inc: k("CRS_INC"),
        dec: k("CRS_DEC"),
        step: 1.0,
        wrap: None,
        range: None,
        pace: None,
    });
    let p = profile(vec![state("course", crs.clone(), write)], vec![]);
    let mut pm = Machine::logging(PM, &p);
    pm.read(&crs, 90.0);
    pm.arrive("course", 93.0, stamp(PF, 1, &[]));
    pm.frame();
    pm.read(&crs, 91.0);
    pm.frame();
    pm.read(&crs, 93.0);
    assert_eq!(
        pm.rows(),
        vec![row(
            1,
            "course",
            &[
                "arrived 93",
                "writes K('CRS_INC')",
                "writes K('CRS_INC')",
                "read back 91",
                "writes K('CRS_INC')",
                "read back 93, landed"
            ]
        )],
        "a knob still stepping never lands"
    );
}

#[test]
fn a_newer_value_that_takes_over_a_stepping_write_replaces_its_row_and_lands_on_its_own() {
    let crs = l("CRS");
    let write = Write::Steps(Steps {
        inc: k("CRS_INC"),
        dec: k("CRS_DEC"),
        step: 1.0,
        wrap: None,
        range: None,
        pace: None,
    });
    let p = profile(vec![state("course", crs.clone(), write)], vec![]);
    let mut pm = Machine::logging(PM, &p);
    pm.read(&crs, 90.0);
    pm.arrive("course", 95.0, stamp(PF, 1, &[]));
    pm.frame();
    pm.arrive("course", 100.0, stamp(PF, 2, &[]));
    // Readings that lag the steps, the first step's value the older row left pending.
    pm.read(&crs, 91.0);
    pm.wait(SECOND / 5);
    pm.read(&crs, 100.0);
    let ends: Vec<(u32, String)> = pm
        .rows()
        .into_iter()
        .map(|(n, _, steps)| (n, steps.last().cloned().unwrap_or_default()))
        .collect();
    assert_eq!(
        ends,
        vec![(1, "replaced".into()), (2, "read back 100, landed".into())],
        "the older row ends replaced, and a lagging reading of its steps is the newer row's"
    );
}

#[test]
fn an_entry_the_aircraft_drives_logs_stopped_driven_on_its_local_change() {
    let h = Name::H {
        name: "SOME_KEY_PRESSED".into(),
    };
    let b = Name::B {
        name: "SOME_KEY_PRESS_1".into(),
        value: None,
    };
    let p = profile(
        vec![],
        vec![event("key", h.clone(), Write::Name(b.clone()))],
    );
    let mut pm = Machine::logging(PM, &p);
    for _ in 0..20 {
        pm.arrive_fired("key", None);
        pm.wait(2 * SECOND);
        pm.fired(&h, None);
    }
    let rows = pm.rows();
    assert!(
        rows.iter()
            .any(|(_, _, steps)| steps == &["local change none", "stopped Driven"]),
        "{rows:?}"
    );
}

#[test]
fn catch_up_and_control_passing_start_rows_of_their_own() {
    let bat = l("BAT");
    let p = profile(
        vec![state("battery", bat.clone(), Write::Name(bat.clone()))],
        vec![],
    );
    let mut late = Machine::logging(PM, &p);
    late.read(&bat, 0.0);
    late.catching_up = true;
    let out = late.engine.take(
        &CatchUpState {
            entries: vec![entry("battery", 1.0)],
        },
        late.cx(),
    );
    late.out.extend(out);
    assert_eq!(
        late.rows(),
        vec![row(
            1,
            "battery",
            &["catch-up 1", "writes L('BAT') 1", "pending 1"]
        )]
    );

    let trim = l("ELEVATOR_TRIM");
    let mut entry = state("elevator_trim", trim.clone(), Write::Name(trim.clone()));
    entry.owner = Owner::PilotFlying;
    let p = profile(vec![entry], vec![]);
    let mut pm = Machine::logging(PM, &p);
    pm.read(&trim, 0.0);
    pm.arrive("elevator_trim", -5.0, stamp(PF, 1, &[]));
    pm.read(&trim, -5.0);
    // Its own autopilot runs the trim away while it follows.
    pm.read(&trim, -30.0);
    pm.pf = PM;
    let out = pm.engine.control_passed(pm.cx());
    pm.out.extend(out);
    pm.read(&trim, -5.0);
    pm.send_all();
    let rows = pm.rows();
    assert_eq!(
        rows[2..],
        [
            row(
                3,
                "elevator_trim",
                &["control passed -5", "writes L('ELEVATOR_TRIM') -5"]
            ),
            row(4, "elevator_trim", &["local change -5", "sent"]),
        ],
        "{rows:?}"
    );
}

#[test]
fn an_ignore_logs_its_event_on_the_row_whose_firing_started_it_and_an_unused_one_expires() {
    let push = Name::H {
        name: "STARTER_PUSH".into(),
    };
    let starter = k("TOGGLE_STARTER1");
    let mut entry = event("starter", push.clone(), Write::Name(push.clone()));
    entry.ignore = vec![starter.clone()];
    let p = profile(
        vec![],
        vec![
            entry,
            event("starter_key", starter.clone(), Write::Name(starter.clone())),
        ],
    );
    let mut pm = Machine::logging(PM, &p);
    pm.fired(&push, None);
    pm.fired(&starter, None);
    pm.fired(&push, None);
    pm.wait(2 * SECOND);
    assert_eq!(
        pm.rows(),
        vec![
            row(
                1,
                "starter",
                &["local change none", "sent", "ignored K('TOGGLE_STARTER1')"]
            ),
            row(
                2,
                "starter",
                &[
                    "local change none",
                    "sent",
                    "ignore expired K('TOGGLE_STARTER1')"
                ]
            ),
        ]
    );
}

#[test]
fn a_firing_that_arrives_starts_its_ignore_so_its_consequence_goes_back_from_neither_cockpit() {
    let ap = k("AP_MASTER");
    let fd = k("TOGGLE_FLIGHT_DIRECTOR");
    let mut autopilot = event("autopilot", ap.clone(), Write::Name(ap.clone()));
    autopilot.ignore = vec![fd.clone()];
    let p = profile(
        vec![],
        vec![
            autopilot,
            event("flight_director", fd.clone(), Write::Name(fd.clone())),
        ],
    );
    let mut pm = Machine::logging(PM, &p);
    pm.arrive_fired("autopilot", None);
    // The replayed `K:AP_MASTER` turns this cockpit's director on, as the press did the PF's.
    pm.fired(&ap, None);
    pm.fired(&fd, None);
    assert!(pm.sends().is_empty(), "{:?}", pm.sends());
    assert_eq!(
        pm.rows(),
        vec![row(
            1,
            "autopilot",
            &[
                "arrived none",
                "writes K('AP_MASTER')",
                "token used",
                "ignored K('TOGGLE_FLIGHT_DIRECTOR')"
            ]
        )]
    );
}

#[test]
fn a_write_that_replaces_a_run_still_stepping_takes_the_place_of_its_unused_ignore() {
    let hdg = l("HDG");
    let write = Write::Steps(Steps {
        inc: k("HEADING_BUG_INC"),
        dec: k("HEADING_BUG_DEC"),
        step: 1.0,
        wrap: None,
        range: None,
        pace: None,
    });
    let mut entry = state("heading", hdg.clone(), write);
    entry.ignore = vec![k("CONSEQUENCE")];
    let p = profile(vec![entry], vec![]);
    let mut pm = Machine::logging(PM, &p);
    pm.read(&hdg, 0.0);
    pm.arrive("heading", 5.0, stamp(PF, 1, &[]));
    pm.frame();
    pm.arrive("heading", 9.0, stamp(PF, 2, &[]));
    pm.wait(2 * SECOND);
    let ignores: Vec<(u32, Vec<String>)> = pm
        .rows()
        .into_iter()
        .map(|(n, _, steps)| {
            (
                n,
                steps.into_iter().filter(|s| s.contains("ignore")).collect(),
            )
        })
        .collect();
    assert_eq!(
        ignores,
        vec![
            (1, vec![]),
            (2, vec!["ignore expired K('CONSEQUENCE')".to_string()])
        ],
        "an extra ignore would take the pilot's next press of the name"
    );
}

#[test]
fn a_write_function_whose_value_the_cockpit_already_reads_ends_its_row_already_matches() {
    let hdg = l("HDG");
    let function = "(value) => { write(L('HDG'), value) }";
    let p = profile(
        vec![state(
            "heading",
            hdg.clone(),
            Write::Function(function.into()),
        )],
        vec![],
    );
    let mut pm = Machine::logging(PM, &p);
    pm.read(&hdg, 252.0);
    pm.arrive("heading", 252.0, stamp(PF, 1, &[]));
    assert_eq!(
        pm.rows(),
        vec![row(
            1,
            "heading",
            &["arrived 252", "writes L('HDG') 252", "already matches"]
        )],
        "no reading comes for a check to match, so the row ends"
    );
}

#[test]
fn a_z_variable_syncs_as_an_l_does_from_a_name_and_from_a_function() {
    let cargo = Name::Z {
        name: "Anim_CARGO_LEFT_Position".into(),
        unit: None,
    };
    let door = Name::Z {
        name: "DOOR".into(),
        unit: None,
    };
    let p = profile(
        vec![
            state("cargo", cargo.clone(), Write::Name(cargo.clone())),
            state(
                "door",
                door.clone(),
                Write::Function("(value) => { write(Z('DOOR'), value) }".into()),
            ),
        ],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&cargo, 0.0);
    pm.read(&door, 0.0);
    pm.arrive("cargo", 1.0, stamp(PF, 1, &[]));
    pm.frame();
    assert_eq!(pm.acts(), vec![set(&cargo, 1.0)]);
    pm.read(&cargo, 1.0);
    pm.arrive("door", 1.0, stamp(PF, 2, &[]));
    pm.frame();
    assert_eq!(pm.acts(), vec![set(&door, 1.0)]);
}

#[test]
fn an_o_variable_syncs_as_an_l_does_and_a_function_that_names_no_path_fails() {
    let flaps = Name::O {
        name: "HANDLING:HANDLING_LEVER_FLAPS:HANDLING_Flaps_Position".into(),
        unit: None,
    };
    let oat = Name::O {
        name: "CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar".into(),
        unit: None,
    };
    let lamp = l("LAMP");
    let p = profile(
        vec![
            state("flaps", flaps.clone(), Write::Name(flaps.clone())),
            state(
                "oat",
                oat.clone(),
                Write::Function(
                    "(value) => { write(O('CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar'), value) }"
                        .into(),
                ),
            ),
            state(
                "pathless",
                lamp.clone(),
                Write::Function("(value) => { write(O('_ButtonAnimVar'), value) }".into()),
            ),
        ],
        vec![],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&flaps, 0.0);
    pm.read(&oat, 0.0);
    pm.read(&lamp, 0.0);
    pm.arrive("flaps", 8192.0, stamp(PF, 1, &[]));
    pm.frame();
    assert_eq!(pm.acts(), vec![set(&flaps, 8192.0)]);
    pm.read(&flaps, 8192.0);
    pm.arrive("oat", 1.0, stamp(PF, 2, &[]));
    pm.frame();
    assert_eq!(pm.acts(), vec![set(&oat, 1.0)]);
    let pathless = pm.engine.plan("pathless", number(1.0)).unwrap_err();
    assert!(
        pathless.starts_with(
            "`pathless`'s write function failed: `O('_ButtonAnimVar')` needs the component's path"
        ),
        "{pathless}"
    );
}

#[test]
fn a_stop_ends_every_row_whose_write_it_cuts_off() {
    let push = Name::H {
        name: "AP_PUSH".into(),
    };
    let function = r#"(value) => {
      if (value === 2) { while (true) {} }
      write(K('AP_INC')).repeat(5).every('2 frames')
    }"#;
    let p = profile(
        vec![],
        vec![event("ap", push.clone(), Write::Function(function.into()))],
    );
    let mut pm = Machine::logging(PM, &p);
    pm.arrive_fired("ap", Some(1.0));
    pm.frame();
    pm.arrive_fired("ap", Some(2.0));
    // The first row's token outlives the stop, and expires with no step, so the row stays stopped.
    pm.wait(2 * SECOND);
    let rows = pm.rows();
    let ends: Vec<(u32, String)> = rows
        .iter()
        .map(|(n, _, steps)| (*n, steps.last().cloned().unwrap_or_default()))
        .collect();
    assert_eq!(ends.len(), 2, "{rows:?}");
    assert!(
        ends.iter().all(|(_, end)| end.starts_with("stopped Limit")),
        "the stepping row the stop cut off ends stopped too: {rows:?}"
    );
}

/// The C172's heading indicator: its setting is the gyro's drift, which its function turns with
/// whole degrees of `K:GYRO_DRIFT_SET`, an event that adds its value
/// (record/areas/profiles/log.md, "The C172's heading indicator keeps its setting as the gyro's
/// drift, which moves on its own, so a state entry gains a tolerance").
fn heading_indicator(owner: Owner, tolerance: Option<f64>) -> (Name, Resolved) {
    let drift = l("GYRO_DRIFT");
    let function = r#"(value) => {
      const turn = Math.round(value - state.heading_indicator)
      write(K('GYRO_DRIFT_SET'), turn)
      expect(state.heading_indicator + turn)
    }"#;
    let mut entry = state(
        "heading_indicator",
        drift.clone(),
        Write::Function(function.into()),
    );
    entry.owner = owner;
    entry.tolerance = tolerance;
    (drift, profile(vec![entry], vec![]))
}

fn turns(acts: &[Action]) -> Vec<f64> {
    acts.iter()
        .filter_map(|a| match a {
            Action::Key { values, .. } => match values.first() {
                Some(KeyValue::Number(n)) => Some(*n),
                _ => None,
            },
            _ => None,
        })
        .collect()
}

/// A drift goes out once it's the tolerance from the last counted value, and no reading before
/// it does; without a tolerance, every reading goes out, as it did before the tolerance
/// (record/areas/sync/05-units.md, the note of stage 25b).
#[test]
fn a_drift_sends_nothing_until_it_passes_the_tolerance_then_sends_once() {
    let drift = l("DRIFT");
    for (tolerance, sends) in [(Some(0.5), 1), (None, 300)] {
        let mut entry = state("drift", drift.clone(), Write::Name(drift.clone()));
        entry.tolerance = tolerance;
        let p = profile(vec![entry], vec![]);
        let mut pf = Machine::new(PF, &p);
        pf.read(&drift, 10.0);
        let mut sent = Vec::new();
        for f in 1..=300 {
            pf.read(&drift, 10.0 + f64::from(f) * 0.002);
            sent.extend(pf.send_all().into_iter().map(|(c, _)| c.value));
            pf.frame();
        }
        assert_eq!(sent.len(), sends, "{tolerance:?}");
        if tolerance.is_some() {
            let value = sent[0].as_ref().and_then(Value::number).unwrap_or(0.0);
            assert!((10.5 - 1e-9..10.503).contains(&value), "sent {value}");
        }
    }
}

/// A write reads back within the tolerance of its pending value, and the readings of the old
/// drift before it lands are no change, so nothing goes back to the crew.
#[test]
fn a_write_reads_back_within_the_tolerance_and_the_drift_before_it_lands_counts_for_nothing() {
    let drift = l("DRIFT");
    let mut entry = state("drift", drift.clone(), Write::Name(drift.clone()));
    entry.tolerance = Some(0.1);
    let p = profile(vec![entry], vec![]);
    let mut pm = Machine::new(PM, &p);
    pm.read(&drift, 3.0);
    pm.arrive("drift", 5.0, stamp(PF, 1, &[]));
    for reading in [3.0001, 3.0002, 5.003, 5.0031] {
        pm.frame();
        pm.read(&drift, reading);
    }
    pm.wait(2 * SECOND);
    assert!(pm.sends().is_empty(), "{:?}", pm.out);
    assert_eq!(pm.flags(), 0);
}

/// A following machine leaves its own drift of an entry the pilot flying owns alone until it's
/// the tolerance from the last counted value, then puts it back once.
#[test]
fn a_following_machine_puts_back_a_drift_only_past_the_tolerance() {
    let drift = l("DRIFT");
    let mut entry = state("drift", drift.clone(), Write::Name(drift.clone()));
    entry.owner = Owner::PilotFlying;
    entry.tolerance = Some(0.1);
    let p = profile(vec![entry], vec![]);
    let mut pm = Machine::new(PM, &p);
    pm.read(&drift, 0.0);
    pm.arrive("drift", 2.0, stamp(PF, 1, &[]));
    pm.frame();
    pm.read(&drift, 2.0);
    pm.acts();
    let mut puts = Vec::new();
    for f in 1..=80 {
        pm.read(&drift, 2.0 + f64::from(f) * 0.002);
        puts.extend(pm.acts().into_iter().map(|a| (f, a)));
        pm.frame();
    }
    assert_eq!(puts.len(), 1, "{puts:?}");
    assert_eq!(puts[0].1, set(&drift, 2.0));
    assert!(
        (50..=51).contains(&puts[0].0),
        "put back at frame {}",
        puts[0].0
    );
    assert!(pm.sends().is_empty());
}

/// A shared entry that drifts on two machines changes once for each tolerance it drifts, which
/// the driven-entry test doesn't take for an aircraft driving it; without a tolerance it changes
/// at every reading, and stops syncing as before.
#[test]
fn a_shared_entry_drifting_on_two_machines_within_its_tolerance_isnt_counted_as_driven() {
    let tank = l("TANK");
    for (tolerance, driven) in [(Some(0.5), false), (None, true)] {
        let mut entry = state("tank", tank.clone(), Write::Name(tank.clone()));
        entry.tolerance = tolerance;
        let p = profile(vec![entry], vec![]);
        let mut pm = Machine::new(PM, &p);
        let mut level = 100.0;
        pm.read(&tank, level);
        let mut n = 0;
        // 0.002 a frame passes 0.5 about every 4s, and the other machine's drift arrives about
        // every 8s, landing at once.
        for f in 1..=(60 * 60) {
            level -= 0.002;
            if f % 500 == 0 {
                n += 1;
                level -= 0.01;
                pm.arrive("tank", level, stamp(PF, n, &[]));
            }
            pm.read(&tank, level);
            pm.send_all();
            pm.frame();
        }
        let stopped = pm.out.iter().any(|o| {
            matches!(
                o,
                Out::Stop {
                    why: Why::Driven,
                    ..
                }
            )
        });
        assert_eq!(stopped, driven, "{tolerance:?}");
    }
}

/// A second arrival before the first's write lands works out its turn from where that write
/// will land, so a function that adds a turn, as the C172's heading indicator does, adds each
/// once; reading `state` alone, it would turn 1 and then 2 (record/areas/sync/05-units.md, the
/// note of stage 25b).
#[test]
fn a_function_given_a_second_arrival_before_its_first_write_lands_turns_from_where_it_will_land() {
    let (drift, p) = heading_indicator(Owner::PilotFlying, Some(0.1));
    let mut pm = Machine::new(PM, &p);
    pm.read(&drift, 0.2);
    pm.arrive("heading_indicator", 1.0, stamp(PF, 1, &[]));
    pm.frame();
    pm.arrive("heading_indicator", 2.0, stamp(PF, 2, &[]));
    pm.frame();
    assert_eq!(turns(&pm.acts()), vec![1.0, 1.0]);
    for reading in [1.2, 2.2, 2.2001] {
        pm.read(&drift, reading);
        pm.frame();
    }
    pm.wait(2 * SECOND);
    assert!(turns(&pm.acts()).is_empty(), "no put-back once both land");
    assert!(pm.sends().is_empty());
}

/// A reading that brings a waiting write's value is counted, so the pilot's next press, back to
/// the value before, goes to the crew, with or without a tolerance.
#[test]
fn a_press_after_a_waiting_toggles_value_was_brought_goes_to_the_crew() {
    for tolerance in [None, Some(0.5)] {
        let (alt, vs, mut p) = vertical_modes();
        p.state[1].tolerance = tolerance;
        let mut pm = Machine::new(PM, &p);
        pm.read(&alt, 0.0);
        pm.read(&vs, 1.0);
        pm.arrive("alt", 1.0, stamp(PF, 1, &[]));
        pm.arrive("vs", 0.0, stamp(PF, 2, &[]));
        pm.frame();
        pm.read(&alt, 1.0);
        pm.frame();
        pm.read(&vs, 0.0);
        pm.frame();
        pm.take();
        pm.read(&vs, 1.0);
        let sends: Vec<(String, Option<Value>)> = pm
            .sends()
            .into_iter()
            .map(|c| (c.entry.clone(), c.value.clone()))
            .collect();
        assert_eq!(
            sends,
            vec![("vs".to_string(), Some(Value::Number(1.0)))],
            "{tolerance:?}"
        );
    }
}

/// Run aims from its own write still on its way, as a sync does, so two Runs of the C172's
/// heading indicator before the first lands each turn the card once.
#[test]
fn a_second_run_before_the_first_lands_turns_from_where_it_will_land() {
    let (drift, p) = heading_indicator(Owner::PilotFlying, Some(0.1));
    let mut m = Machine::only_asked(PF, &p);
    m.read(&drift, 0.2);
    for wanted in [1.0, 2.0] {
        let cx = m.cx();
        let out = m
            .engine
            .write_once("heading_indicator", Given::Value(Value::Number(wanted)), cx)
            .expect("it writes");
        m.out.extend(out);
    }
    assert_eq!(turns(&m.acts()), vec![1.0, 1.0]);
}

fn b(name: &str) -> Name {
    Name::B {
        name: name.into(),
        value: None,
    }
}

fn h(name: &str) -> Name {
    Name::H { name: name.into() }
}

fn fire(name: &Name) -> Action {
    Action::Fire { name: name.clone() }
}

/// A long press written as a push, a wait, and a release, which the C172's autopilot's BARO
/// button takes as its `H:KAP140_Long_Push_BARO` (record/areas/profiles/01-format-and-delivery.md,
/// the note of 2026-12-02).
fn long_press(wait: &str) -> (Name, Name, Name, Resolved) {
    let (push, release, long) = (b("BARO_PUSH"), b("BARO_RELEASE"), h("LONG_PUSH_BARO"));
    let function = format!(
        "() => {{\n  write(B('BARO_PUSH'))\n  wait('{wait}')\n  write(B('BARO_RELEASE'))\n}}"
    );
    let p = profile(
        vec![],
        vec![event("baro_long", long.clone(), Write::Function(function))],
    );
    (push, release, long, p)
}

/// A wait spaces the actions on either side of it, and the plan shows it between them.
#[test]
fn a_wait_spaces_the_actions_around_it_and_the_plan_shows_it() {
    let (push, release, _, p) = long_press("3 frames");
    let mut m = Machine::only_asked(PF, &p);
    let planned = m
        .engine
        .plan("baro_long", Given::Nothing)
        .expect("the write should have a plan");
    assert_eq!(
        planned,
        vec![
            Planned::Send {
                action: fire(&push),
                times: 1,
                every: Pace::Frames(1),
            },
            Planned::Wait {
                pace: Pace::Frames(3),
            },
            Planned::Send {
                action: fire(&release),
                times: 1,
                every: Pace::Frames(1),
            },
        ]
    );
    assert_eq!(
        previewed_then_sent(&mut m, "baro_long", Given::Nothing),
        vec![(0, fire(&push)), (3, fire(&release))]
    );
}

/// A crew member's press whose write waits holds the stream until the release goes, and the
/// log shows the wait between the two writes.
#[test]
fn an_arrival_whose_write_waits_answers_once_its_last_action_goes() {
    let (push, release, _, p) = long_press("100ms");
    let mut pm = Machine::logging(PM, &p);
    assert_eq!(pm.arrive_fired("baro_long", None), Applied::Stepping);
    assert_eq!(pm.acts(), vec![fire(&push)]);
    let mut frames = 0;
    while pm.engine.writing("baro_long") {
        assert!(
            !pm.out.iter().any(|o| matches!(o, Out::Stepped(_))),
            "the arrival waits on the release"
        );
        pm.frame();
        frames += 1;
    }
    // 6 frames of 16,667µs are the first at least 100ms after the push.
    assert_eq!(frames, 6);
    assert_eq!(pm.acts(), vec![fire(&release)]);
    assert!(
        pm.out
            .iter()
            .any(|o| matches!(o, Out::Stepped(e) if e == "baro_long"))
    );
    assert_eq!(
        pm.rows(),
        vec![row(
            1,
            "baro_long",
            &[
                "arrived none",
                "writes B('BARO_PUSH')",
                "waits 100ms",
                "writes B('BARO_RELEASE')",
            ]
        )]
    );
}

/// A pace the format refuses fails the write, which sends nothing, as a chain's does.
#[test]
fn a_wait_whose_pace_the_format_refuses_fails_the_write() {
    let (_, _, _, p) = long_press("0ms");
    let mut pm = Machine::logging(PM, &p);
    assert_eq!(pm.arrive_fired("baro_long", None), Applied::Done);
    assert!(pm.acts().is_empty());
    assert_eq!(
        pm.rows(),
        vec![row(1, "baro_long", &["arrived none", "function failed"])]
    );
}

/// An aircraft can report a held press at its release, past the 1s a token lasts from the
/// press's arrival, so the token lasts until 1s after the write's last action, and the report
/// isn't sent back to the crew member, whose PC would hold it and send it back in turn.
#[test]
fn a_held_press_reported_at_its_release_uses_its_token_and_isnt_sent_back() {
    let (_, release, long, p) = long_press("1500ms");
    let mut pm = Machine::new(PM, &p);
    pm.arrive_fired("baro_long", None);
    while pm.engine.writing("baro_long") {
        pm.frame();
    }
    assert!(pm.acts().contains(&fire(&release)));
    pm.wait(100_000);
    pm.fired(&long, None);
    assert!(pm.sends().is_empty(), "{:?}", pm.out);
}

/// A held press can set off its consequence at its release, past the 1s an `ignore` lasts from
/// the press's arrival, so the `ignore` lasts as the write's token does.
#[test]
fn a_held_press_keeps_its_ignore_until_1s_after_its_release() {
    let (_, _, long, mut p) = long_press("1500ms");
    let consequence = h("CONSEQUENCE");
    p.events[0].ignore = vec![consequence.clone()];
    p.events.push(event(
        "consequence",
        consequence.clone(),
        Write::Name(consequence.clone()),
    ));
    let mut pm = Machine::new(PM, &p);
    pm.arrive_fired("baro_long", None);
    while pm.engine.writing("baro_long") {
        pm.frame();
    }
    pm.wait(100_000);
    pm.fired(&long, None);
    pm.fired(&consequence, None);
    assert!(pm.sends().is_empty(), "{:?}", pm.out);
}

/// A state entry's write function can hold a press too, so its `ignore` lasts as an event
/// entry's does.
#[test]
fn a_state_entrys_held_press_keeps_its_ignore_until_1s_after_its_release() {
    let mode = l("MODE");
    let consequence = h("CONSEQUENCE");
    let function =
        "(value) => {\n  write(B('MODE_PUSH'))\n  wait('1500ms')\n  write(B('MODE_RELEASE'))\n}";
    let mut entry = state("mode", mode.clone(), Write::Function(function.into()));
    entry.ignore = vec![consequence.clone()];
    let p = profile(
        vec![entry],
        vec![event(
            "consequence",
            consequence.clone(),
            Write::Name(consequence.clone()),
        )],
    );
    let mut pm = Machine::new(PM, &p);
    pm.read(&mode, 0.0);
    pm.arrive("mode", 1.0, stamp(PF, 1, &[]));
    while pm.engine.writing("mode") {
        pm.frame();
    }
    pm.read(&mode, 1.0);
    pm.wait(100_000);
    pm.fired(&consequence, None);
    assert!(pm.sends().is_empty(), "{:?}", pm.out);
}

/// A firing that cuts a held press short and writes nothing sets off nothing of its own, so the
/// held press's `ignore` stays for the consequence still on its way.
#[test]
fn a_write_that_sends_nothing_keeps_the_ignore_of_the_run_it_replaces() {
    let (long, consequence) = (h("LONG_PUSH_BARO"), h("CONSEQUENCE"));
    let function = "(value) => {\n  if (value > 0) {\n    write(B('BARO_PUSH'))\n    wait('1500ms')\n    write(B('BARO_RELEASE'))\n  }\n}";
    let mut entry = event("baro_long", long.clone(), Write::Function(function.into()));
    entry.ignore = vec![consequence.clone()];
    let p = profile(
        vec![],
        vec![
            entry,
            event(
                "consequence",
                consequence.clone(),
                Write::Name(consequence.clone()),
            ),
        ],
    );
    let mut pm = Machine::logging(PM, &p);
    pm.arrive_fired("baro_long", Some(1.0));
    pm.wait(500_000);
    pm.arrive_fired("baro_long", Some(0.0));
    pm.wait(100_000);
    pm.fired(&consequence, None);
    assert!(pm.sends().is_empty(), "{:?}", pm.out);
    let rows = pm.rows();
    assert!(
        rows.iter().any(|(n, _, steps)| *n == 2
            && steps.contains(&"ignored H('CONSEQUENCE')".to_string())),
        "{rows:?}"
    );
}

/// The C172's clock: its top display's mode steps with each press of its button, so a write
/// from 0 to 2 presses twice, and the mode passes 1 on its way (record/areas/sync/log.md,
/// 2026-12-02).
fn clock() -> (Name, Resolved) {
    let mode = l("CLOCK_TOP_MODE");
    let function = r#"(value) => {
      const presses = (value - state.clock + 3) % 3
      if (presses > 0) {
        write(B('INSTRUMENT_CLOCK_OAT_Push')).repeat(presses).every('300ms')
      }
    }"#;
    let entry = state("clock", mode.clone(), Write::Function(function.into()));
    (mode, profile(vec![entry], vec![]))
}

/// A reading a write function's presses pass on their way waits for the write, and once its
/// value reads back, nothing goes to the crew.
#[test]
fn a_reading_a_write_function_passes_waits_for_the_write_and_goes_nowhere_once_it_lands() {
    let (mode, p) = clock();
    let mut pm = Machine::logging(PM, &p);
    pm.read(&mode, 0.0);
    pm.arrive("clock", 2.0, stamp(PF, 1, &[]));
    pm.frame();
    pm.read(&mode, 1.0);
    pm.wait(400_000);
    pm.read(&mode, 2.0);
    pm.wait(2 * SECOND);
    assert!(pm.sends().is_empty(), "{:?}", pm.out);
    assert_eq!(pm.flags(), 0);
    assert_eq!(
        pm.rows(),
        vec![row(
            1,
            "clock",
            &[
                "arrived 2",
                "writes B('INSTRUMENT_CLOCK_OAT_Push')",
                "pending 2",
                "passes 1",
                "writes B('INSTRUMENT_CLOCK_OAT_Push')",
                "read back 2, landed",
            ]
        )]
    );
}

/// A pilot who presses the clock's button while their crew member's write still presses it
/// leaves a reading the write never reads back: once the write's check gives up, that reading
/// goes out as the pilot's change, so the two clocks end on it, rather than apart.
#[test]
fn a_reading_passed_on_a_write_that_never_lands_goes_out_once_its_check_gives_up() {
    let (mode, p) = clock();
    let mut pm = Machine::new(PM, &p);
    pm.read(&mode, 0.0);
    pm.arrive("clock", 2.0, stamp(PF, 1, &[]));
    pm.frame();
    pm.read(&mode, 1.0);
    pm.wait(400_000);
    pm.read(&mode, 0.0);
    pm.wait(SECOND);
    assert!(
        pm.sends().is_empty(),
        "nothing goes out while the write may still land"
    );
    pm.wait(SECOND);
    assert_eq!(pm.flags(), 1, "the write that never landed is flagged");
    let sent: Vec<Option<Value>> = pm.sends().iter().map(|c| c.value.clone()).collect();
    assert_eq!(sent, vec![Some(Value::Number(0.0))]);
}

/// The Sync log's note on a write that ended near its value reads where the entry went from these
/// steps: a write function's reading `passes` on the write's row, and a name's is a local change
/// on a row of its own, each before `never landed` (`near` in
/// tools/profile-builder/src/serve/sync_log.rs, so change the two together).
#[test]
fn a_rounded_reading_passes_for_a_function_and_is_a_local_change_for_a_name() {
    let knob = l("KNOB");
    let function = Write::Function("(value) => { write(L('KNOB'), value) }".into());
    let logged = |write: Write| {
        let p = profile(vec![state("knob", knob.clone(), write)], vec![]);
        let mut pm = Machine::logging(PM, &p);
        pm.read(&knob, 60.0);
        pm.arrive("knob", 71.5, stamp(PF, 1, &[]));
        pm.frame();
        pm.read(&knob, 72.0);
        pm.wait(2 * SECOND);
        pm.rows()
    };
    let arrived = ["arrived 71.5", "writes L('KNOB') 71.5", "pending 71.5"];
    assert_eq!(
        logged(function),
        vec![
            row(
                1,
                "knob",
                &[&arrived[..], &["passes 72", "never landed 72"]].concat()
            ),
            row(2, "knob", &["local change 72"]),
        ]
    );
    assert_eq!(
        logged(Write::Name(knob.clone())),
        vec![
            row(1, "knob", &[&arrived[..], &["never landed 72"]].concat()),
            row(2, "knob", &["local change 72"]),
        ]
    );
}

/// A newer value for an entry whose write function still presses waits for that write's last
/// action, then aims from where it lands: cut short instead, the newer write would press once
/// from 2, where the first would have ended, and leave the clock on 2 rather than 0.
#[test]
fn a_newer_value_waits_for_its_entrys_own_write_and_aims_from_where_it_lands() {
    let (mode, p) = clock();
    let push = b("INSTRUMENT_CLOCK_OAT_Push");
    let mut pm = Machine::new(PM, &p);
    pm.read(&mode, 0.0);
    assert_eq!(
        pm.arrive("clock", 2.0, stamp(PF, 1, &[])),
        Applied::Stepping
    );
    pm.frame();
    pm.read(&mode, 1.0);
    pm.wait(200_000);
    assert_eq!(
        pm.arrive("clock", 0.0, stamp(PF, 2, &[])),
        Applied::Stepping,
        "the newer value waits behind the write still pressing"
    );
    pm.wait(150_000);
    pm.read(&mode, 2.0);
    pm.wait(100_000);
    pm.read(&mode, 0.0);
    pm.wait(2 * SECOND);
    assert_eq!(pm.acts(), vec![fire(&push), fire(&push), fire(&push)]);
    assert!(pm.sends().is_empty(), "{:?}", pm.out);
    assert_eq!(pm.flags(), 0);
    let stepped = pm
        .out
        .iter()
        .filter(|o| matches!(o, Out::Stepped(e) if e == "clock"))
        .count();
    assert_eq!(
        stepped, 1,
        "the newer arrival is answered once, as its write goes"
    );
}

/// A wait with no write after it spaces nothing, so it's dropped, and the arrival is answered at
/// once rather than holding the crew's changes for nothing.
#[test]
fn a_wait_with_no_write_after_it_is_dropped() {
    let press = b("PRESS");
    let function = "() => {\n  write(B('PRESS'))\n  wait('1000ms')\n}".to_string();
    let p = profile(
        vec![],
        vec![event("press", h("PRESSED"), Write::Function(function))],
    );
    let mut pm = Machine::new(PM, &p);
    assert_eq!(pm.arrive_fired("press", None), Applied::Done);
    assert_eq!(pm.acts(), vec![fire(&press)]);
    assert!(!pm.engine.writing("press"));
}

/// An aircraft that reports a held press while it's still held uses the token then, and the row
/// ends `token used` after the release's `writes`, rather than on a `writes` the Sync log would
/// show as still under way.
#[test]
fn a_held_press_reported_during_its_hold_ends_its_row_after_the_release() {
    let (_, _, long, p) = long_press("300ms");
    let mut pm = Machine::logging(PM, &p);
    pm.arrive_fired("baro_long", None);
    pm.frame();
    pm.fired(&long, None);
    while pm.engine.writing("baro_long") {
        pm.frame();
    }
    assert!(pm.sends().is_empty(), "{:?}", pm.out);
    assert_eq!(
        pm.rows(),
        vec![row(
            1,
            "baro_long",
            &[
                "arrived none",
                "writes B('BARO_PUSH')",
                "waits 300ms",
                "writes B('BARO_RELEASE')",
                "token used",
            ]
        )]
    );
}

/// A state entry's write function whose value reads back while its run still waits goes
/// `pending` before the wait, and lands as the run's last action goes.
#[test]
fn a_function_value_that_reads_back_during_a_wait_lands_as_its_last_action_goes() {
    let mode = l("MODE");
    let function =
        "(value) => {\n  write(B('MODE_PUSH'))\n  wait('300ms')\n  write(B('MODE_RELEASE'))\n}";
    let p = profile(
        vec![state(
            "mode",
            mode.clone(),
            Write::Function(function.into()),
        )],
        vec![],
    );
    let mut pm = Machine::logging(PM, &p);
    pm.read(&mode, 0.0);
    pm.arrive("mode", 1.0, stamp(PF, 1, &[]));
    pm.frame();
    pm.read(&mode, 1.0);
    pm.wait(2 * SECOND);
    assert!(pm.sends().is_empty(), "{:?}", pm.out);
    assert_eq!(pm.flags(), 0);
    assert_eq!(
        pm.rows(),
        vec![row(
            1,
            "mode",
            &[
                "arrived 1",
                "writes B('MODE_PUSH')",
                "pending 1",
                "waits 300ms",
                "read back 1",
                "writes B('MODE_RELEASE')",
                "read back 1, landed",
            ]
        )]
    );
}
