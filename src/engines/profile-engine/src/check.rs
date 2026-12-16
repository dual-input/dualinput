//! The checker: one walk over a profile's files that builds the checked profile and reports
//! every mistake it finds, each at its place, as the core, CI, and the IDE all run it
//! (record/areas/profiles/01-format-and-delivery.md, "What fails a load").
//!
//! It walks the files' own trees rather than deserializing them, since whether a field may be
//! used turns on its level, which serde's "unknown field" can't say.

use std::collections::BTreeMap;

use crate::blocks::{self, Field, Table, Taken};
use crate::features::{self, EntryFields, Module};
use crate::format::{
    Aircraft, Count, EventEntry, Owner, Pace, Profile, ProfileStatus, Read, StateEntry, Steps,
    Variant, Write,
};
use crate::names::{self, Allowed, Name};
use crate::notes;
use crate::report::{Diagnostic, Place, Report};
use crate::source::{Brought, Import};
use crate::tree::{self, Kind, Node, Text};
use crate::units;
use crate::variants::{Covering, MOST_AIRCRAFT, Scope, Witness, applies, variant_item, witnesses};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Mode {
    /// A profile and its modules as an author wrote them, whose scripts are TypeScript.
    Source,
    /// A bundle, with its modules merged in and its scripts compiled to JavaScript.
    Bundle,
}

/// One of a profile's files, the profile first, then its modules in the order they're imported.
pub(crate) struct File<'a> {
    pub(crate) root: &'a Node,
    pub(crate) module: bool,
    /// What brings it, as `source::brought` gives it, which says the variants a module applies
    /// to.
    pub(crate) brought: Brought,
}

/// An item of `import` or `displays`: a name, or a name written as a key with its fields below
/// it, as `- gns-430:` with `variants:`.
pub(crate) struct Listed {
    pub(crate) name: String,
    pub(crate) at: Place,
    /// Its `variants`, as written, or none for every variant.
    pub(crate) variants: Vec<String>,
    /// An import's `exclude`, each key with its place.
    pub(crate) exclude: Vec<(String, Place)>,
}

/// A key one of the profile's imports excludes, which must be an entry the import brings.
struct Excluded {
    module: String,
    import: Place,
    key: String,
    at: Place,
}

/// A write function, and where it sits.
#[derive(Clone, Debug)]
pub(crate) struct Script {
    pub(crate) event: bool,
    /// Its entry's place among the state entries or the event entries.
    pub(crate) entry: usize,
    pub(crate) text: Text,
    /// A write line whose call holds an expression, which TypeScript checks as the function
    /// `(value) => write(<the line>)`.
    pub(crate) line: bool,
}

pub(crate) struct Checked {
    pub(crate) profile: Profile,
    pub(crate) scripts: Vec<Script>,
    /// The aircraft that stand for every set of the profile's variants an aircraft can carry.
    pub(crate) witnesses: Vec<Witness>,
}

/// Where each entry's parts sit, for the checks across entries.
struct Placed {
    key: String,
    at: Place,
    event: bool,
    watches: Vec<(Name, Place)>,
    /// Where it applies: its own `variants`, or in a module, the module's.
    applies: Scope,
    reach: Reach,
    ignore: Vec<(Name, Place)>,
}

/// What brings an entry to the variants it applies to, which says where to leave one out.
#[derive(Clone)]
enum Reach {
    /// Nothing: a profile's entry with no `variants`, or a module's that every variant has.
    Every,
    /// Its own `variants`, as written, at its place.
    Own(Vec<String>, Place),
    /// The profile's imports that bring its module.
    Imports(Vec<Import>),
}

/// Two entries that watch one name on an aircraft the witness `on` stands for, and, where one of
/// them is there only through a less specific variant its list names than the other's, the place
/// to leave it out of the other's variant.
struct Clash<'p> {
    on: &'p Witness,
    parted: Option<Parted<'p>>,
}

/// How to part two entries that watch one name: leave `mine` out of `variant`, the variant
/// `other` is there through, at each of `cuts`. `paths` holds, when both variants are patterns,
/// `other`'s pattern and `mine`'s, which the error names, since it's their overlap that brings
/// both entries to one aircraft.
#[derive(Clone)]
struct Parted<'p> {
    cuts: Vec<Cut>,
    mine: &'p str,
    other: &'p str,
    variant: String,
    paths: Option<(String, String)>,
}

/// Where an entry can be left out of a variant: its own `variants`, or an import that brings its
/// module, `import` naming the module, with `through`, the less specific variant the list names
/// that brings the entry there.
#[derive(Clone, PartialEq)]
struct Cut {
    at: Place,
    through: String,
    import: Option<String>,
}

/// Each place an entry can be left out of a variant, by the place and the variant, with each pair
/// that leaving it out there parts and the name both of the pair watch.
type Cuts<'p> = BTreeMap<(Place, String), Vec<(Cut, Parted<'p>, String)>>;

pub(crate) fn check(files: &[File], level: u32, mode: Mode) -> (Checked, Report) {
    let mut c = Checker {
        level,
        mode,
        report: Report::default(),
        profile: Profile {
            maker: String::new(),
            name: String::new(),
            status: ProfileStatus::Experimental,
            notes: None,
            aircraft: Aircraft::default(),
            state: Vec::new(),
            events: Vec::new(),
            features: features::Blocks::default(),
        },
        scripts: Vec::new(),
        placed: Vec::new(),
        module: false,
        scope: Scope::every(),
        brought: Brought::default(),
        witnesses: Vec::new(),
        variants_named: Vec::new(),
        checklist_at: BTreeMap::new(),
        excluded: Vec::new(),
        brings: BTreeMap::new(),
    };
    for file in files {
        c.top(file);
    }
    c.across();
    c.report.sort();
    (
        Checked {
            profile: c.profile,
            scripts: c.scripts,
            witnesses: c.witnesses,
        },
        c.report,
    )
}

/// The walk, which a feature's module checks its blocks and fields through.
pub(crate) struct Checker {
    level: u32,
    mode: Mode,
    report: Report,
    pub(crate) profile: Profile,
    scripts: Vec<Script>,
    placed: Vec<Placed>,
    /// Whether the file being walked is a module.
    module: bool,
    /// Where the file being walked applies: every variant for the profile, and for a module,
    /// wherever the imports that bring it do.
    scope: Scope,
    /// What brings the file being walked.
    brought: Brought,
    /// The aircraft that stand for every set of the profile's variants an aircraft can carry,
    /// which the checks across variants walk, worked out from `aircraft`, which is read before
    /// the rest of the profile's file.
    witnesses: Vec<Witness>,
    /// Each variant ID a `variants` list or a feature's field named, which must be one of the
    /// profile's.
    pub(crate) variants_named: Vec<(String, Place)>,
    /// Where each checklist item's key is first defined, across the profile and its modules.
    pub(crate) checklist_at: BTreeMap<String, Place>,
    /// Each key the profile's imports exclude.
    excluded: Vec<Excluded>,
    /// The keys of the entries each of the profile's imports brings, by the import's place, with
    /// an import whose module never loaded left out, since its `module-missing` error says enough.
    brings: BTreeMap<Place, Vec<String>>,
}

/// A stepping write's map, read before the entry's `read` says whether it's counted.
struct StepsAt {
    at: Place,
    inc: Option<Name>,
    dec: Option<Name>,
    step: f64,
    wrap: Option<(bool, Place)>,
    range: Option<((f64, f64), Place)>,
    pace: Option<Pace>,
}

enum WriteAt {
    Ready(Write),
    Steps(StepsAt),
}

impl Checker {
    pub(crate) fn error(&mut self, at: &Place, code: &str, message: impl Into<String>) {
        self.report
            .push(Diagnostic::error(at.clone(), code, message));
    }

