//! The builder's own tests (record/areas/profiles/02-units.md, "Cases for the bench").

// Tests run off the core's loop, so they may start the thread the compiler needs, which the
// root's clippy.toml forbids only the loop.
#![allow(clippy::disallowed_methods)]

use std::collections::BTreeMap;

use profile_build::{Compiler, STACK, build};
use profile_engine::{Files, LEVEL, Write, read};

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

/// Runs `f` with a compiler, on a thread with the stack the compiler needs.
fn with_compiler(f: impl FnOnce(&mut Compiler) + Send + 'static) {
    std::thread::Builder::new()
        .stack_size(STACK)
        .spawn(move || f(&mut Compiler::new()))
        .expect("a thread should start")
        .join()
        .expect("the test's thread should end without a panic");
}

const PROFILE: &str = "\
maker: M
name: A
status: complete
authors: Dual Input
aircraft:
  variants:
    base: bksq-aircraft-baronpro
    press: bksq-aircraft-baronpropress
state:
  mixture_1:
    name: Left mixture
    read: L('BKSQ_MixtureLeverPosition_1')
    write: L('BKSQ_MixtureLeverPosition_1')
    variants: press
  fuel_pump:
    name: Fuel pump
    read: L('SWITCH_FUEL_PUMP_1_1')
    write: |
      (value: number) => {
        write(L('SWITCH_FUEL_PUMP_1_1'), value)
        write(H('FUEL'))
      }
  heading_bug:
    name: Heading bug
    read: A('AUTOPILOT HEADING LOCK DIR', 'Degrees')
    write: |
      (value) => write(K('HEADING_BUG_INC')).repeat(value).every('2 frames')
";

#[test]
fn a_profile_builds_to_the_same_bytes_twice_and_reads_back_at_its_level() {
    with_compiler(|compiler| {
        let files = tree(&[("aircraft/bksq-baronpro.yaml", PROFILE)]);
        let first = build(&files, "aircraft/bksq-baronpro.yaml", compiler);
        assert!(!first.report.has_errors(), "{}", first.report);
        let second = build(&files, "aircraft/bksq-baronpro.yaml", compiler);
        assert_eq!(first.bundle, second.bundle);
        assert_eq!(first.level, Some(1));
        assert_eq!(first.covers.len(), 2);
        let bundle = first.bundle.expect("a bundle");
        assert_eq!(first.hash, Some(profile_engine::hash(&bundle)));
        let p = read(&bundle, LEVEL).expect("the bundle reads back");
        let Write::Function(js) = &p.state[1].write else {
            panic!("a function")
        };
        assert!(!js.contains(": number"), "types are stripped: {js}");
        assert!(js.starts_with("(value) => {"), "{js}");
    });
}

#[test]
fn a_function_reading_a_key_one_variant_lacks_fails_at_its_line() {
    let profile = PROFILE.replace(
        "        write(H('FUEL'))\n",
        "        write(H('FUEL'), state.mixture_1)\n",
    );
    with_compiler(move |compiler| {
        let built = build(
            &tree(&[("aircraft/bksq-baronpro.yaml", &profile)]),
            "aircraft/bksq-baronpro.yaml",
            compiler,
        );
        assert!(built.bundle.is_none());
        let e = built.report.errors().next().expect("an error");
        assert_eq!(e.code, "TS2339", "{}", built.report);
        assert_eq!((e.at.line, e.at.column), (21, 32), "{}", built.report);
        assert!(e.message.ends_with("(on base)"), "{}", e.message);
    });
}

/// An `instrument()` entry's value is a number, or text with `'string'`, so a function compares
/// it as one with no conversion (record/areas/plugins/01-plugins.md, "Its values").
#[test]
fn an_instrument_entry_is_typed_as_a_number_or_with_string_as_text() {
    let entry = |watch: &str, body: &str| {
        format!(
            "{PROFILE}  knob:\n    name: Knob\n    read: {watch}\n    write: |\n      (value) => {{\n        {body}\n      }}\n"
        )
    };
    let number = entry(
        "instrument('KR87A', 'multiMode')",
        "if (value > state.knob) write(H('UP')).repeat(value - state.knob)",
    );
    let text = entry(
        "instrument('KR87A', 'ident', 'string')",
        "if (value != state.knob) write(H('UP')).repeat(Math.round(value))",
    );
    with_compiler(move |compiler| {
        let path = "aircraft/bksq-baronpro.yaml";
        let built = build(&tree(&[(path, &number)]), path, compiler);
        assert!(!built.report.has_errors(), "{}", built.report);
        let built = build(&tree(&[(path, &text)]), path, compiler);
        let e = built.report.errors().next().expect("an error");
        assert_eq!(e.code, "TS2345", "{}", built.report);
    });
}

#[test]
fn a_wrong_pace_in_a_chain_fails_the_type_check() {
    let profile = PROFILE.replace("'2 frames'", "'2 frame'");
    with_compiler(move |compiler| {
        let built = build(
            &tree(&[("aircraft/bksq-baronpro.yaml", &profile)]),
            "aircraft/bksq-baronpro.yaml",
            compiler,
        );
        let e = built.report.errors().next().expect("an error");
        assert_eq!(e.code, "TS2345", "{}", built.report);
    });
}

