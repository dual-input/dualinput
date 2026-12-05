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
    /// An `O:` variable, a cockpit component's own, by the component's path and the variable's
    /// name after it, as `CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar`, in its
    /// unit, `Number` when the name gives none. SimConnect takes any path, and one that names no
    /// component reads and writes a variable every such path shares
    /// (record/areas/profiles/log.md, "2026-12-03: An `O:` variable reads and writes through
    /// SimConnect in either kind of aircraft").
    O {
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
    /// A `K:` event, with its values in the order the SDK documents them, among which a write puts
    /// its value where `Arg::Value` stands, or after them.
    K {
        name: String,
        values: Vec<Arg>,
    },
    H {
        name: String,
    },
    /// A value in a gauge's JavaScript: the instrument's key, then a dotted path from its
    /// object. It reads a number unless `text`, which `'string'` after the path gives, so a
    /// write function compares it with no conversion. A path that meets `null` or `undefined`
    /// reads as an error, unless the call ends in `.fallback()`, whose value it reads there
    /// (record/areas/plugins/01-plugins.md, "Its values").
    Instrument {
        key: String,
        path: String,
        text: bool,
        fallback: Option<Fallback>,
    },
}

/// What an `instrument()` that ends in `.fallback()` reads where its path meets `null` or
/// `undefined`, as a path to a page's tab does on a page with no tabs: text, as `.fallback('')`,
/// for a read of text, and a number, as `.fallback(-1)`, for any other.
///
/// The sim-variables crate keys its ordered maps by what it reads, fallback included, and an
/// `f64` has no total order, which a map's key needs, so a number here orders by `total_cmp`, and
/// equality follows the same order, so `Eq` agrees with `Ord`, where a derived `PartialEq` would
/// call `0` and `-0` equal while `cmp` orders them apart.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub enum Fallback {
    Number(f64),
    Text(String),
}

impl Ord for Fallback {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        use std::cmp::Ordering;
        match (self, other) {
            (Fallback::Number(a), Fallback::Number(b)) => a.total_cmp(b),
            (Fallback::Text(a), Fallback::Text(b)) => a.cmp(b),
            (Fallback::Number(_), Fallback::Text(_)) => Ordering::Less,
            (Fallback::Text(_), Fallback::Number(_)) => Ordering::Greater,
        }
    }
}

impl PartialOrd for Fallback {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}

impl PartialEq for Fallback {
    fn eq(&self, other: &Self) -> bool {
        self.cmp(other).is_eq()
    }
}

impl Eq for Fallback {}

impl fmt::Display for Fallback {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Fallback::Number(n) => write!(f, "{n}"),
            Fallback::Text(t) => write!(f, "{}", js_quoted(t)),
        }
    }
}

/// One of a `K:` event's values: a number, `value`, the place the written value goes, or the name
/// of one of the aircraft's components, such as an electrical line, which the sim turns into the
/// component's index, as the C172's avionics switch sends `'BUS_1_To_AVIONICS_BUS_1'_n`
/// (record/areas/profiles/01-format-and-delivery.md, the note of stage 25c).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub enum Arg {
    Number(f64),
    Value,
    Named(String),
}

/// One value a `K:` action sends, in the event's order: a number, or a component's name, which
/// the sim turns into its index.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub enum KeyValue {
    Number(f64),
    Named(String),
}

/// The error for a component's name among a `K()`'s values that our module couldn't write into
/// calculator code, where it goes in quotes, so a quote would end the text early. `KeyValue` in
/// src/engines/messages/src/module.rs writes a name into the `Events` slot's text in quotes
/// between commas, which relies on this set too, so change both together. A write function
/// builds its names at run time, so the sync engine checks them here too.
pub fn component_name_problem(name: &str) -> Option<String> {
    let plain = !name.is_empty() && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
    (!plain).then(|| {
        format!(
            "`'{name}'` among a K()'s values is a component's name, such as 'BUS_1_To_AVIONICS_BUS_1', which takes letters, digits, and _ only"
        )
    })
}

