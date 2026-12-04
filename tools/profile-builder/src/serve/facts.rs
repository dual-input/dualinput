//! What the sim's features read of a profile's or a module's text: its maker and model, each name
//! call on a `read:` or `on:` line with how its line watches it, each entry with whether it writes and
//! who owns it, its `import` and `displays` with each item's variants, and its `aircraft:` and
//! `variants:` (record/areas/profiles/04-the-extension-in-the-sim.md, 07-adding-an-aircraft.md).
//!
//! It reads the engine's tree, which holds each node's place, so a file whose YAML doesn't parse
//! has no facts, and the server keeps the ones its last text that parsed gave. The code lenses
//! can't wait for text that parses: each takes a line of height, so a lens that goes while a key
//! is half typed moves the line being typed. They read such text through the profile language's
//! outline, which reads any text by its indentation, and the same reading runs on either.

use messages::authoring::Reads;
use profile_engine::tree::{self, Kind, Node};
use profile_engine::{Fallback, Name, read_name};
use profile_language::{Key, Pos, keys};

use super::variants::Variant;

/// The name the tree gives the file it reads, which no fact here carries.
const FILE: &str = "open.yaml";

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Facts {
    pub(crate) maker: Option<String>,
    pub(crate) model: Option<String>,
    pub(crate) watches: Vec<WatchLine>,
    /// Each state entry's `read:` that names an `instrument()`, whole or half typed, which the
    /// instrument inspector opens on.
    pub(crate) instrument_reads: Vec<InstrumentRead>,
    pub(crate) entries: Vec<Entry>,
    /// Each item of `import`.
    pub(crate) imports: Vec<Listed>,
    /// The `displays:` key's line, from 0, and each of its items.
    pub(crate) displays: Option<(usize, Vec<Listed>)>,
    /// The `aircraft:` key's line, from 0.
    pub(crate) aircraft: Option<usize>,
    /// The `variants:` key's line under `aircraft:`, from 0, and each variant's ID and the paths
    /// it names, as written, in the file's order.
    pub(crate) variants: Option<(usize, Vec<Variant>)>,
}

/// One name call on a `read:` or `on:` line, or on a counting map's line under a `read:`.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct WatchLine {
    /// From 0, as the protocol counts lines.
    pub(crate) line: usize,
    /// The name call as the line writes it, which `authoring.open` carries and the slice names
    /// it by.
    pub(crate) text: String,
    pub(crate) name: Name,
    pub(crate) reads: Reads,
    /// The counting map's field it's on, as `inc`, or none on a `read:` or `on:` line itself.
    pub(crate) of: Option<String>,
    /// The key of the entry it's in.
    pub(crate) entry: String,
}

/// A state entry's `read:` whose value starts `instrument(`.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct InstrumentRead {
    pub(crate) entry: String,
    /// The value's line and column, each from 0, the column in characters.
    pub(crate) line: usize,
    pub(crate) column: usize,
    /// The instrument's key the call names, once its first text is closed, and the path, once the
    /// whole call reads as a name.
    pub(crate) key: Option<String>,
    pub(crate) path: Option<String>,
    /// The call's `.fallback()`, once the whole call reads as a name, which a pick keeps.
    pub(crate) fallback: Option<Fallback>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum EntryKind {
    State,
    /// A state entry whose `read:` counts events into a shadow value.
    Counting,
    Event,
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Entry {
    pub(crate) key: String,
    /// Its `name:`, or its key when it has none.
    pub(crate) name: String,
    pub(crate) kind: EntryKind,
    /// Its key's line and column, each from 0, the column in characters.
    pub(crate) line: usize,
    pub(crate) column: usize,
    /// The last line it spans, from 0: the line before the next entry's key or the next
    /// top-level key, so the blank and comment lines after it are its own.
    pub(crate) last: usize,
    /// Its own last line, from 0: `last` without the blank and comment lines at its end, which sit
    /// above the next entry, its heading among them, as the entry's fold leaves them.
    pub(crate) end: usize,
    /// Whether it has a write, which Run runs: a `write:` that isn't `none`.
    pub(crate) writes: bool,
    pub(crate) pilot_flying: bool,
    /// Its `variants` as written, each a variant's ID or `-` and one it leaves out, or none for
    /// an entry of every variant.
    pub(crate) variants: Vec<String>,
}

/// An item of `import` or `displays`: a name, or a list item written as a key with its
/// `variants:` below it, as `- gns-430:`.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Listed {
    pub(crate) name: String,
    /// Its `variants` as written, or none for an item of every variant.
    pub(crate) variants: Vec<String>,
    /// Its line, its own last line, and its last with the blank and comment lines after it, each
    /// from 0, as an entry's `line`, `end`, and `last`.
    pub(crate) line: usize,
    pub(crate) end: usize,
    pub(crate) last: usize,
}

