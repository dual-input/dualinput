//! An aircraft carries every variant that covers it: its folder's, its preset's, and each pattern
//! it matches. A `variants` list applies where it names a carried variant and leaves out none:
//! what each aircraft loads, whose `location` point it takes, the errors when two entries watch
//! one name or two patterns' points tie, and the bundle, which holds each list as written.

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

/// The C172's variants with the IFD's preset named exactly, in `basic`'s folder.
const HEAD: &str = "maker: Asobo
name: Cessna 172 Skyhawk
status: partial
aircraft:
  variants:
    basic: asobo_c172sp
    g1000: asobo_c172sp_g1000
    ifd_passengers: asobo_c172sp/presets/workingtitle/c172sp_ifd_passengers
";

/// The C172's variants as layers: two folders, the IFD's presets by a pattern, and attachments
/// across both folders, as the user writes them (user, 2026-12-05).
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
    skis:
      - asobo_c172sp/presets/asobo/c172sp_*_skis
      - asobo_c172sp_g1000/presets/asobo/c172sp_*_skis
";

/// A module's `maker` and `name`, which every module needs.
const MODULE_HEAD: &str = "maker: M\nname: N\n";

/// An entry keyed `key` that watches `L:<watched>`, with `more` among its fields.
fn entry(key: &str, watched: &str, more: &str) -> String {
    format!("  {key}:\n    name: N\n    read: L('{watched}')\n    write: L('{watched}')\n{more}")
}

fn checked(files: &[(&str, &str)]) -> Report {
    check(&source(&tree(files), "p.yaml").expect("loads"), LEVEL)
}

/// The profile its bundle reads back as, as a core reads it, and the bundle's text.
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

/// The variants the aircraft at `path` carries, the most specific first, as a core reads them.
fn carried(p: &Profile, path: &str) -> Vec<String> {
    p.carried(path).iter().map(|c| c.id.to_string()).collect()
}

/// The keys of the entries a core loads for the aircraft at `path`.
fn loads(p: &Profile, path: &str) -> Vec<String> {
    let carried = carried(p, path);
    assert!(!carried.is_empty(), "a variant covers {path}");
    p.clone()
        .resolve(carried)
        .state
        .into_iter()
        .map(|e| e.key)
        .collect()
}

const IFD: &str = "asobo_c172sp/presets/workingtitle/c172sp_ifd_passengers";
const IFD_AERIAL: &str = "asobo_c172sp/presets/workingtitle/c172sp_ifd_aerialad";
const CLASSIC: &str = "asobo_c172sp/presets/asobo/c172sp_classic";
const CLASSIC_AERIAL: &str = "asobo_c172sp/presets/asobo/c172sp_classic_aerialad";
const G1000: &str = "asobo_c172sp_g1000/presets/asobo/c172sp_avionics";
const G1000_SKIS: &str = "asobo_c172sp_g1000/presets/asobo/c172sp_avionics_passengers_skis";

fn codes(report: &Report) -> Vec<&str> {
    report.diagnostics.iter().map(|d| d.code.as_str()).collect()
}

#[test]
fn a_preset_in_a_folder_variant_loads_what_names_either() {
    let profile = format!(
        "{HEAD}state:\n{}{}{}{}",
        entry("clock", "CLOCK", "    variants: basic\n"),
        entry("ifd_knob", "IFD_KNOB", "    variants: ifd_passengers\n"),
        entry("g1000_knob", "G1000_KNOB", "    variants: g1000\n"),
        entry("battery", "BATTERY", ""),
    );
    let (p, text) = built(&[("p.yaml", &profile)]);
    assert_eq!(carried(&p, IFD), ["ifd_passengers", "basic"]);
    assert_eq!(loads(&p, CLASSIC), ["clock", "battery"]);
    assert_eq!(loads(&p, IFD), ["clock", "ifd_knob", "battery"]);
    assert_eq!(loads(&p, G1000), ["g1000_knob", "battery"]);
    // The bundle holds the list as written.
    assert!(
        text.contains("  clock:\n    name: N\n    read: L('CLOCK')\n    write: L('CLOCK')\n    variants:\n      - basic\n"),
        "{text}"
    );
}

