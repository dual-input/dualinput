//! Placing each line of a file by its key, which the formatter does before it reads the file as
//! YAML, so one line at the wrong indent, the commonest slip in YAML, doesn't leave the whole file
//! as typed (record/areas/profiles/03-the-extension.md's note of 2026-11-29). The format names
//! every key a block takes, and the checker refuses an item keyed by one of them, as
//! `profile_engine::taken` gives them, so each key has one place: a top-level key at column 0; in
//! `aircraft:`, `variants` and `pace` 2 in and a variant ID under `variants:`; in `state:`,
//! `checklist:`, and `seats:`, a field under the item above it, a write's or a count's map's key
//! under its map, and any other key an item of its own; and in `import:` and `displays:`, a field of a list item
//! written as a key, as `variants:` under `- gns-430:`, 2 past that key.
//!
//! A line that isn't a key moves with the line that holds it, the nearest line above it indented
//! less, as YAML reads the lines as typed, so a script keeps its place under its `write: |`; and a
//! comment moves with the line below it. A line it can't place keeps the indent it was typed at,
//! so where that breaks the YAML, the file still gets no edits.
//!
//! Notes for pilots are an author's own words, and YAML reads words its own way where the key has
//! no `|`: it joins their lines, drops what follows a ` #`, and refuses `**` at their start. So
//! a `notes:` with its text on the lines below it gets its `|` here, before anything reads the text
//! as YAML (the note of 2026-12-16 in 03-the-extension.md).

use profile_engine::{LAYOUT, Table, Taken, fields, taken};

use crate::comments::{self, divider};
use crate::outline::{self, Head, comment_text, indent_of, is_blank, is_comment, is_open};

/// The spaces a tab before a line's text counts as, the language's `editor.tabSize`, which
/// `configurationDefaults` in src/apps/profile-extension/package.json sets, so change both
/// together. YAML refuses a tab in a line's indentation, so counting one can only make a file
/// read, but for a tab inside a script's or a text's block, past its indentation, which is part of
/// its text and stays.
const TAB: usize = 2;

/// The indents the formatter writes: an item of `state:`, `checklist:`, or `seats:`, or a key of
/// `aircraft:`; an item's field, or a variant ID; and a key of a write's or a count's map.
const ITEM: usize = 2;
const FIELD: usize = 4;
const MAP: usize = 6;

/// The block a line sits in, by the top-level key above it.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Block {
    /// Above every top-level key.
    Top,
    Aircraft,
    Entries,
    /// A feature's block of items, as `checklist` or `seats`.
    Items(&'static str),
    /// A block whose lines move with its key as they're typed, as `import`'s list, or every
    /// line of one the format doesn't know, such as a block a newer release added.
    Held,
}

impl Block {
    /// The table `taken` reads the keys of the block's items, or its own, from.
    fn table(self) -> Option<Table<'static>> {
        match self {
            Block::Aircraft => Some(Table::Aircraft),
            Block::Entries => Some(Table::StateEntry),
            Block::Items(block) => Some(Table::Item(block)),
            Block::Top | Block::Held => None,
        }
    }
}

/// A line that the lines below it, indented past it, move with.
#[derive(Clone, Copy)]
struct Anchor {
    typed: usize,
    placed: usize,
    /// Whether it holds the key lines below it too, as `location:` holds its variant IDs,
    /// rather than only the lines that aren't keys.
    every: bool,
    /// Whether a top-level key below it still goes to column 0. A block the format doesn't know
    /// may hold one of its own keys, so its lines stay as typed.
    opens: bool,
}

/// A `|` or `>` block's lines, which YAML holds by their indent alone, so none of them is
/// placed by its key.
struct Script {
    /// Its key's indent as typed.
    typed: usize,
    /// The indent its text starts at as typed, once its first line with text says.
    content: Option<usize>,
    /// Whether a line left of its first line is its text too, as in notes typed with no `|`, where
    /// YAML takes any indent past the key's. The line goes to the first one's indent, since a `|`
    /// block ends at a line left of it.
    ragged: bool,
    /// How far its key moved.
    shift: isize,
}

