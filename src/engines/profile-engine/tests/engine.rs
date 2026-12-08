//! The profile engine's checks, each at its place, and a bundle written and read back.

use std::collections::BTreeMap;

use profile_engine::{
    Compiled, Fallback, Files, LEVEL, Name, Owner, Pace, Place, ProfileStatus, ProgramPlace, Read,
    Severity, Write, check, program, program_per_set, read, source, write,
};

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

const BARON: &str = "\
maker: M
name: Black Square Baron
status: experimental
authors: Dual Input
aircraft:
  variants:
    base: bksq-aircraft-baronpro
    press: bksq-aircraft-baronpropress
  pace: 2 frames
import: radio
state:
  mixture_1:
    name: Left mixture
    notes: 'Full rich: the lever at its top'
    read: L('BKSQ_MixtureLeverPosition_1')
    write: L('BKSQ_MixtureLeverPosition_1')
    owner: pilot_flying
    variants: press
  heading_bug:
    name: Heading bug
    read: A('AUTOPILOT HEADING LOCK DIR', 'Degrees')
    write:
      inc: K('HEADING_BUG_INC')
      dec: K('HEADING_BUG_DEC')
      wrap: true
      range: [0, 359]
  fuel_pump:
    name: Fuel pump
    read: L('SWITCH_FUEL_PUMP_1_1')
    write: |
      (value) => {
        write(L('SWITCH_FUEL_PUMP_1_1'), value)

        write(H('FUEL'))
      }


  fcu_heading:
    name: FCU heading
    default: 0
    read:
      inc: K('SOME_AC_HDG_INC')
      dec: K('SOME_AC_HDG_DEC')
      wrap: true
      range: [0, 359]
    write:
      inc: K('SOME_AC_HDG_INC')
      dec: K('SOME_AC_HDG_DEC')
  ap_master:
    name: Autopilot master
    notes: Its button is on the yoke
    on: K('AP_MASTER')
    write: K('AP_MASTER')
    ignore: K('TOGGLE_FLIGHT_DIRECTOR')
";

const RADIO: &str = "\
maker: Radio Maker
name: Radio
authors: Someone else
state:
  com_1:
    name: COM 1
    read: A('COM ACTIVE FREQUENCY:1', 'MHz')
    write: K('COM_RADIO_SET_HZ', value)
";

fn baron() -> Tree {
    tree(&[
        ("aircraft/bksq-baronpro.yaml", BARON),
        ("modules/radio.yaml", RADIO),
    ])
}

#[test]
fn a_profile_and_its_module_check_with_nothing_to_report() {
    let s = source(&baron(), "aircraft/bksq-baronpro.yaml").expect("the files load");
    assert_eq!(
        s.paths(),
        ["aircraft/bksq-baronpro.yaml", "modules/radio.yaml"]
    );
    let report = check(&s, LEVEL);
    assert!(report.diagnostics.is_empty(), "{report}");
}

/// A `B()` with its own value goes where a write sends the name alone, as the C172's pitot cover
/// needs (record/areas/profiles/log.md, 2026-11-27), and a bundle keeps the value.
#[test]
fn a_b_with_its_own_value_loads_in_a_toggle_an_inc_and_a_dec() {
    let yaml = "\
maker: M
name: C
status: experimental
aircraft:
  variants:
    a: x
state:
  pitot_cover:
    name: Pitot cover
    read: A('COVER ON:2', 'Bool')
    write:
      toggle: B('UNKNOWN_COVER_PITOT_Set', 1)
  knob:
    name: Knob
    read: L('KNOB')
    write:
      inc: B('KNOB_Inc', 1)
      dec: B('KNOB_Dec', 1)
      wrap: false
";
    let s = source(&tree(&[("p.yaml", yaml)]), "p.yaml").expect("loads");
    let report = check(&s, LEVEL);
    assert!(report.diagnostics.is_empty(), "{report}");
    let p = read(&write(&s, &compiled(&s)), LEVEL).expect("reads");
    let cover = p
        .state
        .iter()
        .find(|e| e.key == "pitot_cover")
        .expect("the cover's entry");
    assert_eq!(
        cover.write,
        Write::Toggle(Name::B {
            name: "UNKNOWN_COVER_PITOT_Set".into(),
            value: Some(1.0),
        })
    );
}

/// The builder compiles each script; here each script stands for its own JavaScript.
fn compiled(s: &profile_engine::Source) -> Compiled {
    Compiled {
        scripts: program(s, LEVEL).scripts,
    }
}

#[test]
fn a_bundle_written_and_read_back_gives_the_profile_it_was_written_from() {
    let s = source(&baron(), "aircraft/bksq-baronpro.yaml").expect("the files load");
    let bytes = write(&s, &compiled(&s));
    let text = String::from_utf8(bytes.clone()).expect("UTF-8");
    assert!(!text.contains("import"), "{text}");
    assert!(!text.contains('\r'));
    let p = read(&bytes, LEVEL).unwrap_or_else(|r| panic!("{r}\n{text}"));

    assert_eq!(p.name, "Black Square Baron");
    assert_eq!(p.status, ProfileStatus::Experimental);
    assert_eq!(p.authors.as_deref(), Some("Dual Input"));
    assert_eq!(
        p.state[0].notes.as_deref(),
        Some("Full rich: the lever at its top")
    );
    assert_eq!(p.state[1].notes, None);
    assert_eq!(
        p.events[0].notes.as_deref(),
        Some("Its button is on the yoke")
    );
    let keys: Vec<&str> = p.state.iter().map(|e| e.key.as_str()).collect();
    assert_eq!(
        keys,
        [
            "mixture_1",
            "heading_bug",
            "fuel_pump",
            "fcu_heading",
            "com_1"
        ]
    );
    assert_eq!(p.state[0].owner, Owner::PilotFlying);
    assert_eq!(p.state[0].variants.lists(), [vec!["press".to_string()]]);
    let Write::Function(js) = &p.state[2].write else {
        panic!("a function")
    };
    assert_eq!(
        js,
        "(value) => {\n  write(L('SWITCH_FUEL_PUMP_1_1'), value)\n\n  write(H('FUEL'))\n}\n"
    );
    let Read::Count(count) = &p.state[3].read else {
        panic!("a count")
    };
    assert_eq!(
        (count.default, count.wrap, count.range),
        (0.0, true, (0.0, 359.0))
    );
    let Write::Name(Name::K { values, .. }) = &p.state[4].write else {
        panic!("a K: event")
    };
    assert_eq!(values, &[profile_engine::Arg::Value]);

    // A bundle is a profile with nothing to merge, so with its variants under a source's key it
    // loads as a source of its own, and written again, with its JavaScript as the compiled
    // scripts, it gives the same bytes.
    let text = String::from_utf8(bytes.clone())
        .expect("UTF-8")
        .replace("    only:\n", "    variants:\n");
    let again = source(&tree(&[("b.yaml", &text)]), "b.yaml").expect("a bundle loads");
    assert_eq!(write(&again, &compiled(&again)), bytes);
}