#[test]
fn a_minus_leaves_out_every_aircraft_that_carries_the_variant() {
    let profile = format!(
        "{HEAD}state:\n{}{}{}",
        entry("clock", "CLOCK", "    variants: [basic, -ifd_passengers]\n"),
        entry("yoke_lock", "YOKE_LOCK", "    variants: -ifd_passengers\n"),
        entry("trim", "TRIM", "    variants:\n      - -basic\n"),
    );
    let (p, text) = built(&[("p.yaml", &profile)]);
    assert_eq!(loads(&p, CLASSIC), ["clock", "yoke_lock"]);
    assert_eq!(loads(&p, IFD), Vec::<String>::new());
    assert_eq!(loads(&p, G1000), ["yoke_lock", "trim"]);
    assert!(
        text.contains("write: L('YOKE_LOCK')\n    variants:\n      - -ifd_passengers\n"),
        "{text}"
    );
}

/// Each C172 preset carries its folder's variant and every pattern it matches, and loads what
/// names any of them, less what leaves one out.
#[test]
fn layers_load_together_and_a_minus_leaves_a_layer_out() {
    let profile = format!(
        "{LAYERS}import:\n  - asobo_mpa_gns530:\n      variants: [basic, -ifd]\n  - workingtitle_ifd550:\n      variants: ifd\nstate:\n{}{}{}{}",
        entry("clock", "CLOCK", "    variants: basic\n"),
        entry("banner", "BANNER", "    variants: aerial_advertising\n"),
        entry("ski_lever", "SKIS", "    variants: skis\n"),
        entry("battery", "BATTERY", ""),
    );
    let gns = format!("{MODULE_HEAD}state:\n{}", entry("gns_com", "GNS_COM", ""));
    let ifd = format!("{MODULE_HEAD}state:\n{}", entry("ifd_com", "IFD_COM", ""));
    let (p, _) = built(&[
        ("p.yaml", &profile),
        ("modules/asobo_mpa_gns530.yaml", &gns),
        ("modules/workingtitle_ifd550.yaml", &ifd),
    ]);
    assert_eq!(
        carried(&p, IFD_AERIAL),
        ["ifd", "aerial_advertising", "basic"],
        "patterns before their folder, in the profile's order"
    );
    assert_eq!(carried(&p, G1000_SKIS), ["skis", "g1000"]);
    let cases: [(&str, &[&str]); 6] = [
        (CLASSIC, &["clock", "battery", "gns_com"]),
        (CLASSIC_AERIAL, &["clock", "banner", "battery", "gns_com"]),
        (IFD, &["clock", "battery", "ifd_com"]),
        (IFD_AERIAL, &["clock", "banner", "battery", "ifd_com"]),
        (G1000, &["battery"]),
        (G1000_SKIS, &["ski_lever", "battery"]),
    ];
    for (path, want) in cases {
        let mut got = loads(&p, path);
        let mut want: Vec<String> = want.iter().map(|k| k.to_string()).collect();
        got.sort();
        want.sort();
        assert_eq!(got, want, "{path}");
    }
}

#[test]
fn an_import_a_seat_and_a_display_apply_as_an_entry_does() {
    let profile = format!(
        "{HEAD}import:\n  - radio:\n      variants: basic\n  - gns:\n      variants: [basic, -ifd_passengers]\ndisplays:\n  - AS530:\n      variants: basic\n  - AS1000_PFD:\n      variants: -basic\nseats:\n  pilot:\n    name: Pilot\n    hip: [0, 0, 0]\n    knees: [0, 0]\n    feet: [0, 0]\n    eye: [0, 0]\n    variants: [basic, -ifd_passengers]\n"
    );
    let radio = format!("{MODULE_HEAD}state:\n{}", entry("radio_com", "RADIO", ""));
    let gns = format!("{MODULE_HEAD}state:\n{}", entry("gns_com", "GNS", ""));
    let (p, _) = built(&[
        ("p.yaml", &profile),
        ("modules/radio.yaml", &radio),
        ("modules/gns.yaml", &gns),
    ]);
    assert_eq!(loads(&p, CLASSIC), ["radio_com", "gns_com"]);
    assert_eq!(loads(&p, IFD), ["radio_com"]);
    let on = |path: &str| p.clone().resolve(carried(&p, path));
    assert_eq!(displays(&on(IFD)), ["AS530"]);
    assert!(on(IFD).features.avatars.seats.is_empty());
    assert_eq!(displays(&on(G1000)), ["AS1000_PFD"]);
    assert_eq!(on(CLASSIC).features.avatars.seats.len(), 1);
}

