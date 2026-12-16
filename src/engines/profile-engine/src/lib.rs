//! The profile engine: the profile format, its checker, its levels, and a bundle's bytes,
//! which the core, the builder, and the profile extension's language server all share, so a
//! profile CI publishes is one the core loads (record/areas/profiles/01-format-and-delivery.md,
//! record/areas/profiles/02-units.md).
//!
//! It reads no file: whoever runs it hands it the files' bytes, and it runs no TypeScript,
//! which `profile-build` does, so the core links this crate alone.
//!
//! An editor reads what it knows of the format from here rather than knowing it twice: a file's
//! tree with each node's place, in `tree`; the fields each place takes, with the names and words
//! each field takes, in `fields`; the units a name reads in, in `units`; the top-level keys'
//! order, in `LAYOUT`; and where a script's
//! text sits in the program TypeScript checks, through `Program`
//! (record/areas/profiles/03-the-extension.md).

mod blocks;
mod bundle;
mod check;
mod conflict;
pub mod features;
mod format;
mod index;
mod levels;
mod names;
mod notes;
mod program;
mod report;
mod source;
pub mod tree;
pub mod units;
mod variants;

pub use blocks::{Field, LAYOUT, Table, Taken, fields, taken, taken_keys};
pub use bundle::{hash, plain, single_quoted};
pub use check::{is_entry_key, is_variant_id};
pub use conflict::{Clash, clashes};
pub use format::{
    Aircraft, Count, EventEntry, Owner, Pace, PilotNotes, Profile, ProfileStatus, Read, Resolved,
    StateEntry, Steps, Variant, Write,
};
pub use index::{
    Contribution, Index, IndexBundle, IndexModule, IndexProfile, Person, Shown, covers,
};
pub use levels::{Schema, declarations, schema};
pub use names::{
    Allowed, Arg, Call, Fallback, KeyValue, Name, component_name_problem, component_path_problem,
    count_in_k_name, in_expression, js_quoted, key_names, name_requoted, read_name,
    scope_in_l_name, sent_name_problem,
};
pub use notes::{
    NoteBlock, NoteSpan, blocks as note_blocks, next_item as next_note_item,
    written as notes_written,
};
pub use program::{Compiled, Program, ProgramFile, ProgramPlace, TypeError};
pub use report::{Diagnostic, Place, Report, Severity};
pub use source::{
    Files, Source, module_file, module_import, module_source, nearest_module, partial_source,
    source,
};
pub use variants::{
    Carried, Covering, Scope, applies, carried, covers_path, paths_overlap, plain_variant_item,
    variant_item,
};

use check::{File, Mode};

/// The highest level of the format this build reads. A release that adds a block, a field, a
/// name call, or a method on the chain raises it by 1, and levels only add, so a core runs
/// every bundle at its level and below (record/areas/profiles/01-format-and-delivery.md,
/// "Levels"). The profiles' CI, in dual-input/profiles, reads this line at each release's tag to
/// publish with that release's builder, as tools/lib/levels.ts does, so keep its path and its form.
pub const LEVEL: u32 = 1;

/// The name a bundle's diagnostics carry as their file.
const BUNDLE: &str = "bundle.yaml";

/// Reads a bundle, checked against `level`'s fields, with no type check, since the builder ran
/// that on the bundle's source.
pub fn read(bundle: &[u8], level: u32) -> Result<Profile, Report> {
    let text = std::str::from_utf8(bundle).map_err(|_| {
        one(Diagnostic::error(
            Place::new(BUNDLE, 1, 1),
            "yaml",
            "A bundle is UTF-8 text",
        ))
    })?;
    let root = tree::parse(BUNDLE, text).map_err(|diagnostics| Report { diagnostics })?;
    let files = [File {
        root: &root,
        module: false,
        brought: source::Brought {
            every: true,
            imports: Vec::new(),
        },
    }];
    let (checked, report) = check::check(&files, level, Mode::Bundle);
    if report.has_errors() {
        return Err(report);
    }
    Ok(checked.profile)
}

fn one(d: Diagnostic) -> Report {
    Report {
        diagnostics: vec![d],
    }
}

fn checked(source: &Source, level: u32) -> (check::Checked, Report) {
    let files: Vec<File> = source
        .files
        .iter()
        .zip(source::brought(source))
        .enumerate()
        .map(|(i, (f, brought))| File {
            root: &f.root,
            module: i > 0 || source.module,
            brought,
        })
        .collect();
    check::check(&files, level, Mode::Source)
}

/// Every check but the type check, at `level`.
pub fn check(source: &Source, level: u32) -> Report {
    checked(source, level).1
}

/// The level's declarations, and every script, for TypeScript.
pub fn program(source: &Source, level: u32) -> Program {
    laid_out(source, level, program::Layout::Reads)
}

/// The program with a check file for each set of variants an aircraft can carry, each holding
/// every script that applies there with the whole of `state`, which profile-build's tests check
/// `program`'s errors against.
#[doc(hidden)]
pub fn program_per_set(source: &Source, level: u32) -> Program {
    laid_out(source, level, program::Layout::Sets)
}

fn laid_out(source: &Source, level: u32, layout: program::Layout) -> Program {
    let (checked, _) = checked(source, level);
    let file = &source.files[0].path;
    program::program(&checked, file, declarations(level), level, layout)
}

/// TypeScript's errors, at the YAML's lines and columns.
pub fn place(program: &Program, found: &[TypeError]) -> Report {
    program::place(program, found)
}

/// The bundle's bytes, with each write function's compiled JavaScript in place of its source.
pub fn write(source: &Source, compiled: &Compiled) -> Vec<u8> {
    let (checked, _) = checked(source, LEVEL);
    bundle::emit(&program::with_compiled(&checked, compiled))
}
