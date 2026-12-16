//! Indentation as you type, from the formatter's rules: a new line goes where the formatter would
//! put it (record/areas/profiles/03-the-extension.md, "Formatting", and its note of 2026-11-29).
//! Under a key that holds a map or a list, as `state:` or an entry's key, it goes 2 deeper, and
//! after `write: |`, 2 deeper than `write:`. Under an entry's field with a value, it stays under the
//! fields until the entry has its name, its `read` or `on`, and its write, then goes to the entries'
//! indent, where the next line is most often the next entry's key; under a key of a write's or a
//! count's map, it stays under the map's keys until the map has what it needs, then goes where it
//! goes after the map's field. In notes for pilots it keeps the indent of the line above. Inside a script, it keeps the indent of the line above, and goes 2
//! deeper after a line that ends in `{`, `(`, or `=>`, and a `}` typed at a line's start moves it
//! back 2.

use profile_engine::{Table, fields};

use crate::note_lists::notes_block;
use crate::outline::{self, Head, Item, Outline, indent_of, is_blank, is_block_header, is_comment};
use crate::test_notes::note_text;

/// The indentation, in spaces, that the line `line`, from 1, takes when Enter has just started
/// it, from the nearest line above it that isn't blank; none at the file's first line.
pub fn indent_after(text: &str, line: usize) -> Option<usize> {
    let o = outline::parse(text);
    let above = above(&o, line.checked_sub(1)?)?;
    Some(rule(&o, above))
}

/// The indentation the line `line`, from 1, takes once a `}` typed at its start closes a script's
/// block, or none for a line that isn't one.
pub fn indent_closing(text: &str, line: usize) -> Option<usize> {
    let o = outline::parse(text);
    let at = line.checked_sub(1)?;
    if !o.line(at).trim_start().starts_with('}') {
        return None;
    }
    let above = above(&o, at)?;
    let (_, block) = script_line(&o, above)?;
    let least = block.indent.unwrap_or(0);
    Some(rule(&o, above).saturating_sub(2).max(least))
}

/// The nearest line above `at`, from 0, that isn't blank.
fn above(o: &Outline, at: usize) -> Option<usize> {
    (0..at).rev().find(|&l| !is_blank(o.line(l)))
}

/// The block whose text holds `line`, if it's a line of a script's or any block's text.
fn script_line<'o>(o: &'o Outline, line: usize) -> Option<(&'o outline::Item, &'o outline::Block)> {
    o.block_at(line)
        .filter(|(_, b)| b.lines.first().is_some_and(|&first| first <= line))
}

/// The indentation of the line after `above`, from 0.
fn rule(o: &Outline, above: usize) -> usize {
    let text = o.line(above);
    let indent = indent_of(text);
    if notes_block(o, above).is_some() {
        return indent;
    }
    if script_line(o, above).is_some() {
        let end = text.trim_end();
        let opens = end.ends_with('{') || end.ends_with('(') || end.ends_with("=>");
        return if opens { indent + 2 } else { indent };
    }
    // A test note typed without its `#` is a comment once Enter writes its `#`, even one such as
    // `@test holds: START` that reads as a key.
    if is_comment(text) || note_text(text).is_some() {
        return indent;
    }
    match outline::head(text, indent).0 {
        Head::Key { value: None, .. } | Head::Dash { value: None } => indent + 2,
        // A list item that's a key, `- gns-430:`, holds its fields 2 deeper than its key, since
        // YAML reads a line at the key's own column as a second key of the item.
        Head::Item { key, value: None } => key.column + 2,
        Head::Key { value: Some(v), .. } | Head::Dash { value: Some(v) }
            if is_block_header(&v.raw) =>
        {
            indent + 2
        }
        Head::Key { value: Some(_), .. } => after_value(o, above)
            .or_else(|| after_listed(o, above))
            .unwrap_or(indent),
        _ => indent,
    }
}

/// Where Enter goes after a field of a list item that's a key, as `variants:` under an import's
/// `- gns-430:`, on its line `above`: the list's indent once the item has every field it takes and
/// none below, where the next line is most often the next item, or else its fields' indent.
fn after_listed(o: &Outline, above: usize) -> Option<usize> {
    let path = o.path(above);
    let [block, item, field] = path.as_slice() else {
        return None;
    };
    let takes = fields(Table::Listed(&block.key()?));
    if block.indent != 0 || !matches!(item.head, Head::Item { .. }) || field.line != above {
        return None;
    }
    let has = |key: &str| {
        item.children
            .iter()
            .any(|c| c.line <= above && c.key().as_deref() == Some(key))
    };
    let done = !takes.is_empty() && takes.iter().all(|f| has(f.key));
    let more = item.children.iter().any(|c| c.line > above);
    Some(if done && !more {
        item.indent
    } else {
        field.indent
    })
}

