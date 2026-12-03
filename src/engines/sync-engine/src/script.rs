//! The profile's write functions in its sandbox: the names, `write()`, `expect()`, and `state` the
//! context defines for them, compiling each at its first run, and running one for a value, which
//! hands back the actions it wrote, in call order, and the reading it expects, if any
//! (record/areas/profiles/01-format-and-delivery.md, "Write functions", and its note of stage 25).
//! A write line that holds an expression runs here too, as the function `(value) => write(<the
//! line>)`.
//!
//! A profile loads on the core's loop, inside a handler's 1ms, and compiling took about 20µs a
//! function, so the 58P's 18 cost 350µs of its 1,500µs load; a function compiles at its first
//! run instead, which costs that run the same 20µs (measured on our development machine,
//! 2026-11-26, record/areas/profiles/log.md).
//!
//! A run's actions come back whole once the function returns, so the engine sees every action
//! before any goes out, and a function that throws or reaches a limit writes nothing.

use std::collections::BTreeMap;

use profile_engine::{
    Arg, Name, Pace, component_name_problem, component_path_problem, count_in_k_name,
    scope_in_l_name, sent_name_problem,
};
use sandbox::rquickjs::{Array, Ctx, Function, Object, Persistent, Value as JsValue};
use sandbox::{Failed, Sandbox};

use crate::Value;

/// What level 1's declarations give a write function, beside the JavaScript the sandbox runs:
/// a name call for each kind of name, `value` for the place a name takes the written value,
/// `write()` with its chain's `repeat` and `every`, `wait()`, `expect()`, and `state`. The
/// functions keep each action and each wait as a plain object, and the script's own value, the
/// function that takes them, stays out of every global, so a write function can't reach it
/// (src/engines/profile-engine/src/levels.rs holds the declarations, so change both together).
///
/// A variable's unit comes before a value its write places, and a text is the unit while anything
/// else is the value, as `L('X', value * 2)` sets `L:X` in its default unit, since a variable that
/// holds text names its unit, `'string'`, before its value. `build` in
/// src/engines/profile-engine/src/names.rs reads a write line's variable the same way, so change
/// both together.
const PRELUDE: &str = r#"(function (g) {
  "use strict";
  let actions = [];
  let expected = { called: false, reading: undefined };
  const marker = Object.freeze({});
  const own = (v) => (v === marker ? null : v);
  const variable = (kind) => function (name, a, b) {
    if (arguments.length >= 3) return { kind, name, unit: a, placed: own(b) };
    if (arguments.length === 2 && typeof a !== "string") return { kind, name, placed: own(a) };
    return { kind, name, unit: a };
  };
  g.value = marker;
  g.L = variable("L");
  g.Z = variable("Z");
  g.O = variable("O");
  g.A = variable("A");
  g.B = (name, ...values) => ({ kind: "B", name, values: values.map(own) });
  g.K = (name, ...values) => ({ kind: "K", name, values: values.map(own) });
  g.H = (name) => ({ kind: "H", name });
  g.write = function (target, value) {
    const action = { target, value, times: 1, every: undefined };
    actions.push(action);
    return {
      repeat(times) {
        action.times = times;
        return { every(pace) { action.every = pace; } };
      },
    };
  };
  g.wait = function (pace) {
    actions.push({ waits: true, pace });
  };
  g.expect = function (reading) {
    if (expected.called) {
      throw new Error("expect() goes once in a run, since an entry has one reading to check");
    }
    expected = { called: true, reading };
  };
  g.state = {};
  return function take() {
    const taken = { actions, expected };
    actions = [];
    expected = { called: false, reading: undefined };
    return taken;
  };
})(this)"#;

/// One action a run wrote, with how many times its chain sends it and the spacing it set.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Written {
    pub(crate) name: Name,
    pub(crate) value: Option<Value>,
    pub(crate) times: u64,
    pub(crate) every: Option<Pace>,
}

/// One thing a run handed the engine, in call order: an action, or a `wait()` before the next.
#[derive(Clone, Debug, PartialEq)]
pub(crate) enum Wrote {
    Action(Written),
    Wait(Pace),
}

