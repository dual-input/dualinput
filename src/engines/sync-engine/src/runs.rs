//! A write in progress: its actions, each sent the times its chain asks, spaced at its pace, a
//! stepping write's steps among them, and the waits a write function put between them, which the
//! engine sends as the sim's frames come (record/areas/sync/05-units.md, "Writing").

use std::collections::VecDeque;

use profile_engine::{Arg, KeyValue, Name, Pace};

use crate::script::Wrote;
use crate::{Action, CHECK, Ctx, Engine, Out, Planned, Slot, Step, TOKEN, Value};

/// One action, sent `times` times, `pace` apart.
#[derive(Clone, Debug)]
pub(crate) struct Chain {
    pub(crate) action: Action,
    pub(crate) times: u64,
    pub(crate) pace: Pace,
    /// For a stepping write's steps, how far each moves its count.
    pub(crate) step: Option<f64>,
}

/// One part of a run: a chain, or a write function's `wait()`, after which the next chain's
/// first action goes.
#[derive(Clone, Debug)]
pub(crate) enum Link {
    Chain(Chain),
    Wait(Pace),
}

/// When a chain's next action goes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Due {
    Now,
    Frame(u64),
    At(u64),
}

/// A stepping write's count: it starts from the reading when it starts and adds each step it
/// sends, and reads the entry no more until its last step, so a reading that lags a step behind
/// never makes it step again.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Count {
    pub(crate) at: f64,
    /// The range a wrapping count goes round in, its bottom and its top.
    pub(crate) wrap: Option<(f64, f64)>,
}

#[derive(Debug)]
pub(crate) struct Run {
    links: VecDeque<Link>,
    due: Due,
    /// Whether each step's value goes pending, which a put-back's and a shadow's don't.
    pub(crate) checked: bool,
    /// Whether a pending value still unread at its check is flagged, which a following
    /// machine's write of an entry the pilot flying owns isn't.
    pub(crate) flags: bool,
    /// Its values don't go pending, as a put-back's don't, so this machine's readings while it
    /// runs start no put-back of their own.
    pub(crate) put_back: bool,
    /// An arrival waits on its last step, as `Applied::Stepping`.
    pub(crate) answers: bool,
    /// It's a catch-up write.
    pub(crate) catch_up: bool,
    pub(crate) count: Option<Count>,
    /// A token for each step's name, as a counting entry's step leaves one.
    pub(crate) tokens: bool,
    /// The Sync log's row whose write it is.
    pub(crate) row: u32,
    /// The row's step that follows its first `writes`, as `pending` or `already matches`, which
    /// goes before a wait's `waits`, since the value went pending as the write started.
    pub(crate) then: Option<Step>,
    /// The step that ends the row, held to the run's end when it came while the run still ran:
    /// a state entry's last value read back, or an event entry's token used, before a wait's
    /// later actions went. Logged when it came, the row would end on those actions' `writes`,
    /// which the Sync log shows as a write still under way.
    pub(crate) closing: Option<Step>,
}

impl Run {
    pub(crate) fn new(chains: Vec<Chain>) -> Run {
        Run::of(chains.into_iter().map(Link::Chain).collect())
    }

    pub(crate) fn of(links: Vec<Link>) -> Run {
        Run {
            links: links.into(),
            due: Due::Now,
            checked: true,
            flags: true,
            put_back: false,
            answers: false,
            catch_up: false,
            count: None,
            tokens: false,
            row: 0,
            then: None,
            closing: None,
        }
    }

    /// Whether it takes more than the call it starts in: a chain's first action goes at once,
    /// and the next chain starts as the one before sends its last, so only a chain that sends
    /// more than once, or a `wait()`, takes frames.
    pub(crate) fn takes_frames(&self) -> bool {
        self.links.iter().any(|link| match link {
            Link::Chain(c) => c.times > 1,
            Link::Wait(_) => true,
        })
    }

    /// Whether it sends any action, which a write function's run that wrote nothing doesn't.
    pub(crate) fn sends(&self) -> bool {
        self.links
            .iter()
            .any(|link| matches!(link, Link::Chain(c) if c.times > 0))
    }

    /// Its links as a plan shows them, each action with its times and its pace, and each wait, in
    /// the spacing `Engine::step_run` sends them at, so change both together.
    pub(crate) fn planned(&self) -> Vec<Planned> {
        self.links
            .iter()
            .filter_map(|link| match link {
                Link::Chain(c) => (c.times > 0).then(|| Planned::Send {
                    action: c.action.clone(),
                    times: c.times,
                    every: c.pace,
                }),
                Link::Wait(pace) => Some(Planned::Wait { pace: *pace }),
            })
            .collect()
    }
}