/// A chain offers each call only where it means something, so a completion shows what can come
/// next: `every()` spaces the repeats of one action, so it comes after `repeat()`, and each
/// comes once (record/areas/profiles/01-format-and-delivery.md, "Write functions").
#[test]
fn a_chain_takes_every_only_after_repeat_and_each_once() {
    let chain = |c: &str| PROFILE.replace(".repeat(value).every('2 frames')", c);
    let good = [chain(""), chain(".repeat(value)")];
    let bad = [
        chain(".every('2 frames')"),
        chain(".every('2 frames').repeat(value)"),
        chain(".repeat(value).repeat(2)"),
        chain(".repeat(value).every('2 frames').every('1 frame')"),
    ];
    with_compiler(move |compiler| {
        let path = "aircraft/bksq-baronpro.yaml";
        for profile in &good {
            let built = build(&tree(&[(path, profile)]), path, compiler);
            assert!(!built.report.has_errors(), "{}", built.report);
        }
        for profile in &bad {
            let built = build(&tree(&[(path, profile)]), path, compiler);
            let e = built.report.errors().next().expect("an error");
            assert_eq!(e.code, "TS2339", "{}", built.report);
        }
    });
}

/// A script may declare none of the names Dual Input gives every script, in any of the ways a
/// script declares a name, and the error lands on the declaring name in the YAML
/// (record/areas/profiles/03-the-extension.md, "Checks").
#[test]
fn a_script_that_declares_a_reserved_name_fails_at_its_place() {
    let profile = |body: &str| {
        format!(
            "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\n    b: y\nstate:\n  x:\n    name: X\n    read: L('X')\n    write: |\n      (value) => {{\n        {body}\n      }}\n"
        )
    };
    // Each body, the reserved name it declares, and the column of that name, on line 14.
    let cases = [
        ("const state = 1", "state", 15),
        ("let write = 1", "write", 13),
        ("function L() {}", "L", 18),
        ("let Z = 1", "Z", 13),
        ("let O = 1", "O", 13),
        ("const f = (A: number) => A", "A", 20),
        ("const { B } = { B: 1 }", "B", 17),
        ("const [K] = [1]", "K", 16),
        ("try { write(H('X')) } catch (H) {}", "H", 38),
        ("const g = function state() {}", "state", 28),
        ("class K {}", "K", 15),
        ("let expect = 1", "expect", 13),
        ("function wait() {}", "wait", 18),
    ];
    let messages = [
        (
            "state",
            "A script can't declare `state`, which holds the values of the profile's state entries",
        ),
        (
            "write",
            "A script can't declare `write`, which hands Dual Input an action",
        ),
        (
            "L",
            "A script can't declare `L`, which names an `L:` variable",
        ),
        (
            "Z",
            "A script can't declare `Z`, which names a `Z:` variable",
        ),
        (
            "O",
            "A script can't declare `O`, which names an `O:` variable",
        ),
        (
            "A",
            "A script can't declare `A`, which names an `A:` variable",
        ),
        (
            "B",
            "A script can't declare `B`, which names an input event",
        ),
        ("K", "A script can't declare `K`, which names a `K:` event"),
        ("H", "A script can't declare `H`, which names an `H:` event"),
        (
            "expect",
            "A script can't declare `expect`, which says what a state entry will read once its writes land",
        ),
        (
            "wait",
            "A script can't declare `wait`, which spaces a write function's actions",
        ),
    ];
    let cases: Vec<(String, &str, usize)> = cases
        .iter()
        .map(|(body, name, column)| (profile(body), *name, *column))
        .collect();
    with_compiler(move |compiler| {
        for (yaml, name, column) in &cases {
            let built = build(&tree(&[("p.yaml", yaml)]), "p.yaml", compiler);
            assert!(built.bundle.is_none(), "{yaml}");
            let found: Vec<_> = built
                .report
                .errors()
                .filter(|e| e.code == "reserved-name")
                .collect();
            assert_eq!(found.len(), 1, "{yaml}\n{}", built.report);
            let e = found[0];
            assert_eq!(
                (e.at.line, e.at.column),
                (14, *column),
                "{yaml}\n{}",
                built.report
            );
            let message = messages
                .iter()
                .find(|(n, _)| n == name)
                .expect("a message")
                .1;
            assert_eq!(e.message, message, "{yaml}");
        }
        // Every write function names its parameter `value`, which stays free, and a name that
        // only reads `state` or calls `write` declares nothing.
        let fine = profile("const on = state.x > 0; if (on) write(L('X'), value)");
        let built = build(&tree(&[("p.yaml", &fine)]), "p.yaml", compiler);
        assert!(!built.report.has_errors(), "{}", built.report);
    });
}

