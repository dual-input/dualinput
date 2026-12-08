//! An import's `exclude`: the entries it names, a module's own or those of the modules it imports,
//! stay out of the profile and its bundle, a key the import doesn't bring fails the load, and the
//! profile may define its own entry under an excluded key.

use std::collections::BTreeMap;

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

const HEAD: &str =
    "maker: M\nname: A\nstatus: complete\naircraft:\n  variants:\n    basic: x\n    g1000: y\n";

/// An entry keyed `key` that watches and writes `L:<value>`.
fn entry(key: &str, value: &str) -> String {
    format!("  {key}:\n    name: N\n    read: L('{value}')\n    write: L('{value}')\n")
}

/// A module's `maker` and `name`, which every module needs.
const MODULE_HEAD: &str = "maker: M\nname: N\n";

/// A module whose entries are `keys`, each watching `L:<key>`, with `more` before them.
fn module(keys: &[&str], more: &str) -> String {
    let entries: String = keys.iter().map(|k| entry(k, k)).collect();
    format!("{MODULE_HEAD}{more}state:\n{entries}")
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

fn keys(p: &Profile) -> Vec<&str> {
    p.state.iter().map(|e| e.key.as_str()).collect()
}

fn codes(report: &Report) -> Vec<&str> {
    report.diagnostics.iter().map(|d| d.code.as_str()).collect()
}

/// `exclude` reaches the entries of the modules its module imports, as `variants` does, and an
/// import may take both.
#[test]
fn an_excluded_entry_stays_out_of_the_profile_and_its_bundle() {
    let profile = format!(
        "{HEAD}import:\n  - gns:\n      variants: basic\n      exclude:\n        - gns_obs\n        - nav_ident\n"
    );
    let gns = module(&["gns_com", "gns_obs"], "import: nav\n");
    let nav = module(&["nav_freq", "nav_ident"], "");
    let (p, text) = built(&[
        ("p.yaml", &profile),
        ("modules/gns.yaml", &gns),
        ("modules/nav.yaml", &nav),
    ]);
    assert_eq!(keys(&p), ["gns_com", "nav_freq"]);
    assert!(
        !text.contains("gns_obs") && !text.contains("nav_ident"),
        "{text}"
    );
    assert!(p.state.iter().all(|e| e.variants.applies(&["basic"])));
    assert!(p.state.iter().all(|e| !e.variants.applies(&["g1000"])));
}

/// A key the import doesn't bring fails at the key, naming the module and the nearest key it does
/// bring, so a module that renames an entry fails every profile that excludes it.
#[test]
fn a_key_the_import_doesnt_bring_fails_naming_the_key_and_the_module() {
    let profile = format!("{HEAD}import:\n  - gns:\n      exclude: [gns_cmo, nav_freq]\n");
    let gns = module(&["gns_com"], "");
    let nav = module(&["nav_freq"], "");
    let report = checked(&[
        ("p.yaml", &profile),
        ("modules/gns.yaml", &gns),
        ("modules/nav.yaml", &nav),
    ]);
    assert_eq!(
        codes(&report),
        ["exclude-missing", "exclude-missing"],
        "{report}"
    );
    let first = &report.diagnostics[0];
    assert_eq!((first.at.line, first.at.column), (10, 17), "{report}");
    assert_eq!(
        first.message,
        "`gns` brings no entry `gns_cmo`, so there's nothing to exclude. The nearest is `gns_com`"
    );
    // `nav` isn't among `gns`'s imports, so its entry isn't one `gns` brings.
    assert!(
        report.diagnostics[1]
            .message
            .ends_with("nothing to exclude")
    );
}

/// A missing module's import shows `module-missing` alone, not an error for each key it excludes.
#[test]
fn a_missing_modules_exclusions_add_no_error_of_their_own() {
    let profile = format!("{HEAD}import:\n  - gsn:\n      exclude: gns_com\n");
    let gns = module(&["gns_com"], "");
    let files = tree(&[("p.yaml", &profile), ("modules/gns.yaml", &gns)]);
    let (s, report) = profile_engine::partial_source(&files, "p.yaml", false);
    assert_eq!(codes(&report), ["module-missing"], "{report}");
    let checked = check(&s.expect("the profile reads"), LEVEL);
    assert!(checked.diagnostics.is_empty(), "{checked}");
}

/// The profile defines its own entry under a key it excludes, which `key-twice` would refuse
/// without the exclusion, and the bundle holds the profile's.
#[test]
fn a_profile_replaces_an_entry_it_excludes_with_its_own() {
    let mine = entry("gns_com", "MINE");
    let gns = module(&["gns_com", "gns_obs"], "");
    let excluding = format!("{HEAD}import:\n  - gns:\n      exclude: gns_com\nstate:\n{mine}");
    let (p, _) = built(&[("p.yaml", &excluding), ("modules/gns.yaml", &gns)]);
    assert_eq!(keys(&p), ["gns_com", "gns_obs"]);
    assert!(
        matches!(&p.state[0].read, profile_engine::Read::Name(n) if n.to_string() == "L('MINE')"),
        "{:?}",
        p.state[0].read
    );
    let importing = format!("{HEAD}import: gns\nstate:\n{mine}");
    let report = checked(&[("p.yaml", &importing), ("modules/gns.yaml", &gns)]);
    assert_eq!(codes(&report), ["key-twice"], "{report}");
}

/// A module two imports reach keeps an entry one of them excludes wherever the other applies.
#[test]
fn an_entry_two_imports_bring_stays_where_one_keeps_it() {
    let profile = format!(
        "{HEAD}import:\n  - gns:\n      variants: basic\n      exclude: adf\n  - adf:\n      variants: g1000\n"
    );
    let gns = module(&["gns_com"], "import: adf\n");
    let adf = module(&["adf"], "");
    let (p, _) = built(&[
        ("p.yaml", &profile),
        ("modules/gns.yaml", &gns),
        ("modules/adf.yaml", &adf),
    ]);
    let adf = p.state.iter().find(|e| e.key == "adf").expect("adf");
    assert!(adf.variants.applies(&["g1000"]));
    assert!(!adf.variants.applies(&["basic"]));
}

/// A module has no say over which of another module's entries a profile gets, so `exclude` in its
/// own import fails as `variants` there does.
#[test]
fn a_module_cant_exclude() {
    let profile = format!("{HEAD}import: gns\n");
    let gns = format!("{MODULE_HEAD}import:\n  - nav:\n      exclude: nav_freq\n");
    let nav = module(&["nav_freq"], "");
    let report = checked(&[
        ("p.yaml", &profile),
        ("modules/gns.yaml", &gns),
        ("modules/nav.yaml", &nav),
    ]);
    assert_eq!(codes(&report), ["module-only"], "{report}");
}

#[test]
fn the_profiles_schema_takes_exclude_on_an_import() {
    let schema: serde_json::Value = serde_json::from_str(&profile_engine::schema(
        LEVEL,
        profile_engine::Schema::Profile,
    ))
    .expect("a schema is JSON");
    let keyed = &schema["properties"]["import"]["anyOf"][1]["items"]["anyOf"][1]["additionalProperties"]
        ["anyOf"][1]["properties"];
    assert!(keyed.get("exclude").is_some(), "{keyed}");
}