#[test]
fn a_script_with_blank_lines_at_its_end_or_none_comes_back_the_same() {
    for (block, text) in [
        ("|-", "(value) => write(L('X'), value)"),
        ("|", "(value) => write(L('X'), value)\n"),
        ("|+", "(value) => write(L('X'), value)\n\n\n"),
        ("|2", "  (value) => write(L('X'), value)\n"),
    ] {
        let body: String = text
            .trim_end_matches('\n')
            .split('\n')
            .map(|l| format!("      {l}\n"))
            .collect();
        let trailing = "\n".repeat(text.len() - text.trim_end_matches('\n').len());
        let yaml = format!(
            "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nstate:\n  x:\n    name: X\n    read: L('X')\n    write: {block}\n{body}{}",
            if trailing.len() > 1 {
                &trailing[1..]
            } else {
                ""
            }
        );
        let s = source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads");
        let bytes = write(&s, &compiled(&s));
        let p = read(&bytes, LEVEL).unwrap_or_else(|r| panic!("{r}"));
        let Write::Function(js) = &p.state[0].write else {
            panic!("a function")
        };
        assert_eq!(js, text, "{block}");
    }
}

/// An entry's kind comes from its fields, so one with neither `read` nor `on` names both, and
/// one with both names the conflict.
#[test]
fn an_entry_without_read_or_on_names_both_and_one_with_both_is_an_error() {
    let head = "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\n";
    let message = |body: &str, code: &str| {
        let yaml = format!("{head}state:\n  x:\n    name: X\n{body}");
        let report = check(
            &source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads"),
            LEVEL,
        );
        report
            .errors()
            .find(|d| d.code == code)
            .unwrap_or_else(|| panic!("{code} in {report}"))
            .message
            .clone()
    };
    assert_eq!(
        message("    write: L('X')\n", "required"),
        "`x` needs `read` (or `on`, for an event)"
    );
    assert_eq!(message("    on: K('X')\n", "required"), "`x` needs `write`");
    assert!(
        message(
            "    read: L('X')\n    on: K('X')\n    write: L('X')\n",
            "entry-kind"
        )
        .contains("both `read` and `on`")
    );
}

/// A tolerance is a positive number on a state entry that reads a number, and a bundle keeps it
/// (record/areas/sync/05-units.md, the note of stage 25b).
#[test]
fn a_tolerance_loads_on_a_read_of_a_number_and_fails_anywhere_else() {
    let head = "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nstate:\n  x:\n    name: X\n";
    let report = |body: &str| {
        let yaml = format!("{head}{body}");
        check(
            &source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads"),
            LEVEL,
        )
    };
    let number = "    read: A('GYRO DRIFT ERROR:0', 'Degrees')\n    tolerance: 0.5\n    write: K('GYRO_DRIFT_SET')\n";
    let r = report(number);
    assert!(r.diagnostics.is_empty(), "{r}");
    let yaml = format!("{head}{number}");
    let s = source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads");
    let p = read(&write(&s, &compiled(&s)), LEVEL).unwrap_or_else(|r| panic!("{r}"));
    assert_eq!(p.state[0].tolerance, Some(0.5));
    for (body, code) in [
        (
            "    read: L('X')\n    tolerance: 0\n    write: L('X')\n",
            "tolerance",
        ),
        (
            "    read: L('X')\n    tolerance: -1\n    write: L('X')\n",
            "tolerance",
        ),
        (
            "    read: L('X')\n    tolerance: half\n    write: L('X')\n",
            "type",
        ),
        (
            "    on: K('X')\n    tolerance: 0.5\n    write: K('X')\n",
            "unknown-field",
        ),
        (
            "    read: A('TITLE', 'string')\n    tolerance: 0.5\n    write: none\n",
            "tolerance",
        ),
        (
            "    default: 0\n    read:\n      inc: K('I')\n      wrap: false\n      range: [0, 9]\n    tolerance: 0.5\n    write: none\n",
            "tolerance",
        ),
    ] {
        let r = report(body);
        let found = r
            .errors()
            .find(|d| d.code == code)
            .unwrap_or_else(|| panic!("{code} in {r}\n{body}"));
        assert!(found.message.contains("`tolerance`"), "{}", found.message);
    }
}

/// Each error a profile's own blocks can have, at the line and column of what's wrong.
#[test]
fn each_error_is_reported_at_its_place_with_its_code() {
    let head = "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\n    b: y\n";
    let entry = |rest: &str| format!("state:\n  x:\n    name: X\n{rest}");
    for (body, code, line, column) in [
        ("unknown: 1\n".to_string(), "unknown-block", 8, 1),
        (
            entry("    read: L('X')\n    write: L('X')\n    colour: red\n"),
            "unknown-field",
            13,
            5,
        ),
        ("state:\n  X:\n    name: X\n".to_string(), "key-form", 9, 3),
        (entry("    read: L('X')\n"), "required", 9, 3),
        (
            "state:\n  x:\n    name: 5\n    read: L('X')\n    write: L('X')\n".to_string(),
            "type",
            10,
            11,
        ),
        (
            "state:\n  x:\n    name: \"\"\n    read: L('X')\n    write: L('X')\n".to_string(),
            "type",
            10,
            11,
        ),
        (
            entry("    read: K('X')\n    write: K('X')\n"),
            "name-kind",
            11,
            11,
        ),
        (
            "state:\n  x:\n    name: X\n    on: A('X', 'Bool')\n    write: K('X')\n"
                .to_string(),
            "name-kind",
            11,
            9,
        ),
        (
            "state:\n  x:\n    name: X\n    on: instrument('G', 'a')\n    write: H('X')\n"
                .to_string(),
            "name-kind",
            11,
            9,
        ),
        (
            entry("    read: L('X')\n    write: instrument('G', 'a')\n"),
            "name-kind",
            12,
            12,
        ),
        (
            entry("    read: L('X')\n    write: L('X')\n    ignore: instrument('G', 'a')\n"),
            "name-kind",
            13,
            13,
        ),
        (
            entry("    read: L('X')\n    write: H('X', 'Bool')\n"),
            "name",
            12,
            12,
        ),
        (
            entry("    read: A('X')\n    write: L('X')\n"),
            "name",
            11,
            11,
        ),
        (
            entry("    read: instrument('G', 'a..b')\n    write: H('X')\n"),
            "name",
            11,
            11,
        ),
        (
            entry("    read: L('X')\n    write:\n      inc: K('I')\n      dec: K('D')\n"),
            "wrap",
            13,
            7,
        ),
        (
            entry(
                "    read: L('X')\n    write:\n      inc: K('I')\n      dec: K('D')\n      wrap: true\n",
            ),
            "range",
            13,
            7,
        ),
        (
            entry("    read: L('X')\n    wrap: true\n    write: L('X')\n"),
            "unknown-field",
            12,
            5,
        ),
        (
            entry(
                "    read:\n      inc: K('I')\n      wrap: true\n      range: [0, 9]\n    write: none\n",
            ),
            "default",
            12,
            7,
        ),
        (
            entry(
                "    default: 0\n    read:\n      inc: K('I')\n      wrap: true\n    write: none\n",
            ),
            "wrap",
            13,
            7,
        ),
        (
            entry(
                "    default: 0\n    read:\n      inc: K('I')\n      wrap: true\n      range: [0, 9]\n    write:\n      inc: K('I')\n      dec: K('D')\n      wrap: true\n",
            ),
            "wrap",
            19,
            13,
        ),
        (
            entry("    default: 0\n    read: L('X')\n    write: L('X')\n"),
            "default",
            11,
            14,
        ),
        (
            entry("    read: L('X')\n    write: L('X')\n    variants: c\n"),
            "variant-unknown",
            13,
            15,
        ),
        (
            entry(
                "    read: L('X')\n    write: L('X')\n  y:\n    name: Y\n    read: L('X')\n    write: L('Y')\n",
            ),
            "watch-twice",
            15,
            11,
        ),
        (
            entry("    read: L('X')\n    write: K('X', value, value)\n"),
            "name",
            12,
            12,
        ),
        (
            entry("    read: L('X')\n    write: L('X')\n    ignore: K('X', value)\n"),
            "value-place",
            13,
            13,
        ),
        (
            "state:\n  x:\n    name: X\n    on: K('X')\n    write: none\n".to_string(),
            "write",
            12,
            12,
        ),
        (
            "state:\n  x:\n    name: X\n    on: K('X')\n    write:\n      toggle: K('X')\n"
                .to_string(),
            "write",
            13,
            7,
        ),
        (
            "state:\n  x:\n    name: X\n    on: K('X')\n    write:\n      inc: K('I')\n      dec: K('D')\n"
                .to_string(),
            "write",
            13,
            7,
        ),
        (
            entry(
                "    read: L('X')\n    write:\n      inc: K('I')\n      dec: K('D')\n      wrap: false\n      pace: 2 frams\n",
            ),
            "pace",
            16,
            13,
        ),
        (
            entry("    read: L('X')\n    write:\n      toggle: L('X')\n"),
            "name-kind",
            13,
            15,
        ),
        (
            entry("    read: B('X', 1)\n    write: B('X_Set')\n"),
            "own-value",
            11,
            11,
        ),
        (
            entry("    read: L('X')\n    write: B('X_Set', 1)\n"),
            "own-value",
            12,
            12,
        ),
        (
            entry("    read: L('X')\n    write: L('X')\n    ignore: B('X', 1)\n"),
            "own-value",
            13,
            13,
        ),
        (
            entry(
                "    default: 0\n    read:\n      inc: B('I', 1)\n      dec: K('D')\n      wrap: false\n    write: none\n",
            ),
            "own-value",
            13,
            12,
        ),
        (
            "state:\n  x:\n    name: X\n    read: L('X')\n    write: L('X')\n  y:\n    name: Y\n    on: H('Y')\n    write: B('Y_Set', 1)\n"
                .to_string(),
            "own-value",
            16,
            12,
        ),
        (
            entry("    read: L('X')\n    write:\n      toggle: B('X_Set', 1, 2)\n"),
            "name",
            13,
            15,
        ),
        (
            entry("    read: L('X')\n    write: B('X=1_Set')\n"),
            "sent-name",
            12,
            12,
        ),
        (
            entry("    read: L('X')\n    write:\n      toggle: H('X Y')\n"),
            "sent-name",
            13,
            15,
        ),
        (
            entry(
                "    read: L('X')\n    write:\n      inc: K('A(B)')\n      dec: K('D')\n      wrap: false\n",
            ),
            "sent-name",
            13,
            12,
        ),
        (
            entry("    read: L('X')\n    write: L('X')\n    owner: captain\n"),
            "owner",
            13,
            12,
        ),
        (
            "state:\n  x:\n    name: X\n    read: L('X')\n    on: K('X')\n    write: L('X')\n"
                .to_string(),
            "entry-kind",
            12,
            5,
        ),
        (
            "state:\n  x:\n    name: X\n    on: K('X')\n    write: K('X')\n    owner: shared\n"
                .to_string(),
            "unknown-field",
            13,
            5,
        ),
        ("import: none\n".to_string(), "module-missing", 8, 9),
    ] {
        let yaml = format!("{head}{body}");
        let report = match source(&tree(&[("p.yaml", &yaml)]), "p.yaml") {
            Ok(s) => check(&s, LEVEL),
            Err(r) => r,
        };
        let found = report
            .diagnostics
            .iter()
            .find(|d| d.code == code && d.severity == Severity::Error);
        assert!(
            found.is_some_and(
                |d| (d.at.file.as_str(), d.at.line, d.at.column) == ("p.yaml", line, column)
            ),
            "expected {code} at {line}:{column} in:\n{yaml}\ngot:\n{report}"
        );
    }
}