impl Facts {
    pub(crate) fn entry(&self, key: &str) -> Option<&Entry> {
        self.entries.iter().find(|e| e.key == key)
    }

    /// What `displays` names, as written.
    pub(crate) fn displays_named(&self) -> Vec<String> {
        self.displays
            .iter()
            .flat_map(|(_, d)| d.iter().map(|d| d.name.clone()))
            .collect()
    }

    /// The entry whose lines hold `line`, from 0, the blank and comment lines below it included.
    pub(crate) fn entry_at(&self, line: usize) -> Option<&Entry> {
        self.entries
            .iter()
            .find(|e| line >= e.line && line <= e.last)
    }

    /// The entry whose own lines hold `line`, from 0: from its key to its last field, without the
    /// blank and comment lines below it, which sit above the next entry, a heading among them.
    pub(crate) fn own_entry_at(&self, line: usize) -> Option<&Entry> {
        self.entries
            .iter()
            .find(|e| line >= e.line && line <= e.end)
    }
}

/// The facts of a file's text, or none when its YAML doesn't parse.
pub(crate) fn read(text: &str) -> Option<Facts> {
    let (root, _) = tree::parse_keeping_brackets(FILE, text).ok()?;
    Some(facts_of(&root, text))
}

/// The facts of any text: the tree's when its YAML parses, and otherwise the outline's, which
/// reads a key with no `:` yet as nothing, so only what that key would hold goes missing.
pub(crate) fn read_any(text: &str) -> Facts {
    read(text).unwrap_or_else(|| outlined(text))
}

fn outlined(text: &str) -> Facts {
    let root = Key {
        key: None,
        item: false,
        at: Pos::new(1, 1),
        value: None,
        children: keys(text),
    };
    facts_of(&root, text)
}

/// A value as one of the two readers gives it: the engine's tree, or the profile language's
/// outline, whose keys stand for their values.
trait Yaml {
    /// A map's keys, each with its line and column, from 0, the column in characters, and its
    /// value, or none for a value that's no map.
    fn map(&self) -> Option<Vec<(&str, usize, usize, &Self)>>;
    /// A scalar's text, trimmed.
    fn text(&self) -> Option<String>;
    /// A list's items' texts, or none for a value that's no list.
    fn list(&self) -> Option<Vec<String>>;
    /// A list's items, each with its line, from 0: an item's text, or a list item written as a
    /// key, `- gns-430:`, with its key's text and what the key holds; none for a value that's no
    /// list.
    fn listed(&self) -> Option<Vec<(String, usize, Option<&Self>)>>;
    /// Its line and column, from 0, the column in characters.
    fn place(&self) -> (usize, usize);
}

impl Yaml for Node {
    fn map(&self) -> Option<Vec<(&str, usize, usize, &Node)>> {
        match &self.kind {
            Kind::Map(entries) => Some(
                entries
                    .iter()
                    .map(|(k, v)| (k.text.as_str(), k.at.line - 1, k.at.column - 1, v))
                    .collect(),
            ),
            _ => None,
        }
    }

    fn text(&self) -> Option<String> {
        self.str().map(|t| t.text.trim().to_string())
    }

    fn list(&self) -> Option<Vec<String>> {
        match &self.kind {
            Kind::Seq(items) => Some(items.iter().filter_map(Yaml::text).collect()),
            _ => None,
        }
    }

