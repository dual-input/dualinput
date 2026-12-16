//! The profile language's cases (record/areas/profiles/03-the-extension.md, "Cases"): the
//! outline, the formatter, comments, quotes, which programs check a module, completion,
//! navigation, and indentation as you type.

use std::collections::BTreeMap;

use profile_language::{
    Completion, CompletionKind, Context, Pos, Range, SymbolKind, Unformatted, Workspace, complete,
    definition, every_completions, folds, format, hover, hover_import, in_script, indent_after,
    indent_closing, programs, references, rename, symbols, test_notes,
};

const BARON: &str = include_str!("../../../../tools/test-profiles/aircraft/bksq-baronpro.yaml");

fn formatted(text: &str) -> String {
    format(text).unwrap_or_else(|e| panic!("{e:?}"))
}

/// The 1-based line of the first line holding `text`.
fn line_of(text: &str, holding: &str) -> usize {
    text.lines()
        .position(|l| l.contains(holding))
        .unwrap_or_else(|| panic!("no line holds {holding}"))
        + 1
}

#[test]
fn the_58ps_outline_holds_its_sections_subsections_and_entries_by_name() {
    let found = symbols(BARON);
    let names: Vec<&str> = found.iter().map(|s| s.name.as_str()).collect();
    assert_eq!(names, ["aircraft", "state", "seats"]);
    let entries = &found[1];
    let electrical = &entries.children[0];
    assert_eq!(
        (electrical.kind, electrical.name.as_str()),
        (SymbolKind::Section, "ELECTRICAL")
    );
    let battery = &electrical.children[0];
    assert_eq!(battery.kind, SymbolKind::StateEntry);
    assert_eq!(battery.name, "Battery");
    assert_eq!(battery.detail.as_deref(), Some("battery"));
    let breakers = electrical
        .children
        .iter()
        .find(|c| c.kind == SymbolKind::Subsection)
        .expect("a subsection");
    assert_eq!(breakers.name, "Breakers");
    assert_eq!(
        breakers.children[0].detail.as_deref(),
        Some("breaker_gear_relay")
    );
    // A section holds a feature's state entries and its event entries together.
    let autopilot = entries
        .children
        .iter()
        .find(|s| s.name == "AUTOPILOT")
        .expect("the autopilot");
    let kinds: Vec<SymbolKind> = autopilot.children.iter().map(|c| c.kind).collect();
    assert!(kinds.contains(&SymbolKind::StateEntry) && kinds.contains(&SymbolKind::EventEntry));
    let seats: Vec<&str> = found[2].children.iter().map(|s| s.name.as_str()).collect();
    assert_eq!(seats, ["Copilot", "Pilot"]);
    assert_eq!(found[0].children[0].name, "press");
    // Each heading folds, down to the last entry before the next heading at its level or above.
    let all = folds(BARON);
    for (n, line) in BARON.lines().enumerate() {
        let heading =
            line.trim_start().starts_with("# ═══") || line.trim_start().starts_with("# ──");
        if heading {
            assert!(
                all.iter().any(|f| f.start == n + 1),
                "no fold at line {}",
                n + 1
            );
        }
    }
    let lights = line_of(BARON, "# ═══ LIGHTS");
    let fold = all.iter().find(|f| f.start == lights).expect("a fold");
    assert_eq!(fold.end, line_of(BARON, "# ═══ FUEL") - 2);
}

#[test]
fn the_formatter_writes_every_rule_of_layout() {
    let out_of_layout = "state:   \r\n    # === ELECTRICAL ===\r\n\r\n    battery:\r\n        write: {toggle: B('BAT_TOGGLE')}\r\n        read: B('BAT')\r\n        name: \"Battery\"\r\n        variants:\r\n        - press\r\n        - turbo\r\n\r\n    # Above the starter.\r\n    starter:\r\n        name: 'Starter'\r\n        read: L('STARTER')\r\n        ignore: [K('A'), K('B')]\r\n        write: |\r\n            (value) => {\r\n              write(L('STARTER'), value)\r\n            }\r\n    # ─── Breakers ──────────\r\n    breaker:\r\n        name: Breaker\r\n        read: L('BR')\r\n        write:\r\n            dec: K('BR_DEC')\r\n            inc: K('BR_INC')\r\n            range:\r\n            - 0\r\n            - 10\r\n            wrap: true\r\naircraft:\r\n    variants:\r\n        press: a-press\r\n        turbo: a-turbo\r\nstatus: complete\r\nname: Model\r\nmaker: Maker";
    // A heading's rule runs on to column 100.
    let in_layout = "maker: Maker
name: Model
status: complete

aircraft:
  variants:
    press: a-press
    turbo: a-turbo

state:
  # ═══ ELECTRICAL
  battery:
    name: Battery
    read: B('BAT')
    write:
      toggle: B('BAT_TOGGLE')
    variants: [press, turbo]
  # Above the starter.
  starter:
    name: Starter
    read: L('STARTER')
    write: |
      (value) => {
        write(L('STARTER'), value)
      }
    ignore:
      - K('A')
      - K('B')

  # ── Breakers
  breaker:
    name: Breaker
    read: L('BR')
    write:
      inc: K('BR_INC')
      dec: K('BR_DEC')
      wrap: true
      range: [0, 10]
"
    .replace(
        "# ═══ ELECTRICAL\n",
        &format!("# ═══ ELECTRICAL {}\n", "═".repeat(81)),
    )
    .replace(
        "# ── Breakers\n",
        &format!("# ── Breakers {}\n", "─".repeat(84)),
    );
    assert_eq!(formatted(out_of_layout), in_layout);
    assert_eq!(formatted(&in_layout), in_layout);
}

#[test]
fn the_formatter_writes_the_58ps_profile_as_it_stands() {
    assert_eq!(formatted(BARON), BARON);
}

#[test]
fn comments_reflow_by_paragraph_and_lines_laid_out_by_hand_keep_theirs() {
    let long = "word ".repeat(30);
    let text = format!(
        "state:\n  # {long}\n  # tail of the paragraph.\n  #\n  # - a list item\n  #   that goes on\n  #   under its first word\n  # 1. a numbered one\n  #   a diagram's line\n  # a  table's line\n  # read: L('X')\n  # A known limit: as\n  # it reflows.\n  a:\n    name: A  # a comment after a value\n    read: L('X')\n    write: none\n"
    );
    let out = formatted(&text);
    let comments: Vec<&str> = out
        .lines()
        .filter(|l| l.trim_start().starts_with('#'))
        .collect();
    assert!(comments.iter().all(|l| l.chars().count() <= 100), "{out}");
    let words: usize = comments[..2].iter().map(|l| l.split(' ').count() - 3).sum();
    assert_eq!(words, 30 + 4, "{out}");
    assert_eq!(
        comments[2..],
        [
            "  #",
            "  # - a list item that goes on under its first word",
            "  # 1. a numbered one",
            "  #   a diagram's line",
            "  # a  table's line",
            "  # read: L('X')",
            "  # A known limit: as it reflows.",
        ]
    );
    assert!(
        out.contains("    name: A  # a comment after a value\n"),
        "{out}"
    );
    // The 58P's own "A known limit: as" goes on reflowing, so it fills its first line.
    let limit = BARON
        .lines()
        .find(|l| l.contains("# A known limit: as"))
        .expect("the 58P's known limit");
    assert!(limit.chars().count() > 90, "{limit}");
}

#[test]
fn double_quotes_outside_a_script_go_single_and_a_scripts_stay() {
    let text = "state:\n  a:\n    name: \"Left mixture\"\n    notes: \"Radio: COM1\"\n    read: L(\"it's\")\n    write: |\n      (value) => write(L(\"'\"), value)\n";
    let out = formatted(text);
    assert!(out.contains("    name: Left mixture\n"), "{out}");
    assert!(out.contains("    notes: 'Radio: COM1'\n"), "{out}");
    // A name's text that holds more single quotes than double keeps double quotes.
    assert!(out.contains("    read: L(\"it's\")\n"), "{out}");
    assert!(
        out.contains("      (value) => write(L(\"'\"), value)\n"),
        "{out}"
    );
    // A write line keeps its expression as the formatter writes its name in single quotes.
    let line = "state:\n  a:\n    name: A\n    read: L('A')\n    write: K(\"X\", Math.round(value * 16), 0)\n";
    let out = formatted(line);
    assert!(
        out.contains("    write: K('X', Math.round(value * 16), 0)\n"),
        "{out}"
    );
}

/// Where TypeScript answers in a write line: inside an expression in its call, as it's typed,
/// with the caret right after the text, and nowhere else on the line.
#[test]
fn a_caret_in_a_write_lines_expression_is_in_a_script() {
    let text = "state:\n  a:\n    name: A\n    read: L('A')\n    write: K('KOHLSMAN_SET', Math., 0)\n  b:\n    name: B\n    read: L('B')\n    write: L('B', Math.)\n";
    let caret = |line: usize, after: &str| {
        let l = text.lines().nth(line - 1).expect("the line");
        Pos::new(line, l.find(after).expect("it") + after.chars().count() + 1)
    };
    assert!(
        in_script(text, caret(5, "Math.")),
        "before the call's next value"
    );
    assert!(
        in_script(text, caret(9, "Math.")),
        "before the call's own `)`"
    );
    assert!(!in_script(text, caret(5, "KOHLSMAN")), "in the name");
    assert!(!in_script(text, caret(5, ", 0")), "in a number");
    assert!(!in_script(text, caret(5, "write")), "in the key");
}

#[test]
fn a_file_that_doesnt_parse_gets_no_edits() {
    assert!(matches!(
        format("state:\n  a: [1, 2\n  b: 3\n"),
        Err(Unformatted::Yaml(_))
    ));
}

const C172: &str = include_str!("../../../../tools/test-profiles/aircraft/asobo-c172sp.yaml");

