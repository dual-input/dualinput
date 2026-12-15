//! A bundle's bytes, laid out one way, so the same files and the same builder give the same
//! bytes on any PC, and its hash (record/areas/profiles/02-units.md, "A bundle's bytes").
//!
//! The top-level keys come in `LAYOUT`'s order, the format's layout's, from `maker` to `seats`
//! (record/areas/profiles/01-format-and-delivery.md, "Layout"). Under `state`, the state
//! entries come first and the event entries after them, each kind in its source's order, since
//! the checker keeps the two kinds apart; each entry's fields come in the order of the format's
//! tables, every script as a `|` block of the compiled JavaScript, and every other value plain
//! where YAML allows it, with no comments and no `import`, in UTF-8 with LF line endings.

use saphyr::Scalar;
use sha2::{Digest, Sha256};

use crate::blocks::LAYOUT;
use crate::format::{
    Count, EventEntry, Owner, Profile, ProfileStatus, Read, StateEntry, Steps, Write,
};
use crate::names::Name;
use crate::variants::{Scope, plain_variant_item};

/// The key a bundle writes an entry's, a seat's, or a display's variants under, the source's own,
/// each list as its author wrote it, since a core matches it against every variant the loaded
/// aircraft carries.
pub(crate) const VARIANTS: &str = "variants";

/// A `variants` item as a bundle writes it: plain, as `-ifd`, where YAML reads it back the same.
pub(crate) fn variant_item_text(item: &str) -> String {
    if plain_variant_item(item) {
        item.to_string()
    } else {
        scalar(item)
    }
}

/// `variants:` with `list`'s items below it, at `depth`; nothing for an empty list, which is
/// every variant.
pub(crate) fn variant_lines(out: &mut Out, depth: usize, list: &[String]) {
    if list.is_empty() {
        return;
    }
    out.line(depth, &format!("{VARIANTS}:"));
    for item in list {
        out.line(depth + 1, &format!("- {}", variant_item_text(item)));
    }
}

/// An entry's or a checklist item's `variants`: its one list as a source writes it, or, for one
/// a module brings through imports with different lists, each list as one item, as
/// `- [basic, -ifd]`, a form only a bundle holds.
pub(crate) fn scope_lines(out: &mut Out, scope: &Scope) {
    match scope.lists() {
        [] => {}
        [one] => variant_lines(out, 2, one),
        lists => {
            out.line(2, &format!("{VARIANTS}:"));
            for list in lists {
                let items: Vec<String> = list.iter().map(|i| variant_item_text(i)).collect();
                out.line(3, &format!("- [{}]", items.join(", ")));
            }
        }
    }
}