/// When the next action goes, `pace` after the frame `frame` at `at`.
fn after(pace: Pace, frame: u64, at: u64) -> Due {
    match pace {
        Pace::Frames(n) => Due::Frame(frame + u64::from(n)),
        Pace::Ms(ms) => Due::At(at + u64::from(ms) * 1_000),
    }
}

/// How far a range that wraps goes before it comes round: its bottom to its top, and a step
/// past the top, which is the bottom. A stepping write's count, a shadow's count, and the
/// shorter way round all go round by it.
pub(crate) fn span(lo: f64, hi: f64, step: f64) -> f64 {
    hi - lo + step
}

/// `at` brought into a range that wraps.
pub(crate) fn wrapped(at: f64, lo: f64, hi: f64, step: f64) -> f64 {
    lo + (at - lo).rem_euclid(span(lo, hi, step))
}

/// A count moved by `by`, going round its range when it wraps.
pub(crate) fn moved(count: Count, by: f64) -> f64 {
    let at = count.at + by;
    match count.wrap {
        Some((lo, hi)) => wrapped(at, lo, hi, by.abs()),
        None => at,
    }
}

/// The steps from `from` to `to`: how many, and which way, the shorter way round a range that
/// wraps, and clamped to one that stops.
pub(crate) fn steps(
    from: f64,
    to: f64,
    step: f64,
    wrap: Option<bool>,
    range: Option<(f64, f64)>,
) -> (u64, bool) {
    let step = if step > 0.0 { step } else { 1.0 };
    let mut diff = match (wrap, range) {
        (Some(true), Some((lo, hi))) => {
            let span = span(lo, hi, step);
            let d = (to - from).rem_euclid(span);
            if d > span / 2.0 { d - span } else { d }
        }
        (_, Some((lo, hi))) => to.clamp(lo.min(hi), hi.max(lo)) - from,
        _ => to - from,
    };
    if diff.abs() < step / 2.0 {
        diff = 0.0;
    }
    let n = (diff.abs() / step).round();
    (if n.is_finite() { n as u64 } else { 0 }, diff >= 0.0)
}

/// An action as the Sync log shows it: the name as the profile writes it, and its values.
pub(crate) fn written_of(action: &Action) -> crate::Written {
    let (name, values) = match action {
        Action::Set { name, value } => (name, vec![value.clone()]),
        Action::Key { name, values } => (
            name,
            values
                .iter()
                .map(|v| match v {
                    KeyValue::Number(n) => Value::Number(*n),
                    KeyValue::Named(component) => Value::Text(component.clone()),
                })
                .collect(),
        ),
        Action::Fire { name } => (name, Vec::new()),
    };
    crate::Written {
        name: name.to_string(),
        values,
    }
}

/// The action that writes `value` into `name`, as a name on its own writes: a variable or an
/// input event set, a `K:` event sent with the value where `value` stands among its own values,
/// or after them, so its values keep the order the SDK documents, and an `H:` event fired. A
/// `B()` with its own value sends that one, as a toggle needs for a preset that flips only on 1,
/// and the checker and `write()` keep any other from it (record/areas/profiles/log.md,
/// 2026-11-27; record/areas/profiles/01-format-and-delivery.md, the note of stage 25).
pub(crate) fn action(name: &Name, value: Option<&Value>) -> Action {
    match name {
        Name::B {
            value: Some(own), ..
        } => Action::Set {
            name: name.clone(),
            value: Value::Number(*own),
        },
        Name::L { .. } | Name::Z { .. } | Name::O { .. } | Name::A { .. } | Name::B { .. } => {
            match value {
                Some(v) => Action::Set {
                    name: name.clone(),
                    value: v.clone(),
                },
                None => Action::Fire { name: name.clone() },
            }
        }
        Name::K { values, .. } => {
            let written = value.and_then(Value::number).map(KeyValue::Number);
            let mut out = Vec::new();
            for arg in values {
                match arg {
                    Arg::Number(n) => out.push(KeyValue::Number(*n)),
                    Arg::Value => out.extend(written.clone()),
                    Arg::Named(component) => out.push(KeyValue::Named(component.clone())),
                }
            }
            if !values.contains(&Arg::Value)
                && let Some(v) = written
            {
                out.push(v);
            }
            Action::Key {
                name: name.clone(),
                values: out,
            }
        }
        Name::H { .. } | Name::Instrument { .. } => Action::Fire { name: name.clone() },
    }
}