/// A profile with one stepping write, a heading indicator's.
const STEPPING: &str = "maker: M\nname: A\nstatus: complete\n\naircraft:\n  variants:\n    a: x\n\nstate:\n  heading_compass:\n    name: Heading Compass\n    read: A('HEADING INDICATOR:0', 'Degrees')\n    write:\n      inc: K('GYRO_DRIFT_INC')\n      dec: K('GYRO_DRIFT_DEC')\n      wrap: true\n      range: [0, 359]\n";

/// The C172's profile with `from` replaced by `to`, which must be in it.
fn edited(from: &str, to: &str) -> String {
    assert!(C172.contains(from), "the C172's profile holds {from:?}");
    C172.replacen(from, to, 1)
}

/// The slips an author makes in the C172's profile, which the user found by formatting edited
/// copies of it.
#[test]
fn each_slip_in_the_c172s_profile_formats_back_to_its_layout() {
    assert_eq!(formatted(C172), C172);
    let slips = [
        // An entry's key, a field, and a write map's `dec:`, each too far in and not far enough.
        ("  engine_cover:", "    engine_cover:"),
        ("  engine_cover:", " engine_cover:"),
        (
            "    read: A('COVER ON:1', 'Bool')",
            "      read: A('COVER ON:1', 'Bool')",
        ),
        (
            "    read: A('COVER ON:1', 'Bool')",
            "   read: A('COVER ON:1', 'Bool')",
        ),
        // A tab, as 2 spaces, and as 2 where 4 belong.
        ("    name: Chocks", "\t\tname: Chocks"),
        ("    name: Chocks", "\tname: Chocks"),
        // Spacing inside a name call.
        ("K('COVER_SET', 0)", "K('COVER_SET',  0)"),
        ("K('COVER_SET', 1)", "K( 'COVER_SET',1 )"),
        ("K('COVER_SET', 2)", "K ('COVER_SET', 2)"),
    ];
    for (from, to) in slips {
        let typed = edited(from, to);
        assert_eq!(formatted(&typed), C172, "{to:?}");
    }
    // A write map's slips, in a profile of their own, since the C172's has no write map: `dec:`
    // too far in and not far enough, and a word's capital.
    assert_eq!(formatted(STEPPING), STEPPING);
    let map_slips = [
        (
            "      dec: K('GYRO_DRIFT_DEC')",
            "        dec: K('GYRO_DRIFT_DEC')",
        ),
        (
            "      dec: K('GYRO_DRIFT_DEC')",
            "    dec: K('GYRO_DRIFT_DEC')",
        ),
        ("wrap: true", "wrap: True"),
    ];
    for (from, to) in map_slips {
        assert!(STEPPING.contains(from), "{from:?}");
        assert_eq!(
            formatted(&STEPPING.replacen(from, to, 1)),
            STEPPING,
            "{to:?}"
        );
    }
    // A script moves with its `write: |`, here typed 2 too far in with the script below it.
    let script = "    write: |\n      (value) => {\n        const presses = (value - state.clock_top_mode + 3) % 3\n        if (presses > 0) {\n          write(B('INSTRUMENT_CLOCK_OAT_Push')).repeat(presses)\n        }\n      }\n";
    let deeper: String = script.lines().map(|l| format!("  {l}\n")).collect();
    assert_eq!(formatted(&edited(script, &deeper)), C172);
    // `seats:` typed where Enter leaves the caret after the last entry goes to column 0.
    let seats = "seats:\n  pilot:\n    name: Pilot\n    hip: [0, 0, 0]\n    knees: [0, 0]\n    feet: [0, 0]\n    eye: [0, 0]\n";
    let indented: String = seats.lines().map(|l| format!("  {l}\n")).collect();
    assert_eq!(
        formatted(&format!("{C172}{indented}")),
        format!("{C172}\n{seats}")
    );
}

#[test]
fn ascii_headings_read_as_headings_and_an_empty_one_is_a_divider() {
    let rule = |c: &str, title: &str| {
        let head = format!("  # {} {title} ", c.repeat(if c == "═" { 3 } else { 2 }));
        format!("{head}{}", c.repeat(100 - head.chars().count()))
    };
    let section = rule("═", "Exterior");
    let typed = edited(&section, "  # == Exterior");
    assert_eq!(formatted(&typed), C172);
    let typed = edited("  chocks:\n", "  # -- Covers\n  chocks:\n");
    let out = formatted(&typed);
    assert!(
        out.contains(&format!("{}\n  chocks:\n", rule("─", "Covers"))),
        "{out}"
    );
    let divider = format!("  # {}", "═".repeat(96));
    for empty in ["  # ═══", "  # ──", "  # ===", "  # ---"] {
        let out = formatted(&edited(
            "  window_left:\n",
            &format!("{empty}\n  window_left:\n"),
        ));
        let expected = if empty.contains(['═', '=']) {
            divider.clone()
        } else {
            divider.replace('═', "─")
        };
        assert!(
            out.contains(&format!("{expected}\n  window_left:\n")),
            "{out}"
        );
        // The outline leaves a divider out, and the section above it holds the entries below it.
        let found = symbols(&out);
        let interior = found[1]
            .children
            .iter()
            .find(|s| s.name == "Interior")
            .expect("the Interior section");
        assert_eq!(interior.children[0].detail.as_deref(), Some("window_left"));
    }
}

#[test]
fn a_file_that_still_doesnt_parse_once_placed_gets_no_edits() {
    // A script's line indented less than the script's first, which YAML ends the script at.
    let typed = edited(
        "        if (presses > 0) {\n          write(B('INSTRUMENT_CLOCK_OAT_Push'))",
        "     if (presses > 0) {\n          write(B('INSTRUMENT_CLOCK_OAT_Push'))",
    );
    assert!(matches!(format(&typed), Err(Unformatted::Yaml(_))));
}

/// A test note typed without its `#` or `//`, which YAML refuses, becomes a comment wherever one
/// goes, and stays as it is where it's text (03-the-extension.md's note of 2026-11-30).
#[test]
fn a_bare_test_note_becomes_a_comment_where_one_goes_and_stays_where_its_text() {
    // Among YAML's lines, at the indent the formatter gives a comment, wherever it's typed, with
    // its text as typed.
    let name = "    name: Mixture\n";
    for (typed, note) in [
        ("    @test the mixture holds", "the mixture holds"),
        ("@test the mixture holds", "the mixture holds"),
        ("      @test the mixture holds", "the mixture holds"),
        ("    @test  lean:  rich", " lean:  rich"),
        ("    @test", ""),
    ] {
        let comment = format!("    # @test {note}").trim_end().to_string();
        assert_eq!(
            formatted(&edited(name, &format!("{typed}\n{name}"))),
            edited(name, &format!("{comment}\n{name}")),
            "{typed:?}"
        );
    }
    // In a write function's script, as a `//` comment, which the script's layout keeps, above
    // the function too.
    let line = "        const presses = (value - state.clock_top_mode + 3) % 3\n";
    assert_eq!(
        formatted(&edited(
            line,
            &format!("        @test the mode steps\n{line}")
        )),
        edited(line, &format!("        // @test the mode steps\n{line}"))
    );
    let arrow =
        "    write: |\n      (value) => {\n        const presses = (value - state.clock_top_mode";
    let above = |marker: &str| arrow.replace("|\n", &format!("|\n      {marker}@test the mode\n"));
    assert_eq!(
        formatted(&edited(arrow, &above(""))),
        edited(arrow, &above("// "))
    );
    // An entry's `notes:` block is text, and `@test` after a value is part of the value.
    let kept = "state:\n  a:\n    name: A @test part of the name\n    notes: |\n      @test part of the notes\n    read: L('X')\n    write: none\n";
    assert_eq!(formatted(kept), kept);
    // A note typed less indented than the lines below it, which holds them until it's a comment,
    // and a note among those lines.
    let read = "    read: A('GENERAL ENG MIXTURE LEVER POSITION:1', 'Position 16k')\n    tolerance: 100\n    write: K('MIXTURE1_SET')\n";
    let notes = |outer: &str, inner: &str| {
        read.replace("    read", &format!("{outer}the mixture holds\n    read"))
            .replace("    write", &format!("{inner}both levers move\n    write"))
    };
    assert_eq!(
        formatted(&edited(read, &notes("  @test ", "    @test "))),
        edited(read, &notes("    # @test ", "    # @test "))
    );
    // Below a value YAML has closed, a quote or a comment after it, a note is no part of it.
    for name in ["'A'", "A # the name"] {
        let typed = format!(
            "state:\n  a:\n    name: {name}\n      @test the name shows\n    read: L('X')\n    write: none\n"
        );
        let name = name.trim_matches('\'');
        assert_eq!(
            formatted(&typed),
            format!(
                "state:\n  a:\n    name: {name}\n    # @test the name shows\n    read: L('X')\n    write: none\n"
            )
        );
    }
    // In a file indented with tabs, which the formatter counts as 2 spaces each.
    let tabbed = "state:\n\tclock:\n\t\tname: Clock\n\t\tnotes: |\n\t\t\t@test part of it\n\t\tread: L('X')\n\t\twrite: |\n\t\t\t(value) => {\n\t\t\t\t@test the mode steps\n\t\t\t\twrite(L('X'), value)\n\t\t\t}\n";
    assert_eq!(
        formatted(tabbed),
        "state:\n  clock:\n    name: Clock\n    notes: |\n      @test part of it\n    read: L('X')\n    write: |\n      (value) => {\n        // @test the mode steps\n        write(L('X'), value)\n      }\n"
    );
}