    /// The field `key` names among `fields`, if this level has it and this file may use it.
    pub(crate) fn field(
        &mut self,
        fields: &'static [Field],
        key: &crate::tree::Key,
        module: bool,
        what: &str,
    ) -> Option<&'static Field> {
        self.field_in(&[fields], key, module, what)
    }

    /// The field `key` names among the format's own `fields` and each feature's that `of`
    /// gives, so a feature's block or field fails above its level or in a module as the
    /// format's own does.
    fn field_with_features(
        &mut self,
        fields: &'static [Field],
        of: fn(&Module) -> &'static [Field],
        key: &crate::tree::Key,
        module: bool,
        what: &str,
    ) -> Option<&'static Field> {
        let mut tables = vec![fields];
        tables.extend(features::MODULES.iter().map(|m| of(m)));
        self.field_in(&tables, key, module, what)
    }

    fn field_in(
        &mut self,
        tables: &[&'static [Field]],
        key: &crate::tree::Key,
        module: bool,
        what: &str,
    ) -> Option<&'static Field> {
        let Some(field) = tables
            .iter()
            .find_map(|t| blocks::find(t, key.text.as_str()))
        else {
            let known: Vec<_> = tables
                .iter()
                .flat_map(|t| t.iter())
                .filter(|f| f.level <= self.level && !(module && f.profile_only))
                .map(|f| format!("`{}`", f.key))
                .collect();
            let code = if what == "block" {
                "unknown-block"
            } else {
                "unknown-field"
            };
            self.error(
                &key.at,
                code,
                format!(
                    "`{}` isn't a {what} the format knows; {} {}",
                    key.text,
                    if known.len() == 1 {
                        "the one there is is"
                    } else {
                        "the ones there are"
                    },
                    known.join(", ")
                ),
            );
            return None;
        };
        if field.level > self.level {
            self.error(
                &key.at,
                "above-level",
                format!(
                    "`{}` came in at level {} of the format, above this level, {}",
                    key.text, field.level, self.level
                ),
            );
            return None;
        }
        if module && field.profile_only {
            self.error(
                &key.at,
                "module-only",
                format!(
                    "A module can't hold `{}`, which belongs to each profile",
                    key.text
                ),
            );
            return None;
        }
        Some(field)
    }

    /// Refuses `key` as an item's key if it's one of the format's own keys, which a formatter
    /// would place elsewhere, and says whether it did. `role` says what the key is, as "an
    /// entry's key", `item` names the item, as `("an entry", "entry")`, and `table` holds its
    /// fields, as `taken` reads them.
    pub(crate) fn key_taken(
        &mut self,
        key: &crate::tree::Key,
        role: &str,
        (an_item, item): (&str, &str),
        table: Table,
    ) -> bool {
        let Some(taken) = blocks::taken(table, &key.text) else {
            return false;
        };
        let what = match (taken, table) {
            (Taken::Field, Table::Aircraft) => {
                "a field of `aircraft`, which a formatter puts under `aircraft:`".to_string()
            }
            (Taken::Field, _) => {
                format!("a field of {an_item}, which a formatter puts under the {item} above it")
            }
            (Taken::MapKey, _) => {
                "a key of a write's or a count's map, which a formatter puts under the map above it"
                    .to_string()
            }
            (Taken::TopLevel, _) => "a top-level key, which a formatter puts at column 0".into(),
        };
        self.error(
            &key.at,
            "key-taken",
            format!("`{}` can't be {role}: it's {what}", key.text),
        );
        true
    }

    pub(crate) fn map<'n>(
        &mut self,
        node: &'n Node,
        what: &str,
    ) -> Option<&'n [(crate::tree::Key, Node)]> {
        match &node.kind {
            Kind::Map(entries) => Some(entries),
            _ => {
                self.error(
                    &node.at,
                    "type",
                    format!("{what} is a map, not {}", node.what()),
                );
                None
            }
        }
    }

    pub(crate) fn text(&mut self, node: &Node, what: &str) -> Option<String> {
        match &node.kind {
            Kind::Str(t) if !t.text.trim().is_empty() => Some(t.text.clone()),
            Kind::Str(_) => {
                self.error(&node.at, "type", format!("{what} can't be empty"));
                None
            }
            _ => {
                self.error(
                    &node.at,
                    "type",
                    format!("{what} is text, not {}", node.what()),
                );
                None
            }
        }
    }

    /// A `notes` field, with a warning at each thing in it that pilots would see as it's typed
    /// rather than as its author meant it, such as a heading.
    fn notes(&mut self, node: &Node) -> Option<String> {
        if let Kind::Seq(_) | Kind::Map(_) = node.kind {
            self.error(
                &node.at,
                "type",
                format!(
                    "`notes` is text, not {}: write `notes: |`, with the text on the lines below it, where a list's items start with `- ` too",
                    node.what()
                ),
            );
            return None;
        }
        let text = self.text(node, "`notes`")?;
        if let (Mode::Source, Some(typed)) = (self.mode, node.str()) {
            let mut found = notes::problems(&typed.text);
            if typed.folded {
                found.insert(
                    0,
                    (
                        0,
                        "YAML joins the lines of notes written without a `|`, which runs paragraphs and a list's items together, so write them as a `|` block: `notes: |`".to_string(),
                    ),
                );
            }
            for (at, message) in found {
                self.report
                    .push(Diagnostic::warning(typed.at(at), "notes-markup", message));
            }
        }
        Some(text.trim_end().to_string())
    }

    pub(crate) fn number(&mut self, node: &Node, what: &str) -> Option<f64> {
        match node.kind {
            Kind::Number(n) => Some(n),
            _ => {
                self.error(
                    &node.at,
                    "type",
                    format!("{what} is a number, not {}", node.what()),
                );
                None
            }
        }
    }

    /// A field that takes a list also takes one item on its own.
    pub(crate) fn items(node: &Node) -> Vec<&Node> {
        match &node.kind {
            Kind::Seq(items) => items.iter().collect(),
            _ => vec![node],
        }
    }

    /// Where the file being walked applies: every variant for the profile, and for a module,
    /// wherever the imports that bring it do.
    pub(crate) fn scope(&self) -> &Scope {
        &self.scope
    }

    /// Whether the file being walked is a module.
    pub(crate) fn in_module(&self) -> bool {
        self.module
    }

    /// The aircraft that stand for every set of the profile's variants an aircraft can carry.
    pub(crate) fn witnesses(&self) -> &[Witness] {
        &self.witnesses
    }

    /// A `variants` field's items, as written: each a variant's ID, or `-` and an ID for one it
    /// leaves out. Each ID goes into `variants_named`. A list that applies on no aircraft the
    /// profile covers fails, as `[ifd, -basic]`, since every `ifd` preset sits in `basic`'s
    /// folder.
    pub(crate) fn variant_list(&mut self, node: &Node) -> Vec<String> {
        let mut written = Vec::new();
        for item in Self::items(node) {
            let Some(text) = self.text(item, "Each of `variants`' items") else {
                continue;
            };
            let text = text.trim().to_string();
            let (id, _) = variant_item(&text);
            if id.is_empty() {
                self.error(
                    &item.at,
                    "variant-unknown",
                    "A `-` leaves a variant out, so write its ID right after it, as `-ifd`",
                );
                continue;
            }
            self.variants_named.push((id.to_string(), item.at.clone()));
            written.push(text);
        }
        let known = |id: &str| self.profile.aircraft.variants.iter().any(|v| v.id == id);
        // A list that names a variant the profile lacks fails with `variant-unknown` already.
        let all_known = written.iter().all(|i| known(variant_item(i).0));
        if !written.is_empty()
            && all_known
            && !self.witnesses.iter().any(|w| applies(&written, &w.ids()))
        {
            self.error(
                &node.at,
                "variant-none",
                "This `variants` applies on no aircraft the profile covers, since every one it names carries a variant it leaves out, so what it's on never loads",
            );
        }
        written
    }

    /// An entry's or a checklist item's `variants`: its list, or in a bundle, for one a module
    /// brings through imports with different lists, those lists, each an item, as
    /// `- [basic, -ifd]`.
    pub(crate) fn variant_scope(&mut self, node: &Node) -> Scope {
        let nested = self.mode == Mode::Bundle
            && matches!(&node.kind, Kind::Seq(items) if items.iter().any(|i| matches!(i.kind, Kind::Seq(_))));
        if !nested {
            return Scope::of([self.variant_list(node)]);
        }
        let lists: Vec<Vec<String>> = Self::items(node)
            .into_iter()
            .map(|item| self.variant_list(item))
            .collect();
        Scope::of(lists)
    }

    /// The items of a block that lists names, `import` or `displays`: each a name, or a list item
    /// written as a key with its fields below it, which `fields` holds, as `- gns-430:` with
    /// `variants:`. `what` names an item, as "Each import". A keyed item takes the list's form alone,
    /// since one written without its dash, `import:` with `gns-430:` below it, reads as the
    /// block's own field to anyone who knows the other blocks.
    pub(crate) fn listed(
        &mut self,
        node: &Node,
        fields: &'static [Field],
        what: &str,
    ) -> Vec<Listed> {
        if let Kind::Map(_) = node.kind {
            self.error(
                &node.at,
                "type",
                format!("{what} is a list item: write one with fields as `- <name>:`, with its fields below it"),
            );
            return Vec::new();
        }
        let module = self.module;
        let mut out = Vec::new();
        for item in Self::items(node) {
            let Kind::Map(entries) = &item.kind else {
                if let Some(name) = self.text(item, what) {
                    out.push(Listed {
                        name: name.trim().to_string(),
                        at: item.at.clone(),
                        variants: Vec::new(),
                        exclude: Vec::new(),
                    });
                }
                continue;
            };
            let [(key, value)] = entries.as_slice() else {
                self.error(
                    &item.at,
                    "type",
                    format!(
                        "{what} written as a key is one key, with its fields indented below it"
                    ),
                );
                continue;
            };
            let mut variants = Vec::new();
            let mut exclude = Vec::new();
            match &value.kind {
                // `- gns-430:` alone is the name with no fields, as an author leaves it while
                // typing its first.
                Kind::Null => {}
                Kind::Map(found) => {
                    for (k, v) in found {
                        let Some(field) = self.field(fields, k, module, "field of a list item")
                        else {
                            continue;
                        };
                        match field.key {
                            "variants" => variants = self.variant_list(v),
                            "exclude" => {
                                for i in Self::items(v) {
                                    if let Some(key) = self.text(i, "Each of `exclude`'s items") {
                                        exclude.push((key, i.at.clone()));
                                    }
                                }
                            }
                            _ => unreachable!("every field of a keyed list item is read above"),
                        }
                    }
                }
                _ => self.error(
                    &value.at,
                    "type",
                    format!(
                        "`{}`'s fields are a map, indented below it, not {}",
                        key.text,
                        value.what()
                    ),
                ),
            }
            out.push(Listed {
                name: key.text.trim().to_string(),
                at: key.at.clone(),
                variants,
                exclude,
            });
        }
        out
    }

    fn top(&mut self, file: &File) {
        self.module = file.module;
        self.brought = file.brought.clone();
        self.scope = scope_of(&file.brought);
        for import in &file.brought.imports {
            self.brings.entry(import.at.clone()).or_default();
        }
        if self.mode == Mode::Source {
            self.quotes(file.root);
        }
        let Some(entries) = self.map(file.root, "A profile") else {
            return;
        };
        let mut aircraft = false;
        // A `variants` list's checks walk the profile's variants, so `aircraft` is read first,
        // wherever the file puts it. The report is sorted by place, so its errors come out in
        // the file's order all the same.
        let (first, rest): (Vec<_>, Vec<_>) =
            entries.iter().partition(|(k, _)| k.text == "aircraft");
        for (key, node) in first.into_iter().chain(rest) {
            let Some(field) =
                self.field_with_features(blocks::TOP, |m| m.blocks, key, file.module, "block")
            else {
                continue;
            };
            // A module's `maker` and `name` title its post on Discord and stay out of the profile
            // that imports it, which keeps its own.
            match field.key {
                "maker" => {
                    // A module with no maker says so with the word `none`, which reads to an
                    // author as YAML's `null` doesn't, so `null` points them to it.
                    if file.module && matches!(node.kind, Kind::Null) {
                        self.error(
                            &node.at,
                            "type",
                            "`maker` is text, or `none` for a module of the sim's own systems, such as fuel",
                        );
                    } else if let Some(maker) = self.text(node, "`maker`")
                        && !file.module
                    {
                        self.profile.maker = maker;
                    }
                }
                "name" => {
                    if let Some(name) = self.text(node, "`name`")
                        && !file.module
                    {
                        self.profile.name = name;
                    }
                }
                "status" => match node.str().map(|t| t.text.as_str()) {
                    Some("flawless") => self.profile.status = ProfileStatus::Flawless,
                    Some("complete") => self.profile.status = ProfileStatus::Complete,
                    Some("partial") => self.profile.status = ProfileStatus::Partial,
                    Some("experimental") => self.profile.status = ProfileStatus::Experimental,
                    _ => self.error(
                        &node.at,
                        "status",
                        "`status` is `experimental`, `partial`, `complete`, or `flawless`",
                    ),
                },
                "notes" => self.profile.notes = self.notes(node),
                "aircraft" => {
                    aircraft = true;
                    self.aircraft(node);
                }
                "import" => {
                    if self.mode == Mode::Bundle {
                        self.error(
                            &key.at,
                            "import",
                            "A bundle has its modules merged in, so it has no `import`",
                        );
                    }
                    let mut seen: Vec<String> = Vec::new();
                    for item in self.listed(node, blocks::IMPORT_ITEM, "Each import") {
                        for (key, at) in &item.exclude {
                            self.excluded.push(Excluded {
                                module: item.name.clone(),
                                import: item.at.clone(),
                                key: key.clone(),
                                at: at.clone(),
                            });
                        }
                        if seen.contains(&item.name) {
                            // `source::brought` brings the module through both imports, so it
                            // applies to each one's variants, as one import naming them all would.
                            self.report.push(Diagnostic::warning(
                                item.at,
                                "import-twice",
                                format!(
                                    "`{}` is imported above already: import a module once, with every variant it applies to",
                                    item.name
                                ),
                            ));
                        } else {
                            seen.push(item.name);
                        }
                    }
                }
                "state" => self.entries(node),
                other => match features::owner(other, |m| m.blocks) {
                    Some((m, _)) => (m.check_block)(self, key, node),
                    None => unreachable!("every block in blocks::TOP is read above"),
                },
            }
        }
        if !file.module && !aircraft {
            self.error(
                &file.root.at,
                "required",
                "A profile names the aircraft it covers under `aircraft:`; a file without it is a module, which a profile imports",
            );
        }
        // The EFB app's list of supported aircraft shows every profile by these three, so a
        // profile without them would have no row to show. A module's post on Discord is titled by
        // its name and maker, and a module of the sim's own systems, such as fuel, says it has no
        // maker with `maker: none`, so leaving `maker` out is never taken to mean that.
        let needed: &[&str] = if file.module {
            &["maker", "name"]
        } else {
            &["maker", "name", "status"]
        };
        for key in needed {
            if entries.iter().any(|(k, _)| k.text == *key) {
                continue;
            }
            let message = match (file.module, *key) {
                (false, _) => format!(
                    "A profile needs `{key}`, which the EFB app's list of supported aircraft shows"
                ),
                (true, "maker") => "A module needs `maker`, which its post on Dual Input's Discord server shows, or `maker: none` for a module of the sim's own systems, such as fuel".into(),
                (true, _) => format!(
                    "A module needs `{key}`, which its post on Dual Input's Discord server shows"
                ),
            };
            self.error(&file.root.at, "required", message);
        }
    }

    fn aircraft(&mut self, node: &Node) {
        let Some(entries) = self.map(node, "`aircraft`") else {
            return;
        };
        let mut covered: BTreeMap<String, Place> = BTreeMap::new();
        let mut paths_at = None;
        for (key, value) in entries {
            let Some(field) = self.field(blocks::AIRCRAFT, key, false, "field of `aircraft`")
            else {
                continue;
            };
            match field.key {
                "variants" => {
                    paths_at = Some(key.at.clone());
                    let Some(variants) = self.map(value, "`variants`") else {
                        continue;
                    };
                    for (id, paths) in variants {
                        if !is_variant_id(&id.text) {
                            self.error(
                                &id.at,
                                "key-form",
                                format!(
                                    "`{}` is a variant's ID, so it starts with a letter or `_`, then takes letters, digits, `_`, and `-`, as `a320_cfm`",
                                    id.text
                                ),
                            );
                        }
                        let variant = ("a variant", "variant");
                        self.key_taken(id, "a variant's ID", variant, Table::Aircraft);
                        let mut variant = Variant {
                            id: id.text.clone(),
                            paths: Vec::new(),
                        };
                        for item in Self::items(paths) {
                            let Some(path) = self.text(item, "A variant's folder or preset") else {
                                continue;
                            };
                            if let Some(why) = path_problem(&path) {
                                self.error(&item.at, "variant-path", why);
                                continue;
                            }
                            let lower = path.to_ascii_lowercase();
                            if let Some(first) = covered.get(&lower) {
                                let message = format!(
                                    "`{path}` is covered by another variant too, at line {}",
                                    first.line
                                );
                                self.error(&item.at, "variant-path", message);
                                continue;
                            }
                            covered.insert(lower, item.at.clone());
                            variant.paths.push(path);
                        }
                        self.profile.aircraft.variants.push(variant);
                    }
                    if variants.is_empty() {
                        self.error(
                            &value.at,
                            "required",
                            "`variants` names at least one variant",
                        );
                    }
                }
                "pace" => self.profile.aircraft.pace = self.pace(value),
                _ => unreachable!("every field in blocks::AIRCRAFT is read above"),
            }
        }
        if self.profile.aircraft.variants.is_empty()
            && !entries.iter().any(|(k, _)| k.text == "variants")
        {
            self.error(&node.at, "required", "`aircraft` names its `variants`");
        }
        let variants = &self.profile.aircraft.variants;
        let walk = witnesses(variants.iter().map(|v| (v.id.as_str(), v.paths.as_slice())));
        self.witnesses = walk.witnesses;
        if let Some(at) = walk.cut.then_some(paths_at).flatten() {
            self.error(
                &at,
                "variant-overlap",
                format!(
                    "These paths can cover one aircraft together in more than {MOST_AIRCRAFT} ways, more than the checks across variants walk, so narrow the patterns that can match anywhere in a part, as `*_cfm` in place of `*_cfm*`"
                ),
            );
        }
    }

    fn pace(&mut self, node: &Node) -> Option<Pace> {
        let text = self.text(node, "A pace")?;
        let pace = Pace::parse(&text);
        if pace.is_none() {
            self.error(
                &node.at,
                "pace",
                format!(
                    "`{text}` isn't a pace: write `1 frame`, `<number> frames`, or `<number>ms`"
                ),
            );
        }
        pace
    }

    /// Each entry in `state`, a state entry when it has `read` and an event entry when it has
    /// `on`, so an author groups a panel's switches and its buttons under one heading.
    fn entries(&mut self, node: &Node) {
        let Some(entries) = self.map(node, "`state`") else {
            return;
        };
        for (key, value) in entries {
            for import in &self.brought.imports {
                if let Some(keys) = self.brings.get_mut(&import.at) {
                    keys.push(key.text.clone());
                }
            }
            // An entry every import that brings it excludes isn't in the profile at all, so the
            // profile may define its own under the same key, and a read of it fails as a read of
            // a key no entry has.
            let Some(brought) = self.brought.keeping(&key.text) else {
                continue;
            };
            if !is_entry_key(&key.text) {
                self.error(
                    &key.at,
                    "key-form",
                    format!(
                        "`{}` is an entry's key, so it's lowercase snake_case starting with a letter, as `battery_1`",
                        key.text
                    ),
                );
                continue;
            }
            let entry = ("an entry", "entry");
            if self.key_taken(key, "an entry's key", entry, Table::StateEntry) {
                continue;
            }
            self.entry(key, value, &brought);
        }
    }

    /// The entry `key`, which `brought` brings: the file's imports, less those that exclude it.
    fn entry(&mut self, key: &crate::tree::Key, node: &Node, brought: &Brought) {
        let Some(fields) = self.map(node, "An entry") else {
            return;
        };
        let has = |f: &str| fields.iter().find(|(k, _)| k.text == f);
        let event = match (has("read"), has("on")) {
            (Some(_), Some((on, _))) => {
                self.error(
                    &on.at,
                    "entry-kind",
                    format!(
                        "`{}` has both `read` and `on`: an entry reads a value with `read`, or follows an event with `on`",
                        key.text
                    ),
                );
                return;
            }
            (None, Some(_)) => true,
            _ => false,
        };
        let (table, of, what): (_, fn(&Module) -> &'static [Field], _) = if event {
            (
                blocks::EVENT_ENTRY,
                |m| m.event_fields,
                "field of an event entry",
            )
        } else {
            (
                blocks::STATE_ENTRY,
                |m| m.state_fields,
                "field of a state entry",
            )
        };
        let module = self.module;
        let mut entry_features = EntryFields::default();
        let mut placed = Placed {
            key: key.text.clone(),
            at: key.at.clone(),
            event,
            watches: Vec::new(),
            applies: Scope::every(),
            reach: Reach::Every,
            ignore: Vec::new(),
        };
        let mut own: Option<(Scope, Place)> = None;
        let mut name = None;
        let mut notes = None;
        let mut watch: Option<(Read, Place)> = None;
        let mut count: Option<CountAt> = None;
        let mut write: Option<(WriteAt, Place)> = None;
        let mut script: Option<Text> = None;
        let mut default: Option<(f64, Place)> = None;
        let mut tolerance: Option<(f64, Place)> = None;
        let mut owner = Owner::Shared;
        for (k, value) in fields {
            let Some(field) = self.field_with_features(table, of, k, module, what) else {
                continue;
            };
            match field.key {
                "name" => name = self.text(value, "`name`"),
                "notes" => notes = self.notes(value),
                "read" | "on" => {
                    if let (Kind::Map(_), false) = (&value.kind, event) {
                        count = self.count(value, &mut placed);
                    } else if let Some(n) = self.name(
                        value,
                        &format!("`{}`", field.key),
                        takes(field),
                        Sends::Nothing,
                    ) {
                        placed.watches.push((n.clone(), value.at.clone()));
                        watch = Some((Read::Name(n), value.at.clone()));
                    }
                }
                "write" => {
                    if let Some((w, text)) = self.write(value, event, takes(field)) {
                        script = text;
                        write = Some((w, value.at.clone()));
                    }
                }
                "default" => {
                    if let Some(n) = self.number(value, "`default`") {
                        default = Some((n, value.at.clone()));
                    }
                }
                "tolerance" => match self.number(value, "`tolerance`") {
                    Some(n) if n.is_finite() && n > 0.0 => tolerance = Some((n, value.at.clone())),
                    Some(_) => self.error(
                        &value.at,
                        "tolerance",
                        "`tolerance` is a positive number, in the units the entry's `read` gives",
                    ),
                    None => {}
                },
                "owner" => match value.str().map(|t| t.text.as_str()) {
                    Some("pilot_flying") => owner = Owner::PilotFlying,
                    Some("shared") => owner = Owner::Shared,
                    _ => self.error(
                        &value.at,
                        "owner",
                        "`owner` is `pilot_flying`, or `shared`, the default",
                    ),
                },
                "variants" => own = Some((self.variant_scope(value), value.at.clone())),
                "ignore" => {
                    for item in Self::items(value) {
                        if let Some(n) = self.name(item, "`ignore`", takes(field), Sends::Nothing) {
                            placed.ignore.push((n, item.at.clone()));
                        }
                    }
                }
                other => match features::owner(other, of) {
                    Some((m, _)) => (m.check_field)(self, k, value, &mut entry_features),
                    None => unreachable!("every field of an entry is read above"),
                },
            }
        }
        let counted = count.is_some();
        if let Some(c) = count {
            match default {
                Some((d, _)) => {
                    watch = Some((
                        Read::Count(Box::new(Count {
                            default: d,
                            inc: c.inc,
                            dec: c.dec,
                            step: c.step,
                            set: c.set,
                            count: c.count,
                            wrap: c.wrap,
                            range: c.range,
                        })),
                        c.at,
                    ));
                }
                None => self.error(
                    &c.at,
                    "default",
                    "A counting `read` needs a `default`, the value the shadow starts from, which goes on every pilot's preflight checklist",
                ),
            }
        } else if let Some((_, at)) = &default {
            let at = at.clone();
            self.error(
                &at,
                "default",
                "`default` goes only with a `read` that counts events into a shadow value",
            );
        }
        // A count moves in whole steps of its own and a text has no distance to measure, so a
        // tolerance on either would compare nothing.
        if let Some((_, at)) = &tolerance {
            let why = match &watch {
                Some((Read::Count(_), _)) => Some("counts events into a shadow value"),
                Some((read, _)) if read.holds_text() => Some("reads text"),
                _ => None,
            };
            if let Some(why) = why {
                let at = at.clone();
                self.error(
                    &at,
                    "tolerance",
                    format!("`tolerance` goes only with a `read` of a number, and this one {why}"),
                );
            }
        }
        // A module can't hold `variants`, so an entry in one applies where the module's imports
        // do, and a bundle, which has its modules merged in, carries that as the entry's own.
        (placed.applies, placed.reach) = match own {
            Some((scope, at)) => {
                let written = match scope.lists() {
                    [one] => one.clone(),
                    _ => Vec::new(),
                };
                (scope, Reach::Own(written, at))
            }
            None if brought.every => (scope_of(brought), Reach::Every),
            None => (scope_of(brought), Reach::Imports(brought.imports.clone())),
        };
        let write = write.and_then(|(w, _)| self.finish_write(w, counted));
        // An entry with neither `read` nor `on` is checked as a state entry, so its error names
        // both, since either might be what its author left out.
        let kind = if event { "on" } else { "read" };
        let neither = has("read").is_none() && has("on").is_none();
        let missing: Vec<String> = [
            ("name", name.is_none()),
            (kind, watch.is_none() && !counted),
            ("write", write.is_none()),
        ]
        .iter()
        .filter(|(f, missing)| *missing && has(f).is_none())
        .map(|(f, _)| match *f {
            "read" if neither => "`read` (or `on`, for an event)".to_string(),
            f => format!("`{f}`"),
        })
        .collect();
        if !missing.is_empty() {
            self.error(
                &key.at,
                "required",
                format!("`{}` needs {}", key.text, missing.join(" and ")),
            );
        }
        let (Some(name), Some((read, _)), Some(write)) = (name, watch, write) else {
            return;
        };
        let variants = placed.applies.clone();
        let ignore: Vec<Name> = placed.ignore.iter().map(|(n, _)| n.clone()).collect();
        let line = matches!(write, Write::Line(_));
        let index = if event {
            let Read::Name(on) = read else {
                unreachable!("an event entry's `on` is a name")
            };
            self.profile.events.push(EventEntry {
                key: key.text.clone(),
                name,
                notes,
                on,
                write,
                variants,
                ignore,
                features: entry_features,
            });
            self.profile.events.len() - 1
        } else {
            self.profile.state.push(StateEntry {
                key: key.text.clone(),
                name,
                notes,
                read,
                tolerance: tolerance.map(|(t, _)| t),
                write,
                owner,
                variants,
                ignore,
                features: entry_features,
            });
            self.profile.state.len() - 1
        };
        if let Some(text) = script {
            self.scripts.push(Script {
                event,
                entry: index,
                text,
                line,
            });
        }
        self.placed.push(placed);
    }

    fn count(&mut self, node: &Node, placed: &mut Placed) -> Option<CountAt> {
        let fields = self.map(node, "A counting `read`")?;
        let module = self.module;
        let mut c = CountAt {
            at: node.at.clone(),
            inc: None,
            dec: None,
            step: 1.0,
            set: None,
            count: None,
            wrap: false,
            range: (0.0, 0.0),
        };
        let (mut wrap, mut range) = (false, false);
        for (k, value) in fields {
            let Some(field) = self.field(blocks::COUNT, k, module, "field of a counting `read`")
            else {
                continue;
            };
            let what = format!("`{}`", field.key);
            match field.key {
                "inc" | "dec" | "set" => {
                    let n = self.name(value, &what, takes(field), Sends::Nothing);
                    if let Some(n) = &n {
                        placed.watches.push((n.clone(), value.at.clone()));
                    }
                    match field.key {
                        "inc" => c.inc = n,
                        "dec" => c.dec = n,
                        _ => c.set = n,
                    }
                }
                "count" => {
                    c.count = self.name(value, &what, takes(field), Sends::Nothing);
                    if let Some(n) = &c.count {
                        placed.watches.push((n.clone(), value.at.clone()));
                    }
                }
                "step" => c.step = self.step(value).unwrap_or(1.0),
                "wrap" => {
                    wrap = true;
                    c.wrap = self.wrap(value).unwrap_or(false);
                }
                "range" => {
                    range = true;
                    c.range = self.range(value).unwrap_or((0.0, 0.0));
                }
                _ => unreachable!("every field in blocks::COUNT is read above"),
            }
        }
        if c.inc.is_none() && c.dec.is_none() && c.set.is_none() && c.count.is_none() {
            self.error(
                &node.at,
                "required",
                "A counting `read` counts at least one of `inc`, `dec`, `set`, or `count`",
            );
        }
        if !wrap || !range {
            self.error(
                &node.at,
                "wrap",
                "A counting `read` needs `wrap` and `range`, so the count stops, or goes round, where the aircraft's does",
            );
        }
        Some(c)
    }

    fn step(&mut self, node: &Node) -> Option<f64> {
        let n = self.number(node, "`step`")?;
        if n <= 0.0 {
            self.error(&node.at, "type", "`step` is a number above 0");
            return None;
        }
        Some(n)
    }

    fn wrap(&mut self, node: &Node) -> Option<bool> {
        match node.kind {
            Kind::Bool(b) => Some(b),
            _ => {
                self.error(&node.at, "type", "`wrap` is `true` or `false`");
                None
            }
        }
    }

    fn range(&mut self, node: &Node) -> Option<(f64, f64)> {
        if let Kind::Seq(items) = &node.kind
            && let [lo, hi] = items.as_slice()
            && let (Kind::Number(lo), Kind::Number(hi)) = (&lo.kind, &hi.kind)
            && lo < hi
        {
            return Some((*lo, *hi));
        }
        self.error(
            &node.at,
            "range",
            "`range` is the bottom and the top, as `[0, 359]`",
        );
        None
    }

    /// A write as written, and its script's text when it's a function. `allowed` is the names a
    /// write that's a name takes.
    fn write(
        &mut self,
        node: &Node,
        event: bool,
        allowed: Allowed,
    ) -> Option<(WriteAt, Option<Text>)> {
        match &node.kind {
            Kind::Str(t) if t.text.trim() == "none" => {
                if event {
                    self.error(
                        &node.at,
                        "write",
                        "An event entry's `write` says what the other machines do, so it can't be `none`",
                    );
                    return None;
                }
                Some((WriteAt::Ready(Write::None), None))
            }
            // A name call that holds an expression, as `K('KOHLSMAN_SET', Math.round(value * 16),
            // 0)`, writes as a write function would, and TypeScript checks it as one, so it's a
            // script too (record/areas/profiles/01-format-and-delivery.md, the note of stage 25).
            Kind::Str(t) if names::looks_like_name(&t.text) => {
                let (n, line) = self.parsed_name(node, "`write`", allowed, Sends::Value)?;
                if line {
                    return Some((
                        WriteAt::Ready(Write::Line(t.text.trim().to_string())),
                        Some(t.clone()),
                    ));
                }
                Some((WriteAt::Ready(Write::Name(n)), None))
            }
            Kind::Str(t) => {
                // An author's script takes one form, a `|` block, so there's one to learn and the
                // formatter lays out only that one: a folded block, `>`, or a plain or quoted
                // script runs as YAML joins its lines, which differs from what the file shows
                // (record/areas/profiles/01-format-and-delivery.md, "What fails a load").
                if self.mode == Mode::Source && (!t.block || t.folded) {
                    self.error(
                        &node.at,
                        "script-block",
                        "A script is a `|` block: write `write: |`, and the script on the lines below it, indented 2 spaces more than `write`",
                    );
                }
                if self.mode == Mode::Source && t.block && !t.folded {
                    self.bare_notes(t);
                }
                Some((
                    WriteAt::Ready(Write::Function(t.text.clone())),
                    Some(t.clone()),
                ))
            }
            // An event has no value of the cockpit's to compare with a wanted one, or to step
            // from, so on an event entry a toggle could only send its event, which a name
            // written on its own does, and a stepping write has nothing to step.
            Kind::Map(fields) if event => {
                let toggle = fields.iter().any(|(k, _)| k.text == "toggle");
                self.error(
                    &node.at,
                    "write",
                    if toggle {
                        "An event entry's `write` sends its event as a name on its own, such as `write: K('TOGGLE_BEACON_LIGHTS')`, since an event has no value to compare before a toggle"
                    } else {
                        "An event entry's `write` can't step, since an event has no value to step from: a value the aircraft keeps out of sight is a state entry that counts into a shadow value, and an event that carries a count of steps takes a write function"
                    },
                );
                None
            }
            Kind::Map(fields) if fields.iter().any(|(k, _)| k.text == "toggle") => {
                let module = self.module;
                let mut toggle = None;
                for (k, value) in fields {
                    if let Some(field) =
                        self.field(blocks::TOGGLE, k, module, "field of a `toggle` map")
                    {
                        toggle = self.name(value, "`toggle`", takes(field), Sends::Name);
                    }
                }
                Some((WriteAt::Ready(Write::Toggle(toggle?)), None))
            }
            Kind::Map(fields) => {
                let module = self.module;
                let mut s = StepsAt {
                    at: node.at.clone(),
                    inc: None,
                    dec: None,
                    step: 1.0,
                    wrap: None,
                    range: None,
                    pace: None,
                };
                for (k, value) in fields {
                    let Some(field) =
                        self.field(blocks::STEPS, k, module, "field of a stepping `write`")
                    else {
                        continue;
                    };
                    let what = format!("`{}`", field.key);
                    match field.key {
                        "inc" => s.inc = self.name(value, &what, takes(field), Sends::Name),
                        "dec" => s.dec = self.name(value, &what, takes(field), Sends::Name),
                        "step" => s.step = self.step(value).unwrap_or(1.0),
                        "wrap" => s.wrap = self.wrap(value).map(|w| (w, value.at.clone())),
                        "range" => s.range = self.range(value).map(|r| (r, value.at.clone())),
                        "pace" => s.pace = self.pace(value),
                        _ => unreachable!("every field in blocks::STEPS is read above"),
                    }
                }
                if s.inc.is_none() || s.dec.is_none() {
                    self.error(
                        &node.at,
                        "required",
                        "A stepping `write` names both `inc` and `dec`",
                    );
                    return None;
                }
                Some((WriteAt::Steps(s), None))
            }
            _ => {
                self.error(
                    &node.at,
                    "type",
                    format!(
                        "`write` is a name, a map, a function, or `none`, not {}",
                        node.what()
                    ),
                );
                None
            }
        }
    }

    /// Refuses each test note in a script typed without its `//`, as `@test the clock steps`,
    /// which TypeScript reads as a decorator and a run of unknown names.
    fn bare_notes(&mut self, script: &Text) {
        let mut offset = 0;
        for line in script.text.split('\n') {
            if let Some(at) = tree::note_start(line) {
                self.error(
                    &script.at(offset + line[..at].chars().count()),
                    "test-note",
                    "A test note in a script is a comment, so write it as `// @test …`, or format the file, which writes the `//`",
                );
            }
            offset += line.chars().count() + 1;
        }
    }

    /// A stepping write's rules, once the entry says whether it's counted: a counted entry's
    /// write steps by the count's own `wrap` and `range`, and any other needs `wrap`.
    fn finish_write(&mut self, write: WriteAt, counted: bool) -> Option<Write> {
        let s = match write {
            WriteAt::Ready(w) => return Some(w),
            WriteAt::Steps(s) => s,
        };
        let (inc, dec) = (s.inc?, s.dec?);
        if counted {
            for at in [
                s.wrap.as_ref().map(|w| &w.1),
                s.range.as_ref().map(|r| &r.1),
            ]
            .into_iter()
            .flatten()
            {
                let at = at.clone();
                self.error(
                    &at,
                    "wrap",
                    "A counted entry's write steps by the count's `wrap` and `range`, so it gives neither",
                );
            }
            return Some(Write::Steps(Steps {
                inc,
                dec,
                step: s.step,
                wrap: None,
                range: None,
                pace: s.pace,
            }));
        }
        let Some((wrap, _)) = s.wrap else {
            self.error(
                &s.at,
                "wrap",
                "Does this control go from its top straight back to its bottom, like a heading (`wrap: true`), or stop at its ends (`wrap: false`)?",
            );
            return None;
        };
        if wrap && s.range.is_none() {
            self.error(
                &s.at,
                "range",
                "With `wrap: true`, `range` gives the bottom and the top, so the steps go the shorter way round",
            );
            return None;
        }
        Some(Write::Steps(Steps {
            inc,
            dec,
            step: s.step,
            wrap: Some(wrap),
            range: s.range.map(|(r, _)| r),
            pace: s.pace,
        }))
    }

    fn name(&mut self, node: &Node, what: &str, allowed: Allowed, sends: Sends) -> Option<Name> {
        self.parsed_name(node, what, allowed, sends).map(|(n, _)| n)
    }

    /// The name a field holds, and whether it's a write line's call that holds an expression,
    /// which only a `write` that's a name takes.
    fn parsed_name(
        &mut self,
        node: &Node,
        what: &str,
        allowed: Allowed,
        sends: Sends,
    ) -> Option<(Name, bool)> {
        let Some(text) = node.str() else {
            self.error(
                &node.at,
                "type",
                format!("{what} is a name, such as `L('X')`, not {}", node.what()),
            );
            return None;
        };
        let parsed = match names::parse(&text.text) {
            Ok(parsed) => parsed,
            Err(e) => {
                self.error(&node.at, "name", e.0);
                return None;
            }
        };
        // A name on a YAML line quotes its texts as a script's layout does: in single quotes, or
        // in double quotes when a text holds more single quotes than double. A block holds its
        // text as a script does, in either.
        if let (Mode::Source, false, Some(&first)) = (self.mode, text.block, parsed.double.first())
        {
            let message = format!(
                "A name's text takes single quotes, or double quotes when it holds more single quotes than double, as `{}`",
                parsed.requoted
            );
            self.error(&text.at(first), "quotes", message);
        }
        let name = parsed.name;
        if let Some(why) = allowed.refuses(&name) {
            self.error(&node.at, "name-kind", format!("{what}: {why}"));
            return None;
        }
        if sends != Sends::Nothing
            && let Some(why) = names::sent_name_problem(&name)
        {
            self.error(&node.at, "sent-name", why);
            return None;
        }
        if (name.takes_value() || parsed.line) && sends != Sends::Value {
            self.error(
                &node.at,
                "value-place",
                "Only a `write` that's a name takes `value`, or an expression of it, the place the written value goes",
            );
            return None;
        }
        for (at, problem) in parsed.problems {
            let at = text.at(at);
            self.error(&at, "line-expression", problem);
        }
        if name.has_own_value() && sends != Sends::Name {
            self.error(
                &node.at,
                "own-value",
                "`B()` with a value of its own goes only in a `toggle`, a stepping write's `inc` or `dec`, or a write function's `write()`, since a `write` that's a name sends the entry's value, and a `read`, an `on`, or an `ignore` names what the sim reports",
            );
            return None;
        }
        // A bundle's names were checked as its source built, and a core loads it inside a
        // handler's 1ms, so only a source's units are looked up.
        if matches!(self.mode, Mode::Source) {
            self.unit_spelling(text, &name);
        }
        Some((name, parsed.line))
    }

    /// A warning, at the unit, on a variable's unit that's a letter or two off one the SDK lists,
    /// since what the sim reads a variable as in a unit it doesn't know is unmeasured.
    fn unit_spelling(&mut self, text: &Text, name: &Name) {
        let unit = match name {
            Name::L { unit: Some(u), .. }
            | Name::Z { unit: Some(u), .. }
            | Name::O { unit: Some(u), .. }
            | Name::A { unit: u, .. } => u,
            _ => return,
        };
        let Some(near) = units::near(unit) else {
            return;
        };
        let at = unit_offset(&text.text, unit).map_or_else(|| text.at(0), |n| text.at(n));
        self.report.push(Diagnostic::warning(
            at,
            "unit-spelling",
            format!(
                "`{unit}` isn't a unit the SDK lists, and it's a letter or two off `{}`, so check its spelling",
                near.spelling
            ),
        ));
    }

    /// An error at each text the file writes in double quotes, keys among them. An author's
    /// files take single quotes alone outside their scripts, and a script is a block, which
    /// holds no quotes of YAML's (record/areas/profiles/03-the-extension.md, "Quotes").
    fn quotes(&mut self, node: &Node) {
        match &node.kind {
            Kind::Str(t) if t.quote == Some('"') => self.double_quoted(&node.at, &t.text),
            Kind::Seq(items) => {
                for item in items {
                    self.quotes(item);
                }
            }
            Kind::Map(entries) => {
                for (key, value) in entries {
                    if key.quote == Some('"') {
                        self.double_quoted(&key.at, &key.text);
                    }
                    self.quotes(value);
                }
            }
            _ => {}
        }
    }

    fn double_quoted(&mut self, at: &Place, text: &str) {
        let message = if text.contains(['\n', '\r']) {
            "Outside a script, a profile writes text in single quotes, and text of more than one line as a `|` block".to_string()
        } else {
            single_quotes(&crate::bundle::single_quoted(text))
        };
        self.error(at, "quotes", message);
    }

    /// The checks across entries, once every file is read.
    fn across(&mut self) {
        let variants: Vec<String> = self
            .profile
            .aircraft
            .variants
            .iter()
            .map(|v| v.id.clone())
            .collect();
        let placed = std::mem::take(&mut self.placed);
        let mut keys: BTreeMap<&str, &Place> = BTreeMap::new();
        for p in &placed {
            if let Some(first) = keys.get(p.key.as_str()) {
                let message = format!(
                    "`{}` is defined twice, first in {} at line {}, and an entry's key is unique across the profile and its modules",
                    p.key, first.file, first.line
                );
                self.error(&p.at, "key-twice", message);
            } else {
                keys.insert(&p.key, &p.at);
            }
        }
        for (id, at) in std::mem::take(&mut self.variants_named) {
            if !variants.contains(&id) {
                let message = format!(
                    "`{id}` isn't one of this profile's variants: {}",
                    variants.join(", ")
                );
                self.error(&at, "variant-unknown", message);
            }
        }
        // A key that names no entry would leave nothing out, so a module that renames an entry
        // fails every profile that excludes it, rather than bringing the renamed entry back.
        for x in std::mem::take(&mut self.excluded) {
            let Some(keys) = self.brings.get(&x.import) else {
                continue;
            };
            if keys.contains(&x.key) {
                continue;
            }
            let missing = format!(
                "`{}` brings no entry `{}`, so there's nothing to exclude",
                x.module, x.key
            );
            let message = match nearest_key(&x.key, keys) {
                Some(near) => format!("{missing}. The nearest is `{near}`"),
                None => missing,
            };
            self.error(&x.at, "exclude-missing", message);
        }
        self.watched_twice(&placed);
        let state_watches: Vec<(char, String)> = placed
            .iter()
            .filter(|p| !p.event)
            .flat_map(|p| p.watches.iter().map(|(n, _)| n.identity()))
            .collect();
        for p in &placed {
            for (name, at) in &p.ignore {
                if name.kind() == names::Kind::Variable && state_watches.contains(&name.identity())
                {
                    self.report.push(Diagnostic::warning(
                        at.clone(),
                        "ignore-watched",
                        format!(
                            "A state entry reads {name}, so it needs no `ignore`: a value written twice stays the same"
                        ),
                    ));
                }
            }
        }
        self.placed = placed;
    }

    /// An error on each pair of entries that watch one name on an aircraft both apply to, since
    /// one entry whose function writes several targets covers what two would. Where one of the
    /// two is there only through a less specific variant than the other, as a module imported for
    /// `basic` is on the IFD's presets, which carry `ifd` too, the error goes where that one can
    /// be left out of the other's variant: on its import in the profile, or on its own
    /// `variants`.
    fn watched_twice(&mut self, placed: &[Placed]) {
        let witnesses = std::mem::take(&mut self.witnesses);
        // Each pair, by the later entry's watch, the earlier one's key, and the name, with each
        // aircraft they both watch it on.
        let mut twice: BTreeMap<(Place, String, String), Vec<Clash>> = BTreeMap::new();
        for w in &witnesses {
            let ids = w.ids();
            let mut watched: BTreeMap<(char, String), &Placed> = BTreeMap::new();
            for p in placed.iter().filter(|p| p.applies.applies(&ids)) {
                for (name, at) in &p.watches {
                    let identity = name.identity();
                    let Some(first) = watched.get(&identity) else {
                        watched.insert(identity, p);
                        continue;
                    };
                    twice
                        .entry((at.clone(), first.key.clone(), name.to_string()))
                        .or_default()
                        .push(Clash {
                            on: w,
                            parted: parted(first, p, w),
                        });
                }
            }
        }
        let mut cut: Cuts = BTreeMap::new();
        for ((at, first, name), on) in twice {
            // A pair that also watches the name where neither is there through a less specific
            // variant needs one entry wherever it's watched, so leaving out a variant would settle
            // only part of it.
            if on.iter().all(|c| c.parted.is_some()) {
                for parted in on.into_iter().filter_map(|c| c.parted) {
                    for c in &parted.cuts {
                        cut.entry((c.at.clone(), parted.variant.clone()))
                            .or_default()
                            .push((c.clone(), parted.clone(), name.clone()));
                    }
                }
                continue;
            }
            let on = if on.len() < witnesses.len() {
                let mut sets: Vec<String> = Vec::new();
                for set in on.iter().map(|c| c.on.ids().join(" + ")) {
                    if !sets.contains(&set) {
                        sets.push(set);
                    }
                }
                format!(" on {}", sets.join(", "))
            } else {
                String::new()
            };
            self.error(
                &at,
                "watch-twice",
                format!(
                    "`{first}` already watches {name}{on}, and one entry whose function writes several targets covers what two would"
                ),
            );
        }
        for ((at, variant), pairs) in cut {
            let (c, parted, name) = &pairs[0];
            let (mine, other, through) = (parted.mine, parted.other, &c.through);
            let others: std::collections::BTreeSet<&String> = pairs
                .iter()
                .map(|(_, _, n)| n)
                .filter(|n| *n != name)
                .collect();
            let more = match others.len() {
                0 => String::new(),
                1 => " (and 1 more name two entries watch there)".to_string(),
                n => format!(" (and {n} more names two entries watch there)"),
            };
            let paths = match &parted.paths {
                Some((theirs, ours)) => {
                    format!(
                        " (`{through}`'s `{ours}` and `{variant}`'s `{theirs}` can cover one aircraft)"
                    )
                }
                None => String::new(),
            };
            let message = match &c.import {
                Some(module) => format!(
                    "`{module}` is imported for `{through}`, which also brings it to aircraft that carry `{variant}`{paths}, where its `{mine}` watches {name} as `{other}` does{more}. Leave the import out of `{variant}` with `-{variant}` in its `variants`"
                ),
                None => format!(
                    "`{mine}`'s `variants` names `{through}`, which also brings it to aircraft that carry `{variant}`{paths}, where it watches {name} as `{other}` does{more}. Leave it out of `{variant}` with `-{variant}`"
                ),
            };
            self.error(&at, "watch-twice", message);
        }
        self.witnesses = witnesses;
    }
}