impl Engine {
    /// The links a function's run wrote: each write's action, sent the times its chain asks, at
    /// its own pace, or else the aircraft's, and each `wait()` with an action after it. A wait
    /// with none spaces nothing, and kept, it would hold every later arrival, a catch-up, and the
    /// check of the write for its pace with nothing left to send.
    pub(crate) fn links_of(&self, wrote: Vec<Wrote>) -> Vec<Link> {
        let mut links: Vec<Link> = wrote
            .into_iter()
            .map(|w| match w {
                Wrote::Action(w) => Link::Chain(Chain {
                    action: action(&w.name, w.value.as_ref()),
                    times: w.times,
                    pace: w.every.unwrap_or(self.pace),
                    step: None,
                }),
                Wrote::Wait(pace) => Link::Wait(pace),
            })
            .collect();
        while matches!(links.last(), Some(Link::Wait(_))) {
            links.pop();
        }
        links
    }

    /// Starts `run` for `slot`, in place of any it had, and sends what's due at once. The run it
    /// replaces hands over what it owed: the arrival waiting on its last step, and its catch-up
    /// write, so a put-back or a new value that cuts it short still answers both.
    ///
    /// So this machine doesn't send the consequence of its own write to the crew as its pilot's
    /// change, a run that sends anything starts its entry's `ignore`, since a write can set off
    /// what a press would, though no aircraft has shown it yet (record/areas/sync/log.md,
    /// 2026-12-13). A run that replaces one still under way sets that consequence off once for
    /// both, so the old run's unused `ignore`s go as the new run starts its own, or the spare
    /// would take the pilot's next press of that name within 1s.
    pub(crate) fn start(&mut self, slot: Slot, mut run: Run, cx: Ctx, out: &mut Vec<Out>) {
        let sends = run.sends();
        if let Some(old) = self.runs.remove(&slot) {
            run.answers |= old.answers;
            run.catch_up |= old.catch_up;
            if let Some(step) = old.closing {
                self.note_slot(slot, old.row, cx.at, || step);
            }
            if sends {
                self.ignores.retain(|t| t.slot != slot || t.row != old.row);
            }
            self.take_over(slot, old.row, run.row, cx);
        }
        if sends {
            self.start_ignores(slot, run.row, cx);
        }
        self.runs.insert(slot, run);
        self.step_run(slot, cx, out);
    }

    /// Ends `slot`'s run where it stands, as one that sent its last action, for `row`, the newer
    /// row whose value stopped it.
    pub(crate) fn cut_short(&mut self, slot: Slot, row: u32, cx: Ctx, out: &mut Vec<Out>) {
        if let Some(run) = self.runs.remove(&slot) {
            self.take_over(slot, run.row, row, cx);
            self.ended(slot, run, cx, out);
        }
    }

    /// A newer row takes over an older row's run: the values its steps left pending, and the
    /// tokens and `ignore`s it left, belong to the newer row from now, so a lagging reading of
    /// one is the newer row's read back, and the older row ends `replaced`. It moves them whether
    /// the log is on or not, so a row's steps never depend on when the log turned on.
    fn take_over(&mut self, slot: Slot, older: u32, newer: u32, cx: Ctx) {
        if older == newer {
            return;
        }
        if let Slot::State(i) = slot
            && let Some(s) = self.state.get_mut(i)
        {
            for p in s.pending.iter_mut().filter(|p| p.row == older) {
                p.row = newer;
            }
        }
        for t in self
            .tokens
            .iter_mut()
            .chain(self.ignores.iter_mut())
            .filter(|t| t.slot == slot && t.row == older)
        {
            t.row = newer;
        }
        self.note_slot(slot, older, cx.at, || Step::Replaced);
    }

    /// Each run's actions that are due, and each run that ended.
    pub(crate) fn advance_runs(&mut self, cx: Ctx, out: &mut Vec<Out>) {
        let slots: Vec<Slot> = self.runs.keys().copied().collect();
        for slot in slots {
            self.step_run(slot, cx, out);
        }
    }

