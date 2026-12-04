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
use crate::report::{Diagnostic, Place, Report};
use crate::source::{Brought, Import};
use crate::tree::{self, Kind, Node, Text};
use crate::units;
use crate::variants::Nesting;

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
    /// The variants its `variants` applies to, as plain IDs, or none for every variant.
    pub(crate) variants: Vec<String>,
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
}

/// Where each entry's parts sit, for the checks across entries.
struct Placed {
    key: String,
    at: Place,
    event: bool,
    watches: Vec<(Name, Place)>,
    /// The variants it applies to, as plain IDs, or none for every variant: its own `variants`,
    /// or in a module, the module's.
    applies: Vec<String>,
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

/// One variant two entries both watch a name on, and, where just one of them reaches it by
/// inheriting, where that one can be left out of it, with its key and the other's.
struct Clash<'p> {
    variant: &'p str,
    inherited: Option<(Vec<Cut>, &'p str, &'p str)>,
}

/// A place an entry can be left out of a variant, and the pair of entries that leaving it out
/// there parts: the one that inherits the variant, the other, and the name both watch.
struct Parted<'p> {
    cut: Cut,
    mine: &'p str,
    other: &'p str,
    name: String,
}

/// Where an entry can be left out of a variant it reaches only by inheriting: its own
/// `variants`, or an import that brings its module, `import` naming the module.
struct Cut {
    at: Place,
    /// The variant the list names that the left-out one inherits.
    folder: String,
    import: Option<String>,
}

