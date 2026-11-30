//! The units a variable's name reads it in, from the SDK's list in units.txt, so an editor
//! completes a name's unit from them, and the checker warns on a unit a letter or two off one
//! (record/areas/profiles/03-the-extension.md, the note of 2026-11-29).
//!
//! A unit that isn't on the list gets no warning of its own: the SDK's units page left out 14
//! names its variable pages use, such as `Feet per second` for 23 variables, and one the sim read,
//! `Feet per minute`, so the sim may read others nobody has listed (record/areas/profiles/log.md,
//! 2026-11-29).

use std::collections::HashSet;
use std::sync::OnceLock;

/// One unit, as units.txt gives it.
#[derive(Debug, PartialEq, Eq)]
pub struct Unit {
    /// The spelling completion writes, as `Feet`.
    pub spelling: &'static str,
    /// Its other names, as `foot` and `ft`.
    pub names: Vec<&'static str>,
    /// The SDK page's group it's in, as `Length`.
    pub group: &'static str,
}

impl Unit {
    /// Its spelling, then its other names.
    pub fn every_name(&self) -> impl Iterator<Item = &'static str> + '_ {
        std::iter::once(self.spelling).chain(self.names.iter().copied())
    }
}

struct List {
    units: Vec<Unit>,
    first: Vec<&'static str>,
    /// Each name in lowercase, the sim reading a unit whatever its case.
    names: HashSet<String>,
}

fn list() -> &'static List {
    static LIST: OnceLock<List> = OnceLock::new();
    LIST.get_or_init(|| parse(include_str!("../units.txt")))
}

/// Reads units.txt: a `## ` line names a group, `first:` the units offered first, a `#` starts a
/// comment, and any other line is a unit, its names separated by `|`.
fn parse(text: &'static str) -> List {
    let mut units = Vec::new();
    let mut first = Vec::new();
    let mut group = "";
    for line in text.lines() {
        if let Some(g) = line.strip_prefix("## ") {
            group = g.trim();
            continue;
        }
        let line = line.split('#').next().unwrap_or("").trim();
        if line.is_empty() {
            continue;
        }
        if let Some(rest) = line.strip_prefix("first:") {
            first = rest.split('|').map(str::trim).collect();
            continue;
        }
        let mut names = line.split('|').map(str::trim);
        let spelling = names.next().unwrap_or_default();
        units.push(Unit {
            spelling,
            names: names.collect(),
            group,
        });
    }
    let names = units
        .iter()
        .flat_map(Unit::every_name)
        .map(str::to_lowercase)
        .collect();
    List {
        units,
        first,
        names,
    }
}

/// Every unit, in units.txt's order.
pub fn units() -> &'static [Unit] {
    &list().units
}

/// The spellings of the units completion offers first, in order.
pub fn first() -> &'static [&'static str] {
    &list().first
}

/// Whether `text` names a unit the SDK lists, in any case.
pub fn is_unit(text: &str) -> bool {
    list().names.contains(&text.trim().to_lowercase())
}

/// The unit `text` is a letter or two off, where it isn't a unit itself: within `most_edits` of
/// one of the unit's names, so `Feeet` is off `Feet`, and `Inches per second`, which no name of
/// the list comes near, is off none. An empty text is off
/// none either, though one letter makes it `m`.
pub fn near(text: &str) -> Option<&'static Unit> {
    let text = text.trim().to_lowercase();
    if text.is_empty() || is_unit(&text) {
        return None;
    }
    let most = most_edits(&text);
    let mut best: Option<(usize, &Unit)> = None;
    for unit in units() {
        for name in unit.every_name() {
            let d = edits(&text, &name.to_lowercase());
            if d <= most && best.is_none_or(|(b, _)| d < b) {
                best = Some((d, unit));
            }
        }
    }
    best.map(|(_, unit)| unit)
}

/// The most edits a text can be off a name and still be a letter or two off it: one, or two for
/// a text of more than 4 characters, which a unit's spelling and a missing module's nearest
/// (`source::nearest_module`) both take.
pub(crate) fn most_edits(text: &str) -> usize {
    if text.chars().count() > 4 { 2 } else { 1 }
}

/// The fewest single-character insertions, deletions, and substitutions that turn `a` into `b`.
pub(crate) fn edits(a: &str, b: &str) -> usize {
    let b: Vec<char> = b.chars().collect();
    let mut row: Vec<usize> = (0..=b.len()).collect();
    for (i, ca) in a.chars().enumerate() {
        let mut previous = row[0];
        row[0] = i + 1;
        for (j, cb) in b.iter().enumerate() {
            let here = row[j + 1];
            row[j + 1] = if ca == *cb {
                previous
            } else {
                1 + previous.min(row[j]).min(here)
            };
            previous = here;
        }
    }
    row[b.len()]
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;

    use super::*;

    /// Each name's units, by their spellings.
    fn spellings_by_name() -> HashMap<String, Vec<&'static str>> {
        let mut by: HashMap<String, Vec<&'static str>> = HashMap::new();
        for unit in units() {
            for name in unit.every_name() {
                by.entry(name.to_lowercase())
                    .or_default()
                    .push(unit.spelling);
            }
        }
        by
    }

    #[test]
    fn the_list_holds_the_sdks_158_units_with_position_split_in_four() {
        assert_eq!(units().len(), 161);
        assert_eq!(units().iter().filter(|u| u.group == "Length").count(), 12);
        let feet = units().iter().find(|u| u.spelling == "Feet").unwrap();
        assert_eq!(feet.names, ["foot", "ft"]);
        assert_eq!(feet.group, "Length");
    }

    #[test]
    fn no_two_units_share_a_name() {
        let shared: Vec<_> = spellings_by_name()
            .into_iter()
            .filter(|(_, spellings)| spellings.len() > 1)
            .collect();
        assert!(shared.is_empty(), "{shared:?}");
    }

    #[test]
    fn the_units_offered_first_are_units_of_the_list() {
        assert_eq!(first().len(), 12);
        for spelling in first() {
            assert!(
                units().iter().any(|u| u.spelling == *spelling),
                "{spelling}"
            );
        }
    }

    #[test]
    fn a_unit_is_known_by_any_of_its_names_in_any_case() {
        for text in [
            "Feet",
            "feet",
            "FT",
            "Position 16K",
            "position 16k",
            "Bool",
            "string",
        ] {
            assert!(is_unit(text), "{text}");
        }
        assert!(is_unit("Feet per minute"));
        assert!(!is_unit("Feeet"));
    }

    #[test]
    fn a_unit_a_letter_or_two_off_a_name_is_near_it_and_one_far_from_every_name_is_near_none() {
        assert_eq!(near("Feeet").map(|u| u.spelling), Some("Feet"));
        assert_eq!(near("Degres").map(|u| u.spelling), Some("Degrees"));
        assert_eq!(near("Boool").map(|u| u.spelling), Some("Bool"));
        assert_eq!(near("Milibars").map(|u| u.spelling), Some("Millibars"));
        assert_eq!(near("Feet"), None);
        assert_eq!(near("Inches per second"), None);
        assert_eq!(near("Integer"), None);
        assert_eq!(near(""), None);
    }

    #[test]
    fn edits_counts_insertions_deletions_and_substitutions() {
        assert_eq!(edits("feet", "feet"), 0);
        assert_eq!(edits("feeet", "feet"), 1);
        assert_eq!(edits("fet", "feet"), 1);
        assert_eq!(edits("feat", "feet"), 1);
        assert_eq!(edits("", "ft"), 2);
    }
}
