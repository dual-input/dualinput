//! Notes for pilots: the `notes` block and an entry's `notes`, checked at their places, written
//! into a bundle and read back as their authors wrote them, and given to an aircraft with those of
//! the entries it has.

use std::collections::BTreeMap;

use profile_engine::{
    Compiled, Files, LEVEL, NoteBlock, PilotNotes, Profile, Report, Schema, Severity, check,
    program, read, schema, source, write,
};
use serde_json::Value;

struct Tree(BTreeMap<String, String>);

impl Files for Tree {
    fn read(&self, path: &str) -> Option<Vec<u8>> {
        self.0.get(path).map(|t| t.clone().into_bytes())
    }
}

fn tree(files: &[(&str, &str)]) -> Tree {
    Tree(
        files
            .iter()
            .map(|(p, t)| (p.to_string(), t.to_string()))
            .collect(),
    )
}

const HEAD: &str =
    "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    basic: x\n    g1000: y\n";

fn checked(files: &[(&str, &str)]) -> Report {
    source(&tree(files), "p.yaml").map_or_else(|r| r, |s| check(&s, LEVEL))
}

/// The profile its bundle reads back as.
fn built(files: &[(&str, &str)]) -> Profile {
    let s = source(&tree(files), "p.yaml").expect("loads");
    let report = check(&s, LEVEL);
    assert!(!report.has_errors(), "{report}");
    let compiled = Compiled {
        scripts: program(&s, LEVEL).scripts,
    };
    let bytes = write(&s, &compiled);
    read(&bytes, LEVEL).unwrap_or_else(|r| panic!("{r}\n{}", String::from_utf8_lossy(&bytes)))
}

/// Notes as their words alone, a list's items each on a line of their own.
fn words(blocks: &[NoteBlock]) -> Vec<String> {
    let mut out = Vec::new();
    for block in blocks {
        let lines = match block {
            NoteBlock::Paragraph(spans) => vec![spans],
            NoteBlock::Bullets(items) | NoteBlock::Numbers { items, .. } => items.iter().collect(),
        };
        out.extend(
            lines
                .iter()
                .map(|spans| spans.iter().map(|s| s.text.as_str()).collect::<String>()),
        );
    }
    out
}

fn entries(notes: &PilotNotes) -> Vec<(&str, Vec<String>)> {
    notes
        .entries
        .iter()
        .map(|(name, blocks)| (name.as_str(), words(blocks)))
        .collect()
}

#[test]
fn notes_come_back_from_a_bundle_as_their_author_wrote_them() {
    let profile = format!(
        "{HEAD}notes: |\n  Set the **failure rate** to 0: it's \"random\".\n\n  - One\n  - Two # not a comment\nstate:\n  a:\n    name: A\n    notes: |\n      First.\n\n      Second.\n    read: L('A')\n    write: none\n"
    );
    let p = built(&[("p.yaml", &profile)]);
    assert_eq!(
        p.notes.as_deref(),
        Some("Set the **failure rate** to 0: it's \"random\".\n\n- One\n- Two # not a comment")
    );
    assert_eq!(p.state[0].notes.as_deref(), Some("First.\n\nSecond."));
}

/// Each aircraft lists the notes of the entries it has, a module's with the profile's own, and the
/// text above them is the same for all.
#[test]
fn an_aircraft_reads_the_text_and_its_own_entries_notes() {
    let profile = format!(
        "{HEAD}import:\n  - gns:\n      variants: basic\nnotes: Hello\nstate:\n  beacon:\n    name: Beacon\n    notes: Blinks\n    on: K('TOGGLE_BEACON_LIGHTS')\n    write: K('TOGGLE_BEACON_LIGHTS')\n  mfd:\n    name: MFD\n    notes: One page each\n    read: L('A')\n    write: none\n    variants: g1000\n  quiet:\n    name: Quiet\n    read: L('B')\n    write: none\n"
    );
    let gns = "maker: M\nname: GNS\nstate:\n  gns_range:\n    name: GNS range\n    notes: Zooms alone\n    read: L('C')\n    write: none\n";
    let p = built(&[("p.yaml", &profile), ("modules/gns.yaml", gns)]);
    let of = |aircraft: &str| p.pilot_notes(aircraft).expect("notes");
    assert_eq!(words(&of("x").text), ["Hello"]);
    assert_eq!(
        entries(&of("x")),
        [
            ("GNS range", vec!["Zooms alone".to_string()]),
            ("Beacon", vec!["Blinks".to_string()]),
        ]
    );
    assert_eq!(
        entries(&of("y")),
        [
            ("MFD", vec!["One page each".to_string()]),
            ("Beacon", vec!["Blinks".to_string()]),
        ]
    );
}

