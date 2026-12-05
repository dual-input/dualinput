//! A profile's variants: which of them an aircraft carries, where a `variants` list applies, and
//! the aircraft a check walks to see what two variants share
//! (record/areas/profiles/01-format-and-delivery.md, "The aircraft and its variants").
//!
//! An aircraft carries every variant that covers it, so the C172's IFD aerial advertising preset
//! carries `basic`, which names its folder, and `ifd` and `aerial_advertising`, two patterns it
//! matches. A list applies where it names a variant the aircraft carries, or names none, and
//! leaves out none it carries, so the GNS 530's `[basic, -ifd]` loads in every aircraft of
//! `basic`'s folder but the IFD's. A preset needs no rule to get its folder's entries: the folder's
//! variant covers it, so it carries that variant too.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

use crate::check::is_variant_id;

/// How one of a variant's paths covers an aircraft, the most specific first, which decides
/// whose `location` point an aircraft takes.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Covering {
    /// A preset's whole path, as `asobo_c172sp/presets/workingtitle/c172sp_ifd_passengers`.
    Preset,
    /// A path with a `*` after its folder, as `asobo_c172sp/presets/workingtitle/c172sp_ifd_*`.
    Pattern,
    /// A folder alone, as `asobo_c172sp`, which covers every preset in it.
    Folder,
}

impl Covering {
    /// The kind of a variant's path, whether or not it covers anything.
    pub fn of(path: &str) -> Covering {
        if !path.contains('/') {
            Covering::Folder
        } else if path.contains('*') {
            Covering::Pattern
        } else {
            Covering::Preset
        }
    }
}

/// A variant an aircraft carries: its ID, the most specific of its paths that covers the
/// aircraft, and how that path covers it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Carried<'a> {
    pub id: &'a str,
    pub path: &'a str,
    pub how: Covering,
}

/// How `path`, one of a variant's paths, covers the aircraft at `aircraft`, the path the sim
/// service gives it, as `asobo_c172sp/presets/workingtitle/c172sp_ifd_aerialad`; none when it
/// doesn't. A folder covers every aircraft whose first part it names, and a preset or a pattern
/// one whose path has as many parts, each matching. A `*` stands for any text, none included,
/// within one part. Both compare ignoring case, since one load reported a relative, mixed-case
/// path and then an absolute, lowercase one (record/learn/foundations/02-02-aircraft.md).
pub fn covers_path(path: &str, aircraft: &str) -> Option<Covering> {
    let how = Covering::of(path);
    let covered = match how {
        Covering::Folder => part_matches(path, aircraft.split('/').next().unwrap_or(aircraft)),
        _ => {
            let (mine, theirs): (Vec<&str>, Vec<&str>) =
                (path.split('/').collect(), aircraft.split('/').collect());
            mine.len() == theirs.len() && mine.iter().zip(&theirs).all(|(p, t)| part_matches(p, t))
        }
    };
    covered.then_some(how)
}

/// Whether one aircraft can be covered by both `a` and `b`, two variants' paths: a folder and any
/// path in it, or two presets or patterns in one folder that one aircraft's path matches.
pub fn paths_overlap(a: &str, b: &str) -> bool {
    match (a.contains('/'), b.contains('/')) {
        (false, _) => covers_path(a, b).is_some(),
        (_, false) => covers_path(b, a).is_some(),
        _ => meet_paths(a, b).is_some(),
    }
}

/// Whether `text`, one part of a path, matches `pattern`, ignoring ASCII case, each `*` in
/// `pattern` standing for any run of characters, none included.
fn part_matches(pattern: &str, text: &str) -> bool {
    let (p, t): (Vec<char>, Vec<char>) = (lower(pattern), lower(text));
    // The usual walk for a pattern whose only wildcard is `*`: on a mismatch, the last `*` takes
    // one more character and the match goes on from there.
    let (mut i, mut j) = (0, 0);
    let mut star: Option<(usize, usize)> = None;
    while j < t.len() {
        if i < p.len() && p[i] == '*' {
            star = Some((i, j));
            i += 1;
        } else if i < p.len() && p[i] == t[j] {
            i += 1;
            j += 1;
        } else if let Some((s, taken)) = star {
            i = s + 1;
            j = taken + 1;
            star = Some((s, taken + 1));
        } else {
            return false;
        }
    }
    p[i..].iter().all(|c| *c == '*')
}