/// The error for an event's name a profile sends that our module would drop: a `B()`, `K()`, or
/// `H()` in a `write`, a `toggle`, a stepping write's `inc` or `dec`, or a write function's
/// `write()`. The module writes the name into calculator code, as `(>B:name)`, and fires nothing
/// for an empty name or one holding any character but letters, digits, and `_ - . : [ ]`, which
/// keeps out a `)` that would end the code early, so the checker refuses such a name at load
/// rather than let it reach the sim and do nothing. The set leaves out `=` too, since the `Events`
/// slot's text puts a preset's value after one (`SimEvent` in src/engines/messages/src/module.rs).
/// `plain` in src/sim-package/wasm-module/src/aircraft.rs takes the same characters, so change
/// both together. A name a profile only watches is the sim's own spelling and takes any. A write
/// function builds its names at run time, so the sync engine checks them here too.
pub fn sent_name_problem(name: &Name) -> Option<String> {
    let (Name::B { name: text, .. } | Name::K { name: text, .. } | Name::H { name: text }) = name
    else {
        return None;
    };
    if text.is_empty() {
        return Some(format!("`{name}` names no event"));
    }
    let sendable = text
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.' | ':' | '[' | ']'));
    (!sendable).then(|| {
        format!(
            "Dual Input sends an event whose name holds letters, digits, and `_ - . : [ ]` only, so it can't send `{name}`"
        )
    })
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
    O,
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
    pub const ALL: [Call; 8] = [
        Call::L,
        Call::Z,
        Call::O,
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
            Call::O => "O",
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
            Call::O => "O('')",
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
    /// An event entry's `on`: an event, or an `L:`, `Z:`, or `O:` variable as a pulse.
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
            Allowed::Read => &[
                Call::L,
                Call::Z,
                Call::O,
                Call::A,
                Call::B,
                Call::Instrument,
            ],
            Allowed::On => &[Call::L, Call::Z, Call::O, Call::B, Call::K, Call::H],
            Allowed::Write | Allowed::Ignore => &[
                Call::L,
                Call::Z,
                Call::O,
                Call::A,
                Call::B,
                Call::K,
                Call::H,
            ],
            Allowed::Event => &[Call::B, Call::K, Call::H],
            Allowed::Variable => &[Call::L, Call::Z, Call::O, Call::A],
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
                "`on` takes a K:, H:, or B: event, or an L:, Z:, or O: variable as a pulse, and {name} isn't one"
            ),
            Allowed::Write | Allowed::Ignore => {
                "instrument() can be read but never written or ignored; write the gauge through its H: events".to_string()
            }
            Allowed::Event => format!("this takes an event, K(), H(), or B(), and {name} isn't one"),
            Allowed::Variable => {
                format!("this takes a variable, L(), Z(), O(), or A(), and {name} isn't one")
            }
        })
    }
}

impl Name {
    pub(crate) fn kind(&self) -> Kind {
        match self {
            Name::L { .. } | Name::Z { .. } | Name::O { .. } | Name::A { .. } => Kind::Variable,
            Name::B { .. } | Name::K { .. } | Name::H { .. } => Kind::Event,
            Name::Instrument { .. } => Kind::Instrument,
        }
    }

