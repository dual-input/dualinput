//! Names: the calls through which a profile says what something in the sim is, such as
//! `L('BKSQ_MixtureLeverPosition_1')` or `K('KOHLSMAN_SET', 2)`. A name never acts
//! (record/areas/profiles/01-format-and-delivery.md, "Names").
//!
//! A name is JavaScript, so a write function calls the same `L()` the YAML names a variable
//! with, but the engine reads a name in the YAML itself, since the core, which runs no
//! TypeScript, has to know what each entry watches.

use std::fmt;

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub enum Name {
    /// An `L:` variable, in its unit, `Number` when the name gives none.
    L {
        name: String,
        unit: Option<String>,
    },
    /// A `Z:` variable, which the SDK also calls `L:1:`: a local variable of which each instance
    /// of an aircraft has its own copy, in its unit, `Number` when the name gives none.
    Z {
        name: String,
        unit: Option<String>,
    },
    /// An `A:` variable, with its index in the name, as `GENERAL ENG THROTTLE LEVER POSITION:1`.
    A {
        name: String,
        unit: String,
    },
    /// An input event: watched, its value; written, the preset its name gives. `value`, when the
    /// name gives one, is what every write of the preset sends, since the C172's pitot cover flips
    /// only on `1 (>B:UNKNOWN_COVER_PITOT_Set)` and a toggle sends its name with no value
    /// (record/areas/profiles/log.md, 2026-11-27).
    B {
        name: String,
        value: Option<f64>,
    },
    /// A `K:` event, with the values it sends after the one a write passes.
    K {
        name: String,
        values: Vec<Arg>,
    },
    H {
        name: String,
    },
    /// A value in a gauge's JavaScript: the instrument's key, then a dotted path from its
    /// object. It reads a number unless `text`, which `'string'` after the path gives, so a
    /// write function compares it with no conversion
    /// (record/areas/plugins/01-plugins.md, "Its values").
    Instrument {
        key: String,
        path: String,
        text: bool,
    },
}

/// One of a `K:` event's other values: a number, or `value`, the place the written value goes.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub enum Arg {
    Number(f64),
    Value,
}

/// What a name names, which decides the fields it may stand in.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Kind {
    Variable,
    Event,
    Instrument,
}

/// One of the calls a name is made with.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Call {
    L,
    Z,
    A,
    B,
    K,
    H,
    Instrument,
}

impl Call {
    /// Every call, in the order the format's documents list them. The profile extension's grammar
    /// (src/apps/profile-extension/syntaxes/dualinput-profile.tmLanguage.json, `name-call` and
    /// `plain`), its Sync log's `CALL` and `NEXT` (src/apps/profile-extension/sync-log/src/rows.ts),
    /// and the bench's `openNames` (tools/bench/serve.ts) list the calls too, so change them
    /// together.
    pub const ALL: [Call; 7] = [
        Call::L,
        Call::Z,
        Call::A,
        Call::B,
        Call::K,
        Call::H,
        Call::Instrument,
    ];

    /// The call's function, as a profile writes it.
    pub fn word(self) -> &'static str {
        match self {
            Call::L => "L",
            Call::Z => "Z",
            Call::A => "A",
            Call::B => "B",
            Call::K => "K",
            Call::H => "H",
            Call::Instrument => "instrument",
        }
    }

    /// The call with the texts it needs left empty, as `A('', '')`, since `A()` takes a unit
    /// every time and `instrument()` a path, for an editor to fill in.
    pub fn blank(self) -> &'static str {
        match self {
            Call::L => "L('')",
            Call::Z => "Z('')",
            Call::A => "A('', '')",
            Call::B => "B('')",
            Call::K => "K('')",
            Call::H => "H('')",
            Call::Instrument => "instrument('', '')",
        }
    }
}

/// Which names a field takes: the checker refuses any other there, and an editor offers only
/// these. Each field's table in blocks.rs says which one it takes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Allowed {
    /// A state entry's `read`: a variable, an input event, or an `instrument()` value.
    Read,
    /// An event entry's `on`: an event, or an `L:` or `Z:` variable as a pulse.
    On,
    /// A `write` that's a name.
    Write,
    /// A field that sends an event, such as `toggle` or `inc`.
    Event,
    /// A counting read's `count`.
    Variable,
    Ignore,
}