    /// Sends what's due of `slot`'s run: a chain's first action in the same call as the action
    /// before it, or a wait's pace after it, and each of its others its pace after the one
    /// before. `Run::planned` shows a write's plan in this spacing, so change both together. The
    /// actions of one call before a wait, and those after it, are each one `writes` step of the
    /// run's row, with the wait's `waits` step between them.
    fn step_run(&mut self, slot: Slot, cx: Ctx, out: &mut Vec<Out>) {
        let frame = self.frame;
        let logging = self.log.is_on();
        let mut written = Vec::new();
        let mut row = 0;
        while let Some(run) = self.runs.get_mut(&slot) {
            row = run.row;
            let due = match run.due {
                Due::Now => true,
                Due::Frame(f) => frame >= f,
                Due::At(t) => cx.at >= t,
            };
            if !due {
                break;
            }
            while run
                .links
                .front()
                .is_some_and(|link| matches!(link, Link::Chain(c) if c.times == 0))
            {
                run.links.pop_front();
            }
            let chain = match run.links.front_mut() {
                None => {
                    self.logged_writes(slot, row, cx.at, &mut written);
                    let run = self.runs.remove(&slot);
                    if let Some(run) = run {
                        self.ended(slot, run, cx, out);
                    }
                    break;
                }
                Some(Link::Wait(pace)) => {
                    let pace = *pace;
                    run.links.pop_front();
                    run.due = after(pace, frame, cx.at);
                    if logging {
                        self.logged_writes(slot, row, cx.at, &mut written);
                        self.note_slot(slot, row, cx.at, || Step::Waits {
                            pace: pace.to_string(),
                        });
                    }
                    continue;
                }
                Some(Link::Chain(chain)) => chain,
            };
            chain.times -= 1;
            let action = chain.action.clone();
            let step = chain.step;
            let pace = chain.pace;
            let more = chain.times > 0;
            run.due = if more {
                after(pace, frame, cx.at)
            } else {
                Due::Now
            };
            let checked = run.checked;
            let flags = run.flags;
            let tokens = run.tokens;
            if let (Some(by), Some(count)) = (step, run.count.as_mut()) {
                count.at = moved(*count, by);
                let value = Value::Number(count.at);
                if checked && let Slot::State(i) = slot {
                    self.pend(i, value, None, flags, row, true);
                }
            }
            if tokens {
                self.token(&action, cx, slot, row);
            }
            if logging {
                written.push(written_of(&action));
            }
            out.push(Out::Act(action));
            if more {
                break;
            }
        }
        self.logged_writes(slot, row, cx.at, &mut written);
    }

    /// Logs the actions of a call so far as one `writes` step of `row`, then the step that
    /// follows the run's first, as its `pending`, while the run still holds it.
    fn logged_writes(&mut self, slot: Slot, row: u32, at: u64, written: &mut Vec<crate::Written>) {
        if !self.log.is_on() {
            return;
        }
        if !written.is_empty() {
            let actions = std::mem::take(written);
            self.note_slot(slot, row, at, || Step::Writes { actions });
        }
        if let Some(step) = self.runs.get_mut(&slot).and_then(|r| r.then.take()) {
            self.note_slot(slot, row, at, || step);
        }
    }

    /// A run sent its last action: its values pending from now, the token for its event entry's
    /// own event and the `ignore`s it started lasting a token's time from now, the arrival it
    /// answers applied, and its catch-up write made.
    ///
    /// Without the token's later time, a held press loops between two cockpits: the C172's long
    /// press of its autopilot's BARO button, written as a push, a wait, and a release, could
    /// fire `H:KAP140_Long_Push_BARO` at the release, past the 1s of a token left as the press
    /// arrived, and the receiving PC would send it back as its pilot's press, for the sender's
    /// PC to hold and send back in turn. A consequence the release sets off would go back the
    /// same way, from a state entry's write as from an event entry's, so every run's `ignore`s
    /// last as an event entry's token does. `Engine::expire` keeps both while the run runs
    /// (record/areas/sync/05-units.md, the note of 2026-12-02).
    fn ended(&mut self, slot: Slot, run: Run, cx: Ctx, out: &mut Vec<Out>) {
        if let Some(step) = run.closing {
            self.note_slot(slot, run.row, cx.at, || step);
        }
        if let Slot::Event(_) = slot {
            for t in self
                .tokens
                .iter_mut()
                .filter(|t| t.slot == slot && t.row == run.row)
            {
                t.until = t.until.max(cx.at + TOKEN);
            }
        }
        for t in self
            .ignores
            .iter_mut()
            .filter(|t| t.slot == slot && t.row == run.row)
        {
            t.until = t.until.max(cx.at + TOKEN);
        }
        if let Slot::State(i) = slot {
            if let Some(s) = self.state.get_mut(i) {
                for p in s.pending.iter_mut().filter(|p| p.due.is_none()) {
                    p.due = Some(cx.at + CHECK);
                }
            }
            if run.answers
                && let Some(s) = self.state.get(i)
            {
                out.push(Out::Stepped(s.entry.key.clone()));
            }
            if run.catch_up
                && let Some(c) = self.catch_up.as_mut()
            {
                c.outstanding.remove(&i);
            }
        }
        if let Slot::Event(i) = slot
            && run.answers
            && let Some(e) = self.events.get(i)
        {
            out.push(Out::Stepped(e.entry.key.clone()));
        }
    }
}