/// Our module writes a sent event's name into calculator code, so a name a profile sends keeps to
/// the characters the module takes, among them the brackets of the C172 Classic's
/// `AS87_FREQUENCY_MHZ_[UID]`, while a name it only watches is the sim's own spelling and takes
/// any.
#[test]
fn a_sent_name_keeps_to_the_modules_characters_and_a_watched_one_takes_any() {
    let report = check(
        &source(
            &tree(&[(
                "p.yaml",
                "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nstate:\n  adf:\n    name: ADF\n    read: B('AS87_FREQUENCY_MHZ_[UID]')\n    write: B('AS87_FREQUENCY_MHZ_[UID]_Set')\n  x:\n    name: X\n    on: H('X Y=1')\n    write: H('X')\n    ignore: K('A B')\n",
            )]),
            "p.yaml",
        )
        .expect("loads"),
        LEVEL,
    );
    assert_eq!(report.errors().count(), 0, "{report}");
    // Completion puts `K('')` in a sent field, so an empty name's error says what's missing.
    let empty = check(
        &source(
            &tree(&[(
                "p.yaml",
                "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nstate:\n  x:\n    name: X\n    read: L('X')\n    write:\n      toggle: K('')\n",
            )]),
            "p.yaml",
        )
        .expect("loads"),
        LEVEL,
    );
    let error = empty
        .errors()
        .find(|d| d.code == "sent-name")
        .unwrap_or_else(|| panic!("no sent-name in:\n{empty}"));
    assert_eq!(error.message, "`K('')` names no event");
}

/// The diagnostic `code` in `report`, by its file, line, and column.
fn place_of<'a>(report: &'a profile_engine::Report, code: &str) -> (&'a str, usize, usize) {
    let d = report
        .diagnostics
        .iter()
        .find(|d| d.code == code)
        .unwrap_or_else(|| panic!("no {code} in:\n{report}"));
    (d.at.file.as_str(), d.at.line, d.at.column)
}

#[test]
fn a_variants_path_is_written_with_slashes() {
    let report = check(
        &source(
            &tree(&[(
                "p.yaml",
                "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\\y\n",
            )]),
            "p.yaml",
        )
        .expect("loads"),
        LEVEL,
    );
    assert_eq!(place_of(&report, "variant-path"), ("p.yaml", 6, 8));
}

#[test]
fn a_variants_id_starts_with_a_letter_or_underscore() {
    let report = check(
        &source(
            &tree(&[(
                "p.yaml",
                "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a320_cfm: x\n    320x: y\n",
            )]),
            "p.yaml",
        )
        .expect("loads"),
        LEVEL,
    );
    assert_eq!(place_of(&report, "key-form"), ("p.yaml", 7, 5));
    assert_eq!(report.errors().count(), 1, "{report}");
    for id in ["a320_cfm", "_g1000", "a-b_2", "A320"] {
        assert!(profile_engine::is_variant_id(id), "{id}");
    }
    for id in ["", "320x", "737", "passenger skis", "a:b", "café"] {
        assert!(!profile_engine::is_variant_id(id), "{id}");
    }
}