    fn listed(&self) -> Option<Vec<(String, usize, Option<&Node>)>> {
        let Kind::Seq(items) = &self.kind else {
            return None;
        };
        fn item(i: &Node) -> Option<(String, usize, Option<&Node>)> {
            match &i.kind {
                Kind::Map(entries) => match entries.as_slice() {
                    [(key, value)] => {
                        Some((key.text.trim().to_string(), key.at.line - 1, Some(value)))
                    }
                    _ => None,
                },
                _ => Some((i.text()?, i.place().0, None)),
            }
        }
        Some(items.iter().filter_map(item).collect())
    }

    fn place(&self) -> (usize, usize) {
        (self.at.line - 1, self.at.column - 1)
    }
}

/// The outline gives a value written on its key's line, or what the key holds below it, which is
/// a map when those lines are keys and a list when they're list items.
impl Yaml for Key {
    fn map(&self) -> Option<Vec<(&str, usize, usize, &Key)>> {
        let keyed: Vec<_> = self
            .children
            .iter()
            .filter_map(|c| Some((c.key.as_deref()?, c.at.line - 1, c.at.column - 1, c)))
            .collect();
        (self.value.is_none() && !keyed.is_empty()).then_some(keyed)
    }

    fn text(&self) -> Option<String> {
        let text = self.value.as_ref()?.text.as_ref()?;
        Some(text.trim().to_string())
    }

    fn list(&self) -> Option<Vec<String>> {
        if let Some(value) = &self.value {
            return value.items.clone();
        }
        let items = !self.children.is_empty() && self.children.iter().all(|c| c.key.is_none());
        items.then(|| self.children.iter().filter_map(Yaml::text).collect())
    }

    fn listed(&self) -> Option<Vec<(String, usize, Option<&Key>)>> {
        if let Some(value) = &self.value {
            let line = value.at.line - 1;
            let items = value.items.as_ref()?;
            return Some(items.iter().map(|t| (t.clone(), line, None)).collect());
        }
        let items = !self.children.is_empty() && self.children.iter().all(|c| c.item);
        items.then(|| {
            self.children
                .iter()
                .filter_map(|c| match &c.key {
                    Some(key) => Some((key.clone(), c.at.line - 1, Some(c))),
                    None => Some((c.text()?, c.place().0, None)),
                })
                .collect()
        })
    }

    fn place(&self) -> (usize, usize) {
        let at = self.value.as_ref().map_or(self.at, |v| v.at);
        (at.line - 1, at.column - 1)
    }
}

fn facts_of<Y: Yaml>(root: &Y, text: &str) -> Facts {
    let mut facts = Facts::default();
    let Some(top) = root.map() else {
        return facts;
    };
    let all: Vec<&str> = text.split('\n').collect();
    for (n, &(key, line, _, node)) in top.iter().enumerate() {
        // The line before the next top-level key, from 0, or the file's last.
        let next = top
            .get(n + 1)
            .map_or(all.len().saturating_sub(1), |&(_, l, ..)| {
                l.saturating_sub(1)
            });
        match key {
            "maker" => facts.maker = node.text(),
            "name" => facts.model = node.text(),
            "import" => facts.imports = listed(node, next, &all),
            "displays" => facts.displays = Some((line, listed(node, next, &all))),
            "aircraft" => {
                facts.aircraft = Some(line);
                if let Some((line, variants)) = child_at(node, "variants") {
                    let named = variants
                        .map()
                        .unwrap_or_default()
                        .into_iter()
                        .map(|(id, _, _, paths)| (id.to_string(), texts(paths)))
                        .collect();
                    facts.variants = Some((line, named));
                }
            }
            "state" => entries(&mut facts, node, next, &all),
            _ => {}
        }
    }
    facts
}

