//! An import or a display scoped to some of a profile's variants with `variants`: what a scoped
//! import brings applies to its variants alone, a bundle carries that as each brought entry's
//! `variants`, a display keeps its own, and a module can't scope.

use std::collections::BTreeMap;

use profile_engine::features::pointer_sync::displays;
use profile_engine::{
    Compiled, Files, LEVEL, Profile, Report, check, program, read, source, write,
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

const HEAD: &str = "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    basic: x\n    g1000: y\n    skis: z\n";

/// A module's `maker` and `name`, which every module needs.
const MODULE_HEAD: &str = "maker: M\nname: N\n";

/// A module of one entry, keyed `key`, that watches `L:<key>`, with `more` after it.
fn module(key: &str, more: &str) -> String {
    format!(
        "{MODULE_HEAD}{more}state:\n  {key}:\n    name: N\n    read: L('{key}')\n    write: L('{key}')\n"
    )
}

fn checked(files: &[(&str, &str)]) -> Report {
    check(&source(&tree(files), "p.yaml").expect("loads"), LEVEL)
}

/// The profile its bundle reads back as, and the bundle's text.
fn built(files: &[(&str, &str)]) -> (Profile, String) {
    let s = source(&tree(files), "p.yaml").expect("loads");
    let report = check(&s, LEVEL);
    assert!(!report.has_errors(), "{report}");
    let bytes = write(
        &s,
        &Compiled {
            scripts: program(&s, LEVEL).scripts,
        },
    );
    let text = String::from_utf8(bytes.clone()).expect("UTF-8");
    let p = read(&bytes, LEVEL).unwrap_or_else(|r| panic!("{r}\n{text}"));
    (p, text)
}

fn keys(p: &Profile, variant: &str) -> Vec<String> {
    p.clone()
        .resolve(vec![variant.to_string()])
        .state
        .into_iter()
        .map(|e| e.key)
        .collect()
}

fn codes(report: &Report) -> Vec<&str> {
    report.diagnostics.iter().map(|d| d.code.as_str()).collect()
}

#[test]
fn a_scoped_import_brings_its_entries_displays_and_modules_to_its_variants_alone() {
    let profile = format!(
        "{HEAD}import:\n  - radio\n  - gns:\n      variants: basic\ndisplays:\n  - AS1000_PFD:\n      variants: [g1000, skis]\n"
    );
    let gns = module("gns_com", "import: gns_nav\ndisplays: AS530\n");
    let nav = module("gns_nav", "");
    let radio = module("radio_com", "");
    let files = [
        ("p.yaml", profile.as_str()),
        ("modules/gns.yaml", gns.as_str()),
        ("modules/gns_nav.yaml", nav.as_str()),
        ("modules/radio.yaml", radio.as_str()),
    ];
    let (p, text) = built(&files);
    assert_eq!(keys(&p, "basic"), ["radio_com", "gns_com", "gns_nav"]);
    assert_eq!(keys(&p, "g1000"), ["radio_com"]);
    assert_eq!(
        displays(&p.clone().resolve(vec!["basic".into()])),
        ["AS530"]
    );
    assert_eq!(
        displays(&p.clone().resolve(vec!["skis".into()])),
        ["AS1000_PFD"]
    );
    // A bundle has no `import`, so the module's variants go on each entry it brought.
    assert!(
        text.contains("  gns_com:\n    name: N\n    read: L('gns_com')\n    write: L('gns_com')\n    variants:\n      - basic\n"),
        "{text}"
    );
    assert!(
        text.contains("displays:\n  - AS1000_PFD:\n      variants:\n        - g1000\n        - skis\n  - AS530:\n      variants:\n        - basic\n"),
        "{text}"
    );
}

/// A module two imports reach applies wherever either brings it, and to every variant when either
/// brings it to every variant; so does a display named twice. A bundle keeps each list.
#[test]
fn a_module_two_imports_reach_applies_wherever_either_brings_it() {
    let profile = format!(
        "{HEAD}import:\n  - adf:\n      variants: g1000\n  - gns:\n      variants: basic\n  - panel:\n      variants: skis\ndisplays:\n  - AS530:\n      variants: skis\n"
    );
    let gns = module("gns_com", "import: adf\ndisplays: AS530\n");
    let adf = module("adf", "");
    let panel = module("panel_light", "import: lights\n");
    let lights = module("light", "");
    let files = [
        ("p.yaml", profile.as_str()),
        ("modules/gns.yaml", gns.as_str()),
        ("modules/adf.yaml", adf.as_str()),
        ("modules/panel.yaml", panel.as_str()),
        ("modules/lights.yaml", lights.as_str()),
    ];
    let (p, text) = built(&files);
    let adf = p.state.iter().find(|e| e.key == "adf").expect("adf");
    for (carried, applies) in [("basic", true), ("g1000", true), ("skis", false)] {
        assert_eq!(adf.variants.applies(&[carried]), applies, "{carried}");
    }
    assert!(
        text.contains("write: L('adf')\n    variants:\n      - [g1000]\n      - [basic]\n")
            || text.contains("write: L('adf')\n    variants:\n      - [basic]\n      - [g1000]\n"),
        "a bundle keeps both lists: {text}"
    );
    let shown = |carried: &str| displays(&p.clone().resolve(vec![carried.into()])).len();
    assert_eq!((shown("skis"), shown("basic"), shown("g1000")), (1, 1, 0));
    let everywhere = format!("{HEAD}import:\n  - gns:\n      variants: basic\n  - adf\n");
    let (p, _) = built(&[
        ("p.yaml", everywhere.as_str()),
        ("modules/gns.yaml", gns.as_str()),
        ("modules/adf.yaml", adf_text()),
    ]);
    let adf = p.state.iter().find(|e| e.key == "adf").expect("adf");
    assert!(adf.variants.is_every(), "{:?}", adf.variants);
}

fn adf_text() -> &'static str {
    "maker: M\nname: N\nstate:\n  adf:\n    name: N\n    read: L('adf')\n    write: L('adf')\n"
}