/// How to part `first` and `later`, two entries that watch one name on the aircraft `w` stands
/// for: leave the one there through the less specific variant its list names out of the other's,
/// or, when both are there through variants of one kind, as two patterns, the later one out of
/// the earlier one's. None when either is there through every variant, or both through the same,
/// or when another of the lists that brings the one to leave out names the other's variant, or a
/// more specific one, as a module imported for `basic` and for `aerial_advertising` is when the
/// other is there through `aerial_advertising`: leaving it out of that variant would undo that
/// list.
fn parted<'p>(first: &'p Placed, later: &'p Placed, w: &Witness) -> Option<Parted<'p>> {
    let (a, b) = (through(&first.reach, w)?, through(&later.reach, w)?);
    let ((x, kx, _), (y, ky, _)) = (a.first()?, b.first()?);
    if x == y {
        return None;
    }
    let (mine, other, cuts, theirs) = if kx > ky {
        (first, later, &a, &b[0])
    } else {
        (later, first, &b, &a[0])
    };
    if cuts
        .iter()
        .any(|(id, how, _)| *id == theirs.0 || *how < theirs.1)
    {
        return None;
    }
    let paths =
        (kx == ky && *kx == Covering::Pattern).then(|| (theirs.2.clone(), cuts[0].2.clone()));
    let cuts: Vec<Cut> = cuts
        .iter()
        .map(|(through, _, _)| through.clone())
        .zip(cut_places(&mine.reach, w))
        .map(|(through, (at, import))| Cut {
            at,
            through,
            import,
        })
        .collect();
    Some(Parted {
        cuts,
        mine: &mine.key,
        other: &other.key,
        variant: theirs.0.clone(),
        paths,
    })
}

