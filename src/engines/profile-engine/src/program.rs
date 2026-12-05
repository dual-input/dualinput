//! The TypeScript program the builder checks a profile's write functions with. Each write
//! function runs on every aircraft whose variants it applies to, and fails on one where it reads
//! an entry that aircraft doesn't load, so it's checked against each set of variants an aircraft
//! can carry (record/areas/profiles/02-units.md, "The profile engine").
//!
//! A profile's patterns can make hundreds of those sets, and a function's check turns only on the
//! entries it reads, which most functions find the same on every set. So each function gets a
//! check file for each way what it reads differs across its sets, declaring only what it reads: a
//! made-up family of 25 overlapping paths in one folder checks each of its 116 functions once,
//! across the 334 sets an aircraft of it can carry (record/areas/profiles/log.md, 2026-12-05).
//!
//! profile-build's driver.js finds the scripts as the values of a file's top-level constants,
//! the only declarations here with a value, to refuse a script that declares a name Dual Input
//! gives every script, so change both together.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::check::{Checked, Script};
use crate::format::{Profile, Read};
use crate::report::{Diagnostic, Place, Report};
use crate::variants::Scope;

pub struct Program {
    /// The level's declarations, the scripts' whole world, since TypeScript checks with `noLib`.
    pub declarations: ProgramFile,
    /// The files the language service holds, each declaring the whole of `state` for one set of
    /// variants an aircraft can carry, each key with its entry's name, which completion shows,
    /// and holding each script whose first set it is: named by the set's IDs joined with `+`, as
    /// `ifd+basic.ts`, or `module.ts` for a module read on its own, which has none.
    pub files: Vec<ProgramFile>,
    /// The files TypeScript checks the scripts in, each holding one script and the part of
    /// `state` it reads on the sets the file stands for.
    pub checks: Vec<ProgramFile>,
    /// Each write function's source, in the order `Compiled` hands them back.
    pub scripts: Vec<String>,
    /// The constant that holds each event entry's script, whose script can't name `expect`,
    /// since an event has no reading to wait for; driver.js refuses it there.
    pub events: Vec<String>,
    /// Where each script's text starts in the YAML.
    places: Vec<Place>,
    /// Where each script sits in `files`.
    spots: Vec<Spot>,
    /// Where each script sits in `checks`.
    checked: Vec<Spot>,
    profile_file: String,
    many_variants: bool,
}

impl Program {
    /// Where a script's text starts in the YAML, for an error the builder finds in it after
    /// TypeScript, such as syntax QuickJS-ng can't parse.
    pub fn script_place(&self, index: usize) -> Option<&Place> {
        self.places.get(index)
    }

    /// Where a place in the YAML that's inside a script sits in the language service's files.
    /// A place on a script's line before its text, as on `write:`, sits in none.
    pub fn to_program(&self, at: &Place) -> Vec<ProgramPlace> {
        self.spots
            .iter()
            .filter(|s| {
                s.at.file == at.file
                    && at.line >= s.at.line
                    && at.line < s.at.line + s.lines
                    && (s.block || at.line > s.at.line || at.column >= s.at.column)
            })
            .map(|s| {
                let mut column = if s.block || at.line == s.at.line {
                    at.column.saturating_sub(s.at.column)
                } else {
                    at.column.saturating_sub(1)
                };
                if at.line == s.at.line {
                    column += s.prefix;
                }
                ProgramPlace {
                    file: s.file.clone(),
                    line: s.first + (at.line - s.at.line),
                    column,
                }
            })
            .collect()
    }

    /// Where a place in one of the language service's files sits in the YAML, if it's inside a
    /// script.
    pub fn to_yaml(&self, at: &ProgramPlace) -> Option<Place> {
        spot(&self.spots, &at.file, at.line).map(|s| yaml(s, at))
    }
}