/// What a run wrote, and the reading it gave `expect()`, which a state entry's function calls to
/// say what its entry will read once the write lands, where the sim rounds what it's given.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Ran {
    pub(crate) wrote: Vec<Wrote>,
    pub(crate) expected: Option<Value>,
}

impl Ran {
    /// Whether the run wrote an action, which a run of nothing but waits didn't.
    pub(crate) fn writes(&self) -> bool {
        self.wrote.iter().any(|w| matches!(w, Wrote::Action(_)))
    }
}

/// Why a run wrote nothing.
#[derive(Clone, Debug, PartialEq)]
pub(crate) enum RunFailed {
    /// It reached the sandbox's time or memory limit, which stops its entry.
    Limit(Failed),
    /// It didn't compile at its first run, which stops its entry. The builder refuses such a
    /// function, so only a bundle the builder didn't make holds one.
    Compile(String),
    /// It threw, or wrote something no action can be, such as a pace that doesn't read as one.
    Wrong(String),
}

/// A write function: its JavaScript until its first run, then the function compiled from it.
enum Compiled {
    Source(String),
    Ready(Persistent<Function<'static>>),
}

/// The profile's runtime and its functions. The functions are declared before the sandbox, so
/// they're dropped first: a `Persistent` that outlives its runtime makes rquickjs abort the
/// process.
pub(crate) struct Script {
    functions: BTreeMap<crate::Slot, Compiled>,
    take: Option<Persistent<Function<'static>>>,
    /// Each state entry's value as `state` shows it, by key, set in the context only before a
    /// run, since a write function reads it only then.
    changed: BTreeMap<String, Option<Value>>,
    sandbox: Sandbox,
}

impl Script {
    pub(crate) fn new(sandbox: Sandbox) -> Script {
        Script {
            functions: BTreeMap::new(),
            take: None,
            changed: BTreeMap::new(),
            sandbox,
        }
    }

    /// Holds one write function, the JavaScript the builder compiled at ES2020, which is an
    /// expression whose value is the function, for its first run to compile. A write `line`'s
    /// JavaScript is its call, which runs as the function that hands it to `write()`, as
    /// `program` in src/engines/profile-engine/src/program.rs wraps it for TypeScript's check, so
    /// change both together.
    pub(crate) fn add(&mut self, slot: crate::Slot, js: &str, line: bool) {
        let js = if line {
            format!("(value) => write(\n{js}\n)")
        } else {
            js.to_string()
        };
        self.functions.insert(slot, Compiled::Source(js));
    }

    /// Compiles the function for `slot` if it's still its source, with the prelude in first.
    fn compile(&mut self, slot: crate::Slot) -> Result<(), String> {
        let Some(Compiled::Source(js)) = self.functions.get(&slot) else {
            return Ok(());
        };
        let source = format!("(\n{js}\n)");
        if self.take.is_none() {
            let take = self
                .sandbox
                .call(|ctx| {
                    let take: Function = ctx.eval(PRELUDE)?;
                    Ok(Persistent::save(ctx, take))
                })
                .map_err(|e| format!("the write functions' globals didn't start: {e}"))?;
            self.take = Some(take);
        }
        let function = self
            .sandbox
            .call(|ctx| {
                let f: Function = ctx.eval(source)?;
                Ok(Persistent::save(ctx, f))
            })
            .map_err(|e| e.to_string())?;
        self.functions.insert(slot, Compiled::Ready(function));
        Ok(())
    }

    /// Notes an entry's value for `state`, which goes into the context before the next run.
    pub(crate) fn note(&mut self, key: &str, value: Option<Value>) {
        if !self.functions.is_empty() {
            self.changed.insert(key.to_string(), value);
        }
    }