/// A comment's opening `todo`, in any case, is written `TODO`, the word the editor colors, with a
/// colon after it when text follows, wherever a comment goes, and stays as typed in an entry's
/// `notes:` (03-the-extension.md's note of 2026-12-01).
#[test]
fn a_todo_in_any_case_is_written_as_the_editor_colors_it_wherever_a_comment_goes() {
    let name = "    name: Clock OAT/Volts\n";
    let read = "    read: instrument('M803', 'topSelectorMode')\n";
    let script = "        const presses = (value - state.clock_top_mode + 3) % 3\n";
    // A TODO on a line of its own, after a value, and in a write function.
    let own_line = |todo: &str| edited(name, &format!("    # {todo}\n{name}"));
    let after_value = |todo: &str| edited(read, &read.replace(")\n", &format!(") # {todo}\n")));
    let in_script = |todo: &str| edited(script, &format!("        // {todo}\n{script}"));
    let comments: [&dyn Fn(&str) -> String; 3] = [&own_line, &after_value, &in_script];
    for (typed, written) in [
        ("todo find the variable", "TODO: find the variable"),
        ("TODO find the variable", "TODO: find the variable"),
        ("todo: find the variable", "TODO: find the variable"),
        ("Todo find the variable", "TODO: find the variable"),
        ("ToDo: find the variable", "TODO: find the variable"),
        ("todo", "TODO"),
        ("todo - find the variable", "TODO - find the variable"),
    ] {
        for comment in comments {
            assert_eq!(formatted(&comment(typed)), comment(written), "{typed:?}");
        }
    }
    // A TODO already written so, another separator than a colon, `todo` that's no word of its own,
    // and `todo` after a comment's first word stay as typed.
    for kept in [
        "TODO",
        "TODO: find the variable",
        "TODO - find the variable",
        "todos find the variable",
        "todolist",
        "the todo list",
    ] {
        for comment in comments {
            assert_eq!(formatted(&comment(kept)), comment(kept), "{kept:?}");
        }
    }
    // An entry's `notes:` block is text, which takes no comments.
    let noted = edited(
        name,
        &format!("{name}    notes: |\n      # todo find the variable\n      // todo\n"),
    );
    assert_eq!(formatted(&noted), noted);
    // A script on its `write:` line, which the formatter moves into a block, in the same format.
    let flaps = "    write: K('FLAPS_CONTINUOUS_SET')\n";
    let written = formatted(&edited(
        flaps,
        "    write: (value) => write(K('FLAPS_CONTINUOUS_SET'), value) // todo check the range\n",
    ));
    assert_eq!(
        written,
        edited(
            flaps,
            "    write: |\n      (value) => write(K('FLAPS_CONTINUOUS_SET'), value) // TODO: check the range\n"
        )
    );
    assert_eq!(formatted(&written), written);
    // A paragraph whose `todo` falls where its line would wrap, which a second format would read
    // as a TODO if a wrapped line opened with it.
    // 19 words fill a comment's line at this indent.
    let paragraph = format!("    #{} todo stays in the sentence\n", " word".repeat(19));
    let wrapped = formatted(&edited(name, &format!("{paragraph}{name}")));
    assert_eq!(
        wrapped,
        edited(
            name,
            &format!(
                "    #{}\n    # word todo stays in the sentence\n{name}",
                " word".repeat(18)
            )
        )
    );
    assert_eq!(formatted(&wrapped), wrapped);
}

const PROFILE: &str = "maker: M
name: A
status: complete

aircraft:
  variants:
    press: a-press
    turbo: a-turbo

import: radio

state:
  battery:
    name: Battery
    read: L('BATTERY')
    write: |
      (value) => {
        if (value == state.battery) return
        write(L('BATTERY'), state.com_power ? value : 0)
      }
";

const MODULE: &str = "state:
  com_power:
    name: COM power
    read: L('COM_POWER')
    write: |
      (value) => write(L('COM_POWER'), state.battery ? value : 0)
";

fn workspace<'a>() -> Workspace<'a> {
    Workspace {
        files: BTreeMap::from([
            ("aircraft/a.yaml", PROFILE),
            ("aircraft/b.yaml", "import: radio\n"),
            ("modules/radio.yaml", MODULE),
            ("modules/lone.yaml", "state: {}\n"),
        ]),
    }
}

#[test]
fn a_modules_scripts_are_checked_in_each_importing_profile_or_on_their_own() {
    let ws = workspace();
    assert_eq!(
        programs(&ws, "modules/radio.yaml"),
        ["aircraft/a.yaml", "aircraft/b.yaml"]
    );
    assert_eq!(programs(&ws, "modules/lone.yaml"), ["modules/lone.yaml"]);
    assert_eq!(programs(&ws, "aircraft/a.yaml"), ["aircraft/a.yaml"]);
}

#[test]
fn definition_references_and_rename_reach_across_a_profile_and_its_module() {
    let ws = workspace();
    let read = Pos::new(line_of(PROFILE, "state.com_power"), 33);
    let found = definition(&ws, "aircraft/a.yaml", read);
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].path, "modules/radio.yaml");
    assert_eq!(found[0].range.start, Pos::new(2, 3));

    let key = Pos::new(line_of(PROFILE, "  battery:"), 4);
    let refs = references(&ws, "aircraft/a.yaml", key, false);
    let paths: Vec<&str> = refs.iter().map(|l| l.path.as_str()).collect();
    assert_eq!(paths, ["aircraft/a.yaml", "modules/radio.yaml"], "{refs:?}");

    let edits = rename(&ws, "modules/radio.yaml", Pos::new(2, 4), "radio_power").expect("renames");
    let files: Vec<&str> = edits.iter().map(|(p, _)| p.as_str()).collect();
    assert_eq!(files, ["aircraft/a.yaml", "modules/radio.yaml"]);
    assert_eq!(edits[1].1.len(), 1);
    assert!(rename(&ws, "modules/radio.yaml", Pos::new(2, 4), "Radio").is_err());
    assert!(rename(&ws, "modules/radio.yaml", Pos::new(2, 4), "battery").is_err());

    // A profile's entry that the module reads renames with the module's read, though `b`, which
    // imports the module too, defines no `battery` for it to read.
    let edits = rename(&ws, "aircraft/a.yaml", key, "main_battery").expect("renames");
    let files: Vec<&str> = edits.iter().map(|(p, _)| p.as_str()).collect();
    assert_eq!(files, ["aircraft/a.yaml", "modules/radio.yaml"]);
    // Once `b` defines its own `battery`, the module's read reads a different entry in each
    // profile, so no rename fits both.
    let b = "import: radio\nstate:\n  battery:\n    name: B\n    read: L('B')\n    write: L('B')\n";
    let both = Workspace {
        files: BTreeMap::from([
            ("aircraft/a.yaml", PROFILE),
            ("aircraft/b.yaml", b),
            ("modules/radio.yaml", MODULE),
        ]),
    };
    let refused = rename(&both, "aircraft/a.yaml", key, "main_battery").expect_err("refuses");
    assert!(
        refused.starts_with("A `state.battery` in modules/radio.yaml"),
        "{refused}"
    );

    let variant = Pos::new(line_of(PROFILE, "press: a-press"), 6);
    let text = PROFILE.replace("    write: |", "    variants: [turbo]\n    write: |");
    let ws = Workspace {
        files: BTreeMap::from([("aircraft/a.yaml", text.as_str())]),
    };
    let only = Pos::new(line_of(&text, "variants: [turbo]"), 17);
    let found = definition(&ws, "aircraft/a.yaml", only);
    assert_eq!(found[0].range.start, Pos::new(variant.line + 1, 5));

    // A variant left out with `-` reaches its line, and hovers, as one named does.
    let left_out = PROFILE.replace("    write: |", "    variants: [-turbo]\n    write: |");
    let ws = Workspace {
        files: BTreeMap::from([("aircraft/a.yaml", left_out.as_str())]),
    };
    let at = Pos::new(line_of(&left_out, "variants: [-turbo]"), 18);
    let found = definition(&ws, "aircraft/a.yaml", at);
    assert_eq!(found[0].range.start, Pos::new(variant.line + 1, 5));
    let (shown, _) = hover(&left_out, at).expect("a hover on the variant");
    assert!(shown.starts_with("**turbo** covers"), "{shown}");
}

/// A variant's path says what it covers, a `*` in it included, and a `location` map's variant
/// says which more specific variant's point an aircraft that carries both takes instead.
#[test]
fn a_variant_path_and_a_location_point_say_what_covers_and_which_point_applies() {
    let text = "maker: Asobo
name: Cessna 172 Skyhawk
status: partial
aircraft:
  variants:
    basic: asobo_c172sp
    ifd: asobo_c172sp/presets/workingtitle/c172sp_ifd_*
    skis:
      - asobo_c172sp/presets/asobo/c172sp_*_skis
state:
  mixture:
    name: Mixture
    read: L('MIXTURE')
    write: L('MIXTURE')
    location:
      basic: [0.1, 0.2, 0.3]
      ifd: [0.4, 0.5, 0.6]
";
    let on = |line: &str, column: usize| {
        hover(text, Pos::new(line_of(text, line), column))
            .map(|(shown, _)| shown)
            .unwrap_or_default()
    };
    let pattern = on("ifd: asobo_c172sp/presets/workingtitle/c172sp_ifd_*", 20);
    assert!(
        pattern.starts_with(
            "Covers each preset whose path matches `asobo_c172sp/presets/workingtitle/c172sp_ifd_*`"
        ),
        "{pattern}"
    );
    let item = on("- asobo_c172sp/presets/asobo/c172sp_*_skis", 12);
    assert!(item.contains("`*` stands for any text"), "{item}");
    assert_eq!(
        on("basic: asobo_c172sp", 15),
        "Covers the folder `asobo_c172sp` and every preset in it"
    );
    let id = on("ifd: asobo_c172sp/presets/workingtitle/c172sp_ifd_*", 6);
    assert!(
        id.starts_with("**ifd** covers") && id.contains("a `*` stands for"),
        "{id}"
    );
    let folder = on("basic: [0.1, 0.2, 0.3]", 8);
    assert!(
        folder.contains(
            "An aircraft that also carries `ifd` takes that variant's point here instead"
        ),
        "{folder}"
    );
    let pattern_point = on("ifd: [0.4, 0.5, 0.6]", 8);
    assert!(!pattern_point.contains("instead"), "{pattern_point}");

    // A variant that names a folder and a preset elsewhere is a folder on the IFD's presets.
    let mixed = text.replace(
        "    basic: asobo_c172sp\n",
        "    basic: [asobo_c172sp, asobo_c172sp_g1000/presets/asobo/c172sp_skis]\n",
    );
    let (folder, _) = hover(
        &mixed,
        Pos::new(line_of(&mixed, "basic: [0.1, 0.2, 0.3]"), 8),
    )
    .expect("a hover on the point's variant");
    assert!(folder.contains("also carries `ifd`"), "{folder}");
}