/// The script that holds a line of a program file, of `spots`.
fn spot<'s>(spots: &'s [Spot], file: &str, line: usize) -> Option<&'s Spot> {
    spots
        .iter()
        .find(|s| s.file == file && line >= s.first && line < s.first + s.lines)
}

/// A place in one of the program's files, as TypeScript counts it: the file's name, and its line
/// and column from 0.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProgramPlace {
    pub file: String,
    pub line: usize,
    pub column: usize,
}

#[derive(Clone, Debug)]
pub struct ProgramFile {
    pub name: String,
    pub text: String,
}

/// Where one script sits in a file of the program, and where its text starts in the YAML.
struct Spot {
    file: String,
    /// The sets of variants the file stands for, as an error names each, as `ifd + basic`.
    sets: Vec<String>,
    /// Its first line in the file, from 0.
    first: usize,
    lines: usize,
    at: Place,
    block: bool,
    /// How many columns of the program come before the script's text on its first line: none for
    /// a write function, which starts a line, and the wrapping function's for a write line.
    prefix: usize,
}

/// One of TypeScript's diagnostics, in the program's files, lines and columns from 0, or the
/// builder's own on a script.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct TypeError {
    pub file: String,
    pub line: usize,
    pub column: usize,
    /// The code the report gives it: TypeScript's, as `TS2339`, or the builder's, as
    /// `reserved-name`.
    pub code: String,
    pub message: String,
}

/// Each write function compiled to JavaScript, in the order of `Program::scripts`.
#[derive(Clone, Debug, Default)]
pub struct Compiled {
    pub scripts: Vec<String>,
}

/// How the program lays out its check files.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Layout {
    /// A file for each script and each way what it reads differs across its sets.
    Reads,
    /// A file for each set of variants, holding every script that applies there with the whole
    /// of `state`, the layout a check by each set takes, against which tests compare `Reads`.
    Sets,
}