/// Each entry, a state entry with `read:` and an event entry with `on:`, as the checker tells them.
fn entries<Y: Yaml>(facts: &mut Facts, block: &Y, end: usize, text: &[&str]) {
    let Some(entries) = block.map() else {
        return;
    };
    for (n, &(key, line, column, node)) in entries.iter().enumerate() {
        let last = entries
            .get(n + 1)
            .map_or(end, |&(_, l, ..)| l.saturating_sub(1))
            .max(line);
        let own = own_end(line, last, text);
        let field = |name: &str| child_at(node, name).map(|(_, v)| v);
        let event = field("read").is_none() && field("on").is_some();
        let watch = field(if event { "on" } else { "read" });
        let counting = watch.is_some_and(|w| w.map().is_some());
        let kind = match (event, counting) {
            (true, _) => EntryKind::Event,
            (false, true) => EntryKind::Counting,
            (false, false) => EntryKind::State,
        };
        if let Some(watch) = watch {
            watch_lines(facts, key, watch, kind);
            if kind == EntryKind::State
                && let Some(read) = instrument_read(key, watch)
            {
                facts.instrument_reads.push(read);
            }
        }
        facts.entries.push(Entry {
            key: key.to_string(),
            name: field("name")
                .and_then(Yaml::text)
                .unwrap_or_else(|| key.to_string()),
            kind,
            line,
            column,
            last,
            end: own,
            writes: field("write").is_some_and(|w| w.text().as_deref() != Some("none")),
            pilot_flying: field("owner").and_then(Yaml::text).as_deref() == Some("pilot_flying"),
            variants: field("variants").map(texts).unwrap_or_default(),
        });
    }
}

/// The last line from `line` to `last` with text that isn't a comment, from 0: an entry's or an
/// item's own last line, without the blank and comment lines that sit above the next.
fn own_end(line: usize, last: usize, text: &[&str]) -> usize {
    (line..=last)
        .rev()
        .find(|&l| {
            let t = text.get(l).map_or("", |l| l.trim());
            !t.is_empty() && !t.starts_with('#')
        })
        .unwrap_or(line)
}

/// The items of a block that lists names, `import` or `displays`, each with its variants and its
/// lines, as an entry has them; one name on its own is a list of one. `end` is the block's last
/// line, from 0.
fn listed<Y: Yaml>(node: &Y, end: usize, text: &[&str]) -> Vec<Listed> {
    let items = node.listed().unwrap_or_else(|| {
        node.text()
            .map(|t| vec![(t, node.place().0, None)])
            .unwrap_or_default()
    });
    let starts: Vec<usize> = items.iter().map(|&(_, line, _)| line).collect();
    items
        .into_iter()
        .enumerate()
        .map(|(n, (name, line, held))| {
            let last = starts
                .get(n + 1)
                .map_or(end, |l| l.saturating_sub(1))
                .max(line);
            Listed {
                name,
                variants: held
                    .and_then(|h| child_at(h, "variants"))
                    .map(|(_, v)| texts(v))
                    .unwrap_or_default(),
                line,
                end: own_end(line, last, text),
                last,
            }
        })
        .collect()
}

/// The name calls an entry's `read:` or `on:` names: a state entry's variable as a value, an
/// event entry's event as occurrences, and a counting map's `inc:`, `dec:`, and `set:` as occurrences
/// and its `count:` as a value.
fn watch_lines<Y: Yaml>(facts: &mut Facts, entry: &str, watch: &Y, kind: EntryKind) {
    let mut push = |node: &Y, reads: Reads, of: Option<&str>| {
        let Some(text) = node.text() else {
            return;
        };
        // A name half typed reads as no name call, and gets no box until it's whole.
        let Some(name) = read_name(&text) else {
            return;
        };
        facts.watches.push(WatchLine {
            line: node.place().0,
            text,
            name,
            reads,
            of: of.map(str::to_string),
            entry: entry.to_string(),
        });
    };
    match (kind, watch.map()) {
        (EntryKind::Counting, Some(fields)) => {
            for (key, _, _, node) in fields {
                let reads = match key {
                    "inc" | "dec" | "set" => Reads::Occurrences,
                    "count" => Reads::Value,
                    _ => continue,
                };
                push(node, reads, Some(key));
            }
        }
        (EntryKind::Event, _) => push(watch, Reads::Occurrences, None),
        _ => push(watch, Reads::Value, None),
    }
}

