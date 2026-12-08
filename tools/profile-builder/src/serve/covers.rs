//! The error at a profile's variant whose path another profile covers, from the other profiles in
//! its folder and from the submissions waiting for approval, so an author learns as they type that
//! their aircraft has a profile, rather than after building a whole one
//! (record/areas/profiles/09-getting-and-submitting.md, "A new profile").
//!
//! It holds the rule `publish` applies to the whole folder: a core takes the first profile in the
//! index that covers its aircraft, so two profiles whose paths can cover one aircraft would leave
//! one unused there, and `publish` refuses them. The extension hands on the bot's list of waiting
//! submissions, with the paths each one's variants cover, as `dualInput/waiting`, each time it
//! fetches it, with the files live on the profiles' site.
//!
//! A waiting submission's error lands only on a profile that isn't live: it's for an author
//! building a new profile, and a fix to a live one goes ahead, since a waiting new profile that
//! covers its aircraft is the one `publish` refuses.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use profile_engine::tree::{self, Kind, Node};
use profile_engine::{Diagnostic, Place, paths_overlap};
use profile_language::Pos;
use serde::Deserialize;
use serde_json::{Value, json};

use super::convert::{Lines, uri_of};
use super::{Root, Server, full, locate};

/// The error's code, whether another profile in the folder or a waiting submission covers the
/// path.
const CODE: &str = "variant-covered";

/// `dualInput/waiting`'s parameters: every submission waiting for approval, and each file live on
/// the profiles' site, as `aircraft/asobo-c172sp.yaml`. `sendWaiting` in
/// src/apps/profile-extension/src/extension.ts sends them, so change both together.
#[derive(Debug, Default, Deserialize, PartialEq)]
pub(super) struct Listed {
    waiting: Vec<Waiting>,
    #[serde(default)]
    live: Vec<String>,
}

/// A submission waiting for approval: its file, as `aircraft/asobo-c172sp.yaml`, the paths its
/// variants cover, its submitter's name, and its card's link, if it has one.
#[derive(Clone, Debug, Deserialize, PartialEq)]
pub(super) struct Waiting {
    file: String,
    paths: Vec<String>,
    submitter: String,
    card: Option<String>,
}

/// One path a profile's variants name, as written, and its place in the file.
#[derive(Clone, Debug, PartialEq)]
pub(super) struct Covered {
    path: String,
    at: Pos,
}

/// Each profile's paths, with the text they were read from, so a profile whose text hasn't changed
/// isn't read again each time another one is checked.
pub(super) type Covers = BTreeMap<PathBuf, (String, Vec<Covered>)>;

/// Each path a profile's `variants` name, in the file's order; none where its YAML doesn't parse,
/// which shows YAML's error alone.
fn covered(text: &str) -> Vec<Covered> {
    let Ok((root, _)) = tree::parse_keeping_brackets("profile.yaml", text) else {
        return Vec::new();
    };
    let field = |node: &Node, name: &str| match &node.kind {
        Kind::Map(entries) => entries
            .iter()
            .find(|(k, _)| k.text == name)
            .map(|(_, v)| v.clone()),
        _ => None,
    };
    let Some(Node {
        kind: Kind::Map(variants),
        ..
    }) = field(&root, "aircraft").and_then(|a| field(&a, "variants"))
    else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for (_, paths) in variants {
        let items = match &paths.kind {
            Kind::Seq(items) => items.clone(),
            _ => vec![paths.clone()],
        };
        for item in items {
            if let Some(text) = item.str() {
                out.push(Covered {
                    path: text.text.trim().to_string(),
                    at: Pos::new(item.at.line, item.at.column),
                });
            }
        }
    }
    out
}

impl Server {
    /// The paths a profile's variants name, from its text as it stands: its editor's, or else the
    /// one on disk.
    fn covers_of(&mut self, file: &Path) -> Vec<Covered> {
        let Some(text) = self.text_of(file) else {
            self.covers.remove(file);
            return Vec::new();
        };
        if let Some((read, covers)) = self.covers.get(file)
            && *read == text
        {
            return covers.clone();
        }
        let covers = covered(&text);
        self.covers
            .insert(file.to_path_buf(), (text, covers.clone()));
        covers
    }

    /// The profiles the editor has checked, whose diagnostics the server publishes, of the
    /// profiles' folder `root`, or of every folder.
    fn checked_profiles(&self, root: Option<&Path>) -> BTreeSet<PathBuf> {
        self.results
            .values()
            .filter_map(|r| r.root.as_ref())
            .filter(|r| !r.module && root.is_none_or(|root| r.profiles.as_path() == root))
            .map(|r| r.file.clone())
            .collect()
    }