/// A formatter places each line by its key, so an entry, a seat, or a variant keyed by one of the
/// format's own keys would go elsewhere (record/areas/profiles/03-the-extension.md's note of
/// 2026-11-29).
#[test]
fn an_item_keyed_by_one_of_the_formats_own_keys_fails_and_says_where_it_goes() {
    let yaml = "\
maker: M
name: A
status: complete
aircraft:
  variants:
    pace: x
    a: y
state:
  name:
    name: N
    read: L('X')
    write: none
  toggle:
    name: T
    read: L('Y')
    write: none
  seats:
    name: S
    read: L('Z')
    write: none
  battery:
    name: Battery
    read: L('B')
    write: none
seats:
  eye:
    name: E
    hip: [0, 0, 0]
    knees: [0, 0]
    feet: [0, 0]
    eye: [0, 0]
";
    let report = check(
        &source(&tree(&[("p.yaml", yaml)]), "p.yaml").expect("loads"),
        LEVEL,
    );
    let taken: Vec<(usize, &str)> = report
        .diagnostics
        .iter()
        .filter(|d| d.code == "key-taken")
        .map(|d| (d.at.line, d.message.as_str()))
        .collect();
    let lines: Vec<usize> = taken.iter().map(|(l, _)| *l).collect();
    assert_eq!(lines, [6, 9, 13, 17, 26], "{report}");
    assert_eq!(report.errors().count(), 5, "{report}");
    for (n, part) in [
        "`pace` can't be a variant's ID: it's a field of `aircraft`",
        "`name` can't be an entry's key: it's a field of an entry, which a formatter puts under the entry above it",
        "`toggle` can't be an entry's key: it's a key of a write's or a count's map",
        "`seats` can't be an entry's key: it's a top-level key, which a formatter puts at column 0",
        "`eye` can't be a seat's key: it's a field of a seat",
    ]
    .iter()
    .enumerate()
    {
        assert!(taken[n].1.starts_with(part), "{}", taken[n].1);
    }
}

#[test]
fn a_pace_written_as_40_ms_or_2_frame_reads_as_40ms_and_2_frames() {
    let yaml = "\
maker: M
name: A
status: complete
aircraft:
  variants:
    a: x
  pace: 40 ms
state:
  knob:
    name: Knob
    read: L('KNOB')
    write:
      inc: K('KNOB_INC')
      dec: K('KNOB_DEC')
      wrap: false
      pace: 2 frame
";
    let s = source(&tree(&[("p.yaml", yaml)]), "p.yaml").expect("loads");
    let report = check(&s, LEVEL);
    assert!(report.diagnostics.is_empty(), "{report}");
    let p = read(&write(&s, &compiled(&s)), LEVEL).expect("reads");
    assert_eq!(p.aircraft.pace, Some(Pace::Ms(40)));
    let Write::Steps(steps) = &p.state[0].write else {
        panic!("a stepping write")
    };
    assert_eq!(steps.pace, Some(Pace::Frames(2)));
}

#[test]
fn a_profile_needs_a_maker_a_name_and_a_status_and_a_module_a_maker_or_null_and_a_name() {
    let codes = |files: &[(&str, &str)]| -> Vec<String> {
        let report = check(&source(&tree(files), "p.yaml").expect("loads"), LEVEL);
        report.errors().map(|d| d.code.clone()).collect()
    };
    let head = "aircraft:\n  variants:\n    a: x\n";
    assert_eq!(
        codes(&[("p.yaml", head)]),
        ["required", "required", "required"]
    );
    assert_eq!(
        codes(&[("p.yaml", &format!("maker: M\nname: A\n{head}"))]),
        ["required"]
    );
    assert_eq!(
        codes(&[(
            "p.yaml",
            &format!("maker: M\nstatus: stable\nname: A\n{head}")
        )]),
        ["status"]
    );
    let importing = |module: &str| {
        codes(&[
            (
                "p.yaml",
                &format!("maker: M\nname: A\nstatus: complete\nimport: m\n{head}"),
            ),
            ("modules/m.yaml", module),
        ])
    };
    assert_eq!(importing("authors: X\n"), ["required", "required"]);
    assert_eq!(
        importing("maker: N\nname: M\nstatus: complete\n"),
        ["module-only"]
    );
    // A module with no maker says so with the word `none`, never YAML's null.
    assert!(importing("maker: none\nname: Fuel\n").is_empty());
    assert_eq!(importing("maker: null\nname: Fuel\n"), ["type"]);
    assert_eq!(
        codes(&[(
            "p.yaml",
            &format!("maker: null\nname: A\nstatus: complete\n{head}")
        )]),
        ["type"]
    );
}

/// Every entry takes `notes`, and none takes `description`, so one word names an entry's notes
/// (record/areas/interface/decisions.md, "The profile format gains a name, a status, and an
/// entry's notes").
#[test]
fn every_entry_takes_notes_and_none_takes_a_description() {
    let report = |field: &str, kind: &str| {
        let yaml = format!(
            "{HEAD}state:\n  x:\n    name: X\n    {field}: Press it once\n    {kind}\n    write: K('X')\n"
        );
        check(
            &source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads"),
            LEVEL,
        )
    };
    for kind in ["read: L('X')", "on: K('X')"] {
        let noted = report("notes", kind);
        assert!(noted.diagnostics.is_empty(), "{kind}\n{noted}");
        let described = report("description", kind);
        assert_eq!(
            place_of(&described, "unknown-field"),
            ("p.yaml", 10, 5),
            "{kind}"
        );
    }
}

#[test]
fn a_key_defined_in_a_profile_and_its_module_and_a_module_with_variants_fail_in_the_module() {
    let files = tree(&[
        (
            "p.yaml",
            "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nimport: [m]\nstate:\n  x:\n    name: X\n    read: L('X')\n    write: L('X')\n",
        ),
        (
            "modules/m.yaml",
            "maker: M\nname: M\nstate:\n  x:\n    name: X\n    read: L('Y')\n    write: L('Y')\n    variants: a\n",
        ),
    ]);
    let report = check(&source(&files, "p.yaml").expect("loads"), LEVEL);
    let codes: Vec<&str> = report.errors().map(|d| d.code.as_str()).collect();
    assert_eq!(codes, ["key-twice", "module-only"], "{report}");
    assert_eq!(place_of(&report, "key-twice"), ("modules/m.yaml", 4, 3));
    assert_eq!(place_of(&report, "module-only"), ("modules/m.yaml", 8, 5));
}

#[test]
fn an_import_cycle_fails_at_the_import_that_closes_it() {
    let files = tree(&[
        (
            "p.yaml",
            "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nimport: m\n",
        ),
        ("modules/m.yaml", "import: n\n"),
        ("modules/n.yaml", "import: m\n"),
    ]);
    let report = source(&files, "p.yaml").err().expect("a cycle");
    assert_eq!(place_of(&report, "import-cycle"), ("modules/n.yaml", 1, 9));
}

/// A missing module's error names the module the import most likely meant: one with the same
/// file's name in another folder, as for an import written with `modules/` before its path, or
/// one a letter or two off it.
#[test]
fn a_missing_modules_error_names_the_nearest_module() {
    struct Listed(Tree);
    impl Files for Listed {
        fn read(&self, path: &str) -> Option<Vec<u8>> {
            self.0.read(path)
        }
        fn modules(&self) -> Vec<String> {
            // In the order a folder lists them, a module in a subfolder first.
            vec![
                "archive/asobo_transponder_as76c".into(),
                "asobo_transponder_as76c".into(),
                "garmin/gns-430".into(),
            ]
        }
    }
    let message = |import: &str| {
        let files = Listed(tree(&[(
            "p.yaml",
            &format!(
                "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nimport:\n  - {import}\n"
            ),
        )]));
        let report = source(&files, "p.yaml").err().expect("a missing module");
        assert_eq!(place_of(&report, "module-missing"), ("p.yaml", 8, 5));
        report.diagnostics[0].message.clone()
    };
    assert_eq!(
        message("asobo_transponder_as76"),
        "There's no module `asobo_transponder_as76`, since profiles/modules/asobo_transponder_as76.yaml doesn't exist. The nearest is `asobo_transponder_as76c`"
    );
    assert!(
        message("modules/asobo_transponder_as76c")
            .ends_with("The nearest is `asobo_transponder_as76c`")
    );
    assert!(message("gns-430").ends_with("The nearest is `garmin/gns-430`"));
    assert!(message("kfc-150").ends_with("doesn't exist"));
}