    /// Runs the function for `slot` with `value`, and hands back what it wrote and the reading it
    /// expects. What a function returns goes unused.
    pub(crate) fn run(
        &mut self,
        slot: crate::Slot,
        value: Option<&Value>,
    ) -> Result<Ran, RunFailed> {
        self.compile(slot).map_err(RunFailed::Compile)?;
        let (Some(Compiled::Ready(function)), Some(take)) =
            (self.functions.get(&slot), self.take.as_ref())
        else {
            return Err(RunFailed::Wrong("the entry has no write function".into()));
        };
        // A run that fails leaves `state` to be set again before the next.
        let changed = &self.changed;
        let (raw, expected) = self
            .sandbox
            .call(|ctx| {
                let take = take.clone().restore(ctx)?;
                // A run that failed left what it wrote before it stopped.
                take.call::<_, Object>(())?;
                let state: Object = ctx.globals().get("state")?;
                for (key, value) in changed {
                    match value {
                        Some(v) => state.set(key.as_str(), to_js(ctx, v)?)?,
                        None => state.remove(key.as_str())?,
                    }
                }
                let f = function.clone().restore(ctx)?;
                match value {
                    Some(v) => f.call::<_, JsValue>((to_js(ctx, v)?,))?,
                    None => f.call::<_, JsValue>(())?,
                };
                let taken: Object = take.call(())?;
                let actions: Array = taken.get("actions")?;
                let mut raw = Vec::new();
                for action in actions.iter::<Object>() {
                    let action = action?;
                    raw.push(match action.get::<_, Option<bool>>("waits")? {
                        Some(true) => RawItem::Wait(raw_value(&action.get("pace")?)?),
                        _ => RawItem::Action(read_raw(&action)?),
                    });
                }
                let expect: Object = taken.get("expected")?;
                let expected = if expect.get::<_, bool>("called")? {
                    Some(raw_value(&expect.get("reading")?)?)
                } else {
                    None
                };
                Ok((raw, expected))
            })
            .map_err(|failed| match failed {
                Failed::Threw(e) => RunFailed::Wrong(e),
                limit => RunFailed::Limit(limit),
            })?;
        self.changed.clear();
        // An event has no reading, and the builder refuses `expect()` in an event entry's
        // function, so one a bundle the builder didn't make holds goes unused.
        let expected = match expected {
            None => None,
            Some(_) if !matches!(slot, crate::Slot::State(_)) => None,
            Some(Some(RawValue::Number(n))) if n.is_finite() => Some(Value::Number(n)),
            Some(Some(RawValue::Text(t))) => Some(Value::Text(t)),
            Some(_) => {
                return Err(RunFailed::Wrong(
                    "expect() takes the value its entry will read, a number or a text".into(),
                ));
            }
        };
        let wrote = raw
            .into_iter()
            .map(|r| match r {
                RawItem::Action(r) => written(r, value).map(Wrote::Action),
                RawItem::Wait(pace) => waited(pace).map(Wrote::Wait),
            })
            .collect::<Result<_, _>>()
            .map_err(RunFailed::Wrong)?;
        Ok(Ran { wrote, expected })
    }
}

/// A `wait()`'s pace, which TypeScript's type for it lets through in forms the format refuses,
/// such as `'0ms'` or one built at run time, as it does a chain's.
fn waited(pace: Option<RawValue>) -> Result<Pace, String> {
    match pace {
        Some(RawValue::Text(text)) => Pace::parse(&text).ok_or_else(|| {
            format!("wait() takes a pace that reads as `1 frame`, `<n> frames`, or `<n>ms`, not `{text}`")
        }),
        _ => Err("wait() takes a pace, as '2 frames' or '500ms'".into()),
    }
}

fn to_js<'js>(ctx: &Ctx<'js>, value: &Value) -> sandbox::rquickjs::Result<JsValue<'js>> {
    Ok(match value {
        Value::Number(n) => JsValue::new_float(ctx.clone(), *n),
        Value::Text(t) => sandbox::rquickjs::String::from_str(ctx.clone(), t)?.into_value(),
    })
}

/// What the prelude kept of a run, before it's checked: an action, or a `wait()` with its pace.
enum RawItem {
    Action(Raw),
    Wait(Option<RawValue>),
}