    /// The checked profiles whose errors a change to `file` may change: the others in its folder,
    /// when `file` is a profile whose paths changed.
    pub(super) fn covers_changed(&mut self, file: &Path) -> BTreeSet<PathBuf> {
        let Some((root, rel)) = locate(file) else {
            return BTreeSet::new();
        };
        if !rel.starts_with("aircraft/") {
            return BTreeSet::new();
        }
        let before = self.covers.get(file).map(|(_, c)| c.clone());
        let after = self.covers_of(file);
        if before.as_ref() == Some(&after) {
            return BTreeSet::new();
        }
        let mut others = self.checked_profiles(Some(&root));
        others.remove(file);
        others
    }

    /// `dualInput/waiting`: the submissions waiting for approval, and the live files, which every
    /// checked profile's errors read.
    pub(super) fn waiting_changed(&mut self, listed: Listed) {
        if listed == self.waiting {
            return;
        }
        self.waiting = listed;
        let profiles = self.checked_profiles(None);
        self.publish(profiles);
    }

    /// An error at each path of a checked profile's variants that another profile in its folder
    /// covers, which links that profile's path, and, for a profile that isn't live, at each a
    /// submission of another file covers, which links its card. Each comes with the diagnostic's
    /// fields that carry its link.
    pub(super) fn cover_errors(&mut self, root: &Root) -> Vec<(Diagnostic, Value)> {
        let own = self.covers_of(&root.file);
        if own.is_empty() {
            return Vec::new();
        }
        let others: Vec<(String, PathBuf)> = self
            .texts(&root.profiles, false)
            .into_keys()
            .filter(|rel| rel.starts_with("aircraft/") && *rel != root.rel)
            .map(|rel| {
                let file = full(&root.profiles, &rel);
                (rel, file)
            })
            .collect();
        let mut out = Vec::new();
        for (rel, file) in others {
            let theirs = self.covers_of(&file);
            let text = self.text_of(&file).unwrap_or_default();
            let lines = Lines::new(&text);
            for p in &own {
                for q in theirs.iter().filter(|q| paths_overlap(&p.path, &q.path)) {
                    let message = format!(
                        "{rel} covers this aircraft too, with `{}`, and two profiles can't cover one aircraft",
                        q.path
                    );
                    let links = json!({ "relatedInformation": [{
                        "location": { "uri": uri_of(&file), "range": lines.token(q.at) },
                        "message": format!("`{}` covers it here", q.path),
                    }] });
                    out.push((error(root, p, message), links));
                }
            }
        }
        let live = self
            .waiting
            .live
            .iter()
            .any(|f| f.eq_ignore_ascii_case(&root.rel));
        for w in self.waiting.waiting.iter().filter(|_| !live) {
            if w.file.eq_ignore_ascii_case(&root.rel) {
                continue;
            }
            for p in own
                .iter()
                .filter(|p| w.paths.iter().any(|q| paths_overlap(&p.path, q)))
            {
                let message = format!(
                    "{}'s submission covers this aircraft and is waiting",
                    w.submitter
                );
                // A card the bot hasn't posted yet has no address, and an empty one would make
                // the error's code a link that goes nowhere.
                let links = match &w.card {
                    Some(card) if !card.is_empty() => {
                        json!({ "codeDescription": { "href": card } })
                    }
                    _ => Value::Null,
                };
                out.push((error(root, p, message), links));
            }
        }
        out
    }
}

fn error(root: &Root, covered: &Covered, message: String) -> Diagnostic {
    Diagnostic::error(
        Place::new(&root.rel, covered.at.line, covered.at.column),
        CODE,
        message,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_profiles_paths_are_read_with_their_places_one_or_a_list() {
        let text = "maker: M\naircraft:\n  variants:\n    classic: asobo_c172sp\n    ifd:\n      - asobo_c172sp/presets/workingtitle/c172sp_ifd_*\n      - 'asobo_c172sp_g1000'\n";
        let read = covered(text);
        let found: Vec<(&str, usize, usize)> = read
            .iter()
            .map(|c| (c.path.as_str(), c.at.line, c.at.column))
            .collect();
        assert_eq!(
            found,
            [
                ("asobo_c172sp", 4, 14),
                ("asobo_c172sp/presets/workingtitle/c172sp_ifd_*", 6, 9),
                ("asobo_c172sp_g1000", 7, 9),
            ]
        );
        assert!(covered("aircraft:\n  variants:\n    a: [").is_empty());
    }
}
