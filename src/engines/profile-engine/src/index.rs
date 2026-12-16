//! `index.json`, which the profiles' site serves, CI's builder writes, and the core reads: for
//! each profile, the bundles some level of the format takes (record/areas/profiles/02-units.md,
//! "The index").

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::format::{Profile, ProfileStatus};

/// A core reads the fields it knows and skips the rest, so a later release may add one. Each field
/// added since the first index has a default, so a core reads the index an older builder wrote too.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Index {
    pub profiles: Vec<IndexProfile>,
    /// Each module someone is credited for.
    #[serde(default)]
    pub modules: Vec<IndexModule>,
    /// Everyone who wrote a line of a profile or module, by their account's ID.
    #[serde(default)]
    pub people: BTreeMap<String, Person>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct IndexProfile {
    /// The profile's path from `profiles/`, without `.yaml`, as `aircraft/bksq-baronpro`.
    pub path: String,
    /// Oldest first, each at a higher level than the one before.
    pub bundles: Vec<IndexBundle>,
    /// Who wrote it, most lines first. A module it imports has contributors of its own.
    #[serde(default)]
    pub contributors: Vec<Contribution>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct IndexModule {
    /// The module's path without `.yaml`, as `modules/garmin/gns-430`.
    pub path: String,
    /// Who wrote it, most lines first.
    pub contributors: Vec<Contribution>,
}

/// One person's part of a profile or module
/// (record/areas/profiles/09-getting-and-submitting.md, "Credit").
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Contribution {
    /// Their account's ID, which `Index::people` holds them by.
    pub person: String,
    /// The lines they wrote, added up over the file's history.
    pub lines: u32,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Person {
    /// The name they go by now.
    pub name: String,
    /// The signature they made, which only what draws it reads, so a later release can change what
    /// one holds. Someone with none signs in the hand their ID gives them.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub signature: Option<serde_json::Value>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct IndexBundle {
    pub level: u32,
    pub hash: String,
    /// When CI published it, in UTC, as `2026-10-20T14:02:11Z`.
    pub published: String,
    /// The SimObjects folders, presets, and patterns it covers, so a core matches an aircraft to
    /// a profile without opening a bundle.
    pub variants: Vec<String>,
    /// What the EFB app shows of it, so a core lists every profile without opening a bundle.
    #[serde(flatten)]
    pub shown: Shown,
}

/// What the EFB app's list of supported aircraft shows of a profile.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Shown {
    pub maker: String,
    pub name: String,
    pub status: ProfileStatus,
}

impl Shown {
    pub fn of(profile: &Profile) -> Shown {
        Shown {
            maker: profile.maker.clone(),
            name: profile.name.clone(),
            status: profile.status,
        }
    }
}

impl IndexProfile {
    /// The bundle a core at `level` takes: the newest at or below it.
    pub fn bundle_for(&self, level: u32) -> Option<&IndexBundle> {
        self.bundles.iter().rev().find(|b| b.level <= level)
    }
}

impl IndexBundle {
    pub fn covers(&self, aircraft: &str) -> bool {
        covers(&self.variants, aircraft)
    }
}

/// Whether any of a bundle's variant paths covers an aircraft, given the path the sim service
/// reports for it, as `variants::covers_path` matches one.
pub fn covers(variants: &[String], aircraft: &str) -> bool {
    variants
        .iter()
        .any(|p| crate::variants::covers_path(p, aircraft).is_some())
}

impl Index {
    pub fn parse(bytes: &[u8]) -> Option<Index> {
        serde_json::from_slice(bytes).ok()
    }

    /// Pretty JSON, with a final line break.
    pub fn encode(&self) -> Vec<u8> {
        let mut text = serde_json::to_string_pretty(self).expect("an index should encode");
        text.push('\n');
        text.into_bytes()
    }

    /// Adds a bundle CI just published at `level`. Every core at that level or above takes
    /// it, so no level takes a bundle listed at that level or above, which goes from the index,
    /// though its file stays on the site for a pin.
    pub fn add(&mut self, path: &str, bundle: IndexBundle) {
        let i = match self.profiles.iter().position(|p| p.path == path) {
            Some(i) => i,
            None => {
                self.profiles.push(IndexProfile {
                    path: path.to_string(),
                    bundles: Vec::new(),
                    contributors: Vec::new(),
                });
                self.profiles.sort_by(|a, b| a.path.cmp(&b.path));
                self.profiles
                    .iter()
                    .position(|p| p.path == path)
                    .expect("the profile was just added")
            }
        };
        let profile = &mut self.profiles[i];
        // The newest bundle published again changes nothing, its date included. An older one
        // published again, as a revert builds, is new to every level from its own up.
        if profile.bundles.last().map(|b| &b.hash) == Some(&bundle.hash) {
            return;
        }
        profile.bundles.retain(|b| b.level < bundle.level);
        profile.bundles.push(bundle);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn bundle(level: u32, hash: &str) -> IndexBundle {
        IndexBundle {
            level,
            hash: hash.into(),
            published: "2026-10-20T14:02:11Z".into(),
            variants: vec!["bksq-aircraft-baronpropress".into()],
            shown: Shown {
                maker: "Black Square".into(),
                name: "Baron 58P".into(),
                status: ProfileStatus::Partial,
            },
        }
    }

    #[test]
    fn a_core_takes_the_newest_bundle_at_or_below_its_level() {
        let mut index = Index::default();
        index.add("aircraft/bksq-baronpro", bundle(1, "a1b2"));
        index.add("aircraft/bksq-baronpro", bundle(2, "c3d4"));
        let p = &index.profiles[0];
        assert_eq!(p.bundle_for(1).map(|b| b.hash.as_str()), Some("a1b2"));
        assert_eq!(p.bundle_for(3).map(|b| b.hash.as_str()), Some("c3d4"));
        // A fix that needs only level 1 replaces both, since every level from 1 takes it.
        index.add("aircraft/bksq-baronpro", bundle(1, "e5f6"));
        assert_eq!(index.profiles[0].bundles, [bundle(1, "e5f6")]);
        // A revert to the first bundle is new to level 2 as well.
        index.add("aircraft/bksq-baronpro", bundle(2, "c3d4"));
        index.add("aircraft/bksq-baronpro", bundle(1, "e5f6"));
        assert_eq!(index.profiles[0].bundles, [bundle(1, "e5f6")]);
    }

    #[test]
    fn the_same_bundle_again_keeps_its_date() {
        let mut index = Index::default();
        index.add("aircraft/bksq-baronpro", bundle(1, "a1b2"));
        let mut later = bundle(1, "a1b2");
        later.published = "2026-11-01T00:00:00Z".into();
        index.add("aircraft/bksq-baronpro", later);
        assert_eq!(index.profiles[0].bundles, [bundle(1, "a1b2")]);
    }

    #[test]
    fn an_index_says_what_the_efb_app_shows_of_each_bundle() {
        let mut index = Index::default();
        index.add("aircraft/bksq-baronpro", bundle(1, "a1b2"));
        let text = String::from_utf8(index.encode()).expect("an index is text");
        assert!(text.contains(r#""maker": "Black Square""#), "{text}");
        assert!(text.contains(r#""status": "partial""#), "{text}");
        assert_eq!(Index::parse(text.as_bytes()), Some(index));
    }

    #[test]
    fn an_index_from_before_credits_reads_and_one_with_them_keeps_a_signature_as_it_came() {
        let before = r#"{ "profiles": [{ "path": "aircraft/a", "bundles": [] }], "later": 1 }"#;
        let mut index = Index::parse(before.as_bytes()).expect("reads");
        assert!(index.people.is_empty() && index.profiles[0].contributors.is_empty());
        index.profiles[0].contributors = vec![Contribution {
            person: "a1b2".into(),
            lines: 12,
        }];
        let signature = serde_json::json!({ "handwriting": "from a later release", "slant": -3 });
        index.people.insert(
            "a1b2".into(),
            Person {
                name: "Mia".into(),
                signature: Some(signature),
            },
        );
        assert_eq!(Index::parse(&index.encode()), Some(index));
    }

    #[test]
    fn a_folder_covers_its_presets_and_a_pattern_what_it_matches() {
        let mut b = bundle(1, "a1b2");
        b.variants = vec![
            "A350".into(),
            "FNX_32X/presets/fenix/a320".into(),
            "asobo_c172sp/presets/*/c172sp_*_aerialad".into(),
        ];
        assert!(b.covers("a350/presets/inibuilds/a350-900"));
        assert!(b.covers("fnx_32x/presets/fenix/a320"));
        assert!(!b.covers("fnx_32x/presets/fenix/a321"));
        assert!(b.covers("asobo_c172sp/presets/asobo/c172sp_classic_aerialad"));
        assert!(!b.covers("asobo_c172sp/presets/asobo/c172sp_classic"));
    }
}