/// A preset's point beats a pattern's, and a pattern's beats its folder's; the bundle keeps the
/// map as written, and a core picks the point by what the aircraft carries.
#[test]
fn the_most_specific_carried_variant_with_a_point_gives_it() {
    let profile = format!(
        "{LAYERS}    ifd_aerial: {IFD_AERIAL}\nstate:\n{}",
        entry(
            "mixture",
            "MIXTURE",
            "    location:\n      basic: [0.1, 0.2, 0.3]\n      ifd: [0.4, 0.5, 0.6]\n      ifd_aerial: [0.7, 0.8, 0.9]\n"
        ),
    );
    let (p, text) = built(&[("p.yaml", &profile)]);
    let at = |path: &str| {
        let e = p
            .state
            .iter()
            .find(|e| e.key == "mixture")
            .expect("mixture");
        let carried = carried(&p, path);
        let location = e.features.avatars.location.as_ref().expect("a location");
        location
            .at(&carried)
            .map(|(by, point)| (by.map(String::from), point))
    };
    assert_eq!(at(CLASSIC), Some((Some("basic".into()), [0.1, 0.2, 0.3])));
    assert_eq!(at(IFD), Some((Some("ifd".into()), [0.4, 0.5, 0.6])));
    assert_eq!(
        at(IFD_AERIAL),
        Some((Some("ifd_aerial".into()), [0.7, 0.8, 0.9]))
    );
    assert_eq!(at(G1000), None);
    assert!(
        text.contains("    location:\n      basic: [0.1, 0.2, 0.3]\n      ifd: [0.4, 0.5, 0.6]\n      ifd_aerial: [0.7, 0.8, 0.9]\n"),
        "{text}"
    );
}

/// Two patterns one aircraft can match are equally specific, so a point for each fails rather
/// than leaving the hand to the order of `aircraft.variants` (user, 2026-12-05).
#[test]
fn two_patterns_points_on_one_aircraft_fail() {
    let profile = format!(
        "{LAYERS}state:\n{}",
        entry(
            "throttle",
            "THROTTLE",
            "    location:\n      ifd: [0.4, 0.5, 0.6]\n      aerial_advertising: [0.7, 0.8, 0.9]\n"
        ),
    );
    let report = checked(&[("p.yaml", &profile)]);
    assert_eq!(codes(&report), ["location-tie"], "{report}");
    let d = &report.diagnostics[0];
    assert!(
        d.message
            .contains("`ifd`'s `asobo_c172sp/presets/workingtitle/c172sp_ifd_*`")
            && d.message
                .contains("`asobo_c172sp/presets/*/c172sp_*_aerialad`"),
        "{report}"
    );
    let apart = profile.replace("aerial_advertising: [0.7", "g1000: [0.7");
    assert!(checked(&[("p.yaml", &apart)]).diagnostics.is_empty());
}

/// A preset that names where two patterns meet settles nothing for the other presets both match,
/// so their points still tie; so do a pattern's and another variant's pattern path that cover
/// some aircraft as patterns, though one of its paths is a preset.
#[test]
fn a_tie_stands_beside_a_preset_and_where_a_variant_covers_by_pattern_and_by_preset() {
    let profile = format!(
        "{LAYERS}    ifd_aerial: {IFD_AERIAL}\nstate:\n{}",
        entry(
            "throttle",
            "THROTTLE",
            "    location:\n      ifd: [0.4, 0.5, 0.6]\n      aerial_advertising: [0.7, 0.8, 0.9]\n      ifd_aerial: [0.1, 0.2, 0.3]\n"
        ),
    );
    let report = checked(&[("p.yaml", &profile)]);
    assert_eq!(codes(&report), ["location-tie"], "{report}");
    let mixed = format!(
        "maker: M\nname: A\nstatus: partial\naircraft:\n  variants:\n    x: [f/presets/a/x1, f/presets/b/x*]\n    y: f/presets/*/x*\nstate:\n{}",
        entry(
            "throttle",
            "THROTTLE",
            "    location:\n      x: [0.4, 0.5, 0.6]\n      y: [0.7, 0.8, 0.9]\n"
        ),
    );
    let report = checked(&[("p.yaml", &mixed)]);
    assert_eq!(codes(&report), ["location-tie"], "{report}");
}