/// SHA-256 over the bytes, in lowercase hex, which Windows' `Get-FileHash` gives too, so anyone
/// can check a bundle against its name.
pub fn hash(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

pub(crate) fn emit(p: &Profile) -> Vec<u8> {
    let mut out = Out::default();
    for key in LAYOUT {
        block(&mut out, p, key);
    }
    out.text.into_bytes()
}

/// Writes the top-level block `key`, if the profile has it.
fn block(out: &mut Out, p: &Profile, key: &str) {
    match key {
        "maker" => out.line(0, &format!("maker: {}", scalar(&p.maker))),
        "name" => out.line(0, &format!("name: {}", scalar(&p.name))),
        "status" => out.line(
            0,
            match p.status {
                ProfileStatus::Flawless => "status: flawless",
                ProfileStatus::Complete => "status: complete",
                ProfileStatus::Partial => "status: partial",
                ProfileStatus::Experimental => "status: experimental",
            },
        ),
        "authors" => {
            if let Some(authors) = &p.authors {
                out.line(0, &format!("authors: {}", scalar(authors)));
            }
        }
        "aircraft" => {
            out.line(0, "aircraft:");
            out.line(1, "variants:");
            for v in &p.aircraft.variants {
                match v.paths.as_slice() {
                    [one] => out.line(2, &format!("{}: {}", scalar(&v.id), scalar(one))),
                    paths => {
                        out.line(2, &format!("{}:", scalar(&v.id)));
                        for path in paths {
                            out.line(3, &format!("- {}", scalar(path)));
                        }
                    }
                }
            }
            if let Some(pace) = p.aircraft.pace {
                out.line(1, &format!("pace: {pace}"));
            }
        }
        // A bundle has its modules merged in.
        "import" => {}
        "state" => {
            if !p.state.is_empty() || !p.events.is_empty() {
                out.line(0, "state:");
                for e in &p.state {
                    state_entry(out, e);
                }
                for e in &p.events {
                    event_entry(out, e);
                }
            }
        }
        other => match crate::features::owner(other, |m| m.blocks) {
            Some((m, _)) => (m.emit_block)(other, &p.features, out),
            None => unreachable!("every key in LAYOUT is the format's or a feature's"),
        },
    }
}

fn state_entry(out: &mut Out, e: &StateEntry) {
    out.line(1, &format!("{}:", scalar(&e.key)));
    out.line(2, &format!("name: {}", scalar(&e.name)));
    notes(out, &e.notes);
    match &e.read {
        Read::Name(n) => out.line(2, &format!("read: {}", name(n))),
        Read::Count(c) => count(out, c),
    }
    if let Some(t) = e.tolerance {
        out.line(2, &format!("tolerance: {t}"));
    }
    write(out, &e.write);
    if let Read::Count(c) = &e.read {
        out.line(2, &format!("default: {}", c.default));
    }
    if e.owner == Owner::PilotFlying {
        out.line(2, "owner: pilot_flying");
    }
    scope_lines(out, &e.variants);
    list(out, "ignore", e.ignore.iter().map(name));
    for m in crate::features::MODULES {
        (m.emit_fields)(&e.features, out);
    }
}

fn event_entry(out: &mut Out, e: &EventEntry) {
    out.line(1, &format!("{}:", scalar(&e.key)));
    out.line(2, &format!("name: {}", scalar(&e.name)));
    notes(out, &e.notes);
    out.line(2, &format!("on: {}", name(&e.on)));
    write(out, &e.write);
    scope_lines(out, &e.variants);
    list(out, "ignore", e.ignore.iter().map(name));
    for m in crate::features::MODULES {
        (m.emit_fields)(&e.features, out);
    }
}

fn notes(out: &mut Out, notes: &Option<String>) {
    if let Some(notes) = notes {
        out.line(2, &format!("notes: {}", scalar(notes)));
    }
}

fn count(out: &mut Out, c: &Count) {
    out.line(2, "read:");
    for (key, n) in [("inc", &c.inc), ("dec", &c.dec)] {
        if let Some(n) = n {
            out.line(3, &format!("{key}: {}", name(n)));
        }
    }
    if c.step != 1.0 {
        out.line(3, &format!("step: {}", c.step));
    }
    for (key, n) in [("set", &c.set), ("count", &c.count)] {
        if let Some(n) = n {
            out.line(3, &format!("{key}: {}", name(n)));
        }
    }
    out.line(3, &format!("wrap: {}", c.wrap));
    out.line(3, &format!("range: [{}, {}]", c.range.0, c.range.1));
}

fn write(out: &mut Out, w: &Write) {
    match w {
        Write::None => out.line(2, "write: none"),
        Write::Name(n) => out.line(2, &format!("write: {}", name(n))),
        Write::Toggle(n) => {
            out.line(2, "write:");
            out.line(3, &format!("toggle: {}", name(n)));
        }
        Write::Steps(s) => steps(out, s),
        Write::Function(js) => script(out, js),
        Write::Line(js) => out.line(2, &format!("write: {}", scalar(js.trim()))),
    }
}

fn steps(out: &mut Out, s: &Steps) {
    let Steps {
        inc,
        dec,
        step,
        wrap,
        range,
        pace,
    } = s;
    out.line(2, "write:");
    out.line(3, &format!("inc: {}", name(inc)));
    out.line(3, &format!("dec: {}", name(dec)));
    if *step != 1.0 {
        out.line(3, &format!("step: {step}"));
    }
    if let Some(wrap) = wrap {
        out.line(3, &format!("wrap: {wrap}"));
    }
    if let Some((lo, hi)) = range {
        out.line(3, &format!("range: [{lo}, {hi}]"));
    }
    if let Some(pace) = pace {
        out.line(3, &format!("pace: {pace}"));
    }
}

/// A script as a `|` block, whose chomping indicator keeps its trailing line breaks exactly: `-`
/// for none, nothing for one, `+` for more, and whose indentation indicator, when its first line
/// starts with a space, says where its text starts.
fn script(out: &mut Out, js: &str) {
    let body = js.trim_end_matches('\n');
    let breaks = js.len() - body.len();
    let chomp = match breaks {
        0 => "-",
        1 => "",
        _ => "+",
    };
    let indent = if body.starts_with(' ') || body.starts_with('\n') {
        "2"
    } else {
        ""
    };
    out.line(2, &format!("write: |{indent}{chomp}"));
    for line in body.split('\n') {
        if line.is_empty() {
            out.text.push('\n');
        } else {
            out.line(3, line);
        }
    }
    for _ in 1..breaks {
        out.text.push('\n');
    }
}

fn list(out: &mut Out, key: &str, items: impl Iterator<Item = String>) {
    let items: Vec<String> = items.collect();
    if items.is_empty() {
        return;
    }
    out.line(2, &format!("{key}:"));
    for item in items {
        out.line(3, &format!("- {item}"));
    }
}

fn name(n: &Name) -> String {
    scalar(&n.to_string())
}

/// Text as a plain scalar where YAML reads it back as the same text, and double-quoted with
/// JSON's escapes, which YAML's double quotes take too, where it wouldn't. A bundle keeps double
/// quotes, since the builder alone writes one, and only they hold a text with a line break.
pub(crate) fn scalar(s: &str) -> String {
    if plain(s) {
        s.to_string()
    } else {
        serde_json::to_string(s).expect("serde_json should quote any text")
    }
}

/// Whether YAML reads `text` written plain, with no quotes, as the same text, so a bundle and a
/// formatter write it plain, and quote it otherwise: `Left mixture` goes plain, and
/// `Radio: COM1`, which YAML would read as a map, and `true`, which it would read as a boolean,
/// don't.
pub fn plain(text: &str) -> bool {
    !text.is_empty()
        && text.trim() == text
        && !text.starts_with(|c: char| "-?:,[]{}#&*!|>'\"%@`".contains(c))
        && !text.ends_with(':')
        && !text.contains(": ")
        && !text.contains(" #")
        && !text.contains(['\n', '\r', '\t'])
        && matches!(Scalar::parse_from_cow(text.into()), Scalar::String(_))
}

/// `text` in YAML's single quotes, which take a quote inside as `''`, as a profile's author
/// writes a value that can't go plain. A text with a line break has no single-quoted form on one
/// line, so a profile writes it as a `|` block.
pub fn single_quoted(text: &str) -> String {
    format!("'{}'", text.replace('\'', "''"))
}

/// A bundle's text as it's written, a line at a time.
#[derive(Default)]
pub(crate) struct Out {
    text: String,
}

impl Out {
    /// A line at `depth`, two spaces each.
    pub(crate) fn line(&mut self, depth: usize, line: &str) {
        for _ in 0..depth {
            self.text.push_str("  ");
        }
        self.text.push_str(line);
        self.text.push('\n');
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_hash_is_lowercase_hex_sha_256() {
        assert_eq!(
            hash(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn text_yaml_would_read_as_something_else_is_quoted() {
        for (text, written) in [
            ("Left mixture", "Left mixture"),
            ("L('X')", "L('X')"),
            ("true", "\"true\""),
            ("12", "\"12\""),
            ("a: b", "\"a: b\""),
            ("- x", "\"- x\""),
            ("it's", "it's"),
        ] {
            assert_eq!(scalar(text), written);
        }
        assert_eq!(single_quoted("Pilot's yoke"), "'Pilot''s yoke'");
    }
}