/// What a line is, for the pass that places comments after the rest.
#[derive(Clone, Copy)]
enum Kind {
    Blank,
    Comment {
        in_entries: bool,
    },
    /// A line placed, held, or kept, at its indent.
    Placed(usize),
    /// A script's blank line, with its spaces past the script's text kept.
    Spaces(usize),
}

/// A line as the placer reads it: what it is, its indent as typed, and its text after that.
struct Line {
    kind: Kind,
    typed: usize,
    text: String,
}

/// The text with each line at the indent its key names, and every tab before a line's text as
/// 2 spaces, with LF line ends.
pub(crate) fn place(text: &str) -> String {
    let mut p = Placer {
        block: Block::Top,
        known_block: true,
        item: false,
        map: false,
        variants: false,
        lists: false,
        listed: None,
        anchor: None,
        script: None,
    };
    let raw: Vec<&str> = text
        .split('\n')
        .map(|l| l.strip_suffix('\r').unwrap_or(l))
        .collect();
    let lines: Vec<Line> = raw
        .iter()
        .enumerate()
        .map(|(n, l)| p.line(l, &raw[n + 1..]))
        .collect();
    comments_with_the_line_below(&lines)
        .into_iter()
        .zip(&lines)
        .map(|(indent, line)| match indent {
            None => String::new(),
            Some(n) => format!("{}{}", " ".repeat(n), line.text),
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// The line with each tab before its text as `TAB` spaces.
pub(crate) fn expand_tabs(line: &str) -> String {
    let lead = line.len() - line.trim_start_matches([' ', '\t']).len();
    if !line[..lead].contains('\t') {
        return line.to_string();
    }
    let spaces: usize = line[..lead]
        .chars()
        .map(|c| if c == '\t' { TAB } else { 1 })
        .sum();
    format!("{}{}", " ".repeat(spaces), &line[lead..])
}

/// Each line's indent: a comment at the indent the line below it moved to, by as far as that line
/// moved, and a heading or a divider in `state:` at the entries' indent, unless the line below it
/// starts the next block, which the heading then stays above; a blank line holds no text.
fn comments_with_the_line_below(lines: &[Line]) -> Vec<Option<usize>> {
    let mut placed = vec![None; lines.len()];
    let mut shift = 0isize;
    let mut below: Option<usize> = None;
    for (i, line) in lines.iter().enumerate().rev() {
        placed[i] = match line.kind {
            Kind::Blank => None,
            Kind::Spaces(n) => Some(n),
            Kind::Placed(n) => {
                shift = n as isize - line.typed as isize;
                below = Some(n);
                Some(n)
            }
            Kind::Comment { in_entries } => {
                let text = comment_text(&line.text);
                let heading = comments::heading(text).is_some() || divider(text).is_some();
                if in_entries && heading && below != Some(0) {
                    Some(ITEM)
                } else {
                    Some(moved(line.typed, shift))
                }
            }
        };
    }
    placed
}

fn moved(typed: usize, shift: isize) -> usize {
    (typed as isize + shift).max(0) as usize
}

struct Placer {
    block: Block,
    /// Whether the format knows the block's key, so a top-level key typed inside it is its own.
    known_block: bool,
    /// Whether an entry, a checklist item, or a seat sits above in the block, which a field goes
    /// under.
    item: bool,
    /// Whether the entry's last field opened a map, which a map's key goes under.
    map: bool,
    /// Whether `aircraft:` has its `variants:` above, which a variant ID goes under.
    variants: bool,
    /// Whether the block lists names that take fields as a key, as `import` and `displays` do.
    lists: bool,
    /// The list item that's a key above, `- gns-430:`, whose fields go 2 past its key: its dash's
    /// indent as typed, and its key's column as placed.
    listed: Option<(usize, usize)>,
    anchor: Option<Anchor>,
    script: Option<Script>,
}

impl Placer {
    /// The line `raw`, with the lines below it.
    fn line(&mut self, raw: &str, below: &[&str]) -> Line {
        let line = self.place_line(raw, below);
        if let (Kind::Placed(placed), None) = (line.kind, &self.script) {
            self.listed = match outline::head(&line.text, 0).0 {
                Head::Item { key, .. } if self.lists => Some((line.typed, placed + key.column)),
                _ if self.listed.is_some_and(|(dash, _)| line.typed > dash) => self.listed,
                _ => None,
            };
        }
        line
    }

    fn place_line(&mut self, raw: &str, below: &[&str]) -> Line {
        if let Some(line) = self.in_script(raw) {
            return line;
        }
        let text = expand_tabs(raw);
        let typed = indent_of(&text);
        let line = |kind| Line {
            kind,
            typed,
            text: text[typed..].to_string(),
        };
        if is_blank(&text) {
            return line(Kind::Blank);
        }
        if is_comment(&text) {
            return line(Kind::Comment {
                in_entries: self.block == Block::Entries,
            });
        }
        let (head, _) = outline::head(&text, typed);
        let key = match &head {
            Head::Key { key, value } => Some((
                key.text().unwrap_or_else(|| key.raw.clone()),
                value.as_ref(),
            )),
            _ => None,
        };
        // YAML reads a line at a keyed item's own column as a second key of the item, so a field
        // typed below `- gns-430:` anywhere past its dash goes 2 past its key, as its author meant.
        if let (Some((dash, at)), Some((k, _))) = (self.listed, &key)
            && typed > dash
            && !self.top(typed, k)
        {
            self.after(typed, at + 2, &head, false);
            return line(Kind::Placed(at + 2));
        }
        if let Some(a) = self.anchor
            && a.every
            && typed > a.typed
        {
            let leaves = a.opens && key.as_ref().is_some_and(|(k, _)| self.top(typed, k));
            if !leaves {
                return line(self.held(a, typed, &head));
            }
        }
        // A line that isn't a key is held at its holder's indent too, so one typed beside a key
        // that moves left stays beside it, where YAML refuses it, rather than reading as the
        // last line of that key's value.
        let Some((key, value)) = key else {
            return line(match self.anchor.filter(|a| typed >= a.typed) {
                Some(a) => self.held(a, typed, &head),
                None => {
                    self.after(typed, typed, &head, false);
                    Kind::Placed(typed)
                }
            });
        };
        let placed = self.key(typed, &key, value.is_some());
        let every = key == "location" && value.is_none();
        self.after(typed, placed, &head, every);
        let mut line = line(Kind::Placed(placed));
        if key == "notes"
            && value.is_none()
            && let Some(content) = self.notes_below(typed, placed, below)
            && let Some(rest) = line.text.strip_prefix("notes:")
        {
            line.text = format!("notes: |{rest}");
            self.script = Some(Script {
                typed,
                content: Some(content),
                ragged: true,
                shift: placed as isize - typed as isize,
            });
        }
        line
    }

    /// The indent of the first line of the text below a `notes:` with no value, typed at `typed`
    /// and placed at `placed`, or none where a `|` would do harm: where the field isn't notes for
    /// pilots; where nothing is below it but comments; where its first line is in quotes or opens
    /// a block, which YAML reads as its author meant; and where a key of the format's is among the
    /// lines, which is most likely the next field or block at the wrong indent.
    fn notes_below(&self, typed: usize, placed: usize, below: &[&str]) -> Option<usize> {
        let profiles = placed == 0;
        let entrys = self.block == Block::Entries && self.item && placed == FIELD;
        if !profiles && !entrys {
            return None;
        }
        let text: Vec<String> = below
            .iter()
            .map(|l| expand_tabs(l))
            .take_while(|l| is_blank(l) || indent_of(l) > typed)
            .filter(|l| !is_blank(l))
            .collect();
        let first = text.first()?;
        let start = first.trim_start();
        let start = start.strip_prefix("- ").unwrap_or(start).trim();
        let formats_key = |l: &String| match outline::head(l, indent_of(l)).0 {
            Head::Key { key, .. } => key.text().is_some_and(|k| match profiles {
                true => LAYOUT.contains(&k.as_str()),
                false => taken(Table::StateEntry, &k).is_some(),
            }),
            _ => false,
        };
        let stays = start.starts_with(['\'', '"'])
            || outline::is_block_header(start)
            || text.iter().all(|l| is_comment(l))
            || text.iter().any(|l| !is_comment(l) && formats_key(l));
        (!stays).then(|| indent_of(first))
    }

    /// The line, if it's one of a script's, moved as far as the script's key. A tab past the
    /// spaces of a line's indentation is the script's text, which YAML keeps, so the line's indent
    /// is its spaces, and only a line that starts with a tab, which YAML refuses, counts its tabs.
    fn in_script(&mut self, raw: &str) -> Option<Line> {
        let script = self.script.as_mut()?;
        if is_blank(raw) {
            let len = expand_tabs(raw).len();
            let kind = match script.content {
                Some(c) if len > c => Kind::Spaces(moved(len, script.shift)),
                _ => Kind::Blank,
            };
            return Some(Line {
                kind,
                typed: len,
                text: String::new(),
            });
        }
        let spaces = indent_of(raw);
        let (typed, text) = if spaces > script.typed {
            (spaces, raw[spaces..].to_string())
        } else {
            let expanded = expand_tabs(raw);
            let typed = indent_of(&expanded);
            (typed, expanded[typed..].to_string())
        };
        let content = *script.content.get_or_insert(typed);
        if typed > script.typed && (typed >= content || script.ragged) {
            return Some(Line {
                kind: Kind::Placed(moved(typed.max(content), script.shift)),
                typed,
                text,
            });
        }
        self.script = None;
        None
    }

    /// A line held by the anchor `a`, at its place below it.
    fn held(&mut self, a: Anchor, typed: usize, head: &Head) -> Kind {
        let placed = a.placed + typed.saturating_sub(a.typed);
        if let Some(header) = block_header(head) {
            self.script = Some(script(typed, placed, header));
        }
        Kind::Placed(placed)
    }

    /// Sets what a key or a line kept as typed opens for the lines below it: a script, a value
    /// that goes on past its line, or an anchor for the lines it holds.
    fn after(&mut self, typed: usize, placed: usize, head: &Head, every: bool) {
        let value = match head {
            Head::Key { value, .. } | Head::Dash { value } | Head::Item { value, .. } => {
                value.as_ref()
            }
            Head::Text(_) => None,
        };
        if let Some(header) = block_header(head) {
            self.script = Some(script(typed, placed, header));
        }
        let open = value.is_some_and(|v| is_open(&v.raw));
        let top = matches!(head, Head::Key { .. }) && placed == 0;
        let held = top && self.block == Block::Held;
        self.anchor = Some(Anchor {
            typed,
            placed,
            every: every || open || held,
            opens: !open && (!held || self.known_block),
        });
    }

    /// Whether `key`, typed at `typed`, is a top-level key: one of the format's anywhere but
    /// where it's an item's field, as `name` and `notes` are under an entry; and at column 0, those
    /// two as well, and any key the block doesn't take, which may be a block a newer release added.
    /// `notes` typed under a checklist item or a seat, which take none, most likely meant the item's,
    /// as an entry's are, so it stays there for the checker to say what the item takes.
    fn top(&self, typed: usize, key: &str) -> bool {
        match self.block.table().and_then(|t| taken(t, key)) {
            Some(Taken::TopLevel) if key == "notes" && matches!(self.block, Block::Items(_)) => {
                typed == 0
            }
            Some(Taken::TopLevel) => true,
            Some(_) => typed == 0 && LAYOUT.contains(&key),
            None => typed == 0 || (self.block.table().is_none() && LAYOUT.contains(&key)),
        }
    }

    /// The indent of a key line: `key` at `typed`, with `valued` saying whether its line holds a
    /// value after the colon.
    fn key(&mut self, typed: usize, key: &str, valued: bool) -> usize {
        if self.top(typed, key) {
            self.open_block(key);
            return 0;
        }
        let taken = self.block.table().and_then(|t| taken(t, key));
        match (self.block, taken) {
            (Block::Aircraft, Some(_)) => {
                self.variants |= key == "variants";
                ITEM
            }
            (Block::Aircraft, None) if self.variants => FIELD,
            (Block::Entries | Block::Items(_), Some(Taken::Field)) if self.item => {
                self.map = matches!(key, "write" | "read") && !valued;
                FIELD
            }
            (Block::Entries, Some(Taken::MapKey)) if self.item && self.map => MAP,
            (Block::Entries | Block::Items(_), None) => self.new_item(typed, valued),
            _ => typed,
        }
    }

    /// An item's key at the items' indent, or, with a value on its line, which no entry,
    /// checklist item, or seat has, a field the format doesn't know, kept as typed.
    fn new_item(&mut self, typed: usize, valued: bool) -> usize {
        if valued {
            return typed;
        }
        self.item = true;
        self.map = false;
        ITEM
    }

    fn open_block(&mut self, key: &str) {
        self.block = match key {
            "aircraft" => Block::Aircraft,
            "state" => Block::Entries,
            k => match LAYOUT.iter().find(|l| **l == k) {
                Some(l) if !fields(Table::Item(l)).is_empty() => Block::Items(l),
                _ => Block::Held,
            },
        };
        self.known_block = LAYOUT.contains(&key);
        self.lists = !fields(Table::Listed(key)).is_empty();
        self.listed = None;
        self.item = false;
        self.map = false;
        self.variants = false;
    }
}

/// A line's block header, `|` or `>` with what follows it, if its value is one.
fn block_header(head: &Head) -> Option<&str> {
    match head {
        Head::Key { value: Some(v), .. }
        | Head::Dash { value: Some(v) }
        | Head::Item { value: Some(v), .. }
            if outline::is_block_header(&v.raw) =>
        {
            Some(v.raw.as_str())
        }
        _ => None,
    }
}

/// A script that starts below a header `header` on a line typed at `typed` and placed at
/// `placed`, its text's indent from the header's digit if it has one, as YAML reads it.
fn script(typed: usize, placed: usize, header: &str) -> Script {
    Script {
        typed,
        content: header
            .chars()
            .find_map(|c| c.to_digit(10))
            .map(|d| typed + d as usize),
        ragged: false,
        shift: placed as isize - typed as isize,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_block_takes_its_keys_places() {
        let typed = "maker: M\n  name: A\naircraft:\n variants:\n      press: a-press\n      turbo:\n        - a-turbo\n  pace: 2 frames\nstate:\n  a:\n      name: A\n  read: L('X')\n    write: none\n      variants:\n        - press\nseats:\n    pilot:\n  name: Pilot\n        hip: [0, 0, 0]\n";
        let placed = "maker: M\nname: A\naircraft:\n  variants:\n    press: a-press\n    turbo:\n      - a-turbo\n  pace: 2 frames\nstate:\n  a:\n    name: A\n    read: L('X')\n    write: none\n    variants:\n      - press\nseats:\n  pilot:\n    name: Pilot\n    hip: [0, 0, 0]\n";
        assert_eq!(place(typed), placed);
        assert_eq!(place(placed), placed);
    }

    #[test]
    fn a_line_that_isnt_a_key_moves_with_the_line_that_holds_it() {
        let typed = "state:\n  a:\n      name: A\n      read: L('X')\n      location:\n        press: [0, 0, 0]\n        turbo: [0, 0, 1]\n      ignore: [K('A'),\n        K('B')]\n      write: |\n        (value) => {\n          name: 1\n        }\n";
        let placed = "state:\n  a:\n    name: A\n    read: L('X')\n    location:\n      press: [0, 0, 0]\n      turbo: [0, 0, 1]\n    ignore: [K('A'),\n      K('B')]\n    write: |\n      (value) => {\n        name: 1\n      }\n";
        assert_eq!(place(typed), placed);
    }

    #[test]
    fn a_line_half_typed_beside_a_key_that_moves_stays_beside_it() {
        let typed = "state:\n  a:\n      read: L('X')\n      name: Left mixture\n      descr\n";
        assert_eq!(
            place(typed),
            "state:\n  a:\n    read: L('X')\n    name: Left mixture\n    descr\n"
        );
    }

    #[test]
    fn a_tab_inside_a_scripts_text_stays() {
        let typed = "state:\n  a:\n      write: |\n        \t(value) => {\n        }\n";
        assert_eq!(
            place(typed),
            "state:\n  a:\n    write: |\n      \t(value) => {\n      }\n"
        );
    }

    #[test]
    fn a_comment_moves_with_the_line_below_it_and_a_heading_to_the_entries_indent() {
        let typed = "state:\n  a:\n    name: A\n    write: none\n    # trailing\n    # ── Breakers\n    # about b\n    b:\n      name: B\n";
        let placed = "state:\n  a:\n    name: A\n    write: none\n  # trailing\n  # ── Breakers\n  # about b\n  b:\n    name: B\n";
        assert_eq!(place(typed), placed);
        // A comment above a line that didn't move stays where it was typed, and so does a
        // heading above the next block.
        let kept = "state:\n  a:\n    name: A\n    # set aside\n  b:\n    name: B\n\n# ═══ SEATS\nseats:\n";
        assert_eq!(place(kept), kept);
    }

    #[test]
    fn a_line_it_cant_place_keeps_its_indent() {
        let typed = "state:\n   name: A\n  a:\n    name: A\n     raed: L('X')\n    write: K('X')\n        wrap: true\nnewer:\n  entries:\n    x: 1\n";
        assert_eq!(place(typed), typed);
    }

    #[test]
    fn a_top_level_key_typed_in_entries_ends_them_and_name_there_is_a_field() {
        let typed = "state:\n  a:\n    name: A\n  seats:\n    pilot:\n      name: Pilot\nname: B\n";
        let placed = "state:\n  a:\n    name: A\nseats:\n  pilot:\n    name: Pilot\nname: B\n";
        assert_eq!(place(typed), placed);
    }

    #[test]
    fn notes_are_the_profiles_at_column_0_and_the_items_where_theyre_typed_under_one() {
        let typed = "state:\n  a:\n  notes: A's\n    name: A\nnotes: The profile's\nchecklist:\n  map:\n    name: M\n    notes: n\n  page:\n";
        let placed = "state:\n  a:\n    notes: A's\n    name: A\nnotes: The profile's\nchecklist:\n  map:\n    name: M\n    notes: n\n  page:\n";
        assert_eq!(place(typed), placed);
        assert_eq!(
            place("aircraft:\n  notes: |\n    a\n"),
            "aircraft:\nnotes: |\n  a\n"
        );
    }

    #[test]
    fn notes_typed_with_no_bar_get_one_and_a_line_left_of_their_first_joins_it() {
        let typed = "notes:   # what pilots read\n    **Both** pilots:\n  1. Tip: go slowly # for now\n\n      - one\nstate:\n  a:\n      name: A\n      notes:\n        Turn it\n      read: L('X')\n";
        let placed = "notes: |   # what pilots read\n    **Both** pilots:\n    1. Tip: go slowly # for now\n\n      - one\nstate:\n  a:\n    name: A\n    notes: |\n      Turn it\n    read: L('X')\n";
        assert_eq!(place(typed), placed);
        assert_eq!(place(placed), placed);
        assert_eq!(
            place("notes:\r\n\tOne\r\n\tTwo\r\n"),
            "notes: |\n  One\n  Two\n"
        );
    }

    #[test]
    fn notes_get_no_bar_where_one_would_do_harm() {
        for kept in [
            "notes:\n\naircraft:\n  variants:\n",
            "notes:\n  # nothing to say yet\n",
            "notes:\n  'In quotes'\n",
            "notes:\n  - 'In quotes'\n",
            "notes:\n  >\n  Folded\n",
            "notes: On its line\n  and below it\n",
            "checklist:\n  map:\n    name: M\n    notes:\n      An item takes none\n",
        ] {
            assert_eq!(place(kept), kept);
        }
        // A field or a block at the wrong indent goes to its place, as it does below any key.
        assert_eq!(
            place("state:\n  a:\n    notes:\n      Turn it\n      read: L('X')\n"),
            "state:\n  a:\n    notes:\n      Turn it\n    read: L('X')\n"
        );
        assert_eq!(
            place("notes:\n  aircraft:\n    variants:\n"),
            "notes:\naircraft:\n  variants:\n"
        );
    }

    #[test]
    fn a_field_typed_at_column_0_goes_under_its_entry() {
        let typed =
            "state:\n  a:\n    name: A\nread: L('X')\n  write:\n    toggle: K('X')\nseats:\n";
        let placed = "state:\n  a:\n    name: A\n    read: L('X')\n    write:\n      toggle: K('X')\nseats:\n";
        assert_eq!(place(typed), placed);
    }

    #[test]
    fn a_tab_before_a_lines_text_counts_as_2_spaces() {
        assert_eq!(
            place("state:\r\n\ta:\r\n\t\tname: A\r\n"),
            "state:\n  a:\n    name: A\n"
        );
    }
}