/// An action as the prelude kept it, before it's checked.
struct Raw {
    kind: Option<String>,
    name: Option<String>,
    unit: Option<String>,
    values: Option<Vec<RawValue>>,
    /// The value a variable's name places after its unit, as `L('X', value * 2)`.
    placed: Option<RawValue>,
    value: Option<RawValue>,
    times: f64,
    every: Option<String>,
}

enum RawValue {
    Number(f64),
    Text(String),
    /// `value`, the place the value the function was given goes, which the prelude keeps as `null`.
    Marker,
    Other,
}

fn read_raw<'js>(action: &Object<'js>) -> sandbox::rquickjs::Result<Raw> {
    let target: JsValue = action.get("target")?;
    let target = target.into_object();
    let field = |key: &str| -> sandbox::rquickjs::Result<Option<String>> {
        match &target {
            Some(t) => t.get::<_, Option<String>>(key),
            None => Ok(None),
        }
    };
    let (values, placed) = match &target {
        Some(t) => {
            let values = match t.get::<_, Option<Vec<JsValue>>>("values")? {
                Some(list) => Some(
                    list.iter()
                        .map(|v| Ok(raw_value(v)?.unwrap_or(RawValue::Other)))
                        .collect::<sandbox::rquickjs::Result<Vec<_>>>()?,
                ),
                None => None,
            };
            (values, raw_value(&t.get("placed")?)?)
        }
        None => (None, None),
    };
    Ok(Raw {
        kind: field("kind")?,
        name: field("name")?,
        unit: field("unit")?,
        values,
        placed,
        value: raw_value(&action.get("value")?)?,
        times: action.get::<_, Option<f64>>("times")?.unwrap_or(f64::NAN),
        every: action.get::<_, Option<String>>("every")?,
    })
}

/// A value as a run gave it, `None` for `undefined`, before it's checked.
fn raw_value(value: &JsValue) -> sandbox::rquickjs::Result<Option<RawValue>> {
    Ok(if value.is_undefined() {
        None
    } else if value.is_null() {
        Some(RawValue::Marker)
    } else if let Some(n) = value.as_number() {
        Some(RawValue::Number(n))
    } else if let Some(s) = value.as_string() {
        Some(RawValue::Text(s.to_string()?))
    } else {
        Some(RawValue::Other)
    })
}

/// A value a run gave, or for `value`'s marker, the value the function was given.
fn checked_value(raw: RawValue, run_value: Option<&Value>, what: &str) -> Result<Value, String> {
    match raw {
        RawValue::Number(n) if n.is_finite() => Ok(Value::Number(n)),
        RawValue::Text(t) => Ok(Value::Text(t)),
        RawValue::Marker => run_value.cloned().ok_or_else(|| {
            format!("{what} has `value` among its values, and the function was given none")
        }),
        _ => Err(format!("{what} writes a number or a text")),
    }
}