/// Where Enter goes after an entry's field, or a key of its write's or count's map, with its value
/// on its line `above`, or none for a line of any other block.
fn after_value(o: &Outline, above: usize) -> Option<usize> {
    let path = o.path(above);
    let [entries, entry, field, rest @ ..] = path.as_slice() else {
        return None;
    };
    if entries.indent != 0 || entries.key().as_deref() != Some("state") {
        return None;
    }
    match rest {
        [] if field.line == above => Some(after_field(entry, field, above)),
        [key] if key.line == above => {
            let more = field.children.iter().any(|c| c.line > above);
            if more || !map_done(entry, field, above) {
                return Some(key.indent);
            }
            Some(after_field(entry, field, above))
        }
        _ => None,
    }
}

/// The entries' indent once the entry has its name, its `read` or `on`, and its write by line
/// `above`, and no field of its own below it, or else its fields' indent.
fn after_field(entry: &Item, field: &Item, above: usize) -> usize {
    let has = |key: &str| {
        entry
            .children
            .iter()
            .any(|c| c.line <= above && c.key().as_deref() == Some(key))
    };
    let done = has("name") && (has("read") || has("on")) && has("write");
    let more = entry.children.iter().any(|c| c.line > above);
    if done && !more {
        entry.indent
    } else {
        field.indent
    }
}

/// Whether a write's or a count's map has what it needs by line `above`: a toggle its `toggle`; a
/// stepping write its `inc`, `dec`, and `wrap`, and `range` after `wrap: true`, or in a counted
/// entry, whose count gives the wrap and range, its `inc` and `dec` alone; and a count its `wrap`
/// and `range`.
fn map_done(entry: &Item, map: &Item, above: usize) -> bool {
    let has = |key: &str| {
        map.children
            .iter()
            .any(|c| c.line <= above && c.key().as_deref() == Some(key))
    };
    match map.key().as_deref() {
        Some("read") => has("wrap") && has("range"),
        Some("write") if has("toggle") => true,
        Some("write") => {
            let counted = entry.child("read").is_some_and(|r| r.value().is_none());
            let wraps = map.child_text("wrap").as_deref() == Some("true");
            has("inc") && has("dec") && (counted || (has("wrap") && (!wraps || has("range"))))
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PROFILE: &str = "state:\n  mixture_1:\n    name: Left mixture\n    write: |\n      (value) => {\n        write(L('X'), value)\n";

    #[test]
    fn enter_indents_as_the_formatter_writes() {
        assert_eq!(indent_after(PROFILE, 2), Some(2));
        assert_eq!(indent_after(PROFILE, 3), Some(4));
        assert_eq!(indent_after(PROFILE, 4), Some(4));
        assert_eq!(indent_after(PROFILE, 5), Some(6));
        assert_eq!(indent_after(PROFILE, 6), Some(8));
        assert_eq!(indent_after(PROFILE, 7), Some(8));
    }

    #[test]
    fn enter_after_a_bare_note_keeps_its_indent_as_after_a_comment() {
        let text = "state:\n  a:\n    name: A\n    read: L('X')\n    write: K('X')\n    @test holds: START\n";
        assert_eq!(indent_after(text, 7), Some(4));
        let comment = text.replace("@test", "# @test");
        assert_eq!(indent_after(&comment, 7), Some(4));
    }

    /// After an import written as a key, Enter goes to its fields' indent, where it stays until the
    /// item has every field it takes, `variants` and `exclude`, and then goes back to the list's,
    /// where completion offers the next module.
    #[test]
    fn enter_under_an_import_written_as_a_key_goes_to_its_field_then_the_list() {
        let text = "import:\n  - radio\n  - gns:\n      variants: basic\n";
        assert_eq!(indent_after(text, 3), Some(2));
        assert_eq!(indent_after(text, 4), Some(6));
        assert_eq!(indent_after(text, 5), Some(6));
        let both = format!("{text}      exclude: gns_obs\n");
        assert_eq!(indent_after(&both, 6), Some(2));
        let listed = "import:\n  - gns:\n      variants:\n        - basic\n";
        assert_eq!(indent_after(listed, 4), Some(8));
        // Its fields go 2 past its key, wherever the key sits after the dash.
        assert_eq!(indent_after("import:\n  -   gns:\n", 3), Some(8));
    }

    #[test]
    fn a_closing_brace_moves_back_2() {
        let text = format!("{PROFILE}        }}\n");
        assert_eq!(indent_closing(&text, 7), Some(6));
        assert_eq!(indent_closing(PROFILE, 3), None);
    }
}