/// The labels the completion at the end of line `line` offers.
fn labels(text: &str, line: usize, module: bool) -> Vec<String> {
    offered(text, line, module)
        .into_iter()
        .map(|c| c.label)
        .collect()
}

fn offered(text: &str, line: usize, module: bool) -> Vec<Completion> {
    offered_beside(text, line, module, &Workspace::default())
}

/// The completions at the end of line `line`, with the files of `ws` beside the file.
fn offered_beside(text: &str, line: usize, module: bool, ws: &Workspace) -> Vec<Completion> {
    let modules = ["radio".to_string(), "garmin/gns-430".to_string()];
    let column = text.lines().nth(line - 1).unwrap_or("").chars().count() + 1;
    complete(
        text,
        Pos::new(line, column),
        &Context {
            module,
            modules: &modules,
            workspace: ws,
        },
    )
}

#[test]
fn a_variables_unit_completes_from_the_sdks_list_most_used_first_and_a_calls_other_texts_get_nothing()
 {
    let entry = "aircraft:\n  variants:\n    a: x\nstate:\n  a:\n    name: A\n    ";
    let at = |line: &str| offered(&format!("{entry}{line}"), 7, false);
    let units = at("read: A('PLANE ALTITUDE', '");
    assert_eq!(
        units[..3]
            .iter()
            .map(|c| c.label.as_str())
            .collect::<Vec<_>>(),
        ["Number", "Bool", "Percent"]
    );
    assert!(units.iter().all(|c| c.kind == CompletionKind::Unit));
    let mut sorted = units.clone();
    sorted.sort_by(|a, b| a.sort.cmp(&b.sort));
    assert_eq!(sorted[0].label, "Number");
    let feet = units.iter().find(|c| c.label == "Feet").expect("Feet");
    assert_eq!(feet.insert, "Feet");
    assert_eq!(feet.filter.as_deref(), Some("Feet foot ft"));
    assert_eq!(feet.detail.as_deref(), Some("Length, also foot, ft"));
    // What's typed of the unit is what the completion writes over.
    let typed = at("read: A('PLANE ALTITUDE', 'fe");
    let line = 7;
    let column = "    read: A('PLANE ALTITUDE', 'fe".chars().count() + 1;
    assert_eq!(
        typed[0].replace,
        Range::new(Pos::new(line, column - 2), Pos::new(line, column))
    );
    assert!(!at("read: L('X', '").is_empty());
    assert!(!at("write: Z('X', \"").is_empty());
    // In a bracketed list, the comma inside a call is the call's, so the unit completes there too.
    for item in ["ignore: [A('X', '", "ignore: [L('Y', 'Bool'), A('X', '"] {
        let listed = at(item);
        assert!(!listed.is_empty(), "{item}");
        assert!(
            listed.iter().all(|c| c.kind == CompletionKind::Unit),
            "{item}"
        );
    }
    // The variable's name, a call's third text, and an event's texts complete nothing yet.
    assert!(at("read: A('PLANE").is_empty());
    assert!(at("read: L('X', 'Bool', ").is_empty());
    assert!(at("on: K('AP_MASTER").is_empty());
    assert!(at("read: instrument('M803', '").is_empty());
}

/// After an `instrument()` call's `.`, `.fallback()` completes, with a value of the read's kind
/// to fill in, over what's typed of it.
#[test]
fn an_instruments_fallback_completes_after_its_dot() {
    let entry = "aircraft:\n  variants:\n    a: x\nstate:\n  a:\n    name: A\n    ";
    let at = |line: &str| offered(&format!("{entry}{line}"), 7, false);
    let text = at("read: instrument('IFD', 'tab.title', 'string').");
    assert_eq!(text.len(), 1);
    assert_eq!(text[0].label, "fallback");
    assert_eq!(text[0].insert, "fallback('$1')");
    let number = at("read: instrument('IFD', 'tab.index').fa");
    assert_eq!(number[0].insert, "fallback(${1:-1})");
    let column = "    read: instrument('IFD', 'tab.index').fa"
        .chars()
        .count()
        + 1;
    assert_eq!(
        number[0].replace,
        Range::new(Pos::new(7, column - 2), Pos::new(7, column))
    );
    // A dot inside the path, or after another call, isn't one.
    assert!(
        !at("read: instrument('IFD', 'tab.")
            .iter()
            .any(|c| c.label == "fallback")
    );
    assert!(!at("read: L('X').").iter().any(|c| c.label == "fallback"));
    assert!(
        !at("read: instrument('IFD', 'tab.title', 'string').fallback('').")
            .iter()
            .any(|c| c.label == "fallback"),
        "a call that has its fallback takes no second"
    );
}

/// A hover on an `instrument()` outside a script says what it reads where its path meets null or
/// undefined: its fallback, or an error, with the `.fallback()` of its kind that reads a value.
#[test]
fn an_instrument_hovers_with_what_it_reads_where_its_path_meets_nothing() {
    let hovered = |read: &str| {
        let text = format!("state:\n  tab:\n    name: Tab\n    read: {read}\n    write: none\n");
        hover(&text, Pos::new(4, 13)).map(|(shown, _)| shown)
    };
    let at = |read: &str| hovered(read).expect("a hover on instrument()");
    // A call the engine refuses shows its error, and no hover that reads it otherwise.
    for refused in [
        "instrument('IFD', 'tab.title', 'string').fallback(0)",
        "instrument('IFD', 'tab.index').orEmpty()",
    ] {
        assert_eq!(hovered(refused), None, "{refused}");
    }
    let text = at("instrument('IFD', 'tab.title', 'string').fallback('')");
    assert!(text.starts_with("**instrument()** reads text"), "{text}");
    assert!(text.contains("it reads `''`, its fallback"), "{text}");
    let number = at("instrument('IFD', 'tab.index')");
    assert!(
        number.starts_with("**instrument()** reads a number"),
        "{number}"
    );
    assert!(number.contains("`.fallback(-1)`"), "{number}");
    assert!(at("instrument('IFD', 'tab.title', 'string')").contains("`.fallback('')`"));
}

/// The `checklist` block in an editor: its snippet and fields, with `variants` left out of a
/// module's; its items in the outline by their names; and the formatter putting the block before
/// `state`, its fields in order, and a line typed at the wrong indent back in its place.
#[test]
fn a_checklist_completes_outlines_and_formats_as_the_other_blocks_do() {
    let item = offered("checklist:\n  ", 2, false);
    assert_eq!(item.len(), 1);
    assert_eq!(
        item[0].insert,
        "${1:key}:\n  name: ${2:name}\n  value: ${3:value}"
    );
    let typed = "checklist:\n  map_page:\n    name: GPS\n    ";
    assert_eq!(
        labels(typed, 4, false),
        ["value", "description", "variants"]
    );
    assert_eq!(labels(typed, 4, true), ["value", "description"]);
    let block = offered("maker: M\nche", 2, true);
    let block = block
        .iter()
        .find(|c| c.label == "checklist")
        .expect("a module takes a checklist");
    assert_eq!(block.insert, "checklist:\n  $0");

    let typed = "maker: M\nstate:\n  a:\n    name: A\n    read: L('A')\n    write: none\nchecklist:\n    map_page:\n  value: \"30\"\n      variants: [a]\n      name: 'GPS'\n  brakes:\n    name: Parking brake\n    value: Set\n";
    let laid_out = "maker: M\n\nchecklist:\n  map_page:\n    name: GPS\n    value: '30'\n    variants: [a]\n  brakes:\n    name: Parking brake\n    value: Set\n\nstate:\n  a:\n    name: A\n    read: L('A')\n    write: none\n";
    assert_eq!(formatted(typed), laid_out);
    assert_eq!(formatted(laid_out), laid_out);

    let outline = symbols(laid_out);
    let found: Vec<(&str, Option<&str>, SymbolKind)> = outline[0]
        .children
        .iter()
        .map(|s| (s.name.as_str(), s.detail.as_deref(), s.kind))
        .collect();
    assert_eq!(
        found,
        [
            ("GPS", Some("map_page"), SymbolKind::ChecklistItem),
            ("Parking brake", Some("brakes"), SymbolKind::ChecklistItem),
        ]
    );
}