/// A write line whose call holds an expression is checked as the function that hands its call to
/// `write()`, so TypeScript's errors land in the line, and the bundle keeps it a line, compiled
/// (record/areas/profiles/03-the-extension.md, the note of stage 25).
#[test]
fn a_write_line_with_an_expression_builds_as_a_line_and_its_type_errors_land_in_it() {
    let profile = |write: &str| {
        format!(
            "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nstate:\n  x:\n    name: X\n    read: A('KOHLSMAN SETTING MB:0', 'Millibars')\n    write: {write}\n"
        )
    };
    let good = profile("K('KOHLSMAN_SET', Math.round(value * 16), 0)");
    let typo = profile("K('KOHLSMAN_SET', Math.rond(value * 16), 0)");
    let text = profile("L('X', 'Number', value.toUpperCase())");
    with_compiler(move |compiler| {
        let built = build(&tree(&[("p.yaml", &good)]), "p.yaml", compiler);
        assert!(!built.report.has_errors(), "{}", built.report);
        let p = read(&built.bundle.expect("a bundle"), LEVEL).expect("reads back");
        assert_eq!(
            p.state[0].write,
            Write::Line("K('KOHLSMAN_SET', Math.round(value * 16), 0)".into())
        );
        let built = build(&tree(&[("p.yaml", &typo)]), "p.yaml", compiler);
        let e = built.report.errors().next().expect("an error");
        assert!(e.code.starts_with("TS"), "{}", built.report);
        // `rond` sits at column 35 of line 11, where `write: ` takes 11 columns.
        assert_eq!((e.at.line, e.at.column), (11, 35), "{}", built.report);
        let built = build(&tree(&[("p.yaml", &text)]), "p.yaml", compiler);
        assert!(built.report.has_errors(), "a number has no toUpperCase()");
    });
}

#[test]
fn an_event_entrys_function_that_names_expect_fails_at_its_place() {
    let yaml = "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nstate:\n  x:\n    name: X\n    on: K('X')\n    write: |\n      (value) => {\n        write(H('X'))\n        expect(1)\n      }\n";
    with_compiler(move |compiler| {
        let built = build(&tree(&[("p.yaml", yaml)]), "p.yaml", compiler);
        assert!(built.bundle.is_none());
        let found: Vec<_> = built
            .report
            .errors()
            .filter(|e| e.code == "expect-event")
            .collect();
        assert_eq!(found.len(), 1, "{}", built.report);
        assert_eq!((found[0].at.line, found[0].at.column), (14, 9));
    });
}

/// A write function gets the JavaScript the sandbox runs, and nothing it lacks, which fails
/// the type check rather than the write (record/areas/profiles/log.md, 2026-10-24).
#[test]
fn a_write_function_types_what_the_sandbox_runs_and_nothing_it_lacks() {
    let profile = |body: &str| {
        format!(
            "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    a: x\nstate:\n  x:\n    name: X\n    read: L('X')\n    write: |\n      (value) => {{\n        {body}\n      }}\n"
        )
    };
    let fine = [
        "write(L('X'), Math.round(value * 10) / 10)",
        "write(L('X'), [1, 2, 3].map((n) => n * value).reduce((a, b) => a + b, 0))",
        "write(L('X'), Number.parseFloat(value.toFixed(2)))",
        "if (`${value}`.padStart(3, '0').startsWith('00')) write(H('X'))",
        "for (const [i, n] of [4, 5].entries()) write(L('X'), i + n)",
        "write(L('X'), Object.keys({ a: 1 }).length + /x+/.exec('xx')!.length)",
        "write(K('KOHLSMAN_SET', 2, value))",
        "write(K('KOHLSMAN_SET', 2), value)",
        "write(B('X_Toggle'))",
        "write(L('X', Math.round(value)))",
        "write(L('X', 'Number', value * 2))",
        "write(A('X', 'Percent', value * 100))",
        "write(L('X'), value); expect(Math.round(value))",
        "write(L('X'), value); expect('text')",
    ];
    let refused = [
        // A variable is set to a value, so one written with none fails here rather than at
        // every run (record/areas/profiles/01-format-and-delivery.md, "Write functions").
        "write(L('X'))",
        "write(A('X', 'Bool'))",
        "write(L('X', value), 1)",
        "write(L('X'), value); expect(true)",
        "write(L('X'), Math.random())",
        "write(L('X'), Date.now())",
        "write(L('X'), JSON.parse('1'))",
        "write(L('X'), new Map([[1, 2]]).size)",
        "Promise.resolve(1)",
        "queueMicrotask(() => write(H('X')))",
        "const later = async () => write(H('X'))",
    ];
    let cases: Vec<(String, bool)> = fine
        .iter()
        .map(|b| (profile(b), true))
        .chain(refused.iter().map(|b| (profile(b), false)))
        .collect();
    with_compiler(move |compiler| {
        for (yaml, ok) in &cases {
            let built = build(&tree(&[("p.yaml", yaml)]), "p.yaml", compiler);
            assert_eq!(!built.report.has_errors(), *ok, "{yaml}\n{}", built.report);
            if !ok {
                assert!(
                    built.report.errors().all(|e| e.code.starts_with("TS")),
                    "only TypeScript should refuse it:\n{yaml}\n{}",
                    built.report
                );
            }
        }
    });
}