impl Allowed {
    /// The calls it takes, in `Call::ALL`'s order.
    pub fn calls(self) -> &'static [Call] {
        match self {
            Allowed::Read => &[Call::L, Call::Z, Call::A, Call::B, Call::Instrument],
            Allowed::On => &[Call::L, Call::Z, Call::B, Call::K, Call::H],
            Allowed::Write | Allowed::Ignore => {
                &[Call::L, Call::Z, Call::A, Call::B, Call::K, Call::H]
            }
            Allowed::Event => &[Call::B, Call::K, Call::H],
            Allowed::Variable => &[Call::L, Call::Z, Call::A],
        }
    }

    /// Why the field refuses `name`, said to the author, or nothing when it takes it.
    pub(crate) fn refuses(self, name: &Name) -> Option<String> {
        if self.calls().contains(&name.call()) {
            return None;
        }
        Some(match self {
            Allowed::Read => format!(
                "`read` takes a variable, an input event, or an instrument() value, and {name} is an event, which an entry follows with `on`"
            ),
            Allowed::On => format!(
                "`on` takes a K:, H:, or B: event, or an L: or Z: variable as a pulse, and {name} isn't one"
            ),
            Allowed::Write | Allowed::Ignore => {
                "instrument() can be read but never written or ignored; write the gauge through its H: events".to_string()
            }
            Allowed::Event => format!("this takes an event, K(), H(), or B(), and {name} isn't one"),
            Allowed::Variable => {
                format!("this takes a variable, L(), Z(), or A(), and {name} isn't one")
            }
        })
    }
}

impl Name {
    pub(crate) fn kind(&self) -> Kind {
        match self {
            Name::L { .. } | Name::Z { .. } | Name::A { .. } => Kind::Variable,
            Name::B { .. } | Name::K { .. } | Name::H { .. } => Kind::Event,
            Name::Instrument { .. } => Kind::Instrument,
        }
    }

    /// The call the name is made with.
    pub fn call(&self) -> Call {
        match self {
            Name::L { .. } => Call::L,
            Name::Z { .. } => Call::Z,
            Name::A { .. } => Call::A,
            Name::B { .. } => Call::B,
            Name::K { .. } => Call::K,
            Name::H { .. } => Call::H,
            Name::Instrument { .. } => Call::Instrument,
        }
    }

    /// The call's letter and the name it gives, which two entries watching one thing share
    /// whatever their units.
    pub(crate) fn identity(&self) -> (char, String) {
        match self {
            Name::L { name, .. } => ('L', name.clone()),
            Name::Z { name, .. } => ('Z', name.clone()),
            Name::A { name, .. } => ('A', name.clone()),
            Name::B { name, .. } => ('B', name.clone()),
            Name::K { name, .. } => ('K', name.clone()),
            Name::H { name } => ('H', name.clone()),
            Name::Instrument { key, path, .. } => ('I', format!("{key}.{path}")),
        }
    }

    /// Whether a write passes its value into one of the name's own values.
    pub fn takes_value(&self) -> bool {
        matches!(self, Name::K { values, .. } if values.contains(&Arg::Value))
    }

    /// Whether the name carries a value it always sends, as `B('X_Set', 1)` does, so a write
    /// passes it no other.
    pub fn has_own_value(&self) -> bool {
        matches!(self, Name::B { value: Some(_), .. })
    }
}

/// Whether a key a profile names opts in an instrument by its key: a bare identifier, such as
/// `FCP`, names every instrument that carries it, whatever its url's query, and a full key names
/// exactly that instrument (record/areas/profiles/01-format-and-delivery.md, "Displays").
pub fn key_names(named: &str, instrument: &str) -> bool {
    if named.contains('|') {
        named == instrument
    } else {
        instrument.split('|').next() == Some(named)
    }
}

/// Why a text isn't a name, said to the author.
#[derive(Debug, PartialEq, Eq)]
pub(crate) struct NotAName(pub(crate) String);

