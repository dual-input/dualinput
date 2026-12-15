//! State sync's `checklist` block: what pilots set before the flight starts, checked at its
//! places, written into a bundle and read back as its author wrote it, and given to the aircraft
//! its `variants`, or the imports of the module that holds it, name.

use std::collections::BTreeMap;

use profile_engine::{
    Compiled, Files, LEVEL, Profile, Report, Schema, check, program, read, schema, source, write,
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

const HEAD: &str = "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    basic: x\n    g1000: y\n    skis: z\n";

/// A module that holds one checklist item, keyed `key`, with `more` after its fields.
fn module(key: &str, more: &str) -> String {
    format!("maker: M\nname: N\nchecklist:\n  {key}:\n    name: N\n    value: V\n{more}")
}

fn checked(files: &[(&str, &str)]) -> Report {
    source(&tree(files), "p.yaml").map_or_else(|r| r, |s| check(&s, LEVEL))
}

/// The profile its bundle reads back as, and the bundle's text.
fn built(files: &[(&str, &str)]) -> (Profile, String) {
    let s = source(&tree(files), "p.yaml").expect("loads");
    let report = check(&s, LEVEL);
    assert!(report.diagnostics.is_empty(), "{report}");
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

/// The keys of the items an aircraft that carries `variant` has.
fn keys(p: &Profile, variant: &str) -> Vec<String> {
    p.clone()
        .resolve(vec![variant.to_string()])
        .features
        .state_sync
        .checklist
        .into_iter()
        .map(|i| i.key)
        .collect()
}

#[test]
fn an_item_comes_back_from_a_bundle_as_its_author_wrote_it() {
    let profile = format!(
        "{HEAD}checklist:\n  altimeter:\n    name: Standby altimeter\n    value: '29.90'\n    description: |\n      Under the bezel.\n      Turn it slowly.\n  map_page:\n    name: 'GPS: left'\n    value: Map page\n    variants: [basic, -skis]\n"
    );
    let (p, text) = built(&[("p.yaml", &profile)]);
    let items = &p.features.state_sync.checklist;
    assert_eq!(items[0].value, "29.90", "a number keeps its last zero");
    assert_eq!(
        items[0].description.as_deref(),
        Some("Under the bezel.\nTurn it slowly.\n")
    );
    assert_eq!(items[1].name, "GPS: left");
    assert_eq!(keys(&p, "basic"), ["altimeter", "map_page"]);
    assert_eq!(keys(&p, "g1000"), ["altimeter"]);
    assert!(
        text.contains(
            "  map_page:\n    name: \"GPS: left\"\n    value: Map page\n    variants:\n      - basic\n      - -skis\n"
        ),
        "{text}"
    );
}

/// A key YAML reads as a word of its own when it's plain, as `true`, keeps its quotes in a bundle,
/// an item's and an entry's alike, or the bundle wouldn't read back.
#[test]
fn a_key_that_needs_its_quotes_keeps_them_in_a_bundle() {
    let profile = format!(
        "{HEAD}checklist:\n  'true':\n    name: N\n    value: V\nstate:\n  'null':\n    name: A\n    read: L('A')\n    write: none\n  'false':\n    name: B\n    on: H('B')\n    write: H('B')\n"
    );
    let (p, _) = built(&[("p.yaml", &profile)]);
    assert_eq!(keys(&p, "basic"), ["true"]);
    assert_eq!(
        (p.state[0].key.as_str(), p.events[0].key.as_str()),
        ("null", "false")
    );
}

/// A module's items apply where the imports that bring it do, as its entries do, and follow the
/// profile's own. Two imports with different lists reach `adf` here, and a bundle keeps each list.
#[test]
fn a_modules_items_follow_the_profiles_and_its_imports_variants() {
    let profile = format!(
        "{HEAD}import:\n  - gns:\n      variants: basic\n  - adf:\n      variants: g1000\nchecklist:\n  brakes:\n    name: Parking brake\n    value: Set\n"
    );
    let gns = module("gns_page", "import: adf\n");
    let adf = module("adf_mode", "");
    let (p, text) = built(&[
        ("p.yaml", profile.as_str()),
        ("modules/gns.yaml", gns.as_str()),
        ("modules/adf.yaml", adf.as_str()),
    ]);
    assert_eq!(keys(&p, "basic"), ["brakes", "gns_page", "adf_mode"]);
    assert_eq!(keys(&p, "g1000"), ["brakes", "adf_mode"]);
    assert_eq!(keys(&p, "skis"), ["brakes"]);
    let adf = text.split("  adf_mode:\n").nth(1).expect("adf's item");
    assert!(
        adf.starts_with(
            "    name: N\n    value: V\n    variants:\n      - [g1000]\n      - [basic]\n"
        ),
        "{text}"
    );
}

#[test]
fn each_error_is_reported_at_its_place() {
    for (block, code, line, column) in [
        ("checklist:\n", "type", 9, 10),
        (
            "checklist:\n  Map:\n    name: M\n    value: V\n",
            "key-form",
            10,
            3,
        ),
        (
            "checklist:\n  state:\n    name: M\n    value: V\n",
            "key-taken",
            10,
            3,
        ),
        ("checklist:\n  map:\n    name: M\n", "required", 10, 3),
        (
            "checklist:\n  map:\n    name: M\n    value: 29.90\n",
            "type",
            12,
            12,
        ),
        (
            "checklist:\n  map:\n    name: M\n    value: true\n",
            "type",
            12,
            12,
        ),
        (
            "checklist:\n  map:\n    name: M\n    value: V\n    notes: n\n",
            "unknown-field",
            13,
            5,
        ),
        (
            "checklist:\n  map:\n    name: M\n    value: V\n    variants: ifd\n",
            "variant-unknown",
            13,
            15,
        ),
    ] {
        let yaml = format!("{HEAD}{block}");
        let found = checked(&[("p.yaml", &yaml)]);
        let d = found
            .diagnostics
            .iter()
            .find(|d| d.code == code)
            .unwrap_or_else(|| panic!("no {code} in:\n{yaml}\ngot:\n{found}"));
        assert_eq!((d.at.line, d.at.column), (line, column), "{code}: {found}");
        assert_eq!(
            found.diagnostics.len(),
            1,
            "one mistake, one error: {found}"
        );
    }
}

/// Variant IDs belong to each profile, so a module names none, and two files can't both define a
/// key, since the profile's author couldn't tell which of the two an error meant.
#[test]
fn a_module_names_no_variants_and_shares_no_key_with_another_file() {
    let profile = format!("{HEAD}import:\n  - gns\n  - adf\n");
    let gns = module("page", "    variants: basic\n");
    let adf = module("page", "");
    let report = checked(&[
        ("p.yaml", profile.as_str()),
        ("modules/gns.yaml", gns.as_str()),
        ("modules/adf.yaml", adf.as_str()),
    ]);
    let found: Vec<(&str, &str, usize)> = report
        .errors()
        .map(|d| (d.code.as_str(), d.at.file.as_str(), d.at.line))
        .collect();
    assert_eq!(found.len(), 2, "{report}");
    assert!(
        found.contains(&("module-only", "modules/gns.yaml", 7)),
        "{report}"
    );
    assert!(
        found.contains(&("key-twice", "modules/adf.yaml", 4)),
        "{report}"
    );
}

/// `exclude` leaves out a module's entries alone, so a checklist item's key in one names nothing.
#[test]
fn an_import_excludes_no_checklist_item() {
    let profile = format!("{HEAD}import:\n  - gns:\n      exclude: page\n");
    let report = checked(&[
        ("p.yaml", profile.as_str()),
        ("modules/gns.yaml", module("page", "").as_str()),
    ]);
    let codes: Vec<&str> = report.errors().map(|d| d.code.as_str()).collect();
    assert_eq!(codes, ["exclude-missing"], "{report}");
}

#[test]
fn a_modules_schema_leaves_out_an_items_variants() {
    for (file, has) in [(Schema::Profile, true), (Schema::Module, false)] {
        let s: Value = serde_json::from_str(&schema(LEVEL, file)).expect("JSON");
        let item = &s["properties"]["checklist"]["additionalProperties"];
        assert_eq!(item["required"], serde_json::json!(["name", "value"]));
        assert_eq!(item["properties"]["variants"].is_object(), has);
    }
}