/// A missing module's error names no module that imports it on the way there, which would make
/// a cycle.
#[test]
fn a_missing_modules_nearest_is_never_one_that_imports_it() {
    struct Listed(Tree);
    impl Files for Listed {
        fn read(&self, path: &str) -> Option<Vec<u8>> {
            self.0.read(path)
        }
        fn modules(&self) -> Vec<String> {
            vec!["garmin/gns-430".into()]
        }
    }
    let files = Listed(tree(&[
        (
            "p.yaml",
            "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nimport: garmin/gns-430\n",
        ),
        ("modules/garmin/gns-430.yaml", "import: gns-430\n"),
    ]));
    let report = source(&files, "p.yaml").err().expect("a missing module");
    assert_eq!(
        place_of(&report, "module-missing"),
        ("modules/garmin/gns-430.yaml", 1, 9)
    );
    assert!(
        report.diagnostics[0].message.ends_with("doesn't exist"),
        "{report}"
    );
}

/// An editor checks the rest of a profile while one of its imports is missing, though the
/// profile still fails to load.
#[test]
fn a_partial_source_holds_every_file_that_reads() {
    let files = tree(&[
        (
            "p.yaml",
            "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nimport:\n  - gone\n  - m\n",
        ),
        (
            "modules/m.yaml",
            "state:\n  x:\n    name: X\n    read: L('X')\n    write: L('X')\n",
        ),
    ]);
    let (found, report) = profile_engine::partial_source(&files, "p.yaml", false);
    assert_eq!(
        found.expect("the profile reads").paths(),
        ["p.yaml", "modules/m.yaml"]
    );
    assert_eq!(place_of(&report, "module-missing"), ("p.yaml", 8, 5));
    assert!(source(&files, "p.yaml").is_err());
    let (found, _) = profile_engine::partial_source(&files, "gone.yaml", false);
    assert!(found.is_none());
}

#[test]
fn a_module_imported_twice_in_one_file_is_a_warning() {
    let files = tree(&[
        (
            "p.yaml",
            "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nimport:\n  - m\n  - m\n",
        ),
        (
            "modules/m.yaml",
            "maker: M\nname: M\nstate:\n  x:\n    name: X\n    read: L('X')\n    write: L('X')\n",
        ),
    ]);
    let report = check(&source(&files, "p.yaml").expect("loads"), LEVEL);
    assert!(!report.has_errors(), "{report}");
    assert_eq!(place_of(&report, "import-twice"), ("p.yaml", 9, 5));
}

#[test]
fn an_ignore_on_a_watched_variable_is_a_warning() {
    let yaml = "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nstate:\n  x:\n    name: X\n    read: L('X')\n    write: L('X')\n  y:\n    name: Y\n    read: L('Y')\n    write: L('Y')\n    ignore: L('X')\n";
    let report = check(
        &source(&tree(&[("p.yaml", yaml)]), "p.yaml").expect("loads"),
        LEVEL,
    );
    assert!(!report.has_errors(), "{report}");
    assert_eq!(report.diagnostics[0].severity, Severity::Warning);
    assert_eq!(place_of(&report, "ignore-watched"), ("p.yaml", 16, 13));
}

#[test]
fn a_unit_a_letter_off_one_the_sdk_lists_is_a_warning_at_the_unit_and_one_off_none_is_not() {
    let yaml = |unit: &str| {
        format!(
            "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nstate:\n  x:\n    name: X\n    read: A('PLANE ALTITUDE', '{unit}')\n    write: none\n"
        )
    };
    let checked = |unit: &str| {
        check(
            &source(&tree(&[("p.yaml", &yaml(unit))]), "p.yaml").expect("loads"),
            LEVEL,
        )
    };
    let report = checked("Feeet");
    assert!(!report.has_errors(), "{report}");
    assert_eq!(report.diagnostics[0].severity, Severity::Warning);
    assert_eq!(place_of(&report, "unit-spelling"), ("p.yaml", 10, 32));
    assert!(report.diagnostics[0].message.contains("`Feet`"), "{report}");
    for unit in [
        "Feet",
        "feet",
        "ft",
        "Feet per second",
        "Feet per minute",
        "Inches per second",
    ] {
        assert!(
            checked(unit).diagnostics.is_empty(),
            "{unit}: {}",
            checked(unit)
        );
    }
    // An empty unit, as the call's blank leaves it, is a missing one rather than a typo.
    let empty = checked("");
    assert!(empty.has_errors(), "{empty}");
    assert!(
        empty
            .diagnostics
            .iter()
            .any(|d| d.message.contains("takes a unit every time")),
        "{empty}"
    );
    assert!(
        empty.diagnostics.iter().all(|d| d.code != "unit-spelling"),
        "{empty}"
    );
}

#[test]
fn a_bundle_has_no_import() {
    let report = read(
        b"maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nimport: m\n",
        LEVEL,
    )
    .expect_err("an error");
    assert_eq!(place_of(&report, "import"), ("bundle.yaml", 7, 1));
}
/// The fuel pump's function reads no entry, so one check stands for both variants, and the
/// language service holds it in its first variant's file, which declares that variant's entries.
#[test]
fn a_script_that_reads_no_entry_is_checked_once_for_every_set() {
    let s = source(&baron(), "aircraft/bksq-baronpro.yaml").expect("loads");
    let p = program(&s, LEVEL);
    let names: Vec<&str> = p.files.iter().map(|f| f.name.as_str()).collect();
    assert_eq!(names, ["base.ts"]);
    assert!(!p.files[0].text.contains("mixture_1"));
    assert_eq!(p.checks.len(), 1);
    let check = &p.checks[0].text;
    assert!(
        check.starts_with("export {};\ndeclare const state: {\n};\n"),
        "{check}"
    );
    assert!(check.contains("const write_fuel_pump: (value: number) => void = ("));
    let per_set = program_per_set(&s, LEVEL);
    let names: Vec<&str> = per_set.checks.iter().map(|f| f.name.as_str()).collect();
    assert_eq!(names, ["base.ts", "press.ts"]);
    assert!(
        per_set.checks[1]
            .text
            .contains("readonly mixture_1: number;")
    );
}

/// A profile of one variant whose entries are `entries`, under `state:`.
fn one_variant(entries: &str) -> String {
    format!(
        "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nstate:\n{entries}"
    )
}

#[test]
fn a_write_line_with_an_expression_loads_as_a_line_and_a_script() {
    let yaml = one_variant(
        "  altimeter:\n    name: Altimeter\n    read: A('KOHLSMAN SETTING MB:0', 'Millibars')\n    write: K('KOHLSMAN_SET', Math.round(value * 16), 0)\n  cover:\n    name: Cover\n    read: A('COVER ON:2', 'Bool')\n    write: K('COVER_SET', 2)\n",
    );
    let s = source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads");
    let report = check(&s, LEVEL);
    assert!(!report.has_errors(), "{report}");
    let p = program(&s, LEVEL);
    assert_eq!(p.scripts, ["K('KOHLSMAN_SET', Math.round(value * 16), 0)"]);
    let line = "const write_altimeter = (value: number) => write(K('KOHLSMAN_SET', Math.round(value * 16), 0));";
    assert!(p.files[0].text.contains(line), "{}", p.files[0].text);

    let bytes = write(&s, &compiled(&s));
    let text = String::from_utf8(bytes.clone()).expect("UTF-8");
    assert!(
        text.contains("    write: K('KOHLSMAN_SET', Math.round(value * 16), 0)\n"),
        "{text}"
    );
    let back = read(&bytes, LEVEL).unwrap_or_else(|r| panic!("{r}\n{text}"));
    assert_eq!(
        back.state[0].write,
        Write::Line("K('KOHLSMAN_SET', Math.round(value * 16), 0)".into())
    );
    assert_eq!(
        back.state[1].write,
        Write::Name(Name::K {
            name: "COVER_SET".into(),
            values: vec![profile_engine::Arg::Number(2.0)]
        })
    );
}