/// The variant each list that brings an entry to the aircraft `w` stands for names, the most
/// specific it carries, with how it covers and its path: one for the entry's own `variants`, or
/// one for each of the profile's imports that brings its module there, in `cut_places`' order.
/// None when anything brings it there with no list, or with one that names no variant.
fn through(reach: &Reach, w: &Witness) -> Option<Vec<(String, Covering, String)>> {
    let ids = w.ids();
    let named = |list: &[String]| {
        w.carried
            .iter()
            .find(|(id, _, _)| {
                list.iter()
                    .any(|item| variant_item(item) == (id.as_str(), false))
            })
            .cloned()
    };
    match reach {
        Reach::Every => None,
        Reach::Own(written, _) => named(written).map(|n| vec![n]),
        Reach::Imports(imports) => imports
            .iter()
            .filter(|i| applies(&i.variants, &ids))
            .map(|i| named(&i.variants))
            .collect(),
    }
}

/// Where an entry can be left out of a variant on the aircraft `w` stands for, with the module an
/// import names: its own `variants`, or each of the profile's imports that brings its module
/// there.
fn cut_places(reach: &Reach, w: &Witness) -> Vec<(Place, Option<String>)> {
    let ids = w.ids();
    match reach {
        Reach::Every => Vec::new(),
        Reach::Own(_, at) => vec![(at.clone(), None)],
        Reach::Imports(imports) => imports
            .iter()
            .filter(|i| applies(&i.variants, &ids))
            .map(|i| (i.at.clone(), Some(i.module.clone())))
            .collect(),
    }
}