pub(crate) fn program(
    checked: &Checked,
    profile_file: &str,
    declarations: String,
    level: u32,
    layout: Layout,
) -> Program {
    let p = &checked.profile;
    // A module read on its own has no variants, so its one file declares every entry. A profile
    // gets a file for each set of variants an aircraft can carry, rather than one for each
    // variant, since an `aerial_advertising` function that reads an entry imported for
    // `[basic, -ifd]` runs on the IFD's aerial advertising preset too, which lacks it. Which
    // entries load turns on the set alone, so two aircraft of one set, which the checks keep apart
    // by how each variant covers them, share one file.
    let mut sets: Vec<Option<Vec<String>>> = Vec::new();
    let mut seen: Vec<Vec<String>> = Vec::new();
    for w in &checked.witnesses {
        let ids: Vec<String> = w.ids().into_iter().map(String::from).collect();
        let mut sorted = ids.clone();
        sorted.sort();
        if !seen.contains(&sorted) {
            seen.push(sorted);
            sets.push(Some(ids));
        }
    }
    if sets.is_empty() {
        sets.push(None);
    }
    let names: Vec<(String, String)> = sets
        .iter()
        .map(|set| match set {
            Some(ids) => (format!("{}.ts", ids.join("+")), ids.join(" + ")),
            None => ("module.ts".to_string(), String::new()),
        })
        .collect();
    let applies = |set: &Option<Vec<String>>, scope: &Scope| {
        set.as_ref().is_none_or(|ids| scope.applies(ids))
    };
    // Which state entries an aircraft of each set loads.
    let loads: Vec<Vec<bool>> = sets
        .iter()
        .map(|set| p.state.iter().map(|e| applies(set, &e.variants)).collect())
        .collect();
    let (count, loading) = (p.state.len(), &loads);
    let on = move |set: usize| (0..count).filter(move |&i| loading[set][i]);
    let wrapped: Vec<Wrapped> = checked.scripts.iter().map(|s| wrap(p, s)).collect();
    let mut files = Vec::new();
    let mut spots = Vec::new();
    let mut checks = Vec::new();
    let mut checked_spots = Vec::new();
    // The language service's files: a script sits in the file of the first set it applies on,
    // which is the one an editor's request inside it asks.
    let first: Vec<Option<usize>> = wrapped
        .iter()
        .map(|w| (0..sets.len()).find(|&set| applies(&sets[set], w.scope)))
        .collect();
    for (set, (name, label)) in names.iter().enumerate() {
        let mine: Vec<&Wrapped> = wrapped
            .iter()
            .zip(&first)
            .filter(|(_, f)| **f == Some(set))
            .map(|(w, _)| w)
            .collect();
        if mine.is_empty() && layout == Layout::Reads {
            continue;
        }
        let mut text = state(p, on(set), true);
        for w in &mine {
            spots.push(w.add(&mut text, name, vec![label.clone()]));
        }
        files.push(ProgramFile {
            name: name.clone(),
            text,
        });
    }
    match layout {
        Layout::Reads => {
            let index: BTreeMap<&str, usize> = p
                .state
                .iter()
                .enumerate()
                .map(|(i, e)| (e.key.as_str(), i))
                .collect();
            for (n, w) in wrapped.iter().enumerate() {
                let reads = state_reads(&w.script.text.text);
                // Each way what the script reads differs, with the sets it reads it on.
                let mut views: Vec<(Vec<usize>, Vec<String>)> = Vec::new();
                for set in (0..sets.len()).filter(|&set| applies(&sets[set], w.scope)) {
                    let found: Option<Vec<usize>> = reads.as_ref().and_then(|keys| {
                        keys.iter()
                            .map(|k| index.get(k.as_str()).copied().filter(|&i| loads[set][i]))
                            .collect()
                    });
                    // Where it reads `state` whole, or reads an entry the set lacks, its check
                    // takes the whole of the set's `state`, since TypeScript's error then
                    // prints `state`'s type and suggests a key it holds.
                    let mut view = found.unwrap_or_else(|| on(set).collect());
                    view.sort_unstable();
                    match views.iter_mut().find(|(v, _)| *v == view) {
                        Some((_, labels)) => labels.push(names[set].1.clone()),
                        None => views.push((view, vec![names[set].1.clone()])),
                    }
                }
                for (k, (view, labels)) in views.into_iter().enumerate() {
                    let name = format!("script-{n}-{k}.ts");
                    let mut text = state(p, view.into_iter(), false);
                    checked_spots.push(w.add(&mut text, &name, labels));
                    checks.push(ProgramFile { name, text });
                }
            }
        }
        Layout::Sets => {
            for (set, (name, label)) in names.iter().enumerate() {
                let mut text = state(p, on(set), true);
                for w in wrapped.iter().filter(|w| applies(&sets[set], w.scope)) {
                    checked_spots.push(w.add(&mut text, name, vec![label.clone()]));
                }
                checks.push(ProgramFile {
                    name: name.clone(),
                    text,
                });
            }
        }
    }
    Program {
        declarations: ProgramFile {
            name: format!("level-{level}.d.ts"),
            text: declarations,
        },
        files,
        checks,
        scripts: checked
            .scripts
            .iter()
            .map(|s| s.text.text.clone())
            .collect(),
        events: checked
            .scripts
            .iter()
            .filter(|s| s.event)
            .map(|s| format!("write_{}", p.events[s.entry].key))
            .collect(),
        places: checked
            .scripts
            .iter()
            .map(|s| s.text.content.clone())
            .collect(),
        spots,
        checked: checked_spots,
        profile_file: profile_file.to_string(),
        many_variants: sets.len() > 1,
    }
}

/// A script with what wraps it in the program: the constant that holds it, of its entry's type.
struct Wrapped<'c> {
    script: &'c Script,
    scope: &'c Scope,
    key: &'c str,
    /// Its entry's value's type, as `number`.
    t: &'static str,
}