/// YAML reads a colon followed by a space in a plain value as the start of a map, and a ternary's
/// `? 1 : 0` holds one, so such a line goes in a `|` block, which takes a name call as a line does.
#[test]
fn a_write_line_in_a_block_loads_as_a_line_and_its_bundle_reads_back() {
    let yaml = one_variant(
        "  x:\n    name: X\n    read: L('X')\n    write: |\n      L('Y', value > 0 ? 1 : 0)\n",
    );
    let s = source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads");
    let report = check(&s, LEVEL);
    assert!(!report.has_errors(), "{report}");
    let p = program(&s, LEVEL);
    assert!(
        p.files[0]
            .text
            .contains("const write_x = (value: number) => write(L('Y', value > 0 ? 1 : 0));"),
        "{}",
        p.files[0].text
    );
    // `value` sits at column 14 of line 12, in a block indented 6 spaces.
    let at = Place::new("p.yaml", 12, 14);
    assert_eq!(p.to_yaml(&p.to_program(&at)[0]), Some(at));
    let bytes = write(&s, &compiled(&s));
    let back = read(&bytes, LEVEL).unwrap_or_else(|r| panic!("{r}"));
    assert_eq!(
        back.state[0].write,
        Write::Line("L('Y', value > 0 ? 1 : 0)".into())
    );
}

/// A bundle writes an `instrument()`'s `.fallback()` as the source does, so the core that reads
/// the bundle reads the fallback too.
#[test]
fn an_instruments_fallback_loads_and_its_bundle_reads_back() {
    let yaml = one_variant(concat!(
        "  tab:\n    name: Tab\n",
        "    read: instrument('wt-ifd_1', 'view.tab.value.title', 'string').fallback('')\n",
        "    write: none\n",
        "  page:\n    name: Page\n",
        "    read: instrument('wt-ifd_1', 'view.page.index').fallback(-1)\n",
        "    write: none\n",
    ));
    let s = source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads");
    let report = check(&s, LEVEL);
    assert!(!report.has_errors(), "{report}");
    let bytes = write(&s, &compiled(&s));
    let text = String::from_utf8(bytes.clone()).expect("a bundle is UTF-8");
    assert!(
        text.contains(
            "read: instrument('wt-ifd_1', 'view.tab.value.title', 'string').fallback('')\n"
        ),
        "{text}"
    );
    let back = read(&bytes, LEVEL).unwrap_or_else(|r| panic!("{r}"));
    assert!(matches!(
        &back.state[0].read,
        Read::Name(Name::Instrument { fallback: Some(Fallback::Text(t)), .. }) if t.is_empty()
    ));
    assert!(matches!(
        &back.state[1].read,
        Read::Name(Name::Instrument { fallback: Some(Fallback::Number(n)), .. }) if *n == -1.0
    ));
}

#[test]
fn a_place_in_a_write_line_is_its_place_in_the_program_and_its_wrapper_is_the_lines_start() {
    let yaml = one_variant(
        "  altimeter:\n    name: Altimeter\n    read: A('KOHLSMAN SETTING MB:0', 'Millibars')\n    write: K('KOHLSMAN_SET', Math.round(value * 16), 0)\n",
    );
    let s = source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads");
    let p = program(&s, LEVEL);
    let file = &p.files[0];
    let (line, text) = file
        .text
        .lines()
        .enumerate()
        .find(|(_, l)| l.contains("write_altimeter"))
        .expect("the line's function");
    // `Math` sits at column 30 of the YAML's line 11, where `write: ` takes 11 columns.
    let math = text.find("Math").expect("Math");
    let at = Place::new("p.yaml", 11, 30);
    assert_eq!(
        p.to_program(&at),
        [ProgramPlace {
            file: file.name.clone(),
            line,
            column: math
        }]
    );
    assert_eq!(p.to_yaml(&p.to_program(&at)[0]), Some(at));
    let check = &p.checks[0];
    let line = check
        .text
        .lines()
        .position(|l| l.contains("write_altimeter"))
        .expect("the line's function in its check");
    let found = [profile_engine::TypeError {
        file: check.name.clone(),
        line,
        column: 0,
        code: "TS2769".into(),
        message: "No overload matches this call.".into(),
    }];
    let d = &profile_engine::place(&p, &found).diagnostics[0];
    assert_eq!((d.at.line, d.at.column), (11, 12));
}

#[test]
fn an_expression_outside_a_write_line_or_against_its_rules_fails_the_load() {
    for (entries, code, line, column) in [
        (
            "  x:\n    name: X\n    read: L('X')\n    write: K('X', state.y * value)\n",
            "line-expression",
            11,
            19,
        ),
        (
            "  x:\n    name: X\n    read: L('X')\n    write: K('X', 2 * 3)\n",
            "line-expression",
            11,
            19,
        ),
        (
            "  x:\n    name: X\n    read: L('X', value * 2)\n    write: L('X')\n",
            "value-place",
            10,
            11,
        ),
        (
            "  x:\n    name: X\n    read: L('X')\n    write:\n      toggle: K('X', value * 2)\n",
            "value-place",
            12,
            15,
        ),
        (
            "  x:\n    name: X\n    read: L('X')\n    write:\n      toggle: B('X_Set', value)\n",
            "value-place",
            12,
            15,
        ),
    ] {
        let yaml = one_variant(entries);
        let report = check(
            &source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads"),
            LEVEL,
        );
        assert_eq!(
            place_of(&report, code),
            ("p.yaml", line, column),
            "{entries}\n{report}"
        );
    }
}

/// An error in a check names the sets of variants the check stands for: both of the Baron's for
/// the fuel pump's one check, and one when each set has a check of its own.
#[test]
fn a_type_error_lands_at_its_scripts_line_and_column() {
    let s = source(&baron(), "aircraft/bksq-baronpro.yaml").expect("loads");
    let error_in = |p: &profile_engine::Program, check: usize| {
        let file = &p.checks[check];
        let line = file
            .text
            .lines()
            .position(|l| l.contains("write(H('FUEL'))"))
            .expect("the script's line");
        let found = [profile_engine::TypeError {
            file: file.name.clone(),
            line,
            column: 2,
            code: "TS2345".into(),
            message: "a mistake".into(),
        }];
        profile_engine::place(p, &found).diagnostics[0].clone()
    };
    let d = error_in(&program(&s, LEVEL), 0);
    assert_eq!(
        (d.at.file.as_str(), d.at.line, d.at.column),
        ("aircraft/bksq-baronpro.yaml", 34, 9)
    );
    assert_eq!(d.code, "TS2345");
    assert_eq!(d.message, "a mistake (on base, press)");
    let d = error_in(&program_per_set(&s, LEVEL), 1);
    assert_eq!(d.message, "a mistake (on press)");
}

