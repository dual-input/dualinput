//! A preset's variant inherits the variant that names its folder, and a `variants` list leaves a
//! variant out with `-<id>`: what each reaches, a `location`'s point for a variant the map gives
//! none, the error when inheriting makes two entries watch one name, and the bundle, which holds
//! each list expanded so a core that reads it as written loads the same entries.

use std::collections::BTreeMap;

use profile_engine::features::avatars::Location;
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

/// The C172's variants as its profile names them, with the IFD's preset in `basic`'s folder.
const HEAD: &str = "maker: Asobo
name: Cessna 172 Skyhawk
status: partial
aircraft:
  variants:
    basic: asobo_c172sp
    g1000: asobo_c172sp_g1000
    ifd_passengers: asobo_c172sp/presets/workingtitle/c172sp_ifd_passengers
";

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

/// The keys of the entries a core loads for the aircraft at `path`, picking its variant as a
/// core does.
fn loads(p: &Profile, path: &str) -> Vec<String> {
    let variant = p.covers(path).expect("a variant covers it").to_string();
    p.clone()
        .resolve(&variant)
        .state
        .into_iter()
        .map(|e| e.key)
        .collect()
}

const IFD: &str = "asobo_c172sp/presets/workingtitle/c172sp_ifd_passengers";
const CLASSIC: &str = "asobo_c172sp/presets/asobo/c172sp_classic";
const G1000: &str = "asobo_c172sp_g1000/presets/asobo/c172sp_avionics";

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
    assert_eq!(loads(&p, CLASSIC), ["clock", "battery"]);
    assert_eq!(loads(&p, IFD), ["clock", "ifd_knob", "battery"]);
    assert_eq!(loads(&p, G1000), ["g1000_knob", "battery"]);
    // The bundle holds the list expanded, under the key a core of 0.2.0 reads.
    assert!(
        text.contains("  clock:\n    name: N\n    read: L('CLOCK')\n    write: L('CLOCK')\n    only:\n      - basic\n      - ifd_passengers\n"),
        "{text}"
    );
    assert!(!text.contains("variants:\n      -"), "{text}");
}

#[test]
fn a_minus_leaves_a_variant_out_with_whatever_inherits_it() {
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
        text.contains("  yoke_lock:\n    name: N\n    read: L('YOKE_LOCK')\n    write: L('YOKE_LOCK')\n    only:\n      - basic\n      - g1000\n"),
        "a list that only leaves out starts from every variant: {text}"
    );
}

#[test]
fn an_import_a_seat_and_a_display_inherit_and_leave_out_as_an_entry_does() {
    let profile = format!(
        "{HEAD}import:\n  - radio:\n      variants: basic\n  - gns:\n      variants: [basic, -ifd_passengers]\ndisplays:\n  - AS530:\n      variants: basic\n  - AS1000_PFD:\n      variants: -basic\nseats:\n  pilot:\n    name: Pilot\n    hip: [0, 0, 0]\n    knees: [0, 0]\n    feet: [0, 0]\n    eye: [0, 0]\n    variants: [basic, -ifd_passengers]\n"
    );
    let radio = format!("state:\n{}", entry("radio_com", "RADIO", ""));
    let gns = format!("state:\n{}", entry("gns_com", "GNS", ""));
    let (p, _) = built(&[
        ("p.yaml", &profile),
        ("modules/radio.yaml", &radio),
        ("modules/gns.yaml", &gns),
    ]);
    assert_eq!(loads(&p, CLASSIC), ["radio_com", "gns_com"]);
    assert_eq!(loads(&p, IFD), ["radio_com"]);
    let ifd = p.clone().resolve("ifd_passengers");
    assert_eq!(displays(&ifd), ["AS530"]);
    assert!(ifd.features.avatars.seats.is_empty());
    let g1000 = p.clone().resolve("g1000");
    assert_eq!(displays(&g1000), ["AS1000_PFD"]);
    assert_eq!(p.resolve("basic").features.avatars.seats.len(), 1);
}

#[test]
fn a_preset_with_no_point_of_its_own_takes_its_folders_and_its_own_wins() {
    let profile = format!(
        "{HEAD}state:\n{}{}",
        entry(
            "fuel",
            "FUEL",
            "    location:\n      basic: [0.1, 0.2, 0.3]\n      g1000: [0.4, 0.5, 0.6]\n"
        ),
        entry(
            "mixture",
            "MIXTURE",
            "    location:\n      basic: [0.1, 0.2, 0.3]\n      ifd_passengers: [0.7, 0.8, 0.9]\n"
        ),
    );
    let (p, text) = built(&[("p.yaml", &profile)]);
    let at = |key: &str, variant: &str| {
        let e = p.state.iter().find(|e| e.key == key).expect("the entry");
        e.features
            .avatars
            .location
            .as_ref()
            .and_then(|l: &Location| l.at(variant))
    };
    assert_eq!(at("fuel", "ifd_passengers"), Some([0.1, 0.2, 0.3]));
    assert_eq!(at("mixture", "ifd_passengers"), Some([0.7, 0.8, 0.9]));
    assert_eq!(at("mixture", "g1000"), None);
    // The bundle holds the point, so a core reads it by the one variant it loads.
    assert!(
        text.contains("    location:\n      basic: [0.1, 0.2, 0.3]\n      g1000: [0.4, 0.5, 0.6]\n      ifd_passengers: [0.1, 0.2, 0.3]\n"),
        "{text}"
    );
}

/// A module imported for `basic` reaches `ifd_passengers`, where a module imported for it
/// watches the same name, so the error goes on the first import, which `-ifd_passengers` settles.
#[test]
fn a_name_watched_twice_through_inheriting_fails_on_the_import_that_inherits() {
    let profile = |gns: &str| {
        format!(
            "{HEAD}import:\n  - asobo_mpa_gns530:\n      variants: {gns}\n  - ifd:\n      variants: ifd_passengers\n"
        )
    };
    let gns = format!("state:\n{}", entry("gns_com", "COM_FREQ", ""));
    let ifd = format!(
        "state:\n{}{}",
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
    assert_eq!(
        (d.at.file.as_str(), d.at.line, d.at.column),
        ("p.yaml", 10, 5)
    );
    assert_eq!(
        d.message,
        "`asobo_mpa_gns530` is imported for `basic`, which brings it to `ifd_passengers`, a preset in `basic`'s folder, where its `gns_com` watches L('COM_FREQ') as `ifd_com` does. Leave the import out of `ifd_passengers` with `-ifd_passengers` in its `variants`"
    );
    let left_out = files(&profile("[basic, -ifd_passengers]"));
    assert!(left_out.diagnostics.is_empty(), "{left_out}");
}

/// A profile's own entry that reaches a preset through its folder's variant gets the error on its
/// `variants`; a pair that also watches the name where neither inherits gets the one for both.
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
            .starts_with("`clock`'s `variants` names `basic`, which brings it to `ifd_passengers`")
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
            .starts_with("`clock` already watches L('CLOCK') on basic, ifd_passengers"),
        "{report}"
    );
}

#[test]
fn a_list_that_leaves_out_every_variant_or_a_bare_minus_fails() {
    let profile = format!(
        "{HEAD}state:\n{}{}",
        entry("a", "A", "    variants: [ifd_passengers, -basic]\n"),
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
        [("variant-none", 14), ("variant-unknown", 19)],
        "{report}"
    );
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
