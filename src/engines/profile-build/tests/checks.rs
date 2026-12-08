//! TypeScript checks each write function once for each way what it reads differs across the sets
//! of variants it runs on, which finds what a check of every set finds, and a compiler keeps what
//! each check found and each script compiled to, so a check after an edit runs TypeScript only on
//! what the edit changed (record/areas/profiles/03-the-extension.md, "TypeScript in two
//! runtimes").

// Tests run off the core's loop, so they may start the thread the compiler needs, which the
// root's clippy.toml forbids only the loop.
#![allow(clippy::disallowed_methods)]

use std::collections::BTreeMap;
use std::path::PathBuf;

use profile_build::{Compiler, STACK, build};
use profile_engine::{
    Files, LEVEL, Program, Report, Source, check, place, program, program_per_set, source,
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

/// A profiles' folder on disk.
struct Disk(PathBuf);

impl Files for Disk {
    fn read(&self, path: &str) -> Option<Vec<u8>> {
        std::fs::read(self.0.join(path)).ok()
    }
}

/// A folder of profiles in the repository, by its path from its root.
fn folder(path: &str) -> Disk {
    Disk(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../..")
            .join(path),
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

/// TypeScript's errors on `p`'s check files, at the YAML's places.
fn type_errors(compiler: &mut Compiler, p: &Program) -> Report {
    place(
        p,
        &compiler.check(p).expect("TypeScript checks the program"),
    )
}

/// TypeScript's errors on `s` checked by what each script reads, after asserting a check of
/// every set of variants finds the same.
fn same_as_by_set(compiler: &mut Compiler, s: &Source) -> Report {
    let by_reads = type_errors(compiler, &program(s, LEVEL));
    let by_set = type_errors(compiler, &program_per_set(s, LEVEL));
    assert_eq!(by_reads.to_string(), by_set.to_string());
    by_reads
}

/// The C172's layers: two folders, the IFD's presets and aerial advertising by patterns.
const LAYERS: &str = "maker: Asobo
name: Cessna 172 Skyhawk
status: partial
aircraft:
  variants:
    basic: asobo_c172sp
    g1000: asobo_c172sp_g1000
    ifd: asobo_c172sp/presets/workingtitle/c172sp_ifd_*
    aerial_advertising:
      - asobo_c172sp/presets/*/c172sp_*_aerialad
      - asobo_c172sp_g1000/presets/*/c172sp_*_aerialad
import:
  - gns:
      variants: [basic, -ifd]
";

const GNS: &str = "maker: M
name: GNS
state:
  gns_com:
    name: GNS COM
    read: L('GNS_COM')
    write: L('GNS_COM')
";

/// An entry keyed `key` whose function is `function`, with `more` among its fields.
fn scripted(key: &str, function: &str, more: &str) -> String {
    format!("  {key}:\n    name: N\n    read: L('{key}')\n    write: |\n      {function}\n{more}")
}

/// The builder's own refusals, of a name Dual Input gives every script and of `expect` in an
/// event's function, come from a check by what each script reads as from a check of every set,
/// though no TypeScript error names a set.
#[test]
fn a_reserved_name_and_expect_in_an_event_fail_as_in_a_check_by_set() {
    let event = "  pressed:\n    name: Pressed\n    on: K('PRESSED')\n    write: |\n      (value) => {\n        write(H('PRESSED'))\n        expect(1)\n      }\n    variants: aerial_advertising\n";
    let profile = format!(
        "{LAYERS}state:\n{}{event}",
        scripted("light", "(value) => { const write = 1 }", "")
    );
    with_compiler(move |compiler| {
        let files = tree(&[("p.yaml", &profile), ("modules/gns.yaml", GNS)]);
        let s = source(&files, "p.yaml").expect("loads");
        let report = same_as_by_set(compiler, &s);
        let codes: Vec<&str> = report.errors().map(|d| d.code.as_str()).collect();
        assert!(
            codes.contains(&"reserved-name") && codes.contains(&"expect-event"),
            "{report}"
        );
    });
}

#[test]
fn the_test_profiles_check_as_a_check_of_every_set_does() {
    with_compiler(|compiler| {
        let profiles = folder("tools/test-profiles");
        for rel in ["aircraft/bksq-baronpro.yaml", "aircraft/asobo-c172sp.yaml"] {
            let s = source(&profiles, rel).expect("loads");
            let report = same_as_by_set(compiler, &s);
            assert!(!report.has_errors(), "{rel}: {report}");
        }
    });
}

/// A function that reads an entry some of its sets lack fails on those sets alone, by a check
/// with the whole of `state`, as a check of every set finds: whether it reads the entry by
/// name, through `state` whole, or by a key no entry has.
#[test]
fn a_function_that_reads_an_entry_some_sets_lack_fails_there_as_a_check_by_set_does() {
    with_compiler(|compiler| {
        for function in [
            "(value) => write(L('BANNER'), state.gns_com)",
            "(value) => { const s = state; write(L('BANNER'), s.gns_com) }",
            "(value) => write(L('BANNER'), state.gns_cmo)",
        ] {
            let profile = format!(
                "{LAYERS}state:\n{}",
                scripted("banner", function, "    variants: aerial_advertising\n")
            );
            let files = tree(&[("p.yaml", &profile), ("modules/gns.yaml", GNS)]);
            let s = source(&files, "p.yaml").expect("loads");
            let report = same_as_by_set(compiler, &s);
            let errors: Vec<&str> = report.errors().map(|d| d.message.as_str()).collect();
            assert!(!errors.is_empty(), "{function}");
            assert!(
                errors.iter().all(|e| e.contains("aerial_advertising")),
                "{function}: {report}"
            );
            if function.contains("gns_com") && !function.contains("const s") {
                assert_eq!(errors.len(), 1, "{report}");
                assert!(
                    errors[0].ends_with(
                        "(on aerial_advertising + g1000, ifd + aerial_advertising + basic)"
                    ),
                    "{report}"
                );
            }
        }
    });
}

/// A model, an engine, and a cabin, each a pattern, meet two at a time and all three together,
/// and a module imported for `[t1, -cabin]` and for `[t1, -engine]` loads wherever two of them
/// meet but not where all three do, so only a walk of all three finds that a `t1` function that
/// reads the module's entry fails there.
#[test]
fn a_function_fails_where_only_three_overlapping_variants_meet() {
    let profile = "maker: M
name: Family
status: partial
aircraft:
  variants:
    base: fam
    t1: fam/presets/x/t1_*
    engine: fam/presets/x/*_cfm_*
    cabin: fam/presets/x/*_pax
import:
  - gear:
      variants: [t1, -cabin]
  - gear:
      variants: [t1, -engine]
state:
";
    let profile = format!(
        "{profile}{}",
        scripted(
            "lever",
            "(value) => write(L('LEVER'), state.gear_light)",
            "    variants: t1\n"
        )
    );
    let gear = "maker: M\nname: Gear\nstate:\n  gear_light:\n    name: Gear light\n    read: L('GEAR')\n    write: L('GEAR')\n";
    with_compiler(move |compiler| {
        let files = tree(&[("p.yaml", &profile), ("modules/gear.yaml", gear)]);
        let s = source(&files, "p.yaml").expect("loads");
        let report = same_as_by_set(compiler, &s);
        let errors: Vec<&str> = report.errors().map(|d| d.message.as_str()).collect();
        assert_eq!(errors.len(), 1, "{report}");
        assert!(
            errors[0].ends_with("(on t1 + engine + cabin + base)"),
            "{report}"
        );
    });
}

/// An entry an import excludes isn't in `state`, so a function that reads it fails, the
/// profile's own or another of the module's, as a read of a key no entry has does; and once the
/// profile defines its own entry under that key, both read the profile's.
#[test]
fn a_read_of_an_excluded_entry_fails_until_the_profile_defines_its_own() {
    let gns = format!(
        "{GNS}{}",
        scripted(
            "gns_obs",
            "(value) => write(L('GNS_OBS'), state.gns_com)",
            ""
        )
    );
    let head = "maker: M\nname: A\nstatus: partial\naircraft:\n  variants:\n    basic: x\nimport:\n  - gns:\n      exclude: gns_com\nstate:\n";
    let reading = format!(
        "{head}{}",
        scripted("light", "(value) => write(L('LIGHT'), state.gns_com)", "")
    );
    let replacing = format!(
        "{reading}  gns_com:\n    name: My COM\n    read: L('MY_COM')\n    write: L('MY_COM')\n"
    );
    with_compiler(move |compiler| {
        let files = tree(&[("p.yaml", &reading), ("modules/gns.yaml", &gns)]);
        let s = source(&files, "p.yaml").expect("loads");
        assert!(!check(&s, LEVEL).has_errors(), "{}", check(&s, LEVEL));
        let report = same_as_by_set(compiler, &s);
        let files: Vec<&str> = report.errors().map(|d| d.at.file.as_str()).collect();
        assert_eq!(files, ["modules/gns.yaml", "p.yaml"], "{report}");
        assert!(
            report.errors().all(|d| d.message.contains("gns_com")),
            "{report}"
        );
        let files = tree(&[("p.yaml", &replacing), ("modules/gns.yaml", &gns)]);
        let s = source(&files, "p.yaml").expect("loads");
        assert!(!check(&s, LEVEL).has_errors(), "{}", check(&s, LEVEL));
        let report = same_as_by_set(compiler, &s);
        assert!(!report.has_errors(), "{report}");
    });
}

/// The made-up family of 25 overlapping paths in one folder builds, its write functions each
/// checked once, though an aircraft can carry 334 sets of its variants, among them a model, an
/// engine, and a cabin together.
#[test]
fn a_family_of_overlapping_patterns_checks_each_function_once() {
    with_compiler(|compiler| {
        let family = folder("src/engines/profile-build/tests/family");
        let rel = "aircraft/example-twin.yaml";
        let s = source(&family, rel).expect("loads");
        let p = program(&s, LEVEL);
        assert_eq!(p.checks.len(), p.scripts.len());
        assert_eq!(program_per_set(&s, LEVEL).checks.len(), 334);
        let built = build(&family, rel, compiler);
        assert!(built.bundle.is_some(), "{}", built.report);
    });
}

/// A check after an edit runs TypeScript only on the check files the edit changed: none for an
/// entry no function reads, one for one function's edit; and a build compiles only the scripts
/// it hasn't compiled before. What a check found before comes back as it was found.
#[test]
fn a_compiler_checks_and_compiles_only_what_changed() {
    with_compiler(|compiler| {
        let check = |compiler: &mut Compiler, text: &str| {
            let files = tree(&[("p.yaml", text), ("modules/gns.yaml", GNS)]);
            let s = source(&files, "p.yaml").expect("loads");
            assert!(!check(&s, LEVEL).has_errors(), "{}", check(&s, LEVEL));
            let before = compiler.ran().checked;
            let report = type_errors(compiler, &program(&s, LEVEL));
            (compiler.ran().checked - before, report.to_string())
        };
        let banner = "    variants: aerial_advertising\n";
        let profile = |light: &str, more: &str| {
            format!(
                "{LAYERS}state:\n{}{}{more}",
                scripted(
                    "banner",
                    "(value) => write(L('BANNER'), state.light)",
                    banner
                ),
                scripted("light", light, ""),
            )
        };
        let first = profile("(value) => write(L('LIGHT'), value)", "");
        assert_eq!(check(compiler, &first), (2, String::new()));
        assert_eq!(check(compiler, &first).0, 0);
        let unread = "  spare:\n    name: Spare\n    read: L('SPARE')\n    write: L('SPARE')\n";
        assert_eq!(
            check(
                compiler,
                &profile("(value) => write(L('LIGHT'), value)", unread)
            )
            .0,
            0
        );
        let edited = profile("(value) => write(L('LIGHT'), value * 2)", "");
        assert_eq!(check(compiler, &edited).0, 1);

        let failing = format!(
            "{LAYERS}state:\n{}",
            scripted(
                "banner",
                "(value) => write(L('BANNER'), state.gns_com)",
                banner
            )
        );
        let (ran, found) = check(compiler, &failing);
        assert!(ran > 0 && found.contains("gns_com"), "{found}");
        assert_eq!(check(compiler, &failing), (0, found));

        let baron = folder("tools/test-profiles");
        let rel = "aircraft/bksq-baronpro.yaml";
        let before = compiler.ran();
        let built = build(&baron, rel, compiler);
        let once = compiler.ran();
        assert!(once.compiled > before.compiled && once.checked > before.checked);
        let again = build(&baron, rel, compiler);
        assert_eq!(compiler.ran(), once);
        assert_eq!(again.bundle, built.bundle);
    });
}