/// A module two imports bring, for `basic` and for `aerial_advertising`, watches a name an
/// `aerial_advertising` entry watches too: leaving the module out of `aerial_advertising` would
/// undo its own import, so the error is the one for both entries.
#[test]
fn a_name_watched_twice_by_a_module_two_imports_bring_gets_no_advice_that_undoes_one() {
    let profile = format!(
        "{LAYERS}import:\n  - radio:\n      variants: basic\n  - banner:\n      variants: aerial_advertising\nstate:\n{}",
        entry(
            "banner_light",
            "LIGHT",
            "    variants: aerial_advertising\n"
        ),
    );
    let lights = format!("{MODULE_HEAD}state:\n{}", entry("light", "LIGHT", ""));
    let importing = format!("{MODULE_HEAD}import: lights\n");
    let report = checked(&[
        ("p.yaml", &profile),
        ("modules/radio.yaml", &importing),
        ("modules/banner.yaml", &importing),
        ("modules/lights.yaml", &lights),
    ]);
    assert_eq!(codes(&report), ["watch-twice"], "{report}");
    assert!(
        report.diagnostics[0]
            .message
            .contains("already watches L('LIGHT')"),
        "{report}"
    );
}

/// A module imported for `basic` loads on the IFD's presets, which carry `ifd`, where a module
/// imported for `ifd` watches the same name, so the error goes on the first import, which
/// `-ifd` settles.
#[test]
fn a_name_watched_twice_through_a_folder_fails_on_the_import_that_names_it() {
    let profile = |gns: &str| {
        format!(
            "{LAYERS}import:\n  - asobo_mpa_gns530:\n      variants: {gns}\n  - ifd:\n      variants: ifd\n"
        )
    };
    let gns = format!("{MODULE_HEAD}state:\n{}", entry("gns_com", "COM_FREQ", ""));
    let ifd = format!(
        "{MODULE_HEAD}state:\n{}{}",
        entry("ifd_com", "COM_FREQ", ""),
        entry("ifd_nav", "NAV_FREQ", "")
    );
    let files = |p: &str| -> Report {
        checked(&[
            ("p.yaml", p),
            ("modules/asobo_mpa_gns530.yaml", &gns),
            ("modules/ifd.yaml", &ifd),
        ])
    };
    let report = files(&profile("basic"));
    assert_eq!(codes(&report), ["watch-twice"], "{report}");
    let d = &report.diagnostics[0];
    assert_eq!((d.at.file.as_str(), d.at.line), ("p.yaml", 16));
    assert_eq!(
        d.message,
        "`asobo_mpa_gns530` is imported for `basic`, which also brings it to aircraft that carry `ifd`, where its `gns_com` watches L('COM_FREQ') as `ifd_com` does. Leave the import out of `ifd` with `-ifd` in its `variants`"
    );
    let left_out = files(&profile("[basic, -ifd]"));
    assert!(left_out.diagnostics.is_empty(), "{left_out}");
}

/// Two modules imported for two patterns that one preset matches watch one name there, so the
/// error names both patterns.
#[test]
fn a_name_watched_twice_where_two_patterns_overlap_names_both() {
    let profile = format!(
        "{LAYERS}import:\n  - ifd:\n      variants: ifd\n  - banner:\n      variants: aerial_advertising\n"
    );
    let ifd = format!("{MODULE_HEAD}state:\n{}", entry("ifd_com", "COM_FREQ", ""));
    let banner = format!(
        "{MODULE_HEAD}state:\n{}",
        entry("banner_com", "COM_FREQ", "")
    );
    let report = checked(&[
        ("p.yaml", &profile),
        ("modules/ifd.yaml", &ifd),
        ("modules/banner.yaml", &banner),
    ]);
    assert_eq!(codes(&report), ["watch-twice"], "{report}");
    let message = &report.diagnostics[0].message;
    assert!(
        message.starts_with("`banner` is imported for `aerial_advertising`")
            && message.contains("`asobo_c172sp/presets/*/c172sp_*_aerialad`")
            && message.contains("`asobo_c172sp/presets/workingtitle/c172sp_ifd_*`")
            && message.ends_with("with `-ifd` in its `variants`"),
        "{report}"
    );
}