#[test]
fn a_checked_profile_survives_postcard() {
    let s = source(&baron(), "aircraft/bksq-baronpro.yaml").expect("loads");
    let p = read(&write(&s, &compiled(&s)), LEVEL).expect("reads");
    let bytes = postcard::to_stdvec(&p).expect("encodes");
    let back: profile_engine::Profile = postcard::from_bytes(&bytes).expect("decodes");
    assert_eq!(back, p);
    let carried: Vec<&str> = back
        .carried("bksq-aircraft-baronpropress")
        .iter()
        .map(|c| c.id)
        .collect();
    assert_eq!(carried, ["press"]);
    assert_eq!(back.clone().resolve(vec!["base".into()]).state.len(), 4);
}

#[test]
fn a_modules_schema_leaves_out_what_only_a_profile_holds_and_requires_a_maker_and_a_name() {
    let parse = |file| -> serde_json::Value {
        serde_json::from_str(&profile_engine::schema(LEVEL, file)).expect("a schema is JSON")
    };
    let profile = parse(profile_engine::Schema::Profile);
    let module = parse(profile_engine::Schema::Module);
    assert_eq!(
        profile["required"],
        serde_json::json!(["maker", "name", "status", "aircraft"])
    );
    assert_eq!(module["required"], serde_json::json!(["maker", "name"]));
    for key in ["status", "aircraft", "seats"] {
        assert!(profile["properties"].get(key).is_some(), "{key}");
        assert!(module["properties"].get(key).is_none(), "{key}");
    }
    // An entry is a state entry or an event entry, the first and second of `oneOf`.
    let kind = |s: &serde_json::Value, at: usize| {
        s["properties"]["state"]["additionalProperties"]["oneOf"][at].clone()
    };
    let state = |s: &serde_json::Value| kind(s, 0);
    for key in ["variants", "location"] {
        assert!(state(&profile)["properties"].get(key).is_some(), "{key}");
        assert!(state(&module)["properties"].get(key).is_none(), "{key}");
    }
    assert_eq!(
        state(&profile)["required"],
        serde_json::json!(["name", "read", "write"])
    );
    // An event entry neither counts nor toggles nor steps, which the checker refuses.
    let event = kind(&profile, 1);
    assert_eq!(
        event["required"],
        serde_json::json!(["name", "on", "write"])
    );
    assert_eq!(event["properties"]["write"]["type"], "string");
    assert_eq!(event["properties"]["on"]["type"], "string");
}

#[test]
fn the_levels_files_name_every_field() {
    let schema = profile_engine::schema(LEVEL, profile_engine::Schema::Profile);
    for key in [
        "name", "status", "notes", "authors", "variants", "state", "read", "on", "toggle", "range",
        "pace",
    ] {
        assert!(schema.contains(&format!("\"{key}\"")), "{key}");
    }
    assert!(profile_engine::declarations(LEVEL).contains("declare function write("));
}

const HEAD: &str = "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\n";

/// The `quotes` errors in a profile's source, by line and column, with their messages.
fn quotes(yaml: &str) -> Vec<(usize, usize, String)> {
    let report = check(
        &source(&tree(&[("p.yaml", yaml)]), "p.yaml").expect("loads"),
        LEVEL,
    );
    report
        .errors()
        .filter(|d| d.code == "quotes")
        .map(|d| (d.at.line, d.at.column, d.message.clone()))
        .collect()
}

/// Outside a script, an author's file takes single quotes alone, and the error shows the text
/// in them (record/areas/profiles/03-the-extension.md, "Quotes").
#[test]
fn a_double_quoted_text_in_a_source_fails_with_its_single_quoted_form() {
    let yaml = format!(
        "{HEAD}state:\n  radio:\n    name: \"Radio: COM1\"\n    notes: \"Pilot's\"\n    read: L('X')\n    write: L('X')\n    variants: [\"a\"]\n"
    );
    let found = quotes(&yaml);
    let places: Vec<(usize, usize)> = found.iter().map(|(l, c, _)| (*l, *c)).collect();
    assert_eq!(places, [(9, 11), (10, 12), (13, 16)], "{found:?}");
    assert_eq!(
        found[0].2,
        "Outside a script, a profile writes text in single quotes, as `'Radio: COM1'`"
    );
    assert!(found[1].2.ends_with("as `'Pilot''s'`"), "{}", found[1].2);
}

/// A name's text takes double quotes only when it holds more single quotes than double, as a
/// script's strings do (record/areas/profiles/03-the-extension.md, "Quotes").
#[test]
fn a_name_calls_double_quoted_text_fails_at_that_text_unless_it_holds_more_single_quotes() {
    let yaml = format!(
        "{HEAD}state:\n  x:\n    name: X\n    read: A('X', \"Bool\")\n    write: K(\"it's\", value)\n  y:\n    name: Y\n    read: A(\"LINE CONNECTION ON:'BUS_1'\", 'Bool')\n    write: L('it\\'s')\n"
    );
    let found = quotes(&yaml);
    assert_eq!(found.len(), 1, "{found:?}");
    assert_eq!((found[0].0, found[0].1), (10, 18));
    assert_eq!(
        found[0].2,
        "A name's text takes single quotes, or double quotes when it holds more single quotes than double, as `A('X', 'Bool')`"
    );
}

/// An author's script takes one form, a `|` block, and a folded block, a plain script, and a
/// quoted one each fail where their text starts (record/areas/profiles/01-format-and-delivery.md,
/// "What fails a load").
#[test]
fn a_script_other_than_a_literal_block_fails_with_script_block() {
    let entry = |key: &str, write: &str| {
        format!("  {key}:\n    name: X\n    read: L('{key}')\n    write: {write}\n")
    };
    let yaml = format!(
        "{HEAD}state:\n{}{}{}{}{}",
        entry(
            "literal",
            "|\n      (value) => {\n        write(L('A'), value)\n      }"
        ),
        entry("trimmed", "|-\n      (value) => write(L('B'), value)"),
        entry(
            "folded",
            ">\n      (value) => {\n        write(L('C'), value)\n      }"
        ),
        entry("plain", "(value) =>\n      write(L('D'), value)"),
        entry("quoted", "'(value) => write(L(''E''), value)'"),
    );
    let report = check(
        &source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads"),
        LEVEL,
    );
    let found: Vec<usize> = report
        .errors()
        .filter(|d| d.code == "script-block")
        .map(|d| d.at.line)
        .collect();
    assert_eq!(found, [24, 30, 35], "{yaml}");
}

/// A test note typed in a script without its `//`, as an agent writing the file can leave one, is
/// an error that says to write it, rather than TypeScript's errors on a decorator and unknown
/// names (record/areas/profiles/03-the-extension.md's note of 2026-11-30).
#[test]
fn a_test_note_in_a_script_without_its_slashes_fails_with_test_note() {
    let yaml = format!(
        "{HEAD}state:\n  clock:\n    name: Clock\n    read: L('X')\n    write: |\n      (value) => {{\n        @test the clock steps\n        // @test and wraps\n        write(L('X'), value)\n      }}\n"
    );
    let report = check(
        &source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads"),
        LEVEL,
    );
    let found: Vec<(usize, usize, &str)> = report
        .errors()
        .map(|d| (d.at.line, d.at.column, d.message.as_str()))
        .collect();
    assert_eq!(
        found,
        [(
            13,
            9,
            "A test note in a script is a comment, so write it as `// @test …`, or format the file, which writes the `//`"
        )],
        "{yaml}"
    );
}