#[test]
fn a_profile_with_no_notes_for_an_aircraft_gives_it_none() {
    let profile = format!(
        "{HEAD}state:\n  mfd:\n    name: MFD\n    notes: One page each\n    read: L('A')\n    write: none\n    variants: g1000\n"
    );
    let p = built(&[("p.yaml", &profile)]);
    assert_eq!(p.pilot_notes("x"), None);
    assert!(p.pilot_notes("y").is_some());
}

/// Home asks the last aircraft's profile about the next one until the next one's is read.
#[test]
fn an_aircraft_the_profile_doesnt_cover_gets_none_of_its_notes() {
    let profile = format!(
        "{HEAD}notes: Hello\nstate:\n  a:\n    name: A\n    notes: One page each\n    read: L('A')\n    write: none\n"
    );
    let p = built(&[("p.yaml", &profile)]);
    assert!(p.pilot_notes("x").is_some());
    assert_eq!(p.pilot_notes("z"), None);
}

/// What the notes don't take is a warning, at its place in the file, since a pilot still reads it as
/// it's typed, so it never stops a build.
#[test]
fn what_notes_dont_take_is_a_warning_at_its_place() {
    let profile = format!(
        "{HEAD}notes: |\n  # Before you fly\n  See [this](https://x.y)\nstate:\n  a:\n    name: A\n    notes: go **now\n    read: L('A')\n    write: none\n"
    );
    let report = checked(&[("p.yaml", &profile)]);
    assert!(!report.has_errors(), "{report}");
    let found: Vec<_> = report
        .diagnostics
        .iter()
        .map(|d| (d.severity, d.code.as_str(), d.at.line, d.at.column))
        .collect();
    let warning = |line, column| (Severity::Warning, "notes-markup", line, column);
    assert_eq!(found, [warning(9, 3), warning(10, 7), warning(14, 15)]);
}

#[test]
fn notes_yaml_joins_the_lines_of_are_told_to_be_a_literal_block() {
    for notes in [
        "notes: >\n  - a\n  - b\n",
        "notes:\n  First.\n\n  Second.\n",
        "notes: First.\n\n  Second.\n",
        "notes: 'First.\n\n  Second.'\n",
    ] {
        let report = checked(&[("p.yaml", &format!("{HEAD}{notes}"))]);
        let [d] = report.diagnostics.as_slice() else {
            panic!("one warning for {notes:?}: {report}");
        };
        assert_eq!(d.severity, Severity::Warning);
        assert!(d.message.contains("`notes: |`"), "{}", d.message);
    }
    for notes in [
        "notes: One line\n\n# A comment\nstate:\n",
        "notes:\n  One line\n\nstate:\n",
        "notes: 'One line' # A comment\n\nstate:\n",
        "notes: |\n  First.\n\n  Second.\nstate:\n",
    ] {
        let rest = "  a:\n    name: A\n    read: L('A')\n    write: none\n";
        let report = checked(&[(
            "p.yaml",
            &format!(
                "{HEAD}{notes}{}",
                if notes.ends_with("state:\n") {
                    rest
                } else {
                    ""
                }
            ),
        )]);
        assert!(report.diagnostics.is_empty(), "{notes:?}: {report}");
    }
}

/// An author who writes the list straight under `notes:` has written a YAML list, which the error
/// says how to turn into text.
#[test]
fn a_list_under_notes_says_to_write_a_block() {
    let report = checked(&[("p.yaml", &format!("{HEAD}notes:\n  - a\n  - b\n"))]);
    let [d] = report.diagnostics.as_slice() else {
        panic!("one error: {report}");
    };
    assert_eq!((d.code.as_str(), d.at.line), ("type", 9));
    assert!(d.message.contains("write `notes: |`"), "{}", d.message);
}

#[test]
fn a_module_holds_no_notes_block_of_its_own() {
    let profile = format!("{HEAD}import: gns\n");
    let report = checked(&[
        ("p.yaml", profile.as_str()),
        ("modules/gns.yaml", "maker: M\nname: GNS\nnotes: Hello\n"),
    ]);
    let codes: Vec<&str> = report.errors().map(|d| d.code.as_str()).collect();
    assert_eq!(codes, ["module-only"], "{report}");
    for (file, has) in [(Schema::Profile, true), (Schema::Module, false)] {
        let s: Value = serde_json::from_str(&schema(LEVEL, file)).expect("JSON");
        assert_eq!(s["properties"]["notes"].is_object(), has);
    }
}