#[test]
fn completion_offers_what_each_place_takes_and_nothing_its_checker_refuses() {
    let top = "maker: M\n\n";
    let keys = labels(top, 2, false);
    assert_eq!(keys[..4], ["name", "status", "notes", "aircraft"]);
    assert!(!keys.contains(&"maker".to_string()));
    let module = labels("displays: AS530\n\n", 2, true);
    assert!(
        !module
            .iter()
            .any(|k| matches!(k.as_str(), "status" | "aircraft" | "seats")),
        "{module:?}"
    );
    assert_eq!(module[..2], ["maker", "name"], "{module:?}");
    assert!(module.contains(&"state".to_string()));

    let entry =
        "aircraft:\n  variants:\n    press: x\n    turbo: y\nstate:\n  a:\n    name: A\n    ";
    let fields = labels(entry, 8, false);
    // A new entry may be either kind, so it's offered `on` beside `read`.
    assert_eq!(fields[..5], ["notes", "read", "on", "tolerance", "write"]);
    assert!(
        !fields
            .iter()
            .any(|f| matches!(f.as_str(), "toggle" | "stepping write" | "write function")),
        "{fields:?}"
    );

    let words = |line: &str| labels(&format!("{entry}{line}"), 8, false);
    assert_eq!(words("owner: "), ["pilot_flying", "shared"]);
    assert_eq!(
        labels("maker: M\nstatus: ", 2, false),
        ["experimental", "partial", "complete", "flawless"]
    );
    assert_eq!(words("variants: "), ["press", "turbo"]);
    assert_eq!(words("variants: [press, "), ["press", "turbo"]);
    assert_eq!(words("variants: [press, -"), ["press", "turbo"]);
    let left_out = offered(&format!("{entry}variants: [press, -tu"), 8, false);
    assert_eq!(
        (
            left_out[0].replace.start.column,
            left_out[0].insert.as_str()
        ),
        (24, "press"),
        "the ID goes after the `-`, which stays"
    );
    assert_eq!(labels("import: ", 1, false), ["radio", "garmin/gns-430"]);
    assert_eq!(
        words("read: "),
        [
            "L('')",
            "Z('')",
            "O('')",
            "A('', '')",
            "B('')",
            "instrument('', '')"
        ]
    );
    assert_eq!(words("write: ")[..3], ["none", "L('')", "Z('')"]);
    let write = offered(&format!("{entry}write: "), 8, false);
    assert_eq!(write[4].insert, "A('$1', '$2')");
    let forms = &write[write.len() - 3..];
    assert_eq!(
        forms.iter().map(|c| c.label.as_str()).collect::<Vec<_>>(),
        ["toggle", "stepping write", "write function"]
    );
    assert!(forms.iter().all(|c| c.kind == CompletionKind::Snippet));
    assert_eq!(forms[0].insert, "\n  toggle: K('${1}')");
    assert!(forms[1].insert.contains("wrap:") && forms[1].insert.contains("range:"));
    // Right after the colon, a function takes the space and a map, which starts below, doesn't.
    let tight = offered(&format!("{entry}write:"), 8, false);
    let insert = |label: &str| {
        let c = tight.iter().rev().find(|c| c.label == label);
        c.map(|c| c.insert.clone()).unwrap_or_default()
    };
    assert!(insert("write function").starts_with(" |\n  (value) => {"));
    assert!(insert("toggle").starts_with("\n  toggle:"));
    let counted = "state:\n  c:\n    name: C\n    read:\n      inc: K('A')\n      dec: K('B')\n      wrap: false\n      range: [0, 10]\n    write: ";
    let steps = offered(counted, 9, false);
    let stepping = steps.iter().find(|c| c.label == "stepping write");
    assert_eq!(
        stepping.map(|c| c.insert.as_str()),
        Some("\n  inc: K('${1}')\n  dec: K('${2}')")
    );
    // A write that already holds a map below it gets no second form.
    let held = offered(&format!("{entry}write:\n      toggle: K('X')\n"), 8, false);
    assert!(
        !held.iter().any(|c| c.kind == CompletionKind::Snippet),
        "{:?}",
        held.iter().map(|c| &c.label).collect::<Vec<_>>()
    );

    let event = "state:\n  a:\n    name: A\n    on: H('X')\n    write: ";
    assert_eq!(
        labels(event, 5, false),
        [
            "H('X')",
            "L('')",
            "Z('')",
            "O('')",
            "A('', '')",
            "B('')",
            "K('')",
            "H('')",
            "write function"
        ]
    );
    assert_eq!(
        labels("state:\n  a:\n    on: ", 3, false),
        ["L('')", "Z('')", "O('')", "B('')", "K('')", "H('')"]
    );
    // An entry's kind comes from its fields, whatever indent the file takes.
    let wide = labels(
        "state:\n    a:\n        name: A\n        on: K('X')\n        ",
        5,
        false,
    );
    assert!(
        wide.contains(&"write".to_string()) && !wide.contains(&"owner".to_string()),
        "{wide:?}"
    );

    let map = format!("{entry}write:\n      ");
    let steps = offered(&map, 9, false);
    assert_eq!(steps[0].label, "toggle");
    assert!(
        steps[1].insert.starts_with("inc:")
            && steps[1].insert.contains("wrap:")
            && steps[1].insert.contains("range:")
    );
    assert_eq!(
        labels(&format!("{map}toggle: "), 9, false),
        ["B('')", "K('')", "H('')"]
    );
    assert_eq!(labels(&format!("{map}wrap: "), 9, false), ["true", "false"]);
    let location = format!("{entry}location:\n      ");
    assert_eq!(labels(&location, 9, false)[..2], ["press", "turbo"]);

    let snippets: Vec<CompletionKind> = offered("state:\n  ", 2, false)
        .iter()
        .map(|c| c.kind)
        .collect();
    assert!(snippets.iter().all(|k| *k == CompletionKind::Snippet));
    assert_eq!(labels("state:\n  ", 2, false)[0], "state entry");
    assert_eq!(labels("", 1, false), ["new profile"]);
    assert_eq!(labels("", 1, true), ["new module"]);
}

#[test]
fn enter_indents_as_the_formatter_writes_and_a_closing_brace_moves_back() {
    let text = "state:\n  a:\n    name: A\n    write: |\n      (value) => {\n        if (value) write(K('X'))\n        const f = (\n          1)\n        const g = () =>\n";
    let after = |line: &str| indent_after(text, line_of(text, line) + 1);
    assert_eq!(after("state:"), Some(2));
    assert_eq!(after("  a:"), Some(4));
    assert_eq!(after("name: A"), Some(4));
    assert_eq!(after("write: |"), Some(6));
    assert_eq!(after("(value) => {"), Some(8));
    assert_eq!(after("if (value)"), Some(8));
    assert_eq!(after("const f = ("), Some(10));
    assert_eq!(after("const g"), Some(10));
    let closed = "state:\n  a:\n    write: |\n      (value) => {\n        if (value) write(K('X'))\n        }\n";
    assert_eq!(indent_closing(closed, 6), Some(6));
    let empty = "state:\n  a:\n    write: |\n      (value) => {\n        }\n";
    assert_eq!(indent_closing(empty, 5), Some(6));
    assert_eq!(indent_closing(closed, 2), None);
}

/// Enter stays under an entry's fields until it has its name, its read or on, and its write, and
/// under a map's keys until the map has what it needs (03-the-extension.md's note of 2026-11-29).
#[test]
fn enter_goes_to_the_next_entrys_key_once_an_entry_has_what_it_needs() {
    let text = "state:\n  a:\n    name: A\n    read: L('X')\n    write: K('X')\n  b:\n    name: B\n    read: L('Y')\n    write:\n      inc: K('I')\n      dec: K('D')\n      wrap: true\n      range: [0, 359]\n  c:\n    name: C\n    on: K('C')\n    write:\n";
    let after = |holding: &str| indent_after(text, line_of(text, holding) + 1);
    assert_eq!(after("name: A"), Some(4));
    assert_eq!(after("read: L('X')"), Some(4));
    assert_eq!(after("write: K('X')"), Some(2));
    assert_eq!(after("inc: K('I')"), Some(6));
    assert_eq!(after("dec: K('D')"), Some(6));
    assert_eq!(after("wrap: true"), Some(6));
    assert_eq!(after("range: [0, 359]"), Some(2));
    assert_eq!(after("on: K('C')"), Some(4));
    assert_eq!(indent_after(text, 18), Some(6), "after `write:` alone");
    // With `wrap: false`, the map needs no range, and a toggle needs only its toggle.
    let stops = text.replace(
        "      wrap: true\n      range: [0, 359]\n",
        "      wrap: false\n",
    );
    assert_eq!(
        indent_after(&stops, line_of(&stops, "wrap: false") + 1),
        Some(2)
    );
    let toggle = "state:\n  a:\n    name: A\n    read: L('X')\n    write:\n      toggle: K('T')\n";
    assert_eq!(indent_after(toggle, 7), Some(2));
    // A counted entry's write steps by its count, and its count needs its wrap and range.
    let counted = "state:\n  c:\n    name: C\n    read:\n      inc: K('A')\n      wrap: false\n      range: [0, 10]\n    write:\n      inc: K('A')\n      dec: K('B')\n";
    let at = |holding: &str| indent_after(counted, line_of(counted, holding) + 1);
    assert_eq!(at("wrap: false"), Some(6));
    assert_eq!(at("range: [0, 10]"), Some(4));
    assert_eq!(indent_after(counted, 11), Some(2));
    // With another of the entry's fields below, Enter stays under its fields.
    let middle =
        "state:\n  a:\n    name: A\n    read: L('X')\n    write: K('X')\n    owner: shared\n";
    assert_eq!(indent_after(middle, 6), Some(4));
}

#[test]
fn headings_are_offered_on_any_blank_line_in_entries_and_after_a_hash() {
    let text = "maker: M\n\nstate:\n  a:\n    name: A\n    read: L('X')\n    write: none\n\n";
    let headings = |text: &str, line: usize| -> Vec<Completion> {
        offered(text, line, false)
            .into_iter()
            .filter(|c| c.label.ends_with("section"))
            .collect()
    };
    for column in ["", "  ", "    ", "      "] {
        let line = format!("{text}{column}");
        let found = headings(&line, 9);
        let labels: Vec<&str> = found.iter().map(|c| c.label.as_str()).collect();
        assert_eq!(labels, ["section", "subsection"], "at {column:?}");
        assert_eq!(found[0].insert, "  # ═══ ${1:TITLE}");
        assert_eq!(found[0].replace.start.column, 1);
    }
    for hash in ["#", "  # ", "    #"] {
        let found = headings(&format!("{text}{hash}"), 9);
        assert_eq!(found.len(), 2, "{hash:?}");
        assert_eq!(found[1].filter.as_deref(), Some("# subsection"));
    }
    // Among the top-level keys, above `state:`, none.
    assert!(headings(text, 2).is_empty());
}