struct CountAt {
    at: Place,
    inc: Option<Name>,
    dec: Option<Name>,
    step: f64,
    set: Option<Name>,
    count: Option<Name>,
    wrap: bool,
    range: (f64, f64),
}

/// What a field sends with the name it holds, which decides the values the name may carry there.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Sends {
    /// Nothing: a `read`, an `on`, or an `ignore` names what the sim reports.
    Nothing,
    /// The entry's value: a `write` that's a name, where `value`, or an expression of it, places
    /// it.
    Value,
    /// The name alone: a `toggle`, or a stepping write's `inc` or `dec`, where a `B()` may carry
    /// the value every write of its preset sends.
    Name,
}

/// The names `field` takes, from its table, which the checker reads it with.
fn takes(field: &Field) -> Allowed {
    field
        .names
        .expect("a field the checker reads as a name says in its table which names it takes")
}

/// The error on text in double quotes, giving `example`, the text in single quotes.
fn single_quotes(example: &str) -> String {
    format!("Outside a script, a profile writes text in single quotes, as `{example}`")
}

/// Where a name call's `unit` starts, in characters from the start of `call`: in its second
/// text, after the closing quote of the first, the variable's name, as `Feeet` in
/// `A('PLANE ALTITUDE', 'Feeet')`.
fn unit_offset(call: &str, unit: &str) -> Option<usize> {
    let mut quotes = call.char_indices().filter(|(_, c)| matches!(c, '\'' | '"'));
    quotes.next()?;
    let (closed, _) = quotes.next()?;
    let after = closed + 1;
    let found = ['\'', '"']
        .iter()
        .find_map(|q| call[after..].find(&format!("{q}{unit}{q}")))?;
    Some(call[..after + found + 1].chars().count())
}

