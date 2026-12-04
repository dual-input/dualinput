//! A `variants` list, which names the variants an entry, a seat, an import, or a display applies
//! to, and the plain variant IDs it expands to (record/areas/profiles/01-format-and-delivery.md,
//! its note of 2026-12-04).
//!
//! Loading a preset loads its folder's aircraft, so a variant that names a preset inherits each
//! variant that names the folder the preset sits in: `ifd_passengers:
//! asobo_c172sp/presets/workingtitle/c172sp_ifd_passengers` inherits `basic: asobo_c172sp`. A list
//! that names `basic` reaches `ifd_passengers` too, and `-ifd_passengers` leaves it out again. A
//! bundle holds each list expanded, so a core, which loads the one variant `covering` picks, keeps
//! whatever lists that variant, with no nesting of its own.

use crate::check::is_variant_id;

/// A `variants` item's ID, and whether its `-` leaves that variant out: `basic` names `basic`,
/// and `-ifd_passengers` leaves `ifd_passengers` out.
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

/// A profile's variants, each with the variants it inherits.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Nesting {
    ids: Vec<String>,
    /// For each variant, by its place in `ids`, the places of those it inherits: each that names
    /// the folder one of its presets sits in.
    folders: Vec<Vec<usize>>,
}

impl Nesting {
    /// The nesting of `variants`, each an ID with the folders and presets it names, a folder
    /// compared ignoring case, as `covering` compares it.
    pub fn new<'a>(variants: impl IntoIterator<Item = (&'a str, &'a [String])>) -> Nesting {
        let variants: Vec<(&str, &[String])> = variants.into_iter().collect();
        let names_folder = |paths: &[String], folder: &str| {
            paths
                .iter()
                .any(|p| !p.contains('/') && p.eq_ignore_ascii_case(folder))
        };
        let folders = variants
            .iter()
            .enumerate()
            .map(|(i, (_, paths))| {
                let held: Vec<&str> = paths
                    .iter()
                    .filter_map(|p| p.split_once('/').map(|(folder, _)| folder))
                    .collect();
                (0..variants.len())
                    .filter(|&j| j != i && held.iter().any(|f| names_folder(variants[j].1, f)))
                    .collect()
            })
            .collect();
        Nesting {
            ids: variants.iter().map(|(id, _)| id.to_string()).collect(),
            folders,
        }
    }

    /// The profile's variant IDs, in its order.
    pub fn ids(&self) -> &[String] {
        &self.ids
    }

    /// The variants `id` inherits, in the profile's order.
    pub fn folders_of(&self, id: &str) -> Vec<&str> {
        self.place(id).map_or_else(Vec::new, |i| {
            self.folders[i]
                .iter()
                .map(|&j| self.ids[j].as_str())
                .collect()
        })
    }

    fn place(&self, id: &str) -> Option<usize> {
        self.ids.iter().position(|v| v == id)
    }

    /// Whether the variant at `i` is one a list's IDs `named` reach: one of them, or one that
    /// inherits one of them.
    fn reached(&self, i: usize, named: &[usize]) -> bool {
        named.contains(&i) || self.folders[i].iter().any(|f| named.contains(f))
    }

    /// The plain IDs `list` applies to, in the profile's order: each variant an item names, with
    /// each variant that inherits it, less each an item written `-<id>` leaves out, with each that
    /// inherits that one. A list that leaves variants out and names none starts from every
    /// variant. An ID the profile lacks stays, after the rest, so a misspelled list applies to no
    /// variant rather than every one. An empty list is every variant, and so is the list this
    /// gives when it applies to none, which `applies` tells apart.
    pub fn expand(&self, list: &[String]) -> Vec<String> {
        let (named, out, unknown) = self.split(list);
        let every = named.is_empty() && unknown.is_empty();
        let mut ids: Vec<String> = (0..self.ids.len())
            .filter(|&i| (every || self.reached(i, &named)) && !self.reached(i, &out))
            .map(|i| self.ids[i].clone())
            .collect();
        ids.extend(unknown);
        ids
    }

    /// Whether `list` applies to the variant `id`: an empty list to every variant, and any other
    /// as `expand` reads it.
    pub fn applies(&self, list: &[String], id: &str) -> bool {
        list.is_empty() || self.expand(list).iter().any(|v| v == id)
    }

    /// The variant `list` names that brings it to `id` only because `id` inherits it, as
    /// `ifd_passengers` inherits `basic`; none when the list names `id` itself, leaves it out,
    /// or names no variant at all, as an empty list or one that only leaves variants out.
    pub(crate) fn through(&self, list: &[String], id: &str) -> Option<&str> {
        let (named, _, _) = self.split(list);
        let i = self.place(id)?;
        if named.is_empty() || named.contains(&i) || !self.expand(list).iter().any(|v| v == id) {
            return None;
        }
        self.folders[i]
            .iter()
            .find(|f| named.contains(f))
            .map(|&f| self.ids[f].as_str())
    }

    /// A list, as an author writes one, that applies to exactly `ids`: none for every variant;
    /// otherwise each of `ids` that inherits none of them, and `-<id>` for each variant not among
    /// them that inherits one that is.
    pub fn written(&self, ids: &[String]) -> Vec<String> {
        let held: Vec<usize> = (0..self.ids.len())
            .filter(|&i| ids.contains(&self.ids[i]))
            .collect();
        if held.len() == self.ids.len() {
            return Vec::new();
        }
        let inherits = |i: usize| self.folders[i].iter().any(|f| held.contains(f));
        let named = held
            .iter()
            .filter(|&&i| !inherits(i))
            .map(|&i| self.ids[i].clone());
        let out = (0..self.ids.len())
            .filter(|i| !held.contains(i) && inherits(*i))
            .map(|i| format!("-{}", self.ids[i]));
        named.chain(out).collect()
    }

    /// A list's items as the places of the variants it names and of those it leaves out, and the
    /// IDs it names that the profile lacks.
    fn split(&self, list: &[String]) -> (Vec<usize>, Vec<usize>, Vec<String>) {
        let (mut named, mut out, mut unknown) = (Vec::new(), Vec::new(), Vec::new());
        for item in list {
            let (id, leaves) = variant_item(item);
            match (self.place(id), leaves) {
                (Some(i), false) => named.push(i),
                (Some(i), true) => out.push(i),
                (None, false) => unknown.push(id.to_string()),
                (None, true) => {}
            }
        }
        (named, out, unknown)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The C172's variants: two folders, a preset in each, and a third preset in the first.
    fn c172() -> Nesting {
        let variants: Vec<(&str, Vec<String>)> = vec![
            ("basic", vec!["asobo_c172sp".into()]),
            ("g1000", vec!["ASOBO_C172SP_G1000".into()]),
            (
                "skis",
                vec!["asobo_c172sp_g1000/presets/asobo/c172sp_avionics_passengers_skis".into()],
            ),
            (
                "ifd_passengers",
                vec!["asobo_c172sp/presets/workingtitle/c172sp_ifd_passengers".into()],
            ),
            (
                "skydive",
                vec!["asobo_c172sp/presets/asobo/c172sp_classic_skydive".into()],
            ),
        ];
        Nesting::new(variants.iter().map(|(id, p)| (*id, p.as_slice())))
    }

    fn list(items: &[&str]) -> Vec<String> {
        items.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn a_preset_inherits_the_variant_that_names_its_folder_ignoring_case() {
        let n = c172();
        assert_eq!(n.folders_of("ifd_passengers"), ["basic"]);
        assert_eq!(n.folders_of("skis"), ["g1000"]);
        assert!(n.folders_of("basic").is_empty());
        assert_eq!(
            n.expand(&list(&["basic"])),
            ["basic", "ifd_passengers", "skydive"]
        );
        assert_eq!(n.expand(&list(&["ifd_passengers"])), ["ifd_passengers"]);
    }

    #[test]
    fn a_minus_leaves_a_variant_out_with_each_that_inherits_it() {
        let n = c172();
        assert_eq!(
            n.expand(&list(&["basic", "-ifd_passengers"])),
            ["basic", "skydive"]
        );
        assert_eq!(
            n.expand(&list(&["-ifd_passengers"])),
            ["basic", "g1000", "skis", "skydive"],
            "a list that only leaves out starts from every variant"
        );
        assert_eq!(n.expand(&list(&["-basic"])), ["g1000", "skis"]);
        assert!(n.expand(&list(&["ifd_passengers", "-basic"])).is_empty());
        assert!(!n.applies(&list(&["ifd_passengers", "-basic"]), "ifd_passengers"));
        assert!(n.applies(&[], "skydive"), "no list is every variant");
    }

    #[test]
    fn an_id_the_profile_lacks_stays_so_a_misspelled_list_applies_to_none() {
        let n = c172();
        assert_eq!(n.expand(&list(&["basci"])), ["basci"]);
        assert!(!n.applies(&list(&["basci"]), "basic"));
        assert_eq!(n.expand(&list(&["-basci"])).len(), 5);
    }

    #[test]
    fn through_names_the_folder_variant_a_list_reaches_a_preset_by() {
        let n = c172();
        assert_eq!(
            n.through(&list(&["basic"]), "ifd_passengers"),
            Some("basic")
        );
        assert_eq!(
            n.through(&list(&["basic", "ifd_passengers"]), "ifd_passengers"),
            None
        );
        assert_eq!(
            n.through(&list(&["basic", "-ifd_passengers"]), "ifd_passengers"),
            None
        );
        assert_eq!(n.through(&list(&["-g1000"]), "ifd_passengers"), None);
        assert_eq!(n.through(&list(&["basic"]), "basic"), None);
    }

    #[test]
    fn a_written_list_expands_back_to_its_variants() {
        let n = c172();
        for ids in [
            list(&["basic", "skydive"]),
            list(&["basic", "ifd_passengers", "skydive"]),
            list(&["ifd_passengers", "g1000", "skis"]),
            list(&["g1000"]),
        ] {
            let written = n.written(&ids);
            let mut back = n.expand(&written);
            back.sort();
            let mut want = ids.clone();
            want.sort();
            assert_eq!(back, want, "{written:?}");
        }
        assert_eq!(
            n.written(&list(&["basic", "skydive"])),
            ["basic", "-ifd_passengers"]
        );
        assert!(n.written(n.ids()).is_empty(), "every variant");
    }
}