#[test]
fn paces_are_offered_in_pace_and_in_every_and_n_goes_in_selected() {
    let aircraft = "aircraft:\n  variants:\n    a: x\n  pace: ";
    let found = offered(aircraft, 4, false);
    let labels: Vec<&str> = found.iter().map(|c| c.label.as_str()).collect();
    assert_eq!(
        labels,
        [
            "1 frame",
            "2 frames",
            "3 frames",
            "50ms",
            "100ms",
            "<n> frames",
            "<n>ms"
        ]
    );
    assert_eq!(found[6].insert, "${1:200}ms");
    assert_eq!(found[5].insert, "${1:4} frames");
    assert_eq!(
        found[1].detail.as_deref(),
        Some("2 frames apart, about 33ms at 60 fps")
    );
    let map =
        "state:\n  a:\n    name: A\n    read: L('X')\n    write:\n      inc: K('I')\n      pace:";
    assert_eq!(offered(map, 7, false)[3].insert, " 50ms");
    let script = "state:\n  a:\n    name: A\n    read: L('X')\n    write: |\n      (value) => {\n        write(K('I')).repeat(2).every('2 fr')\n";
    let at = Pos::new(
        7,
        line_of_text(script, 7).rfind("')").expect("the quote") + 1,
    );
    let found = every_completions(script, at);
    assert_eq!(found.len(), 7);
    assert_eq!(found[1].insert, "2 frames");
    assert_eq!(found[0].replace.start, Pos::new(7, at.column - 4));
    assert!(every_completions(script, Pos::new(7, 10)).is_empty());
    // A wait's paces say how long it waits, not how far apart, and `items.wait(` is no wait.
    let waits = "state:\n  a:\n    name: A\n    read: L('X')\n    write: |\n      (value) => {\n        wait('15\n        items.wait('15\n";
    let found = every_completions(waits, Pos::new(7, line_of_text(waits, 7).len() + 1));
    assert_eq!(found.len(), 7);
    assert_eq!(
        found[1].detail.as_deref(),
        Some("2 frames, about 33ms at 60 fps")
    );
    assert!(every_completions(waits, Pos::new(8, line_of_text(waits, 8).len() + 1)).is_empty());
}

fn line_of_text(text: &str, line: usize) -> &str {
    text.lines().nth(line - 1).expect("the line")
}

#[test]
fn a_hover_on_a_pace_says_what_it_spaces_and_how_long_it_is_at_60_fps() {
    let text = "aircraft:\n  variants:\n    a: x\n  pace: 2 frames\nstate:\n  a:\n    name: A\n    read: L('X')\n    write:\n      inc: K('I')\n      dec: K('D')\n      wrap: false\n      pace: 40ms\n";
    let (aircraft, _) = hover(text, Pos::new(4, 10)).expect("a hover");
    assert!(aircraft.starts_with("Spaces every stepping write's steps and every chain's actions **2 frames** apart, about 33ms at 60 fps, unless"), "{aircraft}");
    let (write, _) = hover(text, Pos::new(13, 14)).expect("a hover");
    assert_eq!(
        write,
        "Spaces this write's steps **40ms** apart, 2.4 frames at 60 fps."
    );
}

/// A tolerance is offered after `read`, the formatter puts it there, and its hover gives it in
/// the read's unit (record/areas/profiles/01-format-and-delivery.md, the note of stage 25b).
#[test]
fn a_tolerance_follows_read_and_its_hover_gives_it_in_the_reads_unit() {
    let entry =
        "state:\n  heading:\n    name: Heading\n    read: A('GYRO DRIFT ERROR:0', 'Degrees')\n    ";
    let fields = labels(entry, 5, false);
    assert_eq!(fields[..3], ["notes", "tolerance", "write"], "{fields:?}");
    let out = formatted(
        "state:\n  h:\n    name: H\n    write: K('X')\n    tolerance: 0.1\n    read: A('X', 'Degrees')\n",
    );
    assert!(
        out.contains("    read: A('X', 'Degrees')\n    tolerance: 0.1\n    write: K('X')\n"),
        "{out}"
    );
    let text = format!("{entry}tolerance: 0.1\n    write: none\n");
    let (shown, _) = hover(&text, Pos::new(5, 17)).expect("a hover");
    assert_eq!(
        shown,
        "Readings closer than **0.1 Degrees** count as the same, so a change smaller than that can go unseen on the other cockpit."
    );
    let quoted = text.replace(
        "A('GYRO DRIFT ERROR:0', 'Degrees')",
        "\"A('GYRO DRIFT ERROR:0', 'Degrees')\"",
    );
    let (in_quotes, _) = hover(&quoted, Pos::new(5, 17)).expect("a hover");
    assert_eq!(in_quotes, shown, "a read in quotes gives its unit too");
    let own = text.replace("A('GYRO DRIFT ERROR:0', 'Degrees')", "L('X')");
    let (shown, _) = hover(&own, Pos::new(5, 17)).expect("a hover");
    assert!(
        shown.starts_with("Readings closer than **0.1**, in the read's own units, count"),
        "{shown}"
    );
}

/// A hover on an `O()` outside a script says what Dual Input checks of it, in the words its
/// declaration gives a write function's hover, and no other name call has one.
#[test]
fn an_o_outside_a_script_hovers_with_what_its_check_catches() {
    let text = "state:\n  oat:\n    name: OAT\n    read: O('CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar')\n    write: none\n";
    let (shown, _) = hover(text, Pos::new(4, 13)).expect("a hover on O()");
    assert!(shown.starts_with("**O()**: An O: variable"), "{shown}");
    assert!(
        shown.contains("It can't check that the path reaches the button itself"),
        "{shown}"
    );
    assert!(
        !shown.contains(" * "),
        "the doc comment's stars are gone: {shown}"
    );
    assert!(hover(&text.replace("O('CLOCK", "L('CLOCK"), Pos::new(4, 13)).is_none());
}

/// An event entry takes `notes` too, which completion offers and the formatter puts after `name`,
/// and its block is text for pilots, so a `# @test` line in it is no test note
/// (record/areas/interface/decisions.md, "The profile format gains a name, a status, and an
/// entry's notes").
#[test]
fn an_event_entry_takes_notes_after_its_name_and_they_hold_no_test_note() {
    let entry = "state:\n  go_around:\n    name: Go-around\n    on: K('AUTO_THROTTLE_TO_GA')\n    ";
    let fields = labels(entry, 5, false);
    assert_eq!(
        fields.first().map(String::as_str),
        Some("notes"),
        "{fields:?}"
    );
    let out = formatted(
        "state:\n  g:\n    name: G\n    on: K('X')\n    write: K('X')\n    notes: |\n      Press it once.\n      # @test not a test note here\n",
    );
    assert_eq!(
        out,
        "state:\n  g:\n    name: G\n    notes: |\n      Press it once.\n      # @test not a test note here\n    on: K('X')\n    write: K('X')\n"
    );
    let (shown, _) = hover(&out, Pos::new(4, 6)).expect("a hover");
    assert!(
        shown
            .starts_with("**notes**: Notes for pilots on the event, which the EFB app's home page"),
        "{shown}"
    );
    assert!(test_notes(&out).is_empty(), "{:?}", test_notes(&out));
}

/// `notes` at the top level completes into a block, since it runs to paragraphs, where an entry's
/// stays on its line, and what an author writes in either is their own words, so nothing is
/// offered there, a section's heading on a blank line among them.
#[test]
fn notes_complete_into_a_block_whose_text_gets_no_completions() {
    let notes = |text: &str, line: usize| {
        offered(text, line, false)
            .into_iter()
            .find(|c| c.label == "notes")
            .map(|c| c.insert)
    };
    assert_eq!(notes("maker: M\nno", 2).as_deref(), Some("notes: |\n  $0"));
    let entry = "state:\n  a:\n    name: A\n    ";
    assert_eq!(notes(entry, 4).as_deref(), Some("notes: $0"));
    assert!(
        !labels("maker: M\n", 2, true).contains(&"notes".to_string()),
        "a module holds none"
    );
    let text = "notes: |\n  Set\n\n  re\nstate:\n  a:\n    name: A\n    notes: |\n      One\n\n      wri\n    read: L('X')\n    write: none\n";
    for line in [2, 3, 4, 9, 10, 11] {
        assert_eq!(labels(text, line, false), Vec::<String>::new(), "{line}");
    }
}

/// A profile's `notes` go right under its `maker`, `name`, and `status`, above `aircraft`, with a
/// blank line on each side, wherever the author wrote them; without notes, the blank line goes
/// above `aircraft`.
#[test]
fn a_profiles_notes_go_above_its_aircraft() {
    let head = "maker: M\nname: A\nstatus: partial\n";
    let notes = "notes: |\n  Close the doors on **both** PCs.\n";
    let aircraft = "aircraft:\n  variants:\n    base: x\n";
    let displays = "displays: AS530\n";
    let laid_out = format!("{head}\n{notes}\n{aircraft}\n{displays}");
    assert_eq!(
        formatted(&format!("{head}{aircraft}{displays}{notes}")),
        laid_out
    );
    assert_eq!(formatted(&laid_out), laid_out);
    assert_eq!(
        formatted(&format!("{head}{aircraft}")),
        format!("{head}\n{aircraft}")
    );
}

