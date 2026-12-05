//! The TypeScript program the builder checks a profile's write functions with: the level's
//! declarations, and for each set of variants an aircraft can carry one file that declares
//! `state` with the entries such an aircraft loads and wraps each write function in a constant
//! of its type, so a function that reads a key some aircraft it runs on lacks fails
//! (record/areas/profiles/02-units.md, "The profile engine").
//!
//! profile-build's driver.js finds the scripts as the values of a file's top-level constants,
//! the only declarations here with a value, to refuse a script that declares a name Dual Input
//! gives every script, so change both together.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::check::Checked;
use crate::format::{Profile, Read};
use crate::report::{Diagnostic, Place, Report};
use crate::variants::{Scope, witnesses};

pub struct Program {
    /// The level's declarations, the scripts' whole world, since TypeScript checks with `noLib`.
    pub declarations: ProgramFile,
    /// One file for each set of variants an aircraft can carry, named by their IDs joined with
    /// `+`, as `ifd+basic.ts`, or one for a module read on its own, which has none.
    pub files: Vec<ProgramFile>,
    /// Each write function's source, in the order `Compiled` hands them back.
    pub scripts: Vec<String>,
    /// The constant that holds each event entry's script in a variant's file, whose script can't
    /// name `expect`, since an event has no reading to wait for; driver.js refuses it there.
    pub events: Vec<String>,
    /// Where each script's text starts in the YAML.
    places: Vec<Place>,
    spots: Vec<Spot>,
    profile_file: String,
    many_variants: bool,
}

impl Program {
    /// Where a script's text starts in the YAML, for an error the builder finds in it after
    /// TypeScript, such as syntax QuickJS-ng can't parse.
    pub fn script_place(&self, index: usize) -> Option<&Place> {
        self.places.get(index)
    }

    /// Where a place in the YAML that's inside a script sits in the program: in each file that
    /// holds the script, which is every one for a set of variants the script applies to, in the
    /// files' order.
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

    /// Where a place in one of the program's files sits in the YAML, if it's inside a script.
    pub fn to_yaml(&self, at: &ProgramPlace) -> Option<Place> {
        self.spot(&at.file, at.line).map(|s| yaml(s, at))
    }

    /// The script that holds a line of a program file.
    fn spot(&self, file: &str, line: usize) -> Option<&Spot> {
        self.spots
            .iter()
            .find(|s| s.file == file && line >= s.first && line < s.first + s.lines)
    }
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
    /// The variants of the file's aircraft, as an error names them, as `ifd + basic`.
    variant: String,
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

pub(crate) fn program(
    checked: &Checked,
    profile_file: &str,
    declarations: String,
    level: u32,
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
    let variants = p
        .aircraft
        .variants
        .iter()
        .map(|v| (v.id.as_str(), v.paths.as_slice()));
    for w in witnesses(variants) {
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
    let many_variants = sets.len() > 1;
    let mut files = Vec::new();
    let mut spots = Vec::new();
    for set in sets {
        let (name, variant) = match &set {
            Some(ids) => (format!("{}.ts", ids.join("+")), ids.join(" + ")),
            None => ("module.ts".to_string(), String::new()),
        };
        let applies = |scope: &Scope| set.as_ref().is_none_or(|ids| scope.applies(ids));
        // A file with an export is a module, so each variant's state and constants stay in
        // its own file. Each key's doc comment is its entry's name, which TypeScript's
        // completion and hovers show beside the key.
        let mut text = String::from("export {};\ndeclare const state: {\n");
        for e in p.state.iter().filter(|e| applies(&e.variants)) {
            text.push_str(&format!("  /** {} */\n", doc(&e.name)));
            text.push_str(&format!("  readonly {}: {};\n", e.key, value_type(&e.read)));
        }
        text.push_str("};\n");
        for script in &checked.scripts {
            let (key, scope, t) = if script.event {
                let e = &p.events[script.entry];
                (&e.key, &e.variants, "number")
            } else {
                let e = &p.state[script.entry];
                (&e.key, &e.variants, value_type(&e.read))
            };
            if !applies(scope) {
                continue;
            }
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
                spots.push(Spot {
                    file: name.clone(),
                    variant: variant.clone(),
                    first,
                    lines: body.split('\n').count(),
                    at: script.text.content.clone(),
                    block: script.text.block,
                    prefix: prefix.chars().count(),
                });
                continue;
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
            spots.push(Spot {
                file: name.clone(),
                variant: variant.clone(),
                first,
                lines: body.split('\n').count(),
                at: script.text.content.clone(),
                block: script.text.block,
                prefix: 0,
            });
        }
        files.push(ProgramFile { name, text });
    }
    Program {
        declarations: ProgramFile {
            name: format!("level-{level}.d.ts"),
            text: declarations,
        },
        files,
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
        profile_file: profile_file.to_string(),
        many_variants,
    }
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

/// TypeScript's errors at the YAML's lines and columns. An error every variant shares shows
/// once, naming the variants only when the profile has several. A reserved name is refused on
/// every variant alike, since it turns on no variant's entries, so its error names none.
pub(crate) fn place(program: &Program, found: &[TypeError]) -> Report {
    let mut grouped: BTreeMap<(Place, String, String), Vec<String>> = BTreeMap::new();
    for e in found {
        let at = ProgramPlace {
            file: e.file.clone(),
            line: e.line,
            column: e.column,
        };
        let (at, variant) = match program.spot(&e.file, e.line) {
            Some(s) => (yaml(s, &at), s.variant.clone()),
            None => (
                Place::new(&program.profile_file, 1, 1),
                e.file.trim_end_matches(".ts").replace('+', " + "),
            ),
        };
        grouped
            .entry((at, e.code.clone(), e.message.clone()))
            .or_default()
            .push(variant);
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