/// Whether a text is meant as a name: one of the calls, then `(`. A text that isn't, such as
/// `(value) => …`, is a function.
pub(crate) fn looks_like_name(text: &str) -> bool {
    let text = text.trim();
    Call::ALL.iter().any(|call| {
        text.strip_prefix(call.word())
            .is_some_and(|rest| rest.trim_start().starts_with('('))
    })
}

/// The name a text writes, such as `K("X", 2)`, or none for a text that isn't one, for an editor
/// to write it again in single quotes through `Display`, as the checker's `quotes` error shows it.
pub fn read_name(text: &str) -> Option<Name> {
    looks_like_name(text)
        .then(|| parse(text).ok())
        .flatten()
        .map(|p| p.name)
}

/// A name as the text writes it.
pub(crate) struct Parsed {
    pub(crate) name: Name,
    /// Where each of its texts written in double quotes starts, in characters from the start of
    /// the text it was read from, for the checker's error on double quotes outside a script.
    pub(crate) double: Vec<usize>,
}

pub(crate) fn parse(text: &str) -> Result<Parsed, NotAName> {
    let lead = text.chars().take_while(|c| c.is_whitespace()).count();
    let mut p = Parser {
        chars: text.trim().chars().collect(),
        at: 0,
        double: Vec::new(),
    };
    let call = p.ident();
    p.space();
    if !p.eat('(') {
        return Err(NotAName(format!("`{}` isn't a name", text.trim())));
    }
    let mut args = Vec::new();
    p.space();
    if !p.eat(')') {
        loop {
            p.space();
            args.push(p.arg()?);
            p.space();
            if p.eat(')') {
                break;
            }
            if !p.eat(',') {
                return Err(NotAName(format!(
                    "`{}` needs a comma or `)` after each value",
                    text.trim()
                )));
            }
        }
    }
    p.space();
    if p.at != p.chars.len() {
        return Err(NotAName(format!(
            "`{}` has more after its `)`",
            text.trim()
        )));
    }
    Ok(Parsed {
        name: build(&call, args)?,
        double: p.double.iter().map(|at| lead + at).collect(),
    })
}

#[derive(Debug)]
enum Raw {
    Str(String),
    Number(f64),
    Value,
}

/// The error for a `K()` name that carries calculator code's count of the event's values, as
/// `'2:COVER_SET'`, or `'K:2:COVER_SET'` behind a `K:` that sim variables drops. The engine
/// writes the count from the values it sends, as `1 2 (>K:2:COVER_SET)`, so a count an author
/// writes would be a second one, and would go stale the day they add a value. A write function
/// builds its names at run time, so the sync engine checks them here too.
pub fn count_in_k_name(name: &str) -> Option<String> {
    let name = name.strip_prefix("K:").unwrap_or(name);
    let (count, bare) = name.split_once(':')?;
    (!count.is_empty() && count.bytes().all(|b| b.is_ascii_digit())).then(|| {
        format!(
            "Leave out `{count}:`: Dual Input counts the event's values and writes the count itself, so the name is '{bare}'"
        )
    })
}

/// The error for an `L()` name that starts with `1:`, as `L('1:X', 'Bool')`, which names the
/// `Z()` to write, unit and all. SimConnect reads `L:1:X` as the `Z:` variable `X`, so the
/// profile would name one variable two ways, and its two names would show as two variables
/// wherever names are compared. A write function builds its names at run time, so the sync
/// engine checks them here too (record/areas/profiles/log.md, "2026-11-27: `L:1:` is `Z:`, MSFS
/// 2024's own templates keep their state in it, and the format gains `Z()`").
pub fn scope_in_l_name(name: &str, unit: Option<&str>) -> Option<String> {
    name.strip_prefix("1:").map(|bare| {
        let z = Name::Z {
            name: bare.to_string(),
            unit: unit.map(str::to_string),
        };
        format!("`1:` makes this a Z: variable, which has one name: write {z}")
    })
}

