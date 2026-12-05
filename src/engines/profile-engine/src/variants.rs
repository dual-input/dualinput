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

use std::collections::{BTreeMap, BTreeSet};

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
            path.split('/').count() == aircraft.split('/').count()
                && path
                    .split('/')
                    .zip(aircraft.split('/'))
                    .all(|(p, t)| part_matches(p, t))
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
        _ => !path_meets(a, b, &mut Parts::default()).is_empty(),
    }
}

/// Whether `text`, one part of a path, matches `pattern`, ignoring ASCII case, each `*` in
/// `pattern` standing for any run of characters, none included.
fn part_matches(pattern: &str, text: &str) -> bool {
    // Bytes, since a walk across variants matches thousands of parts. A `*` may stop inside a
    // character of several bytes, but a letter matches only the same bytes, so a text matches as
    // its characters would.
    let (p, t) = (pattern.as_bytes(), text.as_bytes());
    // The usual walk for a pattern whose only wildcard is `*`: on a mismatch, the last `*` takes
    // one more character and the match goes on from there.
    let (mut i, mut j) = (0, 0);
    let mut star: Option<(usize, usize)> = None;
    while j < t.len() {
        if i < p.len() && p[i] == b'*' {
            star = Some((i, j));
            i += 1;
        } else if i < p.len() && p[i].eq_ignore_ascii_case(&t[j]) {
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
    p[i..].iter().all(|c| *c == b'*')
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

/// The most aircraft a walk across variants takes, past which the profile fails with
/// `variant-overlap`, since the editor runs the checks on every pause in typing. Patterns that
/// each can match anywhere in a part, as `*_cfm*`, `*_pax*`, and `*_vip*`, can all match one
/// aircraft, so every set of them meets, and ten of them make 1,023 sets, where the C172's layers
/// take 11 aircraft and a made-up family of 25 paths in one folder takes 390
/// (record/areas/profiles/log.md, 2026-12-05).
pub(crate) const MOST_AIRCRAFT: usize = 1_000;

/// The aircraft a check across variants walks, and whether the variants' paths meet in more ways
/// than `MOST_AIRCRAFT`, so the walk stopped short.
pub(crate) struct Walk {
    pub(crate) witnesses: Vec<Witness>,
    pub(crate) cut: bool,
}

/// The aircraft that stand for every set of variants an aircraft can carry, so a check that holds
/// on each holds on any aircraft the profile covers: an aircraft at each folder, and for each set
/// of presets and patterns in one folder that one aircraft can match together, an aircraft at
/// each way they meet, their `*`s kept as text. A `*` kept as text matches only a pattern's `*`,
/// never a letter another path names, so each aircraft carries what every aircraft where those
/// paths meet does, and no more.
///
/// Of the ways one set meets, the walk keeps one for each set of other paths that matches it
/// whole, which decides the variants it carries. A further path could meet a way the walk dropped
/// and not the one it kept, and the walk would miss that set; we found no such path, since an
/// exact preset is an aircraft the walk takes on its own, and a pattern's `*`s take any text.
pub(crate) fn witnesses<'a, I>(variants: I) -> Walk
where
    I: IntoIterator<Item = (&'a str, &'a [String])> + Clone,
{
    let mut folders: Vec<String> = Vec::new();
    let mut groups: BTreeMap<(String, usize), Vec<String>> = BTreeMap::new();
    for path in variants.clone().into_iter().flat_map(|(_, paths)| paths) {
        let path = path.to_ascii_lowercase();
        match path.split_once('/') {
            None => folders.push(path),
            Some((folder, _)) => {
                let group = groups
                    .entry((folder.to_string(), path.split('/').count()))
                    .or_default();
                if !group.contains(&path) {
                    group.push(path);
                }
            }
        }
    }
    let mut aircraft = folders;
    let mut cut = false;
    for paths in groups.values() {
        if !meetings(paths, &mut aircraft) {
            cut = true;
            break;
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
    Walk {
        witnesses: out,
        cut,
    }
}

/// Adds to `aircraft` each way each set of `paths`, presets and patterns of one folder with as
/// many parts, can meet, and whether it took them all, within `MOST_AIRCRAFT`. A set grows one
/// path at a time from each smaller set that meets, and only by a path that meets each of its
/// own, so a walk tries only sets that can meet.
fn meetings(paths: &[String], aircraft: &mut Vec<String>) -> bool {
    let n = paths.len();
    let mut parts = Parts::default();
    let mut pairs = vec![vec![false; n]; n];
    for i in 0..n {
        for j in i + 1..n {
            let meet = !path_meets(&paths[i], &paths[j], &mut parts).is_empty();
            (pairs[i][j], pairs[j][i]) = (meet, meet);
        }
    }
    let mut sets: Vec<(Vec<usize>, Vec<String>)> =
        (0..n).map(|i| (vec![i], vec![paths[i].clone()])).collect();
    let mut taken = n;
    let mut next = 0;
    while let Some((members, at)) = sets.get(next).cloned() {
        next += 1;
        let last = *members.last().expect("a set holds a path");
        for j in last + 1..n {
            if !members.iter().all(|&m| pairs[m][j]) {
                continue;
            }
            let both = at
                .iter()
                .flat_map(|a| path_meets(a, &paths[j], &mut parts))
                .collect();
            let both = widest(both);
            // Patterns that can match anywhere in a part, as `*_cfm_*` and `*_iae_*`, meet in
            // each order, and each order is covered by the same paths, so it carries the same
            // variants: one stands for them all.
            let mut covering: Vec<Vec<bool>> = Vec::new();
            let both: Vec<String> = both
                .into_iter()
                .filter(|m| {
                    let by: Vec<bool> = paths.iter().map(|p| covers_path(p, m).is_some()).collect();
                    let new = !covering.contains(&by);
                    covering.push(by);
                    new
                })
                .collect();
            if both.is_empty() {
                continue;
            }
            taken += both.len();
            if taken + aircraft.len() > MOST_AIRCRAFT {
                return false;
            }
            let mut grown = members.clone();
            grown.push(j);
            sets.push((grown, both));
        }
    }
    aircraft.extend(sets.into_iter().flat_map(|(_, at)| at));
    true
}

/// Every way `a` and `b`, two presets or patterns in one folder with as many parts, meet, each a
/// path both cover with `*`s kept where both leave it free; none when no aircraft matches both.
fn path_meets(a: &str, b: &str, known: &mut Parts) -> Vec<String> {
    let (a, b): (Vec<&str>, Vec<&str>) = (a.split('/').collect(), b.split('/').collect());
    if a.len() < 2 || a.len() != b.len() {
        return Vec::new();
    }
    let mut ways = vec![String::new()];
    for (i, (x, y)) in a.iter().zip(&b).enumerate() {
        let parts = known.meets(x, y);
        let sep = if i == 0 { "" } else { "/" };
        ways = ways
            .iter()
            .flat_map(|w| parts.iter().map(move |p| format!("{w}{sep}{p}")))
            .collect();
        if ways.is_empty() {
            break;
        }
    }
    widest(ways)
}

/// Each two parts' meets, worked out once in a walk, which meets one part with many others.
#[derive(Default)]
struct Parts(BTreeMap<(String, String), Vec<String>>);

impl Parts {
    fn meets(&mut self, a: &str, b: &str) -> Vec<String> {
        let key = (a.to_string(), b.to_string());
        if let Some(found) = self.0.get(&key) {
            return found.clone();
        }
        let found = meets(a, b);
        self.0.insert(key, found.clone());
        found
    }
}

/// `texts`, patterns with as many parts, each once and without any that another matches whole,
/// since an aircraft where the narrower one meets is one where the wider one does.
fn widest(mut texts: Vec<String>) -> Vec<String> {
    if texts.len() < 2 {
        return texts;
    }
    texts.sort();
    texts.dedup();
    let matches = |u: &String, t: &String| {
        t.split('/')
            .zip(u.split('/'))
            .all(|(t, u)| part_matches(u, t))
    };
    // Of two that match each other, the first stays.
    let wider = |t: &String, u: &String| t != u && matches(u, t) && (!matches(t, u) || u < t);
    let kept: Vec<String> = texts
        .iter()
        .filter(|t| !texts.iter().any(|u| wider(t, u)))
        .cloned()
        .collect();
    kept
}

/// Every way two parts of a path, `a` and `b`, meet: each text both match, ignoring case, with a
/// `*` wherever both leave the text free, so it matches as little else as it can. `*a*` and
/// `*b*` meet two ways, in `*a*b*` and `*b*a*`; `*_skis` and `*_floats` in none.
fn meets(a: &str, b: &str) -> Vec<String> {
    // A part without a `*`, as a folder's or a preset's, meets another only in itself.
    for (exact, other) in [(a, b), (b, a)] {
        if !exact.contains('*') {
            return match part_matches(other, exact) {
                true => vec![exact.to_ascii_lowercase()],
                false => Vec::new(),
            };
        }
    }
    let (a, b) = (lower(a), lower(b));
    let mut memo = BTreeMap::new();
    meets_from(&a, &b, 0, 0, &mut memo)
}

/// `meets`' texts from `a[i..]` and `b[j..]`, each place's kept in `memo`, so each is worked out
/// once.
fn meets_from(
    a: &[char],
    b: &[char],
    i: usize,
    j: usize,
    memo: &mut BTreeMap<(usize, usize), Vec<String>>,
) -> Vec<String> {
    if i == a.len() && j == b.len() {
        return vec![String::new()];
    }
    if let Some(found) = memo.get(&(i, j)) {
        return found.clone();
    }
    let (x, y) = (a.get(i).copied(), b.get(j).copied());
    // A `*` takes the other's letters before it closes, and where both stand on one, the text
    // takes a `*` and one of them stays open, so `c172sp_ifd_*` and `c172sp_*_aerialad` meet in
    // `c172sp_ifd_*_aerialad` as well as in the one preset `c172sp_ifd_aerialad`.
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
    let mut found = Vec::new();
    for (c, i, j) in tries {
        for rest in meets_from(a, b, i, j, memo) {
            // Two `*`s side by side match what one does.
            let text = match c {
                Some('*') if rest.starts_with('*') => rest,
                Some(c) => format!("{c}{rest}"),
                None => rest,
            };
            found.push(text);
        }
    }
    let found = widest(found);
    memo.insert((i, j), found.clone());
    found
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
    fn two_patterns_meet_in_every_way_one_aircraft_matches_both() {
        let both = meets("c172sp_ifd_*", "c172sp_*_aerialad");
        assert_eq!(both, ["c172sp_ifd_*_aerialad", "c172sp_ifd_aerialad"]);
        for m in &both {
            assert!(part_matches("c172sp_ifd_*", m) && part_matches("c172sp_*_aerialad", m));
        }
        assert!(meets("*_skis", "*_floats").is_empty());
        assert_eq!(meets("*a*", "*b*"), ["*a*b*", "*b*a*"]);
        assert_eq!(meets("X*", "x*"), ["x*"]);
        assert_eq!(meets("c172sp_*", "c172sp_*"), ["c172sp_*"]);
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
        let sets = sets(&v);
        assert_eq!(
            sets,
            [
                &["basic"][..],
                &["g1000"],
                &["basic", "ifd"],
                &["aerial_advertising", "basic"],
                &["aerial_advertising", "basic", "ifd"],
                &["aerial_advertising", "g1000"],
                &["g1000", "skis"],
            ]
        );
        assert!(
            !sets.iter().any(|s| s.contains(&"skis".to_string())
                && s.contains(&"aerial_advertising".to_string())),
            "the skis preset isn't an aerial advertising one: {sets:?}"
        );
    }

    /// Each set of variants the aircraft that stand for them carry, each sorted.
    fn sets(variants: &[(&'static str, Vec<String>)]) -> Vec<Vec<String>> {
        let walk = witnesses(variants.iter().map(|(id, p)| (*id, p.as_slice())));
        assert!(!walk.cut);
        walk.witnesses
            .into_iter()
            .map(|w| {
                let mut ids: Vec<String> = w.ids().into_iter().map(String::from).collect();
                ids.sort();
                ids
            })
            .collect()
    }

    /// Three patterns that each two of meet, and all three only together, as a model, an engine,
    /// and a cabin, stand for an aircraft that carries all three, which a walk of each two paths
    /// misses: `t1_*` and `*_cfm_*` meet in `t1_*_cfm_*`, which `*_pax` doesn't match whole.
    #[test]
    fn witnesses_stand_for_three_patterns_that_meet_only_together() {
        let v = |path: &str| vec![format!("fam/presets/x/{path}")];
        let variants = vec![
            ("base", vec!["fam".to_string()]),
            ("t1", v("t1_*")),
            ("cfm", v("*_cfm_*")),
            ("pax", v("*_pax")),
            ("vip", v("*_vip")),
        ];
        let sets = sets(&variants);
        let has = |ids: &[&str]| sets.iter().any(|s| s == ids);
        assert!(has(&["base", "cfm", "pax", "t1"]), "{sets:?}");
        assert!(
            has(&["base", "cfm", "t1"]) && has(&["base", "pax", "t1"]),
            "{sets:?}"
        );
        assert!(
            !sets
                .iter()
                .any(|s| s.contains(&"pax".into()) && s.contains(&"vip".into())),
            "`*_pax` and `*_vip` never meet: {sets:?}"
        );
    }

    /// Ten patterns that each can match anywhere in a part can all match one aircraft, so every
    /// set of them meets, 1,023 sets, more than the walk takes.
    #[test]
    fn a_walk_past_its_most_aircraft_stops_short() {
        let paths: Vec<(String, Vec<String>)> = (0..10)
            .map(|i| (format!("v{i}"), vec![format!("fam/presets/x/*_{i}*")]))
            .collect();
        let walk = witnesses(paths.iter().map(|(id, p)| (id.as_str(), p.as_slice())));
        assert!(walk.cut);
    }
}