fn lower(text: &str) -> Vec<char> {
    text.chars().map(|c| c.to_ascii_lowercase()).collect()
}

/// The variants that cover the aircraft at `aircraft`, of `variants`' IDs and paths, the most
/// specific first: by how the most specific of a variant's paths covers it, then in `variants`'
/// order. The core loads a profile for these, and the island names them.
pub fn carried<'a, I>(variants: I, aircraft: &str) -> Vec<Carried<'a>>
where
    I: IntoIterator<Item = (&'a str, &'a [String])>,
{
    let mut found: Vec<Carried<'a>> = variants
        .into_iter()
        .filter_map(|(id, paths)| {
            paths
                .iter()
                .filter_map(|p| covers_path(p, aircraft).map(|how| (how, p.as_str())))
                .min_by_key(|(how, _)| *how)
                .map(|(how, path)| Carried { id, path, how })
        })
        .collect();
    found.sort_by_key(|c| c.how);
    found
}

/// Whether `list` applies to an aircraft that carries the variants `carried`: it names no
/// variant, or one the aircraft carries, and leaves out none it carries. An empty list applies
/// everywhere, and so does one that only leaves variants out, wherever it leaves none out.
pub fn applies<S: AsRef<str>>(list: &[String], carried: &[S]) -> bool {
    let has = |id: &str| carried.iter().any(|c| c.as_ref() == id);
    let mut named = false;
    let mut reached = false;
    for item in list {
        match variant_item(item) {
            (id, true) if has(id) => return false,
            (_, true) => {}
            (id, false) => {
                named = true;
                reached |= has(id);
            }
        }
    }
    !named || reached
}

/// A `variants` item's ID, and whether its `-` leaves that variant out: `basic` names `basic`,
/// and `-ifd` leaves `ifd` out.
pub fn variant_item(item: &str) -> (&str, bool) {
    match item.trim().strip_prefix('-') {
        Some(id) => (id.trim(), true),
        None => (item.trim(), false),
    }
}

/// Whether a `variants` item goes plain, with no quotes, as a profile's author writes it: a
/// variant's ID, or `-` and one, which YAML reads back as the same text, though `plain` in
/// bundle.rs quotes any text that starts with `-`.
pub fn plain_variant_item(item: &str) -> bool {
    let (id, out) = variant_item(item);
    let written = if out {
        format!("-{id}")
    } else {
        id.to_string()
    };
    is_variant_id(id) && item == written
}

/// Where an entry applies: on every variant when it holds no list, or wherever one of its lists
/// applies. A profile's own entry holds its `variants`. A module's entry holds the `variants` of
/// each import that brings the module, since a module two imports reach loads wherever either
/// brings it, and one list can't always say that: no single list loads where `[basic, -ifd]` or
/// `[aerial_advertising]` does.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Scope(Vec<Vec<String>>);

impl Scope {
    /// Every variant.
    pub fn every() -> Scope {
        Scope(Vec::new())
    }

    /// Wherever any of `lists` applies, each once; every variant when one of them is empty, or
    /// when there are none.
    pub fn of(lists: impl IntoIterator<Item = Vec<String>>) -> Scope {
        let mut held: Vec<Vec<String>> = Vec::new();
        for list in lists {
            if list.is_empty() {
                return Scope::every();
            }
            if !held.contains(&list) {
                held.push(list);
            }
        }
        Scope(held)
    }

    /// Its lists, as written; none for every variant.
    pub fn lists(&self) -> &[Vec<String>] {
        &self.0
    }

    pub fn is_every(&self) -> bool {
        self.0.is_empty()
    }

    /// Whether it applies to an aircraft that carries the variants `carried`.
    pub fn applies<S: AsRef<str>>(&self, carried: &[S]) -> bool {
        self.0.is_empty() || self.0.iter().any(|list| applies(list, carried))
    }
}