fn build(call: &str, args: Vec<Raw>) -> Result<Name, NotAName> {
    let mut args = args.into_iter();
    let Some(Raw::Str(name)) = args.next() else {
        return Err(NotAName(format!(
            "`{call}()` takes the name first, in quotes"
        )));
    };
    let rest: Vec<Raw> = args.collect();
    let unit = |rest: &[Raw]| -> Result<Option<String>, NotAName> {
        match rest {
            [] => Ok(None),
            [Raw::Str(unit)] => Ok(Some(unit.clone())),
            _ => Err(NotAName(format!(
                "`{call}()` takes a name and a unit, in quotes"
            ))),
        }
    };
    let none = |rest: &[Raw]| -> Result<(), NotAName> {
        match rest {
            [] => Ok(()),
            [Raw::Str(_), ..] => Err(NotAName(format!("`{call}()` takes no unit"))),
            _ => Err(NotAName(format!("`{call}()` takes only its name"))),
        }
    };
    match call {
        "L" => {
            let unit = unit(&rest)?;
            if let Some(message) = scope_in_l_name(&name, unit.as_deref()) {
                return Err(NotAName(message));
            }
            Ok(Name::L { name, unit })
        }
        "Z" => Ok(Name::Z {
            name,
            unit: unit(&rest)?,
        }),
        "A" => match unit(&rest)? {
            Some(unit) => Ok(Name::A { name, unit }),
            None => Err(NotAName(
                "`A()` takes a unit every time, since the unit sets the scale".into(),
            )),
        },
        // A preset's first value, `p0`, is the only one we've seen a preset take, so `B()` takes
        // at most one.
        "B" => match rest.as_slice() {
            [] => Ok(Name::B { name, value: None }),
            [Raw::Number(n)] => Ok(Name::B {
                name,
                value: Some(*n),
            }),
            [Raw::Str(_), ..] => Err(NotAName("`B()` takes no unit".into())),
            [Raw::Value] => Err(NotAName(
                "`B()` takes a number, which every write of the preset sends, and `value` goes only in `K()`"
                    .into(),
            )),
            _ => Err(NotAName(
                "`B()` takes its name, and at most one number, which every write of the preset sends"
                    .into(),
            )),
        },
        "H" => none(&rest).map(|()| Name::H { name }),
        "K" => {
            if let Some(message) = count_in_k_name(&name) {
                return Err(NotAName(message));
            }
            let mut values = Vec::new();
            for arg in rest {
                values.push(match arg {
                    Raw::Number(n) => Arg::Number(n),
                    Raw::Value => {
                        if values.contains(&Arg::Value) {
                            return Err(NotAName("`value` goes in a name at most once".into()));
                        }
                        Arg::Value
                    }
                    Raw::Str(_) => return Err(NotAName("`K()` takes no unit".into())),
                });
            }
            Ok(Name::K { name, values })
        }
        "instrument" => {
            let (path, text) = match rest.as_slice() {
                [Raw::Str(path)] => (path, false),
                [Raw::Str(path), Raw::Str(kind)] if kind.eq_ignore_ascii_case("string") => {
                    (path, true)
                }
                [Raw::Str(_), _] => {
                    return Err(NotAName(
                        "`instrument()` takes `'string'` after its path, for a value that's text, and nothing else there"
                            .into(),
                    ));
                }
                _ => {
                    return Err(NotAName(
                        "`instrument()` takes the instrument's key and a dotted path, each in quotes, and `'string'` for a value that's text"
                            .into(),
                    ));
                }
            };
            if !instrument_path(path) {
                return Err(NotAName(format!(
                    "`{path}` is a path of names separated by dots, such as `config.range`, and none of them empty"
                )));
            }
            Ok(Name::Instrument {
                key: name,
                path: path.clone(),
                text,
            })
        }
        _ => Err(NotAName(format!("`{call}` isn't a name"))),
    }
}

/// A path of names separated by dots, none of them empty, so a profile can read a gauge's field
/// whatever its name, as `radios.nav-1` or `VOR 1`. The panel reads each name as an own data
/// property, which runs no code whatever the name holds, so `getWaypoint()` reads a field of that
/// name and calls nothing (record/areas/plugins/01-plugins.md, "What a path reaches"). A field
/// whose name holds a dot is the one no path reaches. `walk` in
/// src/platform/sim-variables/panel/src/instrument-reads.ts splits a path at its dots, and
/// `names` in src/features/authoring/panel/src/inspector.ts leaves out a field no path names, so
/// change all three together.
fn instrument_path(path: &str) -> bool {
    path.split('.').all(|part| !part.is_empty())
}