/// The `instrument()` a `read:` value names, whole or half typed, as `instrument('KR87', '`, whose
/// key reads once its first text is closed.
fn instrument_read<Y: Yaml>(entry: &str, read: &Y) -> Option<InstrumentRead> {
    let text = read.text()?;
    let args = text
        .strip_prefix("instrument")?
        .trim_start()
        .strip_prefix('(')?;
    let (key, path, fallback) = match read_name(&text) {
        Some(Name::Instrument {
            key,
            path,
            fallback,
            ..
        }) => (Some(key), Some(path), fallback),
        _ => {
            let args = args.trim_start();
            let key = args
                .chars()
                .next()
                .filter(|q| matches!(q, '\'' | '"'))
                .and_then(|q| args[1..].split_once(q))
                .map(|(key, _)| key.to_string());
            (key, None, None)
        }
    };
    let (line, column) = read.place();
    Some(InstrumentRead {
        entry: entry.to_string(),
        line,
        column,
        key,
        path,
        fallback,
    })
}

/// A map's value under `key`, with the key's line, from 0.
fn child_at<'y, Y: Yaml>(node: &'y Y, key: &str) -> Option<(usize, &'y Y)> {
    node.map()?
        .into_iter()
        .find(|(k, ..)| *k == key)
        .map(|(_, line, _, value)| (line, value))
}