    /// The call the name is made with.
    pub fn call(&self) -> Call {
        match self {
            Name::L { .. } => Call::L,
            Name::Z { .. } => Call::Z,
            Name::O { .. } => Call::O,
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
            Name::O { name, .. } => ('O', name.clone()),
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

/// The name a text writes, such as `K("X", 2)`, or none for a text that isn't one, or that holds
/// an expression, which `Display` can't write, for an editor to write it again through `Display`,
/// each text in the quotes it takes, as the checker's `quotes` error shows it.
pub fn read_name(text: &str) -> Option<Name> {
    looks_like_name(text)
        .then(|| parse(text).ok())
        .flatten()
        .filter(|p| !p.line)
        .map(|p| p.name)
}

/// A name as the text writes it.
pub(crate) struct Parsed {
    /// The name, which for a write line is its call with `value` in each expression's place, for
    /// the checks a name takes.
    pub(crate) name: Name,
    /// Where each of its texts written in double quotes that takes single quotes starts, in
    /// characters from the start of the text it was read from, for the checker's error on double
    /// quotes outside a script.
    pub(crate) double: Vec<usize>,
    /// Whether the call holds a JavaScript expression, or `value` where `Name` keeps no place for
    /// it, as in `B('X_Set', value)`, so it writes as a write function would. Only a write line
    /// takes one, as `write: K('KOHLSMAN_SET', Math.round(value * 16), 0)`
    /// (record/areas/profiles/01-format-and-delivery.md, the note of stage 25).
    pub(crate) line: bool,
    /// Why each expression breaks a write line's rules, with where it starts. The checker reports
    /// them and still takes the line, so TypeScript's completion works inside an expression while
    /// it's typed, before it names `value`.
    pub(crate) problems: Vec<(usize, String)>,
    /// The call with its texts in the quotes each takes, for the checker's error on double quotes:
    /// the name as `Display` writes it, or a write line's text with each of its texts in double
    /// quotes that takes single quotes written again, since `Display` would leave out its
    /// expressions.
    pub(crate) requoted: String,
}

pub(crate) fn parse(text: &str) -> Result<Parsed, NotAName> {
    let lead = text.chars().take_while(|c| c.is_whitespace()).count();
    let mut p = Parser {
        chars: text.trim().chars().collect(),
        at: 0,
        double: Vec::new(),
        doubled: Vec::new(),
    };
    let call = p.ident();
    p.space();
    if !p.eat('(') {
        return Err(NotAName(format!("`{}` isn't a name", text.trim())));
    }
    let args = p.values(true, text.trim())?;
    p.space();
    // A method after the call, as `.fallback('')`, which `build` says whether the call takes.
    let more = || NotAName(format!("`{}` has more after its `)`", text.trim()));
    let mut then = None;
    if p.eat('.') {
        p.space();
        let method = p.ident();
        p.space();
        if method.is_empty() || !p.eat('(') {
            return Err(more());
        }
        then = Some((method, p.values(false, text.trim())?));
        p.space();
    }
    if p.at != p.chars.len() {
        return Err(more());
    }
    let problems = args
        .iter()
        .filter_map(|a| match a {
            Raw::Expression { text, at } => expression_problem(text).map(|m| (lead + at, m)),
            _ => None,
        })
        .collect();
    let (name, line) = build(&call, args, then)?;
    let requoted = if line {
        let mut out = String::new();
        let mut from = 0;
        for (start, end, text) in &p.doubled {
            out.extend(&p.chars[from..*start]);
            out.push_str(&js_quoted(text));
            from = *end;
        }
        out.extend(&p.chars[from..]);
        out
    } else {
        name.to_string()
    };
    Ok(Parsed {
        name,
        double: p.double.iter().map(|at| lead + at).collect(),
        line,
        problems,
        requoted,
    })
}

/// Whether the place `offset` characters into `text`, a name call, sits in one of its values
/// that's an expression, as in `K('KOHLSMAN_SET', Math.round(value * 16), 0)`, where an editor asks
/// TypeScript, as it does in a script. A call still being typed, with no `)` yet, reads as far as
/// it goes.
pub fn in_expression(text: &str, offset: usize) -> bool {
    if !looks_like_name(text) {
        return false;
    }
    let mut p = Parser {
        chars: text.chars().collect(),
        at: 0,
        double: Vec::new(),
        doubled: Vec::new(),
    };
    p.space();
    p.ident();
    p.space();
    if !p.eat('(') {
        return false;
    }
    let mut first = true;
    loop {
        p.space();
        let start = p.at;
        let Ok(value) = p.arg(first, text) else {
            return false;
        };
        if !first && (start..=p.at).contains(&offset) && matches!(value, Raw::Expression { .. }) {
            return true;
        }
        p.space();
        if !p.eat(',') {
            return false;
        }
        first = false;
    }
}

/// The name call `text` with its texts in the quotes each takes, as the checker's error on double
/// quotes shows it, for an editor's quick fix: a name as `Display` writes it, and a write line,
/// which holds an expression, with each of its texts in double quotes that takes single quotes
/// written again. None for a text that isn't a name call.
pub fn name_requoted(text: &str) -> Option<String> {
    looks_like_name(text)
        .then(|| parse(text).ok())
        .flatten()
        .map(|p| p.requoted)
}

fn needs_comma(text: &str) -> NotAName {
    NotAName(format!("`{text}` needs a comma or `)` after each value"))
}

#[derive(Debug)]
enum Raw {
    Str(String),
    Number(f64),
    Value,
    /// Any other value, as written, with where it starts in the call's text: a JavaScript
    /// expression, which only a write line's call takes.
    Expression {
        text: String,
        at: usize,
    },
}

impl Raw {
    /// Whether it puts the written value in its place: `value`, or an expression of it.
    fn places(&self) -> bool {
        matches!(self, Raw::Value | Raw::Expression { .. })
    }
}

/// The names Dual Input gives a script that a write line's expressions can't use: a line converts
/// the value it's given, so reading `state` or writing more makes it a write function, and the
/// engine runs a line as a name, which waits for no other entry's write
/// (record/areas/sync/05-units.md, the note of stage 25). `reservedNames` in
/// src/engines/profile-build/src/driver.js lists the names a script can't declare, so a name added
/// there goes here too.
fn refused_in_line(name: &str) -> Option<String> {
    Some(match name {
        "state" => "A write line converts `value` and reads no other entry, so it can't use `state`; a write that reads another entry is a write function".into(),
        "write" => "A write line's call is its one action, so it can't call `write()`; a write that sends more is a write function".into(),
        "wait" => "A write line's call is its one action, so it has nothing to `wait()` between; a write that sends more is a write function".into(),
        "expect" => "A write line takes no `expect()`; a write that the sim reads back as another value is a write function".into(),
        _ if Call::ALL.iter().any(|c| c.word() == name) => format!(
            "A write line's call names one thing, so `{name}()` can't go inside it; a write that sends more is a write function"
        ),
        _ => return None,
    })
}

/// Why an expression in a write line's call breaks the line's rules, or nothing when it keeps
/// them: it names `value`, since one that doesn't is a constant, and none of the names
/// `refused_in_line` gives.
fn expression_problem(text: &str) -> Option<String> {
    let chars: Vec<char> = text.chars().collect();
    let names = match code(&chars, 0, Until::End) {
        Ok(found) => found.names,
        Err(why) => return Some(why),
    };
    let free = || {
        names
            .iter()
            .filter(|(_, dotted)| !dotted)
            .map(|(n, _)| n.as_str())
    };
    if let Some(why) = free().find_map(refused_in_line) {
        return Some(why);
    }
    (!free().any(|n| n == "value")).then(|| {
        format!(
            "`{text}` doesn't use `value`: an expression in a write line's call converts the written value, and the call's other values are numbers as written"
        )
    })
}

/// Where a stretch of JavaScript stops, and the names in it.
enum Until {
    /// A value among a call's: at the first `,` or `)` outside its brackets.
    Value,
    /// A template's `${…}`: at its `}`.
    Brace,
    /// The whole text.
    End,
}

/// Where a stretch of JavaScript stops, and each identifier in it, with whether a `.` comes before
/// it.
struct Found {
    end: usize,
    names: Vec<(String, bool)>,
}

/// The JavaScript in `chars` from `from`: where it stops, as `until` says, and each identifier in
/// it, with whether a `.` comes before it, as `x` in `Math.x`, which names a property rather
/// than a variable. It skips texts, a template's text between its `${…}`, and a number's
/// letters, as the `e` in `1e3`, and takes no notice of comments or regular expressions, which a
/// value on one line doesn't hold.
fn code(chars: &[char], from: usize, until: Until) -> Result<Found, String> {
    let mut i = from;
    let mut open: Vec<char> = Vec::new();
    let mut names = Vec::new();
    let mut dotted = false;
    let text = || chars[from..].iter().collect::<String>();
    while let Some(&c) = chars.get(i) {
        match c {
            '\'' | '"' => {
                i += 1;
                loop {
                    match chars.get(i) {
                        None => return Err(format!("A text in `{}` never ends", text())),
                        Some('\\') => i += 2,
                        Some(&q) if q == c => break,
                        Some(_) => i += 1,
                    }
                }
                dotted = false;
            }
            '`' => {
                i += 1;
                loop {
                    match chars.get(i) {
                        None => return Err(format!("A text in `{}` never ends", text())),
                        Some('\\') => i += 2,
                        Some('`') => break,
                        Some('$') if chars.get(i + 1) == Some(&'{') => {
                            let inner = code(chars, i + 2, Until::Brace)?;
                            names.extend(inner.names);
                            i = inner.end + 1;
                        }
                        Some(_) => i += 1,
                    }
                }
                dotted = false;
            }
            '(' => open.push(')'),
            '[' => open.push(']'),
            '{' => open.push('}'),
            ')' | ']' | '}' => match open.last() {
                Some(&want) if want == c => {
                    open.pop();
                }
                None if matches!((&until, c), (Until::Value, ')') | (Until::Brace, '}')) => {
                    return Ok(Found { end: i, names });
                }
                _ => return Err(format!("`{c}` in `{}` closes nothing", text())),
            },
            ',' if open.is_empty() && matches!(until, Until::Value) => {
                return Ok(Found { end: i, names });
            }
            '.' if chars.get(i + 1) == Some(&'.') => {
                // A spread, `...x`, names `x` itself.
                i += 2;
                dotted = false;
            }
            '.' => {
                dotted = true;
                i += 1;
                continue;
            }
            c if c.is_ascii_digit() => {
                while chars
                    .get(i + 1)
                    .is_some_and(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_'))
                {
                    i += 1;
                }
                dotted = false;
            }
            c if c.is_alphabetic() || c == '_' || c == '$' => {
                let start = i;
                while chars
                    .get(i + 1)
                    .is_some_and(|c| c.is_alphanumeric() || matches!(c, '_' | '$'))
                {
                    i += 1;
                }
                names.push((chars[start..=i].iter().collect(), dotted));
                dotted = false;
            }
            c if c.is_whitespace() => {
                i += 1;
                continue;
            }
            _ => dotted = false,
        }
        i += 1;
    }
    match until {
        // A call's value that runs to the end needs the `)` the call's own parsing asks for.
        Until::Value => Ok(Found { end: i, names }),
        Until::End if open.is_empty() => Ok(Found { end: i, names }),
        _ => Err(format!("`{}` never closes its brackets", text())),
    }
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

/// The error for an `O()` name that isn't a component's path and a variable after it, as
/// `CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar`. SimConnect takes any text, and
/// one that names no component reads and writes a variable every such path shares, so a name with
/// no path, or an empty part, would load and do nothing. Whether the path names a component of
/// the aircraft only the sim can say, which authoring checks while the author is in a flight. A
/// write function builds its names at run time, so the sync engine checks them here too.
pub fn component_path_problem(name: &str) -> Option<String> {
    if let Some(bare) = name.strip_prefix("O:") {
        return Some(format!(
            "Leave out `O:`: Dual Input writes it before the path, so the name is '{bare}'"
        ));
    }
    let Some((path, variable)) = name.rsplit_once(':') else {
        return Some(format!(
            "`O('{name}')` needs the component's path, then `:` and the variable's name, as O('CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar'); Dev Mode's behaviors debugger shows a component's path"
        ));
    };
    if variable.is_empty() {
        return Some(format!(
            "`O('{name}')` needs the variable's name after its last `:`"
        ));
    }
    path.split(':')
        .any(str::is_empty)
        .then(|| format!("`O('{name}')` has an empty part between its `:`s"))
}

/// The name a call's values make, with the method after it, if any, and whether it's a write
/// line's, one that holds an expression, or `value` where `Name` keeps no place for it.
fn build(
    call: &str,
    args: Vec<Raw>,
    then: Option<(String, Vec<Raw>)>,
) -> Result<(Name, bool), NotAName> {
    if let Some((method, _)) = &then
        && call != "instrument"
    {
        return Err(NotAName(if method == "fallback" {
            "`.fallback()` goes only after `instrument()`, whose path can meet null or undefined"
                .to_string()
        } else {
            format!("`{call}()` takes no method after it, such as `.{method}()`")
        }));
    }
    let mut args = args.into_iter();
    let Some(Raw::Str(name)) = args.next() else {
        return Err(NotAName(format!(
            "`{call}()` takes the name first, in quotes"
        )));
    };
    let rest: Vec<Raw> = args.collect();
    let line = rest.iter().any(|r| matches!(r, Raw::Expression { .. }));
    // A variable's unit comes before the value a write places, and a text in quotes is the unit
    // while anything else is the value, so `L('X', value * 2)` sets `L:X` in its default unit. A
    // variable that holds text names its unit, `'string'`, so a text is never its value. The
    // prelude's `variable` in src/engines/sync-engine/src/script.rs and level 1's `L()`, `Z()`,
    // `O()`, and `A()` in levels.rs tell the two apart the same way, so change all three together.
    // An empty unit, as tabbing past the second blank of `A('', '')` leaves it, is no unit, so
    // `A('X', '')` gets the error `A('X')` gets rather than reaching the sim with no scale.
    let named = |unit: &String| (!unit.trim().is_empty()).then(|| unit.clone());
    let unit = |rest: &[Raw]| -> Result<(Option<String>, bool), NotAName> {
        match rest {
            [] => Ok((None, false)),
            [Raw::Str(unit)] => Ok((named(unit), false)),
            [v] if v.places() => Ok((None, true)),
            [Raw::Str(unit), v] if v.places() => Ok((named(unit), true)),
            _ => Err(NotAName(format!(
                "`{call}()` takes a name and a unit, in quotes, and on a write line `value` or an expression of it after them"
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
            let (unit, placed) = unit(&rest)?;
            if let Some(message) = scope_in_l_name(&name, unit.as_deref()) {
                return Err(NotAName(message));
            }
            Ok((Name::L { name, unit }, placed))
        }
        "Z" => {
            let (unit, placed) = unit(&rest)?;
            Ok((Name::Z { name, unit }, placed))
        }
        "O" => {
            let (unit, placed) = unit(&rest)?;
            if let Some(message) = component_path_problem(&name) {
                return Err(NotAName(message));
            }
            Ok((Name::O { name, unit }, placed))
        }
        "A" => match unit(&rest)? {
            (Some(unit), placed) => Ok((Name::A { name, unit }, placed)),
            (None, _) => Err(NotAName(
                "`A()` takes a unit every time, before any value, since the unit sets the scale"
                    .into(),
            )),
        },
        // A preset's first value, `p0`, is the only one we've seen a preset take, so `B()` takes
        // at most one.
        "B" => match rest.as_slice() {
            [] => Ok((Name::B { name, value: None }, false)),
            [Raw::Number(n)] => Ok((
                Name::B {
                    name,
                    value: Some(*n),
                },
                false,
            )),
            [v] if v.places() => Ok((Name::B { name, value: None }, true)),
            [Raw::Str(_), ..] => Err(NotAName("`B()` takes no unit".into())),
            _ => Err(NotAName(
                "`B()` takes its name, and at most one number, which every write of the preset sends, or on a write line `value` or an expression of it"
                    .into(),
            )),
        },
        "H" => none(&rest).map(|()| (Name::H { name }, false)),
        "K" => {
            if let Some(message) = count_in_k_name(&name) {
                return Err(NotAName(message));
            }
            let mut values = Vec::new();
            let mut bare = false;
            for arg in rest {
                values.push(match arg {
                    Raw::Number(n) => Arg::Number(n),
                    Raw::Value => {
                        if bare {
                            return Err(NotAName("`value` goes in a name at most once".into()));
                        }
                        bare = true;
                        Arg::Value
                    }
                    // A write line's expression stands where its result goes.
                    Raw::Expression { .. } => Arg::Value,
                    // A `K:` event's values have no other use for a text, so it's a
                    // component's name, as the cockpit's own code names a line.
                    Raw::Str(component) => {
                        if let Some(message) = component_name_problem(&component) {
                            return Err(NotAName(message));
                        }
                        Arg::Named(component)
                    }
                });
            }
            Ok((Name::K { name, values }, line))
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
            // A fallback of the read's own kind, so a write function compares it as it does a
            // reading, with no conversion.
            let fallback = match then {
                None => None,
                Some((method, values)) if method == "fallback" => {
                    Some(match (text, values.as_slice()) {
                        (true, [Raw::Str(t)]) => Fallback::Text(t.clone()),
                        (false, [Raw::Number(n)]) => Fallback::Number(*n),
                        (true, _) => {
                            return Err(NotAName(
                                "`.fallback()` on a read of text takes one text, in quotes, such as `.fallback('')`"
                                    .into(),
                            ));
                        }
                        (false, _) => {
                            return Err(NotAName(
                                "`.fallback()` on a read of a number takes one number, such as `.fallback(-1)`; a read of text puts `'string'` after its path"
                                    .into(),
                            ));
                        }
                    })
                }
                Some((method, _)) => {
                    return Err(NotAName(format!(
                        "`instrument()` takes `.fallback()` after it, and no other method, such as `.{method}()`"
                    )));
                }
            };
            Ok((
                Name::Instrument {
                    key: name,
                    path: path.clone(),
                    text,
                    fallback,
                },
                false,
            ))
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
    /// Where each text in double quotes that takes single quotes starts.
    double: Vec<usize>,
    /// Each text in double quotes that takes single quotes: where it starts, where it ends after
    /// its closing quote, and the text inside.
    doubled: Vec<(usize, usize, String)>,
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

    /// A call's values, from after its `(` to past its `)`. `named` says the first is the call's
    /// name, a text in quotes alone, as a name call's is and a method's isn't.
    fn values(&mut self, named: bool, call: &str) -> Result<Vec<Raw>, NotAName> {
        let mut values = Vec::new();
        self.space();
        if self.eat(')') {
            return Ok(values);
        }
        loop {
            self.space();
            values.push(self.arg(named && values.is_empty(), call)?);
            self.space();
            if self.eat(')') {
                return Ok(values);
            }
            if !self.eat(',') {
                return Err(needs_comma(call));
            }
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

    /// One of a call's values, from where it starts to the `,` or `)` after it: a text in quotes,
    /// a number, `value`, or else an expression, which only a write line takes. The name, the
    /// call's `first`, is a text in quotes alone.
    fn arg(&mut self, first: bool, call: &str) -> Result<Raw, NotAName> {
        let start = self.at;
        if let Some(q @ ('\'' | '"')) = self.peek() {
            let text = self.quoted(q)?;
            let end = self.at;
            self.space();
            if matches!(self.peek(), None | Some(',' | ')')) {
                if q == '"' && !takes_double_quotes(&text) {
                    self.double.push(start);
                    self.doubled.push((start, end, text.clone()));
                }
                return Ok(Raw::Str(text));
            }
            if first {
                return Err(needs_comma(call));
            }
            // An expression that starts with a text, as `'a' + value`.
            self.at = start;
        }
        let end = code(&self.chars, start, Until::Value)
            .map_err(NotAName)?
            .end;
        let text: String = self.chars[start..end].iter().collect();
        let text = text.trim_end();
        self.at = start + text.chars().count();
        if text.is_empty() {
            return Err(NotAName(format!(
                "`{call}` has a comma with no value before it"
            )));
        }
        if text == "value" {
            return Ok(Raw::Value);
        }
        if text.starts_with(|c: char| c.is_ascii_digit() || c == '-' || c == '.')
            && text
                .chars()
                .skip(1)
                .all(|c| c.is_ascii_digit() || matches!(c, '.' | 'e' | 'E' | '-' | '+'))
        {
            return text
                .parse::<f64>()
                .ok()
                .filter(|n| n.is_finite())
                .map(Raw::Number)
                .ok_or_else(|| NotAName(format!("`{text}` isn't a number")));
        }
        Ok(Raw::Expression {
            text: text.to_string(),
            at: start,
        })
    }

    /// A text in quotes `q`, read from its opening quote to its closing one.
    fn quoted(&mut self, q: char) -> Result<String, NotAName> {
        self.at += 1;
        let mut s = String::new();
        loop {
            match self.peek() {
                None => return Err(NotAName("A quoted name never ends".into())),
                Some(c) if c == q => {
                    self.at += 1;
                    return Ok(s);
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
}

/// Whether a name's text takes double quotes rather than single: when it holds more single
/// quotes than double, so it needs fewer escapes, as a script's layout quotes its strings, and as
/// `A("LINE CONNECTION ON:'BUS_1'", 'Bool')` reads better than with `\'` twice
/// (record/areas/profiles/03-the-extension.md, "Quotes").
fn takes_double_quotes(s: &str) -> bool {
    s.matches('\'').count() > s.matches('"').count()
}

/// Writes a JavaScript string as a name's text is written, in the quotes `takes_double_quotes`
/// picks, with `\` before each of those quotes and each `\` in it, the escapes the name's reader
/// takes.
pub fn js_quoted(s: &str) -> String {
    let q = if takes_double_quotes(s) { '"' } else { '\'' };
    let mut out = String::from(q);
    for c in s.chars() {
        if c == q || c == '\\' {
            out.push('\\');
        }
        out.push(c);
    }
    out.push(q);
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
            Name::O { name, unit: None } => write!(f, "O({})", js_quoted(name)),
            Name::O {
                name,
                unit: Some(unit),
            } => write!(f, "O({}, {})", js_quoted(name), js_quoted(unit)),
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
                        Arg::Named(component) => write!(f, ", {}", js_quoted(component))?,
                    }
                }
                write!(f, ")")
            }
            Name::Instrument {
                key,
                path,
                text,
                fallback,
            } => {
                write!(f, "instrument({}, {}", js_quoted(key), js_quoted(path))?;
                if *text {
                    write!(f, ", 'string'")?;
                }
                write!(f, ")")?;
                if let Some(fallback) = fallback {
                    write!(f, ".fallback({fallback})")?;
                }
                Ok(())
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
        // A write line's example keeps its expressions, which the name leaves out.
        let p = super::parse("K(\"X\", Math.round(value), 0)").expect("a name");
        assert_eq!(p.double, [2]);
        assert_eq!(p.requoted, "K('X', Math.round(value), 0)");
        // A text that holds more single quotes than double takes double quotes, as a script's
        // strings do, and one in single quotes that would read better in them is no error.
        let p = super::parse("A(\"LINE CONNECTION ON:'BUS_1'\", \"Bool\")").expect("a name");
        assert_eq!(p.double, [32]);
        assert_eq!(p.requoted, "A(\"LINE CONNECTION ON:'BUS_1'\", 'Bool')");
        assert!(
            super::parse("L('it\\'s')")
                .expect("a name")
                .double
                .is_empty()
        );
        let both = super::parse("L(\"say \\\"it's\\\"\")").expect("a name");
        assert_eq!(both.double, [2], "two double quotes against one single");
        assert_eq!(both.requoted, "L('say \"it\\'s\"')");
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
            "instrument('wt-ifd_1', 'tab.value.title', 'string').fallback('')",
            "instrument('KNS81', 'selected', 'string').fallback(\"it's\")",
            "instrument('KNS81', 'selected.index').fallback(-1)",
            "instrument('KNS81', 'selected.index').fallback(0.5)",
            "L(\"it's\")",
            "L('say \"it\\'s\"')",
        ] {
            let name = parse(text).unwrap_or_else(|e| panic!("{text}: {}", e.0));
            assert_eq!(name.to_string(), text);
        }
    }

    #[test]
    fn a_unit_where_a_name_takes_none_or_none_on_a_is_an_error() {
        assert!(parse("H('X', 'Bool')").is_err());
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
    fn an_o_goes_wherever_an_l_goes_by_a_components_path_and_a_variable() {
        let o = parse("O('CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar')")
            .expect("a name");
        assert_eq!(o.call(), Call::O);
        assert_eq!(o.kind(), Kind::Variable);
        for allowed in [
            Allowed::Read,
            Allowed::On,
            Allowed::Write,
            Allowed::Ignore,
            Allowed::Variable,
        ] {
            assert!(allowed.refuses(&o).is_none(), "{allowed:?}");
        }
        assert!(Allowed::Event.refuses(&o).is_some());
        for text in [
            "O('AS530:AS530_PUSH_CLEAR_1@GNS530:_ButtonAnimVar')",
            "O('HANDLING:HANDLING_LEVER_FLAPS:HANDLING_Flaps_Position', 'Number')",
        ] {
            assert_eq!(parse(text).expect(text).to_string(), text);
        }
        assert!(super::parse("O('A:B', value * 100)").expect("a name").line);
    }

    #[test]
    fn an_o_with_no_path_an_empty_part_or_its_prefix_is_an_error() {
        for (text, says) in [
            ("O('_ButtonAnimVar')", "path"),
            ("O('A:B:')", "after its last"),
            ("O('A::B:x')", "empty part"),
            ("O(':x')", "empty part"),
            ("O('O:A:B')", "Leave out `O:`"),
        ] {
            let Err(NotAName(message)) = parse(text) else {
                panic!("{text} should fail");
            };
            assert!(message.contains(says), "{text}: {message}");
        }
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
        for text in ["B('X', 'Bool')", "B('X', 1, 2)", "B('X', 1, 'Bool')"] {
            assert!(parse(text).is_err(), "{text}");
        }
        let placed = super::parse("B('X', value)").expect("a name");
        assert!(
            placed.line && !placed.name.has_own_value(),
            "`value` in B() writes as a write function would"
        );
    }

    #[test]
    fn a_k_event_puts_value_where_it_stands_or_holds_none() {
        let after = parse("K('COVER_SET', 2)").expect("a name");
        assert_eq!(
            after,
            Name::K {
                name: "COVER_SET".into(),
                values: vec![Arg::Number(2.0)]
            }
        );
        let first = parse("K('KOHLSMAN_SET', value, 0)").expect("a name");
        assert_eq!(
            first,
            Name::K {
                name: "KOHLSMAN_SET".into(),
                values: vec![Arg::Value, Arg::Number(0.0)]
            }
        );
        assert_eq!(first.to_string(), "K('KOHLSMAN_SET', value, 0)");
    }

    #[test]
    fn a_text_among_a_k_events_values_is_a_components_name() {
        let line = parse("K('ELECTRICAL_LINE_CONNECTION_SET', 'BUS_1_To_AVIONICS_BUS_1', value)")
            .expect("a name");
        assert_eq!(
            line,
            Name::K {
                name: "ELECTRICAL_LINE_CONNECTION_SET".into(),
                values: vec![Arg::Named("BUS_1_To_AVIONICS_BUS_1".into()), Arg::Value]
            }
        );
        assert_eq!(
            line.to_string(),
            "K('ELECTRICAL_LINE_CONNECTION_SET', 'BUS_1_To_AVIONICS_BUS_1', value)"
        );
        assert_eq!(
            parse("K('X', 'BUS_1')").expect("a name"),
            Name::K {
                name: "X".into(),
                values: vec![Arg::Named("BUS_1".into())]
            }
        );
        for text in [
            "K('X', 'BUS 1')",
            "K('X', '')",
            "K('X', 'A)B')",
            "K('X', 'Ü')",
            r#"K('X', "it's")"#,
        ] {
            let Err(NotAName(message)) = parse(text) else {
                panic!("{text} should fail");
            };
            assert!(
                message.contains("letters, digits, and _"),
                "{text}: {message}"
            );
        }
    }

    #[test]
    fn a_call_that_holds_an_expression_is_a_write_line() {
        for text in [
            "K('KOHLSMAN_SET', Math.round(value * 16), 0)",
            "K('X', 2, value > 0 ? 1 : 0)",
            "B('INSTRUMENT_EGT_Bug_Set', value * 100)",
            "L('X', Math.round(value))",
            "L('X', 'Bool', value > 0 ? 1 : 0)",
            "Z('X', value / 100)",
            "A('X', 'Percent', value * 100)",
            "L('X', 'string', `${value}!`)",
            "L('X', 'string', 'a, (b' + value)",
        ] {
            let p = super::parse(text).unwrap_or_else(|e| panic!("{text}: {}", e.0));
            assert!(p.line, "{text}");
            assert!(p.problems.is_empty(), "{text}: {:?}", p.problems);
            assert_eq!(read_name(text), None, "{text}");
        }
        let p = super::parse("L('X', 'Bool', value * 2)").expect("a name");
        assert_eq!(
            p.name,
            Name::L {
                name: "X".into(),
                unit: Some("Bool".into())
            },
            "a text in quotes is the unit, and the value comes after it"
        );
        let p = super::parse("L('X', value * 2)").expect("a name");
        assert_eq!(
            p.name,
            Name::L {
                name: "X".into(),
                unit: None
            },
            "anything but a text in quotes is the value"
        );
        assert!(!super::parse("L('X', 'Bool')").expect("a name").line);
        assert!(!super::parse("K('X', 2, value)").expect("a name").line);
    }

    #[test]
    fn an_expression_names_value_and_none_of_the_names_dual_input_gives_a_script() {
        for (text, word) in [
            ("K('X', state.y * value)", "`state`"),
            ("K('X', (write(L('Y'), 1), value))", "`write()`"),
            ("K('X', (expect(1), value))", "`expect()`"),
            ("K('X', (wait('1 frame'), value))", "`wait()`"),
            ("K('X', L('Y') + value)", "`L()`"),
            ("K('X', 2 * 3)", "doesn't use `value`"),
            ("K('X', [...state])", "`state`"),
            ("L('X', `${state.y}` + value)", "`state`"),
        ] {
            let p = super::parse(text).unwrap_or_else(|e| panic!("{text}: {}", e.0));
            assert!(p.line, "{text}");
            let [(_, problem)] = p.problems.as_slice() else {
                panic!("{text}: {:?}", p.problems);
            };
            assert!(problem.contains(word), "{text}: {problem}");
        }
        let p = super::parse("K('X', Math.state + value.write)").expect("a name");
        assert!(p.problems.is_empty(), "a property isn't a variable");
        let p = super::parse("K('X', 1, Math.round(value))").expect("a name");
        assert!(p.problems.is_empty());
    }

    #[test]
    fn a_problem_sits_where_its_expression_starts() {
        let p = super::parse(" K('X', 1, state.y)").expect("a name");
        assert_eq!(p.problems.first().map(|(at, _)| *at), Some(11));
    }

    #[test]
    fn a_variable_takes_its_unit_before_its_value_and_no_number_in_its_place() {
        for text in [
            "A('X', value * 100)",
            "A('X', value * 100, 'Percent')",
            "L('X', 5)",
            "L('X', 'Bool', 5)",
            "H('X', value)",
            "K('X', value, value)",
            "instrument('G', value)",
        ] {
            assert!(parse(text).is_err(), "{text}");
        }
        let Err(NotAName(message)) = parse("K('X', Math.round(value)") else {
            panic!("an unclosed call should fail");
        };
        assert!(message.contains("needs a comma or `)`"), "{message}");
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
    fn a_fallback_is_one_value_of_its_reads_kind_after_an_instrument_alone() {
        let text = parse("instrument('wt-ifd_1', 'tab.value.title', 'string') . fallback ( '' )")
            .expect("a name");
        assert!(matches!(
            text,
            Name::Instrument { text: true, fallback: Some(Fallback::Text(ref t)), .. } if t.is_empty()
        ));
        let number = parse("instrument('KNS81', 'selected.index').fallback(-1)").expect("a name");
        assert!(matches!(
            number,
            Name::Instrument { text: false, fallback: Some(Fallback::Number(n)), .. } if n == -1.0
        ));
        let plain = parse("instrument('KNS81', 'selected.index')").expect("a name");
        assert!(matches!(plain, Name::Instrument { fallback: None, .. }));
        for (written, says) in [
            (
                "instrument('K', 'a', 'string').fallback(0)",
                "takes one text",
            ),
            ("instrument('K', 'a').fallback('')", "takes one number"),
            ("instrument('K', 'a').fallback()", "takes one number"),
            ("instrument('K', 'a').fallback(1, 2)", "takes one number"),
            ("instrument('K', 'a').fallback(value)", "takes one number"),
            (
                "instrument('K', 'a', 'string').fallback('a' + 'b')",
                "takes one text",
            ),
            ("instrument('K', 'a').orEmpty()", "no other method"),
            ("L('X').fallback(0)", "only after `instrument()`"),
            ("K('X').repeat(2)", "takes no method"),
            ("instrument('K', 'a').", "has more after"),
            ("instrument('K', 'a').fallback", "has more after"),
            (
                "instrument('K', 'a').fallback(0).fallback(1)",
                "has more after",
            ),
        ] {
            let Err(NotAName(message)) = parse(written) else {
                panic!("{written} should fail");
            };
            assert!(message.contains(says), "{written}: {message}");
        }
    }

    #[test]
    fn a_name_read_from_its_text_writes_again_with_each_text_in_the_quotes_it_takes() {
        let name = read_name("K(\"X\", 2, value)").expect("a name");
        assert_eq!(name.to_string(), "K('X', 2, value)");
        assert_eq!(
            read_name("L('it\\'s')").expect("a name").to_string(),
            "L(\"it's\")"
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