struct Parser {
    chars: Vec<char>,
    at: usize,
    /// Where each text in double quotes starts.
    double: Vec<usize>,
}

impl Parser {
    fn peek(&self) -> Option<char> {
        self.chars.get(self.at).copied()
    }

    fn eat(&mut self, c: char) -> bool {
        if self.peek() == Some(c) {
            self.at += 1;
            true
        } else {
            false
        }
    }

    fn space(&mut self) {
        while self.peek().is_some_and(char::is_whitespace) {
            self.at += 1;
        }
    }

    fn ident(&mut self) -> String {
        let start = self.at;
        while self
            .peek()
            .is_some_and(|c| c.is_ascii_alphanumeric() || c == '_')
        {
            self.at += 1;
        }
        self.chars[start..self.at].iter().collect()
    }

    fn arg(&mut self) -> Result<Raw, NotAName> {
        match self.peek() {
            Some(q @ ('\'' | '"')) => {
                if q == '"' {
                    self.double.push(self.at);
                }
                self.at += 1;
                let mut s = String::new();
                loop {
                    match self.peek() {
                        None => return Err(NotAName("A quoted name never ends".into())),
                        Some(c) if c == q => {
                            self.at += 1;
                            return Ok(Raw::Str(s));
                        }
                        Some('\\') => {
                            self.at += 1;
                            match self.peek() {
                                Some(c @ ('\\' | '\'' | '"')) => s.push(c),
                                _ => {
                                    return Err(NotAName(
                                        "In a name's quotes, `\\` goes only before `\\`, `'`, or `\"`"
                                            .into(),
                                    ));
                                }
                            }
                            self.at += 1;
                        }
                        Some(c) => {
                            s.push(c);
                            self.at += 1;
                        }
                    }
                }
            }
            Some(c) if c.is_ascii_digit() || c == '-' || c == '.' => {
                let start = self.at;
                self.at += 1;
                while self
                    .peek()
                    .is_some_and(|c| c.is_ascii_digit() || matches!(c, '.' | 'e' | 'E' | '-' | '+'))
                {
                    self.at += 1;
                }
                let text: String = self.chars[start..self.at].iter().collect();
                text.parse::<f64>()
                    .ok()
                    .filter(|n| n.is_finite())
                    .map(Raw::Number)
                    .ok_or_else(|| NotAName(format!("`{text}` isn't a number")))
            }
            _ => {
                let word = self.ident();
                if word == "value" {
                    Ok(Raw::Value)
                } else {
                    Err(NotAName(format!(
                        "A name's values are text in quotes, numbers, or `value`, not `{word}`"
                    )))
                }
            }
        }
    }
}

/// Writes a JavaScript string in single quotes, as a name's text is written, with `\` before
/// each `'` and `\` in it, the escapes the name's reader takes.
pub fn js_quoted(s: &str) -> String {
    let mut out = String::from("'");
    for c in s.chars() {
        if matches!(c, '\'' | '\\') {
            out.push('\\');
        }
        out.push(c);
    }
    out.push('\'');
    out
}