fn wrap<'c>(p: &'c Profile, script: &'c Script) -> Wrapped<'c> {
    let (key, scope, t) = if script.event {
        let e = &p.events[script.entry];
        (&e.key, &e.variants, "number")
    } else {
        let e = &p.state[script.entry];
        (&e.key, &e.variants, value_type(&e.read))
    };
    Wrapped {
        script,
        scope,
        key,
        t,
    }
}

impl Wrapped<'_> {
    /// Adds the script's constant to `text`, the file `file` holds, which stands for the sets
    /// `sets`, and gives where it sits.
    fn add(&self, text: &mut String, file: &str, sets: Vec<String>) -> Spot {
        let (key, t, script) = (self.key, self.t, self.script);
        if script.line {
            // A write line is the call `write()` hands the engine, on one line of the program
            // after the function that wraps it, so a place in the line is the same place in the
            // program, `prefix` columns along. `Script::add` in
            // src/engines/sync-engine/src/script.rs wraps it the same way to run it, so change
            // both together.
            let prefix = format!("const write_{key} = (value: {t}) => write(");
            let first = text.lines().count();
            let body = script.text.text.trim();
            text.push_str(&format!("{prefix}{body});\n"));
            return Spot {
                file: file.to_string(),
                sets,
                first,
                lines: body.split('\n').count(),
                at: script.text.content.clone(),
                block: script.text.block,
                prefix: prefix.chars().count(),
            };
        }
        let param = if script.event {
            "(value?: number) => void".to_string()
        } else {
            format!("(value: {t}) => void")
        };
        text.push_str(&format!("const write_{key}: {param} = (\n"));
        let first = text.lines().count();
        let body = script.text.text.trim_end_matches('\n');
        text.push_str(body);
        text.push_str("\n);\n");
        Spot {
            file: file.to_string(),
            sets,
            first,
            lines: body.split('\n').count(),
            at: script.text.content.clone(),
            block: script.text.block,
            prefix: 0,
        }
    }
}

/// A file's start, which declares `state` with the state entries `entries`, each key with its
/// entry's name as its doc comment when `named`, which TypeScript's completion and hovers show
/// beside the key. A file with an export is a module, so each file's `state` and constants stay
/// its own.
fn state(p: &Profile, entries: impl Iterator<Item = usize>, named: bool) -> String {
    let mut text = String::from("export {};\ndeclare const state: {\n");
    for e in entries.map(|i| &p.state[i]) {
        if named {
            text.push_str(&format!("  /** {} */\n", doc(&e.name)));
        }
        text.push_str(&format!("  readonly {}: {};\n", e.key, value_type(&e.read)));
    }
    text.push_str("};\n");
    text
}

/// The keys a script reads as `state.<key>`, each once, or none where it names `state` any other
/// way, as `state[key]` or `{ ...state }`, which only the whole of `state` checks. It reads the
/// text as written, so a `state` in a comment or a string counts too, which costs a check but
/// never misses a read; and a read it missed would still fail, since its check file declares only
/// the keys found.
fn state_reads(script: &str) -> Option<Vec<String>> {
    let c: Vec<char> = script.chars().collect();
    let word = |x: char| x.is_alphanumeric() || x == '_' || x == '$';
    let state: Vec<char> = "state".chars().collect();
    let mut keys = Vec::new();
    let mut i = 0;
    while i + state.len() <= c.len() {
        let end = i + state.len();
        if c[i..end] != state[..]
            || (i > 0 && word(c[i - 1]))
            || c.get(end).is_some_and(|&x| word(x))
        {
            i += 1;
            continue;
        }
        // `x.state` and `x?.state` name another object's property, and `...state` spreads the
        // whole of it.
        let dots = c[..i]
            .iter()
            .rev()
            .skip_while(|x| x.is_whitespace())
            .take_while(|&&x| x == '.')
            .count();
        match dots {
            0 => {}
            1 => {
                i = end;
                continue;
            }
            _ => return None,
        }
        let mut j = end;
        let skip = |j: &mut usize| {
            while c.get(*j).is_some_and(|x| x.is_whitespace()) {
                *j += 1;
            }
        };
        skip(&mut j);
        if c.get(j) == Some(&'?') && c.get(j + 1) == Some(&'.') {
            j += 2;
        } else if c.get(j) == Some(&'.') {
            j += 1;
        } else {
            return None;
        }
        skip(&mut j);
        let from = j;
        while c.get(j).is_some_and(|&x| word(x)) {
            j += 1;
        }
        if from == j {
            return None;
        }
        keys.push(c[from..j].iter().collect::<String>());
        i = j;
    }
    keys.sort();
    keys.dedup();
    Some(keys)
}