/// An aircraft a check across variants walks, by the variants it carries, the most specific
/// first, each with its ID, how it covers the aircraft, and the path that does.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Witness {
    pub(crate) carried: Vec<(String, Covering, String)>,
}

impl Witness {
    pub(crate) fn ids(&self) -> Vec<&str> {
        self.carried.iter().map(|(id, _, _)| id.as_str()).collect()
    }
}

/// The aircraft that stand for every set of variants an aircraft can carry, so a check that holds
/// on each holds on any aircraft the profile covers: an aircraft at each of the variants' paths,
/// its `*`s kept as text, and one where each two paths in one folder meet. A `*` kept as text
/// matches only a pattern's `*`, never a letter another path names, so each aircraft carries
/// only what any aircraft there would.
///
/// Two patterns can meet in more than one way, as `*a*` and `*b*` do in `ab` and `ba`, and this
/// takes one, so a check misses whatever only the other way holds (record/areas/profiles/log.md,
/// 2026-12-05).
pub(crate) fn witnesses<'a, I>(variants: I) -> Vec<Witness>
where
    I: IntoIterator<Item = (&'a str, &'a [String])> + Clone,
{
    let paths: Vec<&str> = variants
        .clone()
        .into_iter()
        .flat_map(|(_, paths)| paths.iter().map(String::as_str))
        .collect();
    let mut aircraft: Vec<String> = paths.iter().map(|p| p.to_ascii_lowercase()).collect();
    for (i, a) in paths.iter().enumerate() {
        for b in &paths[i + 1..] {
            if let Some(both) = meet_paths(a, b) {
                aircraft.push(both);
            }
        }
    }
    // Two aircraft that carry the same variants each stand for something when a variant covers
    // them in different ways, since which point an aircraft takes turns on how.
    let mut seen: BTreeSet<Vec<(String, Covering)>> = BTreeSet::new();
    let mut out = Vec::new();
    for path in aircraft {
        let carried: Vec<(String, Covering, String)> = carried(variants.clone(), &path)
            .into_iter()
            .map(|c| (c.id.to_string(), c.how, c.path.to_string()))
            .collect();
        let kinds: Vec<(String, Covering)> = carried
            .iter()
            .map(|(id, how, _)| (id.clone(), *how))
            .collect();
        if !carried.is_empty() && seen.insert(kinds) {
            out.push(Witness { carried });
        }
    }
    out
}

/// A path both `a` and `b` cover, when they're presets or patterns in one folder with as many
/// parts and each two parts meet.
fn meet_paths(a: &str, b: &str) -> Option<String> {
    let (a, b): (Vec<&str>, Vec<&str>) = (a.split('/').collect(), b.split('/').collect());
    if a.len() < 2 || a.len() != b.len() {
        return None;
    }
    let parts: Option<Vec<String>> = a.iter().zip(&b).map(|(x, y)| meet(x, y)).collect();
    parts.map(|p| p.join("/"))
}

/// A text both `a` and `b` match, each one part of a path, ignoring case, with a `*` wherever
/// both leave the text free, so it matches as little else as it can; none when nothing matches
/// both, as `*_skis` and `*_floats`.
fn meet(a: &str, b: &str) -> Option<String> {
    let (a, b) = (lower(a), lower(b));
    let mut failed = BTreeSet::new();
    meet_from(&a, &b, 0, 0, &mut failed).map(|c| c.into_iter().rev().collect())
}

