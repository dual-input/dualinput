//! A file's keys and list items, where each sits and what it holds, for a reader outside the
//! language that needs places in a file mid-edit, whose YAML may not parse, as the extension's code
//! lenses do (record/areas/profiles/04-the-extension-in-the-sim.md, "Starting one").

use crate::Pos;
use crate::outline::{self, Head, Item};

/// A key or a list item, as the outline reads it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Key {
    /// Its key's text, a list item's that's a key among them, as `gns-430` in `- gns-430:`; none
    /// for any other list item.
    pub key: Option<String>,
    /// Whether it's a list item, `- value` or `- key:`.
    pub item: bool,
    /// Where its key starts, or a list item's dash.
    pub at: Pos,
    /// Its value, when it's written on its key's line.
    pub value: Option<Value>,
    /// What it holds on the lines below it.
    pub children: Vec<Key>,
}

/// A value written on its key's line.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Value {
    pub at: Pos,
    /// The text a scalar holds, its quotes taken off, or none for a block's header, a list or a
    /// map in brackets, or a quote that doesn't close on its line.
    pub text: Option<String>,
    /// The texts of a list in brackets' items, their quotes taken off, or none for any other value.
    pub items: Option<Vec<String>>,
}

/// A file's top-level keys and list items. A line that's neither, such as a key half typed, is
/// left out, so the key it would have been has nothing until its `:` is typed.
pub fn keys(text: &str) -> Vec<Key> {
    of(&outline::parse(text).items)
}

fn of(items: &[Item]) -> Vec<Key> {
    items
        .iter()
        .filter(|item| !matches!(item.head, Head::Text(_)))
        .map(|item| Key {
            key: item.key(),
            item: item.is_list_item(),
            at: Pos::new(item.line + 1, item.indent + 1),
            value: item.value().map(|v| Value {
                at: Pos::new(item.line + 1, v.column + 1),
                text: v.text(),
                items: outline::flow_items(&v.raw).map(|items| {
                    items
                        .into_iter()
                        .map(|i| outline::unquote(&i).unwrap_or(i))
                        .collect()
                }),
            }),
            children: of(&item.children),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_key_half_typed_is_left_out_and_the_keys_after_it_keep_their_places() {
        let text = "state:\n  batt\n  beacon:\n    variants: ['a', b]\n    write: |\n      x\n";
        let state = &keys(text)[0];
        assert_eq!(state.children.len(), 1, "the half-typed key is no key");
        let beacon = &state.children[0];
        assert_eq!(
            (beacon.key.as_deref(), beacon.at),
            (Some("beacon"), Pos::new(3, 3))
        );
        let only = beacon.children[0].value.as_ref().expect("a value");
        assert_eq!(only.at, Pos::new(4, 15));
        assert_eq!(only.items, Some(vec!["a".to_string(), "b".to_string()]));
        let write = beacon.children[1].value.as_ref().expect("a header");
        assert_eq!((write.text.as_deref(), &write.items), (None, &None));
    }

    #[test]
    fn a_list_items_have_no_key_and_a_scalar_its_text() {
        let found = keys("displays:\n  - A\n  - 'B|Index=1'\n");
        let items: Vec<(Option<&str>, Option<&str>)> = found[0]
            .children
            .iter()
            .map(|c| {
                (
                    c.key.as_deref(),
                    c.value.as_ref().and_then(|v| v.text.as_deref()),
                )
            })
            .collect();
        assert_eq!(items, [(None, Some("A")), (None, Some("B|Index=1"))]);
    }

    #[test]
    fn a_list_item_written_as_a_key_has_its_key_and_its_fields() {
        let found = keys("import:\n  - radio\n  - gns:\n      variants: [basic]\n  - L('A: b')\n");
        let items: Vec<(Option<&str>, bool, usize)> = found[0]
            .children
            .iter()
            .map(|c| (c.key.as_deref(), c.item, c.children.len()))
            .collect();
        assert_eq!(
            items,
            [(None, true, 0), (Some("gns"), true, 1), (None, true, 0)],
            "a name call holding a colon stays a value"
        );
        assert_eq!(found[0].children[1].at, Pos::new(3, 3));
        assert!(!found[0].item);
        // A colon in an item's comment makes no key of the item.
        let commented = keys("import:\n  - radio   # TODO: check\n  - gns:  # see: x\n");
        let items: Vec<(Option<&str>, Option<&str>)> = commented[0]
            .children
            .iter()
            .map(|c| {
                let text = c.value.as_ref().and_then(|v| v.text.as_deref());
                (c.key.as_deref(), text)
            })
            .collect();
        assert_eq!(items, [(None, Some("radio")), (Some("gns"), None)]);
    }
}