/// A name as a doc comment's text, with a `*/` in it written `*\/`, so it can't end the comment,
/// which Markdown, as an editor shows the comment, reads as `*/`.
fn doc(name: &str) -> String {
    name.replace("*/", "*\\/")
}

/// The type a state entry's value has in `state`, from what it reads.
fn value_type(read: &Read) -> &'static str {
    if read.holds_text() {
        "string"
    } else {
        "number"
    }
}

/// A place inside `spot`'s script in the YAML. A block's lines start at its indentation, which
/// the program leaves out, as does the first line of any other script. A place in the function
/// that wraps a write line, such as TypeScript's error on its `write()`, is the line's start.
fn yaml(spot: &Spot, at: &ProgramPlace) -> Place {
    let line = spot.at.line + (at.line - spot.first);
    let column = if at.line == spot.first {
        spot.at.column + at.column.saturating_sub(spot.prefix)
    } else if spot.block {
        spot.at.column + at.column
    } else {
        at.column + 1
    };
    Place::new(&spot.at.file, line, column)
}

/// TypeScript's errors on the check files at the YAML's lines and columns. An error every set
/// of variants shares shows once, naming the sets only when the profile has several. A reserved
/// name is refused on every set alike, since it turns on no set's entries, so its error names
/// none.
pub(crate) fn place(program: &Program, found: &[TypeError]) -> Report {
    let mut grouped: BTreeMap<(Place, String, String), Vec<String>> = BTreeMap::new();
    for e in found {
        let at = ProgramPlace {
            file: e.file.clone(),
            line: e.line,
            column: e.column,
        };
        let (at, sets) = match spot(&program.checked, &e.file, e.line) {
            Some(s) => (yaml(s, &at), s.sets.clone()),
            // An error outside any script, as on the constant that wraps one, names the sets
            // its file stands for.
            None => (
                Place::new(&program.profile_file, 1, 1),
                match program.checked.iter().find(|s| s.file == e.file) {
                    Some(s) => s.sets.clone(),
                    None => vec![e.file.trim_end_matches(".ts").replace('+', " + ")],
                },
            ),
        };
        grouped
            .entry((at, e.code.clone(), e.message.clone()))
            .or_default()
            .extend(sets);
    }
    let mut report = Report::default();
    for ((at, code, message), mut variants) in grouped {
        variants.sort();
        variants.dedup();
        let message = if program.many_variants && code.starts_with("TS") {
            format!("{message} (on {})", variants.join(", "))
        } else {
            message
        };
        report.push(Diagnostic::error(at, &code, message));
    }
    report.sort();
    report
}

/// The profile with each write function's compiled JavaScript in place of its source.
pub(crate) fn with_compiled(checked: &Checked, compiled: &Compiled) -> Profile {
    let mut profile = checked.profile.clone();
    for (script, js) in checked.scripts.iter().zip(&compiled.scripts) {
        let write = if script.event {
            &mut profile.events[script.entry].write
        } else {
            &mut profile.state[script.entry].write
        };
        *write = if script.line {
            crate::format::Write::Line(js.trim().to_string())
        } else {
            crate::format::Write::Function(js.clone())
        };
    }
    profile
}