/// A profile's own entry that loads on a preset through its folder's variant gets the error on
/// its `variants`; a pair that also watches the name where neither is more specific gets the one
/// for both.
#[test]
fn a_name_watched_twice_through_an_entrys_own_list_fails_on_its_list() {
    let profile = format!(
        "{HEAD}state:\n{}{}",
        entry("clock", "CLOCK", "    variants: basic\n"),
        entry("ifd_clock", "CLOCK", "    variants: ifd_passengers\n"),
    );
    let report = checked(&[("p.yaml", &profile)]);
    assert_eq!(codes(&report), ["watch-twice"], "{report}");
    let d = &report.diagnostics[0];
    assert_eq!((d.at.line, d.at.column), (14, 15), "{report}");
    assert!(
        d.message
            .starts_with("`clock`'s `variants` names `basic`, which also brings it to aircraft that carry `ifd_passengers`")
            && d.message.ends_with("with `-ifd_passengers`"),
        "{report}"
    );
    let both = profile.replace(
        "variants: ifd_passengers",
        "variants: [basic, ifd_passengers]",
    );
    let report = checked(&[("p.yaml", &both)]);
    assert_eq!(codes(&report), ["watch-twice"], "{report}");
    assert!(
        report.diagnostics[0]
            .message
            .starts_with("`clock` already watches L('CLOCK') on basic, ifd_passengers + basic"),
        "{report}"
    );
}

#[test]
fn a_list_that_applies_on_no_aircraft_or_a_bare_minus_fails() {
    let profile = format!(
        "{LAYERS}state:\n{}{}",
        entry("a", "A", "    variants: [ifd, -basic]\n"),
        entry("b", "B", "    variants: [basic, '-']\n"),
    );
    let report = checked(&[("p.yaml", &profile)]);
    let found: Vec<(&str, usize)> = report
        .diagnostics
        .iter()
        .map(|d| (d.code.as_str(), d.at.line))
        .collect();
    assert_eq!(
        found,
        [("variant-none", 20), ("variant-unknown", 25)],
        "{report}"
    );
}

/// A folder is named exactly, so a profile can't claim other aircraft, and a `*` stays within
/// one part of a path.
#[test]
fn a_star_in_a_folder_or_a_double_star_fails() {
    for (path, wanted) in [
        (
            "asobo_c172sp*/presets/asobo/c172sp_*_skis",
            "can't hold a `*`",
        ),
        ("asobo_*", "can't hold a `*`"),
        (
            "asobo_c172sp/presets/**/c172sp_*_skis",
            "never crosses a `/`",
        ),
    ] {
        let profile =
            format!("maker: M\nname: A\nstatus: partial\naircraft:\n  variants:\n    a: {path}\n");
        let report = checked(&[("p.yaml", &profile)]);
        assert!(
            codes(&report).contains(&"variant-path")
                && report.diagnostics[0].message.contains(wanted),
            "{path}: {report}"
        );
    }
}

/// TypeScript checks each write function against what it reads on each set of variants an
/// aircraft it runs on can carry, so a banner function that reads the GNS 530's entry gets one
/// check where the entry loads, and one with the whole of `state` where it doesn't, as on the IFD's
/// aerial advertising preset, which fails.
#[test]
fn a_script_has_a_check_for_each_way_what_it_reads_differs() {
    let banner = "    variants: aerial_advertising\n";
    let profile = format!(
        "{LAYERS}import:\n  - gns:\n      variants: [basic, -ifd]\nstate:\n  banner:\n    name: N\n    read: L('BANNER')\n    write: |\n      (value) => write(L('BANNER'), state.gns_com)\n{banner}",
    );
    let gns = format!("{MODULE_HEAD}state:\n{}", entry("gns_com", "GNS_COM", ""));
    let s = source(
        &tree(&[("p.yaml", &profile), ("modules/gns.yaml", &gns)]),
        "p.yaml",
    )
    .expect("loads");
    let program = program(&s, LEVEL);
    let texts: Vec<&str> = program.checks.iter().map(|f| f.text.as_str()).collect();
    assert_eq!(texts.len(), 2, "{texts:#?}");
    let classic_aerial = texts
        .iter()
        .find(|t| t.contains("readonly gns_com"))
        .expect("a check where the GNS loads");
    assert!(
        !classic_aerial.contains("readonly banner"),
        "{classic_aerial}"
    );
    let ifd_aerial = texts
        .iter()
        .find(|t| t.contains("readonly banner"))
        .expect("a check with the whole of `state` where it doesn't");
    assert!(!ifd_aerial.contains("readonly gns_com"), "{ifd_aerial}");
}

/// `only` went with no alias, so a source that still writes it fails, and the error lists the
/// field that took its place.
#[test]
fn only_in_a_source_is_an_unknown_field() {
    let profile = format!("{HEAD}state:\n{}", entry("a", "A", "    only: basic\n"));
    let report = checked(&[("p.yaml", &profile)]);
    assert_eq!(codes(&report), ["unknown-field"], "{report}");
    assert!(
        report.diagnostics[0].message.contains("`variants`"),
        "{report}"
    );
}