#[test]
fn a_script_and_a_comment_take_double_quotes() {
    let yaml = format!(
        "{HEAD}state:\n  x:\n    name: X # \"a comment\"\n    read: L('X')\n    write: |\n      (value) => write(L(\"X\"), value + \"'\".length)\n"
    );
    assert!(quotes(&yaml).is_empty());
}

/// A bundle keeps double quotes where YAML needs quotes, as the builder writes it, so the rule
/// holds an author's files alone.
#[test]
fn a_bundle_that_holds_double_quotes_reads_back() {
    let yaml =
        format!("{HEAD}state:\n  x:\n    name: 'true'\n    read: L('X')\n    write: L('X')\n");
    let s = source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads");
    let bytes = write(&s, &compiled(&s));
    let text = String::from_utf8(bytes.clone()).expect("UTF-8");
    assert!(text.contains("name: \"true\""), "{text}");
    let p = read(&bytes, LEVEL).unwrap_or_else(|r| panic!("{r}\n{text}"));
    assert_eq!(p.state[0].name, "true");
}

/// TypeScript's completion and hovers show a key's doc comment, so an author reads the entry's
/// name beside `state.battery_1`.
#[test]
fn each_key_of_state_carries_its_entrys_name_as_a_doc_comment() {
    let yaml = format!(
        "{HEAD}state:\n  battery_1:\n    name: Battery 1\n    read: L('X')\n    write: L('X')\n  odd:\n    name: Ends */ here\n    read: L('Y')\n    write: |\n      (value) => write(L('Y'), value)\n"
    );
    let s = source(&tree(&[("p.yaml", &yaml)]), "p.yaml").expect("loads");
    let p = program(&s, LEVEL);
    let text = &p.files[0].text;
    assert!(
        text.contains("  /** Battery 1 */\n  readonly battery_1: number;\n"),
        "{text}"
    );
    assert!(text.contains("/** Ends *\\/ here */"), "{text}");
    let line = p.checks[0]
        .text
        .lines()
        .position(|l| l.starts_with("(value) =>"))
        .expect("the script");
    let found = [profile_engine::TypeError {
        file: p.checks[0].name.clone(),
        line,
        column: 0,
        code: "TS2304".into(),
        message: "a mistake".into(),
    }];
    let d = &profile_engine::place(&p, &found).diagnostics[0];
    assert_eq!((d.at.line, d.at.column), (16, 7));
}

#[test]
fn a_place_in_a_script_maps_to_the_program_and_back() {
    let s = source(&baron(), "aircraft/bksq-baronpro.yaml").expect("loads");
    let p = program(&s, LEVEL);
    let at = profile_engine::Place::new("aircraft/bksq-baronpro.yaml", 34, 9);
    let in_program = p.to_program(&at);
    let files: Vec<&str> = in_program.iter().map(|q| q.file.as_str()).collect();
    assert_eq!(files, ["base.ts"]);
    let line = &p.files[0]
        .text
        .lines()
        .nth(in_program[0].line)
        .expect("a line");
    assert_eq!(&line[in_program[0].column..], "write(H('FUEL'))");
    assert_eq!(p.to_yaml(&in_program[0]), Some(at));
    let outside = profile_engine::Place::new("aircraft/bksq-baronpro.yaml", 30, 5);
    assert!(p.to_program(&outside).is_empty());
    let one_line = source(
        &tree(&[(
            "p.yaml",
            &format!("{HEAD}state:\n  x:\n    name: X\n    read: L('X')\n    write: '(value) => write(L(''X''), value)'\n"),
        )]),
        "p.yaml",
    )
    .expect("loads");
    let p = program(&one_line, LEVEL);
    assert!(
        p.to_program(&profile_engine::Place::new("p.yaml", 11, 12))
            .is_empty()
    );
    let q = p.to_program(&profile_engine::Place::new("p.yaml", 11, 15));
    assert_eq!((q[0].line, q[0].column), (6, 2));
}

/// A module that no profile imports is checked against its own entries alone, by a module's
/// rules (record/areas/profiles/03-the-extension.md, "Checks").
#[test]
fn a_module_read_on_its_own_checks_as_a_module_and_declares_its_own_entries() {
    let radio = format!(
        "{RADIO}  com_2:\n    name: COM 2\n    read: L('COM_2')\n    write: |\n      (value) => write(L('COM_2'), state.com_1)\n"
    );
    let files = tree(&[("modules/radio.yaml", &radio)]);
    let s = profile_engine::module_source(&files, "modules/radio.yaml").expect("loads");
    let report = check(&s, LEVEL);
    assert!(report.diagnostics.is_empty(), "{report}");
    let p = program(&s, LEVEL);
    let names: Vec<&str> = p.files.iter().map(|f| f.name.as_str()).collect();
    assert_eq!(names, ["module.ts"]);
    assert!(p.files[0].text.contains("readonly com_1: number;"));
    assert!(p.files[0].text.contains("readonly com_2: number;"));
    let reads = &p.checks[0].text;
    assert!(
        reads.contains("readonly com_1: number;") && !reads.contains("readonly com_2"),
        "{reads}"
    );
    let profile_only = tree(&[("modules/m.yaml", "maker: M\nname: M\nstatus: complete\n")]);
    let s = profile_engine::module_source(&profile_only, "modules/m.yaml").expect("loads");
    assert_eq!(
        place_of(&check(&s, LEVEL), "module-only"),
        ("modules/m.yaml", 3, 1)
    );
}

/// An editor offers a field's names from its table, which are the names the checker takes there.
#[test]
fn the_tables_give_each_fields_names_words_and_whether_its_required() {
    use profile_engine::{Allowed, Call, Table, fields};
    let state = fields(Table::StateEntry);
    let field = |key: &str| *state.iter().find(|f| f.key == key).expect("a field");
    assert_eq!(field("read").names, Some(Allowed::Read));
    assert!(!Allowed::Read.calls().contains(&Call::K));
    assert!(field("read").required && !field("owner").required);
    assert_eq!(field("owner").words, ["pilot_flying", "shared"]);
    assert_eq!(field("write").words, ["none"]);
    let toggle = fields(Table::Toggle);
    assert_eq!(toggle[0].names, Some(Allowed::Event));
    assert_eq!(Call::A.blank(), "A('', '')");
    assert!(profile_engine::is_entry_key("battery_1"));
    assert!(!profile_engine::is_entry_key("Battery"));
    assert_eq!(
        profile_engine::module_file("gns-430").as_deref(),
        Some("modules/gns-430.yaml")
    );
    assert_eq!(
        profile_engine::module_file("garmin/gns-430").as_deref(),
        Some("modules/garmin/gns-430.yaml")
    );
    assert_eq!(profile_engine::module_file("../aircraft/x"), None);
    assert_eq!(
        profile_engine::module_import("modules/garmin/gns-430.yaml"),
        Some("garmin/gns-430")
    );
    assert_eq!(profile_engine::module_import("aircraft/x.yaml"), None);
    assert!(profile_engine::plain("Left mixture") && !profile_engine::plain("Radio: COM1"));
}

/// A bundle that fails its level's frozen fields fails to read, as the builder's read-back and
/// a core's load both do: here, every field came in at level 1.
#[test]
fn a_bundle_using_a_field_above_its_level_fails_to_read() {
    let report = read(
        b"maker: M\nname: A\nstatus: complete\nauthors: X\naircraft:\n  variants:\n    a: x\n",
        0,
    )
    .expect_err("level 0");
    assert_eq!(place_of(&report, "above-level"), ("bundle.yaml", 1, 1));
}