/// Whether `id` can be a variant's ID: a letter or `_`, then letters, digits, `_`, and `-`, as
/// `a320_cfm`. One that starts with a digit, as `737`, reads as a number in a list such as
/// `variants: [737]`, one that holds other characters would need quotes there, and none starts
/// with `-`, which leaves a variant out of such a list. The profile
/// grammar in src/apps/profile-extension/syntaxes/dualinput-profile.tmLanguage.json colors the
/// same IDs as variants, and the Add island's `ID` in src/apps/profile-extension/panel/src/add.tsx
/// takes the same ones, so change all three together.
pub fn is_variant_id(id: &str) -> bool {
    let mut chars = id.chars();
    chars
        .next()
        .is_some_and(|c| c.is_ascii_alphabetic() || c == '_')
        && chars.all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

/// What's wrong with a variant's path, if anything. A folder is named exactly, since a `*` there
/// would let the profile claim other aircraft, and the core takes the first published profile
/// that covers an aircraft, so `asobo_*` would shadow every other Asobo aircraft's profile
/// (user, 2026-12-05). A `*` never crosses a `/`, and an author who writes `**` expects one that
/// would.
fn path_problem(path: &str) -> Option<String> {
    let folder = path.split('/').next().unwrap_or(path);
    if path.contains('\\') {
        Some(format!("Write `{path}` with `/`, as the core compares it"))
    } else if folder.contains('*') {
        Some(format!(
            "A variant names its folder exactly, so `{folder}` can't hold a `*`: for a layer in several folders, list one path for each folder under the variant"
        ))
    } else if path.contains("**") {
        Some(format!(
            "A `*` matches within one part of `{path}` and never crosses a `/`, so write one `*` in each part it stands in"
        ))
    } else {
        None
    }
}

/// Whether `key` can be an entry's key: lowercase snake_case that starts with a letter, as
/// `battery_1`, which the checker requires and an editor's rename keeps to.
pub fn is_entry_key(key: &str) -> bool {
    key.chars().next().is_some_and(|c| c.is_ascii_lowercase())
        && key
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
}

/// Where a file, or an entry in it, applies: every variant for the profile, and for a module,
/// wherever the imports that bring it do.
fn scope_of(brought: &Brought) -> Scope {
    if brought.every {
        Scope::every()
    } else {
        Scope::of(brought.imports.iter().map(|i| i.variants.clone()))
    }
}

/// The key among `keys` that an `exclude` item `key` most likely meant: one a letter or two off
/// it, as a unit's spelling is held (`units::most_edits`).
fn nearest_key<'k>(key: &str, keys: &'k [String]) -> Option<&'k str> {
    keys.iter()
        .map(|k| (units::edits(key, k), k))
        .filter(|&(d, _)| d <= units::most_edits(key))
        .min_by_key(|&(d, _)| d)
        .map(|(_, k)| k.as_str())
}