/// The rest of `meet`'s text from `a[i..]` and `b[j..]`, reversed, with the places that meet
/// nothing in `failed`, so each is tried once.
fn meet_from(
    a: &[char],
    b: &[char],
    i: usize,
    j: usize,
    failed: &mut BTreeSet<(usize, usize)>,
) -> Option<Vec<char>> {
    if i == a.len() && j == b.len() {
        return Some(Vec::new());
    }
    if failed.contains(&(i, j)) {
        return None;
    }
    let (x, y) = (a.get(i).copied(), b.get(j).copied());
    // A `*` takes the other's letters before it closes, and where both stand on one, the text
    // takes a `*` and one of them stays open, so `c172sp_ifd_*` and `c172sp_*_aerialad` meet in
    // `c172sp_ifd_*_aerialad` rather than in the one preset `c172sp_ifd_aerialad`, which a
    // variant may name.
    let tries: Vec<(Option<char>, usize, usize)> = match (x, y) {
        (Some('*'), Some('*')) => vec![
            (Some('*'), i, j + 1),
            (Some('*'), i + 1, j),
            (Some('*'), i + 1, j + 1),
            (None, i + 1, j),
            (None, i, j + 1),
        ],
        (Some('*'), Some(c)) => vec![(Some(c), i, j + 1), (None, i + 1, j)],
        (Some(c), Some('*')) => vec![(Some(c), i + 1, j), (None, i, j + 1)],
        (Some(c), Some(d)) if c == d => vec![(Some(c), i + 1, j + 1)],
        (Some('*'), None) => vec![(None, i + 1, j)],
        (None, Some('*')) => vec![(None, i, j + 1)],
        _ => Vec::new(),
    };
    for (c, i, j) in tries {
        if let Some(mut rest) = meet_from(a, b, i, j, failed) {
            rest.extend(c);
            return Some(rest);
        }
    }
    failed.insert((i, j));
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The C172's variants as the user layers them: two folders, the IFD's presets, and two
    /// attachments across folders.
    fn c172() -> Vec<(&'static str, Vec<String>)> {
        let v = |paths: &[&str]| paths.iter().map(|p| p.to_string()).collect();
        vec![
            ("basic", v(&["asobo_c172sp"])),
            ("g1000", v(&["ASOBO_C172SP_G1000"])),
            (
                "ifd",
                v(&["asobo_c172sp/presets/workingtitle/c172sp_ifd_*"]),
            ),
            (
                "aerial_advertising",
                v(&[
                    "asobo_c172sp/presets/*/c172sp_*_aerialad",
                    "asobo_c172sp_g1000/presets/*/c172sp_*_aerialad",
                ]),
            ),
            (
                "skis",
                v(&["asobo_c172sp_g1000/presets/asobo/c172sp_avionics_passengers_skis"]),
            ),
        ]
    }

    fn ids<'a>(variants: &'a [(&'static str, Vec<String>)], aircraft: &str) -> Vec<&'a str> {
        carried(variants.iter().map(|(id, p)| (*id, p.as_slice())), aircraft)
            .into_iter()
            .map(|c| c.id)
            .collect()
    }

    fn list(items: &[&str]) -> Vec<String> {
        items.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn a_star_is_any_text_within_one_part_ignoring_case() {
        assert!(part_matches("c172sp_*_aerialad", "C172SP_IFD_AERIALAD"));
        assert!(part_matches("c172sp_ifd_*", "c172sp_ifd_"));
        assert!(part_matches("*", ""));
        assert!(part_matches("a*b*c", "aXbYbZc"));
        assert!(!part_matches("c172sp_ifd_*", "c172sp_classic"));
        assert!(!part_matches("*_skis", "c172sp_skis_x"));
        let ifd = "asobo_c172sp/presets/workingtitle/c172sp_ifd_*";
        assert_eq!(
            covers_path(
                ifd,
                "asobo_c172sp/presets/workingtitle/c172sp_ifd_passengers"
            ),
            Some(Covering::Pattern)
        );
        assert_eq!(covers_path(ifd, "asobo_c172sp/presets/workingtitle"), None);
        assert_eq!(
            covers_path(
                "asobo_c172sp/presets/*",
                "asobo_c172sp/presets/workingtitle/x"
            ),
            None,
            "a `*` never crosses a `/`"
        );
    }

    #[test]
    fn an_aircraft_carries_every_variant_that_covers_it_the_most_specific_first() {
        let v = c172();
        assert_eq!(
            ids(&v, "asobo_c172sp/presets/workingtitle/c172sp_ifd_aerialad"),
            ["ifd", "aerial_advertising", "basic"]
        );
        assert_eq!(
            ids(&v, "asobo_c172sp/presets/asobo/c172sp_classic"),
            ["basic"]
        );
        assert_eq!(
            ids(
                &v,
                "asobo_c172sp_g1000/presets/asobo/c172sp_avionics_passengers_skis"
            ),
            ["skis", "g1000"]
        );
        assert_eq!(ids(&v, "asobo_c172sp_g1000"), ["g1000"]);
        assert!(ids(&v, "fnx_32x/presets/fenix/a320").is_empty());
    }

    #[test]
    fn a_list_names_a_carried_variant_and_leaves_out_none() {
        let ifd_aerial = ["ifd", "aerial_advertising", "basic"];
        let classic_aerial = ["aerial_advertising", "basic"];
        let gns = list(&["basic", "-ifd"]);
        assert!(!applies(&gns, &ifd_aerial));
        assert!(applies(&gns, &classic_aerial));
        assert!(applies(&gns, &["basic"]));
        assert!(applies(&list(&["ifd"]), &ifd_aerial));
        assert!(
            applies(&list(&["-ifd"]), &classic_aerial),
            "only leaving out"
        );
        assert!(!applies(&list(&["-ifd"]), &ifd_aerial));
        assert!(applies(&[], &["g1000"]), "no list is every variant");
        assert!(!applies(&list(&["g1000"]), &classic_aerial));
    }

    #[test]
    fn a_scope_applies_where_any_of_its_lists_does() {
        let scope = Scope::of([list(&["basic", "-ifd"]), list(&["aerial_advertising"])]);
        assert!(scope.applies(&["ifd", "aerial_advertising", "basic"]));
        assert!(!scope.applies(&["ifd", "basic"]));
        assert!(scope.applies(&["basic"]));
        assert!(Scope::of([list(&["basic"]), Vec::new()]).is_every());
        assert_eq!(
            Scope::of([list(&["basic"]), list(&["basic"])])
                .lists()
                .len(),
            1
        );
    }

    #[test]
    fn two_patterns_meet_where_one_aircraft_matches_both() {
        let both = meet("c172sp_ifd_*", "c172sp_*_aerialad").expect("they meet");
        assert_eq!(both, "c172sp_ifd_*_aerialad");
        assert!(part_matches("c172sp_ifd_*", &both) && part_matches("c172sp_*_aerialad", &both));
        assert_eq!(meet("*_skis", "*_floats"), None);
        assert_eq!(meet("*a*", "*b*").map(|m| m.len() >= 2), Some(true));
        assert_eq!(meet("X*", "x*").as_deref(), Some("x*"));
        let ifd = "asobo_c172sp/presets/workingtitle/c172sp_ifd_*";
        assert!(paths_overlap(ifd, "ASOBO_C172SP"));
        assert!(paths_overlap(
            "asobo_c172sp/presets/workingtitle/c172sp_ifd_aerialad",
            ifd
        ));
        assert!(!paths_overlap(ifd, "asobo_c172sp_g1000"));
        assert!(!paths_overlap(
            ifd,
            "asobo_c172sp/presets/asobo/c172sp_classic"
        ));
    }

    #[test]
    fn witnesses_stand_for_each_set_of_variants_an_aircraft_can_carry() {
        let v = c172();
        let sets: Vec<Vec<String>> = witnesses(v.iter().map(|(id, p)| (*id, p.as_slice())))
            .into_iter()
            .map(|w| w.ids().into_iter().map(String::from).collect())
            .collect();
        for want in [
            &["basic"][..],
            &["g1000"],
            &["ifd", "basic"],
            &["aerial_advertising", "basic"],
            &["aerial_advertising", "g1000"],
            &["ifd", "aerial_advertising", "basic"],
            &["skis", "g1000"],
        ] {
            assert!(
                sets.iter().any(|s| s == want),
                "{want:?} missing from {sets:?}"
            );
        }
        assert!(
            !sets.iter().any(|s| s.contains(&"skis".to_string())
                && s.contains(&"aerial_advertising".to_string())),
            "the skis preset isn't an aerial advertising one: {sets:?}"
        );
    }
}