/// A field that takes a list, or one item on its own, as its texts.
fn texts<Y: Yaml>(node: &Y) -> Vec<String> {
    node.list()
        .unwrap_or_else(|| node.text().into_iter().collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    const TEXT: &str = "maker: Black Square
name: Baron 58P
displays:
  - BlackSquareTablet
  - 'KX155B|Index=1'
state:
  battery:
    name: Battery
    read: L('BATTERY')   # the master
    write: L('BATTERY')

  throttle:
    owner: pilot_flying
    read: L('THROTTLE', 'Percent over 100')
    write: none
  com:
    name: COM
    read:
      inc: K('COM_INC')
      dec: K('COM_DEC')
      count: L('COM_COUNT')
    write:
      inc: K('COM_INC')
      dec: K('COM_DEC')
  ap_master:
    name: Autopilot master
    on: K('AP_MASTER')
    write: K('AP_MASTER')
";

    #[test]
    fn a_files_read_and_on_lines_entries_and_displays_read_with_their_lines() {
        let facts = read(TEXT).expect("parses");
        assert_eq!(facts.maker.as_deref(), Some("Black Square"));
        assert_eq!(facts.model.as_deref(), Some("Baron 58P"));
        assert_eq!(facts.displays.as_ref().map(|(line, _)| *line), Some(2));
        assert_eq!(
            facts.displays_named(),
            ["BlackSquareTablet", "KX155B|Index=1"]
        );
        let watched: Vec<(usize, &str, Reads, Option<&str>)> = facts
            .watches
            .iter()
            .map(|w| (w.line, w.text.as_str(), w.reads, w.of.as_deref()))
            .collect();
        assert_eq!(
            watched,
            [
                (8, "L('BATTERY')", Reads::Value, None),
                (13, "L('THROTTLE', 'Percent over 100')", Reads::Value, None),
                (18, "K('COM_INC')", Reads::Occurrences, Some("inc")),
                (19, "K('COM_DEC')", Reads::Occurrences, Some("dec")),
                (20, "L('COM_COUNT')", Reads::Value, Some("count")),
                (26, "K('AP_MASTER')", Reads::Occurrences, None),
            ]
        );
        let battery = facts.entry("battery").expect("battery");
        assert_eq!((battery.line, battery.column, battery.last), (6, 2, 10));
        assert!(battery.writes && !battery.pilot_flying);
        let throttle = facts.entry("throttle").expect("throttle");
        assert!(!throttle.writes && throttle.pilot_flying);
        assert_eq!(
            facts.entry("com").map(|e| e.kind),
            Some(EntryKind::Counting)
        );
        let ap = facts.entry("ap_master").expect("the event");
        assert_eq!((ap.kind, ap.last), (EntryKind::Event, 28));
        assert_eq!(facts.entry_at(9).map(|e| e.key.as_str()), Some("battery"));
        assert_eq!(facts.entry_at(4).map(|e| e.key.as_str()), None);
    }

    #[test]
    fn an_entrys_own_end_leaves_the_comments_above_the_next_and_its_variants_read() {
        let text = "state:\n  battery:\n    read: L('B')\n    variants: [g1000, -skis]\n\n  # ── Lights\n  # The beacon.\n  beacon:\n    read: L('C')\n    variants: g1000\n";
        let facts = read(text).expect("parses");
        let battery = facts.entry("battery").expect("battery");
        assert_eq!((battery.line, battery.end, battery.last), (1, 3, 6));
        assert_eq!(battery.variants, ["g1000", "-skis"]);
        let beacon = facts.entry("beacon").expect("beacon");
        assert_eq!((beacon.line, beacon.end), (7, 9));
        assert_eq!(
            beacon.variants,
            ["g1000"],
            "one ID on its own reads as a list of one"
        );
    }

    #[test]
    fn a_profiles_variants_read_with_their_paths_in_either_form() {
        let text = "maker: Asobo\nname: Cessna 172 Skyhawk\naircraft:\n  variants:\n    g1000: asobo_c172sp_g1000\n    skis:\n      - asobo_c172sp_g1000/presets/asobo/c172sp_avionics_passengers_skis\n    classic: [asobo_c172sp]\n";
        let facts = read(text).expect("parses");
        assert_eq!(facts.aircraft, Some(2));
        assert_eq!(
            facts.variants,
            Some((
                3,
                vec![
                    ("g1000".to_string(), vec!["asobo_c172sp_g1000".to_string()]),
                    (
                        "skis".to_string(),
                        vec![
                            "asobo_c172sp_g1000/presets/asobo/c172sp_avionics_passengers_skis"
                                .to_string()
                        ]
                    ),
                    ("classic".to_string(), vec!["asobo_c172sp".to_string()]),
                ]
            ))
        );
        let bare = read("maker: M\naircraft:\n  pace: 2 frames\n").expect("parses");
        assert_eq!((bare.aircraft, bare.variants), (Some(1), None));
    }

    #[test]
    fn each_read_naming_an_instrument_reads_whole_or_half_typed_with_what_it_names() {
        let text = "state:\n  adf:\n    read: instrument('KR87|Index=1', 'bfoMode')   # BFO\n  xpdr:\n    read: instrument('KT76C', 'newC\n  dme:\n    read: instrument(\n  battery:\n    read: L('BATTERY')\n  tab:\n    read: instrument('IFD', 'tab.title', 'string').fallback('')\n";
        let facts = read(text).expect("parses");
        let named = |entry: &str, line, key: Option<&str>, path: Option<&str>| InstrumentRead {
            entry: entry.into(),
            line,
            column: 10,
            key: key.map(str::to_string),
            path: path.map(str::to_string),
            fallback: None,
        };
        assert_eq!(
            facts.instrument_reads,
            [
                named("adf", 2, Some("KR87|Index=1"), Some("bfoMode")),
                named("xpdr", 4, Some("KT76C"), None),
                named("dme", 6, None, None),
                InstrumentRead {
                    fallback: Some(Fallback::Text(String::new())),
                    ..named("tab", 10, Some("IFD"), Some("tab.title"))
                },
            ]
        );
    }

    #[test]
    fn a_name_half_typed_has_no_watch_line_and_yaml_that_doesnt_parse_has_no_facts() {
        let half = TEXT.replace("L('BATTERY')   #", "L('BATT   #");
        let facts = read(&half).expect("parses");
        assert!(!facts.watches.iter().any(|w| w.entry == "battery"));
        assert_eq!(read("state:\n  a: [1\n"), None);
    }

    #[test]
    fn an_import_or_a_display_reads_with_its_variants_and_its_lines() {
        let text = "import:\n  - radio\n  - gns:\n      variants: basic\n\n  # The GTN.\n  - gtn:\n      variants:\n        - g1000\n        - -skis\ndisplays: AS530\nstate:\n";
        let facts = read(text).expect("parses");
        let items: Vec<(&str, Vec<&str>, usize, usize, usize)> = facts
            .imports
            .iter()
            .map(|i| {
                let only = i.variants.iter().map(String::as_str).collect();
                (i.name.as_str(), only, i.line, i.end, i.last)
            })
            .collect();
        assert_eq!(
            items,
            [
                ("radio", vec![], 1, 1, 1),
                ("gns", vec!["basic"], 2, 3, 5),
                ("gtn", vec!["g1000", "-skis"], 6, 9, 9),
            ]
        );
        assert_eq!(facts.displays_named(), ["AS530"]);
        assert_eq!(Some(outlined(text)), read(text));
    }

    /// A profile of every field the facts read, in each form a field takes.
    const EVERY_FORM: &str = "maker: Asobo\nname: Cessna 172 Skyhawk\naircraft:\n  variants:\n    g1000: asobo_c172sp_g1000\n    skis:\n      - asobo_c172sp_g1000/presets/asobo/c172sp_avionics_passengers_skis\n    classic: [asobo_c172sp]\nimport:\n  - radio\n  - gns:\n      variants: classic\n  - gtn:\ndisplays: [AS1000_PFD, 'AS1000_MFD']\nstate:\n  com:\n    read:\n      inc: K('COM_INC')\n      count: L('COM_COUNT')\n      range: [0, 100]\n    write:\n      inc: K('COM_INC')\n    variants: [g1000, '-skis']\n  clock:\n    read: \"instrument('M803', 'topSelectorMode')\"\n    write: |\n      (value) => {\n        write(B('X'))\n      }\n    owner: pilot_flying\n    variants: -classic\n\n  # ── Lights\n  beacon:\n    read: L('BEACON')\n    write:\n";

    #[test]
    fn the_outline_reads_text_that_parses_as_the_tree_does() {
        let instruments = "state:\n  adf:\n    read: instrument('KR87|Index=1', 'bfoMode')   # BFO\n  xpdr:\n    read: instrument('KT76C', 'newC\n";
        for text in [TEXT, EVERY_FORM, instruments, ""] {
            assert_eq!(Some(outlined(text)), read(text), "{text}");
        }
    }

    /// The outline reads a form the formatter doesn't write, such as a map in brackets, otherwise
    /// than the tree, which would move a lens once the YAML broke elsewhere in the file.
    #[test]
    fn the_outline_reads_every_profile_in_the_repository_as_the_tree_does() {
        fn yaml(folder: &std::path::Path, out: &mut Vec<std::path::PathBuf>) {
            for entry in std::fs::read_dir(folder).expect("the folder should read") {
                let path = entry.expect("the entry should read").path();
                if path.is_dir() {
                    yaml(&path, out);
                } else if path.extension().is_some_and(|e| e == "yaml") {
                    out.push(path);
                }
            }
        }
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
        let mut files = Vec::new();
        yaml(&root.join("profiles"), &mut files);
        yaml(&root.join("tools/sim/profiles"), &mut files);
        assert!(files.len() >= 9, "{files:?}");
        for file in files {
            let text = std::fs::read_to_string(&file).expect("the profile should read");
            assert_eq!(Some(outlined(&text)), read(&text), "{}", file.display());
        }
    }

    #[test]
    fn text_that_doesnt_parse_reads_through_the_outline_with_the_key_half_typed_left_out() {
        let broken = TEXT.replace("  throttle:\n", "  new_ent\n  throttle:\n");
        assert_eq!(read(&broken), None);
        let facts = read_any(&broken);
        let entries: Vec<(&str, usize, bool)> = facts
            .entries
            .iter()
            .map(|e| (e.key.as_str(), e.line, e.writes))
            .collect();
        assert_eq!(
            entries,
            [
                ("battery", 6, true),
                ("throttle", 12, false),
                ("com", 16, true),
                ("ap_master", 25, true)
            ]
        );
        assert_eq!(facts.displays.map(|(line, _)| line), Some(2));
        assert_eq!(read_any(TEXT), read(TEXT).expect("parses"));
    }
}