/// An import completes on the new line Enter makes under `import:`, which takes its dash with it,
/// after a dash with or without its space, and partway through a name, each offering the
/// modules the file doesn't import yet; a module imports modules the same way.
#[test]
fn an_import_completes_wherever_one_goes_leaving_out_what_the_file_imports() {
    let list = "maker: M\nimport:\n  - radio\n  ";
    let new = offered(list, 4, false);
    assert_eq!(
        new.iter().map(|c| c.label.as_str()).collect::<Vec<_>>(),
        ["garmin/gns-430"]
    );
    assert_eq!(new[0].kind, CompletionKind::Module);
    assert_eq!(new[0].insert, "- garmin/gns-430");
    assert_eq!(new[0].replace, Range::new(Pos::new(4, 3), Pos::new(4, 3)));
    assert_eq!(
        labels("maker: M\nimport:\n  ", 3, false),
        ["radio", "garmin/gns-430"]
    );
    let dash = offered("maker: M\nimport:\n  -", 3, false);
    assert_eq!(dash[0].insert, " radio");
    assert_eq!(dash[0].replace, Range::new(Pos::new(3, 4), Pos::new(3, 4)));
    let part = offered("maker: M\nimport:\n  - radio\n  - gar", 4, false);
    assert_eq!(
        part.iter().map(|c| c.label.as_str()).collect::<Vec<_>>(),
        ["garmin/gns-430"]
    );
    assert_eq!(part[0].replace, Range::new(Pos::new(4, 5), Pos::new(4, 8)));
    // The item the caret is in isn't one the file imports yet, however much of it is typed.
    assert_eq!(
        labels("maker: M\nimport:\n  - radio", 3, false),
        ["radio", "garmin/gns-430"]
    );
    assert_eq!(
        labels("maker: M\nimport:\n  - ", 3, true),
        ["radio", "garmin/gns-430"]
    );
}

#[test]
fn definition_and_hover_on_an_import_reach_its_module() {
    let module = "maker: Garmin\nname: GNS 430\n\nstate:\n  a:\n    name: A\n    read: L('A')\n    write: L('A')\n  b:\n    name: B\n    on: K('B')\n    write: K('B')\n";
    let profile = "maker: M\nimport: [radio, garmin/gns-430]\n";
    let ws = Workspace {
        files: BTreeMap::from([
            ("aircraft/a.yaml", profile),
            ("modules/radio.yaml", MODULE),
            ("modules/garmin/gns-430.yaml", module),
        ]),
    };
    // Each item of a bracketed list goes to its own module.
    let second = Pos::new(2, "import: [radio, gar".chars().count());
    assert_eq!(
        definition(&ws, "aircraft/a.yaml", second)[0].path,
        "modules/garmin/gns-430.yaml"
    );
    assert_eq!(
        definition(&ws, "aircraft/a.yaml", Pos::new(2, 12))[0].path,
        "modules/radio.yaml"
    );
    let (shown, range) = hover_import(&ws, "aircraft/a.yaml", second).expect("a hover");
    assert_eq!(
        shown,
        "`profiles/modules/garmin/gns-430.yaml`, with 1 state entry and 1 event entry"
    );
    assert_eq!(range, Range::new(Pos::new(2, 17), Pos::new(2, 31)));
    let (shown, _) = hover_import(&ws, "aircraft/a.yaml", Pos::new(2, 12)).expect("a hover");
    assert_eq!(
        shown,
        "`profiles/modules/radio.yaml`, with 1 state entry and 0 event entries"
    );
    assert!(hover_import(&ws, "aircraft/a.yaml", Pos::new(1, 3)).is_none());
}

const VARIANTS: &str =
    "maker: M\nname: A\nstatus: complete\n\naircraft:\n  variants:\n    basic: x\n    g1000: y\n\n";

/// An import or a display written as a key, `- gns-430:` with `variants:` below it, completes its
/// fields where Enter puts the caret below it, and the variants it names; once it has each field
/// it takes, Enter goes back to the list, where the next module completes, leaving out the keyed
/// one.
#[test]
fn an_import_or_a_display_written_as_a_key_completes_its_field_and_then_the_next_item() {
    let lines = |text: &str| text.split('\n').count();
    let keyed = format!("{VARIANTS}import:\n  - radio\n  - garmin/gns-430:\n");
    let below = indent_after(&keyed, lines(&keyed)).expect("an indent");
    let field = format!("{keyed}{}", " ".repeat(below));
    assert_eq!(
        labels(&field, lines(&field), false),
        ["variants", "exclude"]
    );
    assert!(
        labels(&field, lines(&field), true).is_empty(),
        "a module can't scope its imports"
    );
    let only = format!("{VARIANTS}import:\n  - garmin/gns-430:\n      variants: ");
    assert_eq!(labels(&only, lines(&only), false), ["basic", "g1000"]);
    let scoped = format!("{VARIANTS}import:\n  - garmin/gns-430:\n      variants: basic\n");
    let more = format!(
        "{scoped}{}",
        " ".repeat(indent_after(&scoped, lines(&scoped)).expect("an indent"))
    );
    assert_eq!(labels(&more, lines(&more), false), ["exclude"]);
    let done = format!("{scoped}      exclude: a\n");
    let next = format!(
        "{done}{}",
        " ".repeat(indent_after(&done, lines(&done)).expect("an indent"))
    );
    let new = offered(&next, lines(&next), false);
    assert_eq!(
        new.iter().map(|c| c.label.as_str()).collect::<Vec<_>>(),
        ["radio"]
    );
    assert_eq!(new[0].insert, "- radio");
    let display = format!("{VARIANTS}displays:\n  - AS1000_PFD:\n      ");
    assert_eq!(labels(&display, lines(&display), false), ["variants"]);
}

#[test]
fn definition_and_hover_on_an_import_written_as_a_key_reach_its_module_and_its_variants() {
    let profile = "maker: M\naircraft:\n  variants:\n    basic: x\nimport:\n  - radio\n  - garmin/gns-430:\n      variants: basic\n";
    let ws = Workspace {
        files: BTreeMap::from([
            ("aircraft/a.yaml", profile),
            ("modules/radio.yaml", MODULE),
            (
                "modules/garmin/gns-430.yaml",
                "maker: Garmin\nname: GNS 430\n",
            ),
        ]),
    };
    let key = Pos::new(7, 8);
    assert_eq!(
        definition(&ws, "aircraft/a.yaml", key)[0].path,
        "modules/garmin/gns-430.yaml"
    );
    let (shown, range) = hover_import(&ws, "aircraft/a.yaml", key).expect("a hover");
    assert_eq!(
        shown,
        "`profiles/modules/garmin/gns-430.yaml`, with 0 state entries and 0 event entries"
    );
    assert_eq!(range, Range::new(Pos::new(7, 5), Pos::new(7, 19)));
    let (shown, _) = hover(profile, Pos::new(8, 8)).expect("a hover on variants");
    assert_eq!(
        shown,
        "**variants**: The variant IDs the module applies to, with every entry, display, and module it brings, and -<id> for one it leaves out\n\nOptional."
    );
    let variant = definition(&ws, "aircraft/a.yaml", Pos::new(8, 18));
    assert_eq!(variant[0].range.start, Pos::new(4, 5));
}

/// The formatter keeps each item's form, bare or written as a key, and writes a keyed item's
/// `variants` as an entry's, 2 past its key and in brackets.
#[test]
fn the_formatter_keeps_an_items_form_and_writes_its_variants_in_brackets() {
    let typed = format!(
        "{VARIANTS}import:\n  - radio\n  - garmin/gns-430:\n        variants:\n          - basic\n          - -g1000\n\ndisplays:\n  - AS530:\n      variants: basic\n  - AS1000_PFD\n"
    );
    let written = format!(
        "{VARIANTS}import:\n  - radio\n  - garmin/gns-430:\n      variants: [basic, -g1000]\n\ndisplays:\n  - AS530:\n      variants: basic\n  - AS1000_PFD\n"
    );
    assert_eq!(formatted(&typed), written);
    assert_eq!(formatted(&written), written);
}

/// A G1000 module that imports another, so an import of it brings `nav_ident` too.
const G1000: &str = "import: nav\nstate:\n  softkey_1:\n    name: Softkey 1\n    on: H('SOFTKEY_1')\n    write: H('SOFTKEY_1')\n  map_range:\n    name: Map range\n    read: L('RANGE')\n    write: L('RANGE')\n";
const NAV: &str =
    "state:\n  nav_ident:\n    name: NAV ident\n    read: L('IDENT')\n    write: L('IDENT')\n";

/// The files beside a profile that imports the G1000 module as `text` does.
fn beside(text: &str) -> Workspace<'_> {
    Workspace {
        files: BTreeMap::from([
            ("aircraft/a.yaml", text),
            ("modules/g1000.yaml", G1000),
            ("modules/nav.yaml", NAV),
        ]),
    }
}

/// An import's `exclude` completes the keys of every entry its module brings, through the modules
/// it imports too, each with its entry's name, on its line, in brackets, and a line to a key,
/// where it leaves out the keys the list holds already.
#[test]
fn an_imports_exclude_completes_the_keys_its_module_brings() {
    let lines = |text: &str| text.split('\n').count();
    let at = |text: &str| offered_beside(text, lines(text), false, &beside(text));
    let head = format!("{VARIANTS}import:\n  - g1000:\n      ");
    let field = at(&head);
    let exclude = field
        .iter()
        .find(|c| c.label == "exclude")
        .expect("exclude");
    assert_eq!(
        (exclude.insert.as_str(), exclude.again),
        ("exclude:\n  - $0", true)
    );

    let offered = at(&format!("{head}exclude: "));
    let keys: Vec<&str> = offered.iter().map(|c| c.label.as_str()).collect();
    assert_eq!(keys, ["softkey_1", "map_range", "nav_ident"]);
    assert_eq!(offered[0].kind, CompletionKind::EventEntry);
    assert_eq!(offered[1].kind, CompletionKind::StateEntry);
    assert_eq!(offered[0].detail.as_deref(), Some("Softkey 1"));

    let listed = format!("{head}exclude:\n        - map_range\n        - ");
    assert_eq!(labels_of(&at(&listed)), ["softkey_1", "nav_ident"]);
    let next = format!("{head}exclude:\n        - map_range\n        ");
    let new = at(&next);
    assert_eq!(labels_of(&new), ["softkey_1", "nav_ident"]);
    assert_eq!(new[0].insert, "- softkey_1");
    // A list in brackets, as an author may type one before the formatter writes it a line to a
    // key, completes its next key too.
    let bracketed = format!("{head}exclude: [nav_ident, ");
    assert!(labels_of(&at(&bracketed)).contains(&"softkey_1"));
    // A module the workspace doesn't hold offers nothing to exclude.
    let unknown = format!("{VARIANTS}import:\n  - radio:\n      exclude: ");
    assert!(at(&unknown).is_empty());
    // Each import's list leaves out its own keys alone, so a second import of the module offers
    // what the first excludes.
    let twice = format!(
        "{VARIANTS}import:\n  - g1000:\n      exclude: map_range\n  - g1000:\n      exclude: "
    );
    assert_eq!(
        labels_of(&at(&twice)),
        ["softkey_1", "map_range", "nav_ident"]
    );
}