/// Checks one action, as `write()`'s declarations type it, and as the format reads a pace.
/// `run_value` is the value the function was given.
fn written(raw: Raw, run_value: Option<&Value>) -> Result<Written, String> {
    let name_of = || -> Result<Name, String> {
        let name = raw
            .name
            .clone()
            .ok_or("write() takes a name from L(), Z(), O(), A(), B(), K(), or H()")?;
        Ok(match raw.kind.as_deref() {
            Some("L") => {
                if let Some(message) = scope_in_l_name(&name, raw.unit.as_deref()) {
                    return Err(message);
                }
                Name::L {
                    name,
                    unit: raw.unit.clone(),
                }
            }
            Some("Z") => Name::Z {
                name,
                unit: raw.unit.clone(),
            },
            Some("O") => {
                if let Some(message) = component_path_problem(&name) {
                    return Err(message);
                }
                Name::O {
                    name,
                    unit: raw.unit.clone(),
                }
            }
            Some("A") => Name::A {
                name,
                unit: raw.unit.clone().ok_or("A() takes a unit every time")?,
            },
            // `B('X', value)` with `value`'s marker writes as `B('X')` does, the function's own
            // value its preset's.
            Some("B") => Name::B {
                name,
                value: match raw.values.as_deref().unwrap_or_default() {
                    [] | [RawValue::Marker] => None,
                    [RawValue::Number(n)] if n.is_finite() => Some(*n),
                    _ => return Err("B() takes its name, and at most one number".into()),
                },
            },
            Some("H") => Name::H { name },
            Some("K") => {
                if let Some(message) = count_in_k_name(&name) {
                    return Err(message);
                }
                let mut values = Vec::new();
                for v in raw.values.as_deref().unwrap_or_default() {
                    values.push(match v {
                        RawValue::Number(n) if n.is_finite() => Arg::Number(*n),
                        RawValue::Marker => Arg::Value,
                        // A name the function built at run time gets the check the builder
                        // makes of one written in the call.
                        RawValue::Text(component) => {
                            if let Some(message) = component_name_problem(component) {
                                return Err(message);
                            }
                            Arg::Named(component.clone())
                        }
                        _ => {
                            return Err(
                                "a K: event's values are numbers, `value`, or a component's name"
                                    .into(),
                            );
                        }
                    });
                }
                Name::K { name, values }
            }
            _ => {
                return Err(
                    "write() takes a name from L(), Z(), O(), A(), B(), K(), or H()".into(),
                );
            }
        })
    };
    let name = name_of()?;
    // A name the function built at run time gets the check the checker makes of one in a field.
    if let Some(message) = sent_name_problem(&name) {
        return Err(message);
    }
    let value = match raw.value {
        None => None,
        Some(RawValue::Number(n)) if n.is_finite() => Some(Value::Number(n)),
        Some(RawValue::Text(t)) => Some(Value::Text(t)),
        Some(_) => return Err("write() writes a number or a text".into()),
    };
    // A variable's name that places a value, as `L('X', value * 2)`, writes it, and `write()`
    // takes no other.
    let value = match (raw.placed, value) {
        (None, value) => value,
        (Some(_), Some(_)) => {
            return Err(
                "write() sets a variable whose name places its value, and takes no other".into(),
            );
        }
        (Some(placed), None) => Some(checked_value(placed, run_value, "A variable's name")?),
    };
    if raw.times.fract() != 0.0 || !(0.0..=u32::MAX as f64).contains(&raw.times) {
        return Err(format!(
            "repeat() takes a whole number of times, not {}",
            raw.times
        ));
    }
    let every = match raw.every {
        None => None,
        Some(text) => Some(Pace::parse(&text).ok_or_else(|| {
            format!("a chain's pace reads as `1 frame`, `<n> frames`, or `<n>ms`, not `{text}`")
        })?),
    };
    let value = match (&name, value) {
        (Name::L { .. } | Name::Z { .. } | Name::O { .. } | Name::A { .. }, None) => {
            return Err("write() sets a variable to a value, and got none".into());
        }
        (Name::B { value: Some(_), .. }, Some(_)) => {
            return Err("write() sends a B() with its own value, and takes no other".into());
        }
        // `write(K('X', 3, value))` puts the value the function was given where `value` marks,
        // as a name written on its own does with the value it writes, and so does
        // `write(B('X', value))`.
        (Name::K { values, .. }, None) if values.contains(&Arg::Value) => {
            Some(checked_value(RawValue::Marker, run_value, "A K: event")?)
        }
        (Name::B { value: None, .. }, None)
            if matches!(raw.values.as_deref(), Some([RawValue::Marker])) =>
        {
            Some(checked_value(RawValue::Marker, run_value, "A B()")?)
        }
        (_, value) => value,
    };
    // A `K:` event's values reach the sim as integers, so a text would drop out of them, and the
    // event would go with its other values moved into the text's place.
    if matches!(name, Name::K { .. }) && matches!(value, Some(Value::Text(_))) {
        return Err("write() sends a K: event with a number as its value, not a text".into());
    }
    Ok(Written {
        name,
        value,
        times: raw.times as u64,
        every,
    })
}