pub(crate) fn check(files: &[File], level: u32, mode: Mode) -> (Checked, Report) {
    let mut c = Checker {
        level,
        mode,
        report: Report::default(),
        profile: Profile {
            maker: String::new(),
            name: String::new(),
            status: ProfileStatus::Experimental,
            authors: None,
            aircraft: Aircraft::default(),
            state: Vec::new(),
            events: Vec::new(),
            features: features::Blocks::default(),
        },
        scripts: Vec::new(),
        placed: Vec::new(),
        module: false,
        scope: Vec::new(),
        brought: Brought::default(),
        nesting: Nesting::default(),
        variants_named: Vec::new(),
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
    /// The variants the file being walked applies to, as plain IDs, or none for every variant.
    scope: Vec<String>,
    /// What brings the file being walked.
    brought: Brought,
    /// The profile's variants, which every `variants` list in a source expands against, read
    /// before the rest of the profile's file.
    nesting: Nesting,
    /// Each variant ID a `variants` list or a feature's field named, which must be one of the
    /// profile's.
    pub(crate) variants_named: Vec<(String, Place)>,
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
        let wanted = match (self.mode, key.text.as_str()) {
            (Mode::Bundle, crate::bundle::VARIANTS) => "variants",
            (_, written) => written,
        };
        let Some(field) = tables.iter().find_map(|t| blocks::find(t, wanted)) else {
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

    /// The variants the file being walked applies to, as plain IDs, or none for every variant.
    pub(crate) fn scope(&self) -> &[String] {
        &self.scope
    }

    /// The profile's variants, each with those it inherits; none in a bundle, whose lists are
    /// expanded already.
    pub(crate) fn nesting(&self) -> &Nesting {
        &self.nesting
    }

    /// A `variants` field's list, as the plain IDs it applies to, and its items as written: each
    /// a variant's ID, or `-` and an ID for one it leaves out. A bundle's lists are expanded
    /// already, so its IDs read as written. Each ID goes into `variants_named`.
    pub(crate) fn variant_list(&mut self, node: &Node) -> (Vec<String>, Vec<String>) {
        let mut written = Vec::new();
        for item in Self::items(node) {
            let Some(text) = self.text(item, "Each of `variants`' items") else {
                continue;
            };
            let text = text.trim().to_string();
            let id = text.strip_prefix('-').unwrap_or(&text).trim();
            if id.is_empty() {
                self.error(
                    &item.at,
                    "variant-unknown",
                    "A `-` leaves a variant out, so write its ID right after it, as `-ifd_passengers`",
                );
                continue;
            }
            self.variants_named.push((id.to_string(), item.at.clone()));
            written.push(text);
        }
        if self.mode == Mode::Bundle {
            return (written.clone(), written);
        }
        let applies = self.nesting.expand(&written);
        if !written.is_empty() && applies.is_empty() {
            self.error(
                &node.at,
                "variant-none",
                "This `variants` leaves out every variant it names, so what it's on never loads",
            );
        }
        (applies, written)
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
                            "variants" => variants = self.variant_list(v).0,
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
            });
        }
        out
    }

    fn top(&mut self, file: &File) {
        self.module = file.module;
        self.brought = file.brought.clone();
        let imports = &file.brought.imports;
        self.scope = if file.brought.every || imports.iter().any(|i| i.variants.is_empty()) {
            Vec::new()
        } else {
            let mut scope: Vec<String> = Vec::new();
            for id in imports
                .iter()
                .flat_map(|i| self.nesting.expand(&i.variants))
            {
                if !scope.contains(&id) {
                    scope.push(id);
                }
            }
            scope.sort_by_key(|id| self.nesting.ids().iter().position(|v| v == id));
            scope
        };
        if self.mode == Mode::Source {
            self.quotes(file.root);
        }
        let Some(entries) = self.map(file.root, "A profile") else {
            return;
        };
        let mut aircraft = false;
        // Every `variants` list expands against the profile's variants, so `aircraft` is read
        // first, wherever the file puts it. The report is sorted by place, so its errors come out
        // in the file's order all the same.
        let (first, rest): (Vec<_>, Vec<_>) =
            entries.iter().partition(|(k, _)| k.text == "aircraft");
        for (key, node) in first.into_iter().chain(rest) {
            let Some(field) =
                self.field_with_features(blocks::TOP, |m| m.blocks, key, file.module, "block")
            else {
                continue;
            };
            match field.key {
                "maker" => {
                    if let Some(maker) = self.text(node, "`maker`") {
                        self.profile.maker = maker;
                    }
                }
                "name" => {
                    if let Some(name) = self.text(node, "`name`") {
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
                        "`status` is `flawless`, `complete`, `partial`, or `experimental`",
                    ),
                },
                "authors" => {
                    let authors = self.text(node, "`authors`");
                    if !file.module {
                        self.profile.authors = authors;
                    }
                }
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
        // profile without them would have no row to show.
        if !file.module {
            for key in ["maker", "name", "status"] {
                if !entries.iter().any(|(k, _)| k.text == key) {
                    self.error(
                        &file.root.at,
                        "required",
                        format!("A profile needs `{key}`, which the EFB app's list of supported aircraft shows"),
                    );
                }
            }
        }
    }

    fn aircraft(&mut self, node: &Node) {
        let Some(entries) = self.map(node, "`aircraft`") else {
            return;
        };
        let mut covered: BTreeMap<String, Place> = BTreeMap::new();
        for (key, value) in entries {
            let Some(field) = self.field(blocks::AIRCRAFT, key, false, "field of `aircraft`")
            else {
                continue;
            };
            match field.key {
                "variants" => {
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
                            if path.contains('\\') {
                                self.error(
                                    &item.at,
                                    "variant-path",
                                    format!("Write `{path}` with `/`, as the core compares it"),
                                );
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
        // A bundle's lists are expanded already, so its variants inherit none.
        if self.mode == Mode::Source {
            let variants = &self.profile.aircraft.variants;
            self.nesting =
                Nesting::new(variants.iter().map(|v| (v.id.as_str(), v.paths.as_slice())));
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
            self.entry(key, value);
        }
    }

    fn entry(&mut self, key: &crate::tree::Key, node: &Node) {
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
            applies: Vec::new(),
            reach: Reach::Every,
            ignore: Vec::new(),
        };
        let mut own: Option<(Vec<String>, Vec<String>, Place)> = None;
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
                "notes" => notes = self.text(value, "`notes`"),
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
                "variants" => {
                    let (applies, written) = self.variant_list(value);
                    own = Some((applies, written, value.at.clone()));
                }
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
                    "A counting `read` needs a `default`, the value the shadow starts from, which goes on the pilot flying's preflight checklist",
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
            Some((applies, written, at)) => (applies, Reach::Own(written, at)),
            None if self.brought.every => (self.scope.clone(), Reach::Every),
            None => (
                self.scope.clone(),
                Reach::Imports(self.brought.imports.clone()),
            ),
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
        let only = placed.applies.clone();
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
                only,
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
                only,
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
        self.watched_twice(&placed, &variants);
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

    /// An error on each pair of entries that watch one name on a variant both apply to, since one
    /// entry whose function writes several targets covers what two would. Where just one of the
    /// two reaches that variant only by inheriting a variant its list names, as a module imported
    /// for `basic` reaches `ifd_passengers`, the error goes where that one can be left out of it:
    /// on its import in the profile, or on its own `variants`.
    fn watched_twice(&mut self, placed: &[Placed], variants: &[String]) {
        // Each pair, by the later entry's watch, the earlier one's key, and the name, with each
        // variant they both watch it on.
        let mut twice: BTreeMap<(Place, String, String), Vec<Clash>> = BTreeMap::new();
        for variant in variants {
            let mut watched: BTreeMap<(char, String), &Placed> = BTreeMap::new();
            for p in placed {
                if !p.applies.is_empty() && !p.applies.iter().any(|id| id == variant) {
                    continue;
                }
                for (name, at) in &p.watches {
                    let identity = name.identity();
                    let Some(first) = watched.get(&identity) else {
                        watched.insert(identity, p);
                        continue;
                    };
                    let inherited = match (
                        self.cuts(&first.reach, variant),
                        self.cuts(&p.reach, variant),
                    ) {
                        (Some(cuts), None) => Some((cuts, first.key.as_str(), p.key.as_str())),
                        (None, Some(cuts)) => Some((cuts, p.key.as_str(), first.key.as_str())),
                        _ => None,
                    };
                    twice
                        .entry((at.clone(), first.key.clone(), name.to_string()))
                        .or_default()
                        .push(Clash { variant, inherited });
                }
            }
        }
        // Each place an entry can be left out of a variant, with the variant, and each pair that
        // leaving it out there parts.
        let mut cut: BTreeMap<(Place, String), Vec<Parted>> = BTreeMap::new();
        for ((at, first, name), on) in twice {
            // A pair that also watches the name on a variant neither inherits needs one entry
            // wherever it's watched, so leaving out a variant would settle only part of it.
            if on.iter().all(|c| c.inherited.is_some()) {
                for Clash { variant, inherited } in on {
                    let Some((cuts, mine, other)) = inherited else {
                        continue;
                    };
                    for c in cuts {
                        cut.entry((c.at.clone(), variant.to_string()))
                            .or_default()
                            .push(Parted {
                                cut: c,
                                mine,
                                other,
                                name: name.clone(),
                            });
                    }
                }
                continue;
            }
            let on = if on.len() < variants.len() {
                let ids: Vec<&str> = on.iter().map(|c| c.variant).collect();
                format!(" on {}", ids.join(", "))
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
            let Parted {
                cut: c,
                mine,
                other,
                name,
            } = &pairs[0];
            let folder = &c.folder;
            let more = match pairs.len() {
                1 => String::new(),
                2 => " (and 1 more name two entries watch there)".to_string(),
                n => format!(" (and {} more names two entries watch there)", n - 1),
            };
            let message = match &c.import {
                Some(module) => format!(
                    "`{module}` is imported for `{folder}`, which brings it to `{variant}`, a preset in `{folder}`'s folder, where its `{mine}` and `{other}` both watch {name}{more}. Leave the import out of `{variant}` with `-{variant}` in its `variants`"
                ),
                None => format!(
                    "`{mine}`'s `variants` names `{folder}`, which brings it to `{variant}`, a preset in `{folder}`'s folder, where it and `{other}` both watch {name}{more}. Leave it out of `{variant}` with `-{variant}`"
                ),
            };
            self.error(&at, "watch-twice", message);
        }
    }

    /// Where an entry that `reach` brings can be left out of `variant`, when it reaches `variant`
    /// only by inheriting a variant its list names: its own `variants`, or each of the profile's
    /// imports that brings its module there. None when anything brings it there directly, as a
    /// list that names `variant`, or none at all.
    fn cuts(&self, reach: &Reach, variant: &str) -> Option<Vec<Cut>> {
        match reach {
            Reach::Every => None,
            Reach::Own(written, at) => {
                let folder = self.nesting.through(written, variant)?;
                Some(vec![Cut {
                    at: at.clone(),
                    folder: folder.to_string(),
                    import: None,
                }])
            }
            Reach::Imports(imports) => {
                let mut cuts = Vec::new();
                for import in imports
                    .iter()
                    .filter(|i| self.nesting.applies(&i.variants, variant))
                {
                    let folder = self.nesting.through(&import.variants, variant)?;
                    cuts.push(Cut {
                        at: import.at.clone(),
                        folder: folder.to_string(),
                        import: Some(import.module.clone()),
                    });
                }
                (!cuts.is_empty()).then_some(cuts)
            }
        }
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

/// The variants of two scopes together, each a list of variant IDs or none for every variant, so
/// a module or a display that two imports bring applies wherever either brings it. When `b` adds
/// no variant, it gives `a` as it is.
pub fn either(a: &[String], b: &[String]) -> Vec<String> {
    if a.is_empty() || b.is_empty() {
        return Vec::new();
    }
    let mut out = a.to_vec();
    out.extend(b.iter().filter(|id| !a.contains(id)).cloned());
    out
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

/// Whether `key` can be an entry's key: lowercase snake_case that starts with a letter, as
/// `battery_1`, which the checker requires and an editor's rename keeps to.
pub fn is_entry_key(key: &str) -> bool {
    key.chars().next().is_some_and(|c| c.is_ascii_lowercase())
        && key
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
}