fn labels_of(completions: &[Completion]) -> Vec<&str> {
    completions.iter().map(|c| c.label.as_str()).collect()
}

/// Go to Definition and a hover on a key an import excludes reach the module's entry, in the module
/// that declares it, and Find All References and Rename on the entry reach the exclusion, so a
/// rename keeps the profile loading.
#[test]
fn a_key_an_import_excludes_reaches_its_entry_and_follows_a_rename() {
    let profile = format!(
        "{VARIANTS}import:\n  - g1000:\n      exclude:\n        - map_range\n        - nav_ident\n"
    );
    let ws = beside(&profile);
    let nav = Pos::new(line_of(&profile, "- nav_ident"), 12);
    let found = definition(&ws, "aircraft/a.yaml", nav);
    assert_eq!(found.len(), 1);
    assert_eq!(
        (found[0].path.as_str(), found[0].range.start),
        ("modules/nav.yaml", Pos::new(2, 3))
    );
    let (shown, range) = hover_import(&ws, "aircraft/a.yaml", nav).expect("a hover");
    assert_eq!(
        shown,
        "**NAV ident**, a state entry in `profiles/modules/nav.yaml`"
    );
    assert_eq!(range.start, Pos::new(nav.line, 11));

    let refs = references(&ws, "modules/nav.yaml", Pos::new(2, 4), false);
    assert_eq!(refs.len(), 1, "{refs:?}");
    assert_eq!(
        (refs[0].path.as_str(), refs[0].range.start.line),
        ("aircraft/a.yaml", nav.line)
    );
    let edits = rename(&ws, "aircraft/a.yaml", nav, "nav_id").expect("renames");
    let files: Vec<&str> = edits.iter().map(|(p, _)| p.as_str()).collect();
    assert_eq!(files, ["aircraft/a.yaml", "modules/nav.yaml"]);
}

/// Profile `a` excludes the G1000 module's `map_range` and defines its own, and profile `b` takes
/// the module whole, each with a script that reads `map_range`, and the module's `softkey_1`
/// reads it too when `shared`.
fn replacing(shared: bool) -> [(&'static str, String); 4] {
    let a = "maker: M\nimport:\n  - g1000:\n      exclude:\n        - map_range\nstate:\n  map_range:\n    name: My range\n    read: L('MY_RANGE')\n    write: |\n      (value) => write(L('MY_RANGE'), state.map_range)\n";
    let b = "maker: M\nimport: g1000\nstate:\n  light:\n    name: Light\n    read: L('LIGHT')\n    write: |\n      (value) => write(L('LIGHT'), state.map_range)\n";
    let g1000 = if shared {
        G1000.replace(
            "    write: H('SOFTKEY_1')\n",
            "    write: |\n      (value) => write(H('SOFTKEY_1'), state.map_range)\n",
        )
    } else {
        G1000.to_string()
    };
    [
        ("aircraft/a.yaml", a.to_string()),
        ("aircraft/b.yaml", b.to_string()),
        ("modules/g1000.yaml", g1000),
        ("modules/nav.yaml", NAV.to_string()),
    ]
}

fn files(found: &[profile_language::Location]) -> Vec<(&str, usize)> {
    found
        .iter()
        .map(|l| (l.path.as_str(), l.range.start.line))
        .collect()
}

/// Where a profile excludes a module's entry and defines its own under its key, the two are
/// different entries: navigation follows each profile to the one it keeps, and renaming either
/// leaves the other, with the reads that reach it.
#[test]
fn a_profiles_entry_that_replaces_an_excluded_one_is_an_entry_of_its_own() {
    let texts = replacing(false);
    let ws = Workspace {
        files: texts.iter().map(|(p, t)| (*p, t.as_str())).collect(),
    };
    let (a, b, g1000) = (&texts[0].1, &texts[1].1, &texts[2].1);
    let pos = |text: &str, needle: &str| {
        let line = line_of(text, needle);
        let column = text
            .lines()
            .nth(line - 1)
            .expect("the line")
            .find(needle)
            .expect("it")
            + 2;
        Pos::new(line, column)
    };
    let mine = pos(a, "map_range:");
    let theirs = pos(g1000, "map_range:");
    let read_a = pos(a, "map_range)");
    let read_b = pos(b, "map_range)");

    assert_eq!(
        files(&definition(&ws, "aircraft/a.yaml", read_a)),
        [("aircraft/a.yaml", mine.line)]
    );
    assert_eq!(
        files(&definition(&ws, "aircraft/b.yaml", read_b)),
        [("modules/g1000.yaml", theirs.line)]
    );
    assert_eq!(
        files(&references(&ws, "aircraft/a.yaml", mine, false)),
        [("aircraft/a.yaml", read_a.line)]
    );

    let renamed = |path: &str, at: Pos| {
        let edits = rename(&ws, path, at, "range_knob").expect("renames");
        edits
            .into_iter()
            .map(|(p, e)| (p, e.iter().map(|e| e.range.start.line).collect::<Vec<_>>()))
            .collect::<Vec<_>>()
    };
    // The profile's own entry and its read, and nothing of the module's.
    assert_eq!(
        renamed("aircraft/a.yaml", mine),
        [("aircraft/a.yaml".to_string(), vec![mine.line, read_a.line])]
    );
    // The module's entry, the exclusion that names it, and the other profile's read, and nothing
    // of the replacement's.
    let exclusion = line_of(a, "- map_range");
    assert_eq!(
        renamed("modules/g1000.yaml", theirs),
        [
            ("aircraft/a.yaml".to_string(), vec![exclusion]),
            ("aircraft/b.yaml".to_string(), vec![read_b.line]),
            ("modules/g1000.yaml".to_string(), vec![theirs.line]),
        ]
    );
    assert_eq!(
        renamed("aircraft/a.yaml", Pos::new(exclusion, 12)),
        renamed("modules/g1000.yaml", theirs)
    );
}

/// A module's read of a key one profile replaces reads a different entry in each profile, so Go
/// to Definition goes to both, and a rename of either, or from the read, changes nothing and
/// names the module.
#[test]
fn a_rename_that_no_one_edit_fits_names_the_module_and_changes_nothing() {
    let texts = replacing(true);
    let ws = Workspace {
        files: texts.iter().map(|(p, t)| (*p, t.as_str())).collect(),
    };
    let (a, g1000) = (&texts[0].1, &texts[2].1);
    let read = Pos::new(line_of(g1000, "state.map_range"), 45);
    assert_eq!(definition(&ws, "modules/g1000.yaml", read).len(), 2);
    let mine = Pos::new(line_of(a, "  map_range:"), 4);
    let theirs = Pos::new(line_of(g1000, "  map_range:"), 4);
    for (path, at) in [
        ("aircraft/a.yaml", mine),
        ("modules/g1000.yaml", theirs),
        ("modules/g1000.yaml", read),
    ] {
        let refused = rename(&ws, path, at, "range_knob").expect_err("refuses");
        assert!(
            refused.starts_with("A `state.map_range` in modules/g1000.yaml reads this entry"),
            "{refused}"
        );
    }
    // Find All References still lists the module's read, which reaches the entry in one profile.
    let found = references(&ws, "aircraft/a.yaml", mine, false);
    assert!(
        found.iter().any(|l| l.path == "modules/g1000.yaml"),
        "{found:?}"
    );
}

/// The formatter puts an import's fields in their table's order, `variants` then `exclude`, and
/// writes an `exclude` a line to a key, as it writes `ignore`.
#[test]
fn the_formatter_writes_an_imports_exclude_a_line_to_a_key_after_its_variants() {
    let typed = format!(
        "{VARIANTS}import:\n  - g1000:\n      exclude: [softkey_1, map_range]\n      variants: g1000\n"
    );
    let written = format!(
        "{VARIANTS}import:\n  - g1000:\n      variants: g1000\n      exclude:\n        - softkey_1\n        - map_range\n"
    );
    assert_eq!(formatted(&typed), written);
    assert_eq!(formatted(&written), written);
}

/// A field typed at its keyed item's own column, which YAML reads as a second key of the item,
/// goes 2 past the key, as its author meant; a keyed item's value broken across lines keeps its
/// place through every format; and a colon in an item's comment makes no key of it, so its TODO
/// is written as one and its import still reaches its module.
#[test]
fn the_formatter_places_a_keyed_items_field_and_leaves_a_comments_colon_alone() {
    let slipped = format!("{VARIANTS}import:\n  - garmin/gns-430:\n    variants: basic\n");
    assert_eq!(
        formatted(&slipped),
        format!("{VARIANTS}import:\n  - garmin/gns-430:\n      variants: basic\n")
    );
    let broken = format!("{VARIANTS}import:\n  - garmin/gns-430: [basic,\n      g1000]\n");
    assert_eq!(formatted(&broken), broken);
    let noted = format!("{VARIANTS}import:\n  - radio   # todo: check its modes\n");
    assert_eq!(
        formatted(&noted),
        format!("{VARIANTS}import:\n  - radio   # TODO: check its modes\n")
    );
    let ws = Workspace {
        files: BTreeMap::from([
            ("aircraft/a.yaml", noted.as_str()),
            ("modules/radio.yaml", MODULE),
        ]),
    };
    let at = Pos::new(line_of(&noted, "  - radio"), 6);
    assert_eq!(
        definition(&ws, "aircraft/a.yaml", at)[0].path,
        "modules/radio.yaml"
    );
}