impl fmt::Display for Name {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Name::L { name, unit: None } => write!(f, "L({})", js_quoted(name)),
            Name::L {
                name,
                unit: Some(unit),
            } => write!(f, "L({}, {})", js_quoted(name), js_quoted(unit)),
            Name::Z { name, unit: None } => write!(f, "Z({})", js_quoted(name)),
            Name::Z {
                name,
                unit: Some(unit),
            } => write!(f, "Z({}, {})", js_quoted(name), js_quoted(unit)),
            Name::A { name, unit } => write!(f, "A({}, {})", js_quoted(name), js_quoted(unit)),
            Name::B { name, value: None } => write!(f, "B({})", js_quoted(name)),
            Name::B {
                name,
                value: Some(n),
            } => write!(f, "B({}, {n})", js_quoted(name)),
            Name::H { name } => write!(f, "H({})", js_quoted(name)),
            Name::K { name, values } => {
                write!(f, "K({}", js_quoted(name))?;
                for v in values {
                    match v {
                        Arg::Number(n) => write!(f, ", {n}")?,
                        Arg::Value => write!(f, ", value")?,
                    }
                }
                write!(f, ")")
            }
            Name::Instrument { key, path, text } => {
                write!(f, "instrument({}, {}", js_quoted(key), js_quoted(path))?;
                if *text {
                    write!(f, ", 'string'")?;
                }
                write!(f, ")")
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(text: &str) -> Result<Name, NotAName> {
        super::parse(text).map(|p| p.name)
    }

    #[test]
    fn a_text_in_double_quotes_is_found_where_it_starts() {
        let p = super::parse(" K(\"X\", 2, value)").expect("a name");
        assert_eq!(p.double, [3]);
        assert_eq!(p.name.to_string(), "K('X', 2, value)");
        let p = super::parse("A('X', \"Bool\")").expect("a name");
        assert_eq!(p.double, [7]);
        assert!(super::parse("L('X')").expect("a name").double.is_empty());
    }

    #[test]
    fn each_field_takes_the_calls_its_rule_names() {
        let k = parse("K('X')").expect("a name");
        let i = parse("instrument('G', 'a')").expect("a name");
        assert!(Allowed::Read.refuses(&k).is_some());
        assert!(Allowed::Read.refuses(&i).is_none());
        assert!(Allowed::On.refuses(&k).is_none());
        assert!(Allowed::Write.refuses(&i).is_some());
        assert_eq!(Allowed::Event.calls(), [Call::B, Call::K, Call::H]);
    }

    #[test]
    fn a_bare_identifier_names_every_instrument_that_carries_it_and_a_full_key_names_one() {
        assert!(key_names("DisplayUnits", "DisplayUnits|config=N324DU"));
        assert!(key_names("BlackSquareTablet", "BlackSquareTablet"));
        assert!(!key_names(
            "DisplayUnits|config=Default",
            "DisplayUnits|config=N324DU"
        ));
        assert!(key_names("CTP|side=left", "CTP|side=left"));
        assert!(!key_names("CTP|side=left", "CTP|side=right"));
        assert!(!key_names("Display", "DisplayUnits"));
    }

    #[test]
    fn each_call_reads_and_writes_back_the_same() {
        for text in [
            "L('BKSQ_MixtureLeverPosition_1')",
            "L('X', 'Bool')",
            "Z('Anim_CARGO_LEFT_Position')",
            "Z('X', 'Percent')",
            "A('GENERAL ENG THROTTLE LEVER POSITION:1', 'Percent')",
            "B('ELECTRICAL_Battery_1_Toggle')",
            "B('UNKNOWN_COVER_PITOT_Set', 1)",
            "B('X', -0.5)",
            "K('KOHLSMAN_SET', 2)",
            "K('SOME_EVENT', 3, value)",
            "H('bksq_wradar1_radarAlertToggle')",
            "instrument('KNS81', 'waypoints.0.frequency')",
            "instrument('KNS81', 'waypoints.0.ident', 'string')",
            "L('it\\'s')",
        ] {
            let name = parse(text).unwrap_or_else(|e| panic!("{text}: {}", e.0));
            assert_eq!(name.to_string(), text);
        }
    }

    #[test]
    fn a_unit_where_a_name_takes_none_or_none_on_a_is_an_error() {
        assert!(parse("H('X', 'Bool')").is_err());
        assert!(parse("K('X', 'Bool')").is_err());
        assert!(parse("A('PLANE ALTITUDE')").is_err());
        assert!(parse("K('X', value, value)").is_err());
    }

    #[test]
    fn a_count_in_a_k_name_is_an_error_that_names_the_event_without_it() {
        let Err(NotAName(message)) = parse("K('2:COVER_SET', 2, value)") else {
            panic!("a count in the name should fail");
        };
        assert!(message.contains("`2:`"), "{message}");
        assert!(message.contains("'COVER_SET'"), "{message}");
        assert!(parse("K('COVER_SET', 2, value)").is_ok());
        assert!(
            parse("K('A:B')").is_ok(),
            "only digits before the colon are a count"
        );
        let Err(NotAName(message)) = parse("K('K:2:COVER_SET', 2, value)") else {
            panic!("a count behind a K: should fail");
        };
        assert!(message.contains("'COVER_SET'"), "{message}");
    }

    #[test]
    fn a_z_variable_has_one_name_so_l_with_1_is_an_error_that_names_the_z() {
        let Err(NotAName(message)) = parse("L('1:Anim_CARGO_LEFT_Position')") else {
            panic!("L('1:X') should fail");
        };
        assert!(
            message.contains("Z('Anim_CARGO_LEFT_Position')"),
            "{message}"
        );
        let Err(NotAName(message)) = parse("L('1:X', 'Percent')") else {
            panic!("L('1:X', unit) should fail");
        };
        assert!(message.contains("Z('X', 'Percent')"), "{message}");
        assert!(parse("L('A32NX_AUTOTHRUST_TLA:1')").is_ok());
        assert!(parse("Z('X', 'Bool', 2)").is_err());
        let z = parse("Z('X')").expect("a name");
        assert_eq!(z.call(), Call::Z);
        assert_eq!(z.kind(), Kind::Variable);
        assert_ne!(
            z.identity(),
            parse("L('X')").expect("a name").identity(),
            "a Z: and an L: of one name are two variables"
        );
    }

    #[test]
    fn a_z_goes_wherever_an_l_goes() {
        let z = parse("Z('X')").expect("a name");
        for allowed in [
            Allowed::Read,
            Allowed::On,
            Allowed::Write,
            Allowed::Ignore,
            Allowed::Variable,
        ] {
            assert!(allowed.refuses(&z).is_none(), "{allowed:?}");
        }
        assert!(Allowed::Event.refuses(&z).is_some());
    }

    #[test]
    fn b_takes_at_most_one_number_of_its_own() {
        let p = parse("B('UNKNOWN_COVER_PITOT_Set', 1)").expect("a name");
        assert_eq!(
            p,
            Name::B {
                name: "UNKNOWN_COVER_PITOT_Set".into(),
                value: Some(1.0)
            }
        );
        assert!(p.has_own_value());
        assert!(!parse("B('X')").expect("a name").has_own_value());
        for text in [
            "B('X', 'Bool')",
            "B('X', value)",
            "B('X', 1, 2)",
            "B('X', 1, 'Bool')",
        ] {
            assert!(parse(text).is_err(), "{text}");
        }
    }

    #[test]
    fn an_instrument_path_is_any_names_separated_by_dots() {
        for path in [
            "navRadios.0.ident",
            "radios.nav-1",
            "VOR 1",
            "getWaypoint()",
        ] {
            let read = parse(&format!("instrument('KNS81', '{path}')")).expect(path);
            assert!(
                matches!(read, Name::Instrument { path: p, .. } if p == path),
                "{path}"
            );
        }
        for path in ["", "a..b", ".a", "a."] {
            assert!(
                parse(&format!("instrument('KNS81', '{path}')")).is_err(),
                "{path}"
            );
        }
    }

    #[test]
    fn an_instrument_reads_a_number_or_with_string_text() {
        let number = parse("instrument('KR87A', 'bfoMode')").expect("a name");
        assert!(matches!(number, Name::Instrument { text: false, .. }));
        let text = parse("instrument('KR87A', 'ident', 'String')").expect("a name");
        assert!(matches!(text, Name::Instrument { text: true, .. }));
        assert!(parse("instrument('KR87A', 'bfoMode', 'Bool')").is_err());
        assert!(parse("instrument('KR87A', 'bfoMode', 2)").is_err());
    }

    #[test]
    fn a_name_read_from_its_text_writes_again_in_single_quotes() {
        let name = read_name("K(\"X\", 2, value)").expect("a name");
        assert_eq!(name.to_string(), "K('X', 2, value)");
        assert_eq!(
            read_name("L(\"it's\")").expect("a name").to_string(),
            "L('it\\'s')"
        );
        assert!(read_name("(value) => write(L('X'), value)").is_none());
        assert!(read_name("L('X'").is_none());
    }

    #[test]
    fn a_function_isnt_a_name() {
        assert!(!looks_like_name("(value) => { write(L('X'), value) }"));
        assert!(looks_like_name("L('X'"));
    }
}