/// Two modules each brought to other variants may watch the same name, as two radios do.
#[test]
fn two_scoped_modules_may_watch_one_name_on_different_variants() {
    let profile = format!(
        "{HEAD}import:\n  - a:\n      variants: basic\n  - b:\n      variants: [g1000, skis]\n"
    );
    let a = format!(
        "{MODULE_HEAD}state:\n  a_com:\n    name: N\n    read: L('COM')\n    write: L('COM')\n"
    );
    let b = format!(
        "{MODULE_HEAD}state:\n  b_com:\n    name: N\n    read: L('COM')\n    write: L('COM')\n"
    );
    let report = checked(&[
        ("p.yaml", &profile),
        ("modules/a.yaml", &a),
        ("modules/b.yaml", &b),
    ]);
    assert!(report.diagnostics.is_empty(), "{report}");
    let overlapping = profile.replace("[g1000, skis]", "[g1000, basic]");
    let report = checked(&[
        ("p.yaml", &overlapping),
        ("modules/a.yaml", &a),
        ("modules/b.yaml", &b),
    ]);
    assert_eq!(codes(&report), ["watch-twice"], "{report}");
}

#[test]
fn an_unknown_variant_in_an_import_or_a_display_fails_as_on_an_entry() {
    let profile = format!(
        "{HEAD}import:\n  - radio:\n      variants: g100\ndisplays:\n  - AS530:\n      variants: [basic, skiis]\n"
    );
    let radio = module("radio_com", "");
    let report = checked(&[("p.yaml", &profile), ("modules/radio.yaml", &radio)]);
    assert_eq!(
        codes(&report),
        ["variant-unknown", "variant-unknown"],
        "{report}"
    );
}

/// A module has no variants, so `variants` in its own `import` or `displays` fails as on its
/// entries.
#[test]
fn a_module_cant_scope_its_imports_or_its_displays() {
    let profile = format!("{HEAD}import: gns\n");
    let gns = format!(
        "{MODULE_HEAD}import:\n  - nav:\n      variants: basic\ndisplays:\n  - AS530:\n      variants: basic\n  - AS430:\n"
    );
    let nav = format!("{MODULE_HEAD}authors: X\n");
    let report = checked(&[
        ("p.yaml", &profile),
        ("modules/gns.yaml", &gns),
        ("modules/nav.yaml", &nav),
    ]);
    assert_eq!(codes(&report), ["module-only", "module-only"], "{report}");
}

#[test]
fn an_item_written_as_a_key_takes_the_lists_form_and_only_its_fields() {
    let radio = module("radio_com", "");
    let refused = |block: &str| {
        let profile = format!("{HEAD}{block}");
        codes(&checked(&[
            ("p.yaml", &profile),
            ("modules/radio.yaml", &radio),
        ]))
        .into_iter()
        .map(String::from)
        .collect::<Vec<_>>()
    };
    assert_eq!(
        refused("import:\n  radio:\n    variants: basic\n"),
        ["type"]
    );
    assert_eq!(
        refused("import:\n  - radio:\n      name: Radio\n"),
        ["unknown-field"]
    );
    assert_eq!(
        refused("import:\n  - radio:\n      variants: basic\n    other: x\n"),
        ["type"]
    );
    assert_eq!(refused("import:\n  - radio: basic\n"), ["type"]);
    assert!(
        refused("import:\n  - radio:\n").is_empty(),
        "a key with no fields yet is the name"
    );
}

#[test]
fn an_import_named_twice_warns_whatever_its_variants() {
    let profile = format!(
        "{HEAD}import:\n  - radio:\n      variants: basic\n  - radio:\n      variants: g1000\n"
    );
    let radio = module("radio_com", "");
    let report = checked(&[("p.yaml", &profile), ("modules/radio.yaml", &radio)]);
    assert_eq!(codes(&report), ["import-twice"], "{report}");
    assert!(!report.has_errors());
}

#[test]
fn the_levels_schemas_take_an_import_or_a_display_written_as_a_key() {
    let parse = |file| -> serde_json::Value {
        serde_json::from_str(&profile_engine::schema(LEVEL, file)).expect("a schema is JSON")
    };
    let keyed = |s: &serde_json::Value, block: &str| {
        s["properties"][block]["anyOf"][1]["items"]["anyOf"][1]["additionalProperties"]["anyOf"][1]
            ["properties"]
            .clone()
    };
    let profile = parse(profile_engine::Schema::Profile);
    let module = parse(profile_engine::Schema::Module);
    for block in ["import", "displays"] {
        assert!(keyed(&profile, block).get("variants").is_some(), "{block}");
        assert_eq!(keyed(&module, block), serde_json::json!({}), "{block}");
    }
}
