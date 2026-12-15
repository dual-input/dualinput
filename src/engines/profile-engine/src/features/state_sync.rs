//! State sync's module: the `checklist` block, whatever every pilot should do before they start
//! flying, for the best experience of the aircraft
//! (record/areas/profiles/01-format-and-delivery.md's note of 2026-12-15).
//!
//! The entries state sync reads, in `state`, are the format's own, and the checker reads them.

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::blocks::{Field, Table, field, profile_only};
use crate::bundle::{Out, scalar, scope_lines};
use crate::check::{Checker, is_entry_key};
use crate::features::{self, Module};
use crate::levels::Schema;
use crate::tree::{Key, Kind, Node};
use crate::variants::Scope;

pub(crate) const MODULE: Module = Module {
    blocks: &[field(
        "checklist",
        1,
        "What every pilot should do before they start flying, as items of the preflight checklist, by each item's key",
    )],
    state_fields: &[],
    event_fields: &[],
    check_block,
    check_field,
    emit_block,
    emit_fields,
    items: |_| ITEM,
    listed: |_| &[],
    schema,
};

/// The fields of one checklist item.
const ITEM: &[Field] = &[
    field(
        "name",
        1,
        "What the item is about, such as a switch, a setting, or an app, at the start of its row on the preflight checklist",
    )
    .with_required(),
    field(
        "value",
        1,
        "What it should be, at the end of its row, in quotes when it's a number, as '30'",
    )
    .with_required(),
    field(
        "description",
        1,
        "How to do it, or why, which the preflight checklist shows under the name",
    ),
    profile_only(
        "variants",
        1,
        "The variant IDs the item applies to, and -<id> for one it leaves out",
    ),
];

/// State sync's blocks of a profile.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Blocks {
    /// The profile's items, then its modules', each file's in its own order.
    pub checklist: Vec<ChecklistItem>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ChecklistItem {
    pub key: String,
    pub name: String,
    /// As its author wrote it, such as `29.90`, so it's text even when it reads as a number.
    pub value: String,
    pub description: Option<String>,
    /// Where it applies: its own `variants`, or in a module, those of the imports that bring the
    /// module.
    pub variants: Scope,
}

impl Blocks {
    pub(crate) fn resolve(&self, carried: &[String]) -> Blocks {
        Blocks {
            checklist: self
                .checklist
                .iter()
                .filter(|i| i.variants.applies(carried))
                .cloned()
                .collect(),
        }
    }
}

fn check_block(c: &mut Checker, _: &Key, node: &Node) {
    let Some(items) = c.map(node, "`checklist`") else {
        return;
    };
    for (key, value) in items {
        if !is_entry_key(&key.text) {
            c.error(
                &key.at,
                "key-form",
                format!(
                    "`{}` is a checklist item's key, so it's lowercase snake_case starting with a letter, as `map_page`",
                    key.text
                ),
            );
            continue;
        }
        if c.key_taken(
            key,
            "a checklist item's key",
            ("a checklist item", "item"),
            Table::Item("checklist"),
        ) {
            continue;
        }
        // YAML refuses a key repeated in one file, so a repeat here is in another of the
        // profile's files.
        if let Some(first) = c.checklist_at.get(&key.text) {
            let message = format!(
                "`{}` is on the checklist twice, first in {} at line {}, and an item's key is unique across the profile and its modules",
                key.text, first.file, first.line
            );
            c.error(&key.at, "key-twice", message);
            continue;
        }
        c.checklist_at.insert(key.text.clone(), key.at.clone());
        if let Some(item) = item(c, key, value) {
            c.profile.features.state_sync.checklist.push(item);
        }
    }
}

fn item(c: &mut Checker, key: &Key, node: &Node) -> Option<ChecklistItem> {
    let fields = c.map(node, "A checklist item")?;
    let module = c.in_module();
    let (mut name, mut value, mut description) = (None, None, None);
    // A module can't hold `variants`, so its items apply where its imports do.
    let mut variants = c.scope().clone();
    let mut given = Vec::new();
    for (k, v) in fields {
        let Some(field) = c.field(ITEM, k, module, "field of a checklist item") else {
            continue;
        };
        given.push(field.key);
        match field.key {
            "name" => name = c.text(v, "`name`"),
            "value" => value = shown(c, v),
            "description" => description = c.text(v, "`description`"),
            "variants" => variants = c.variant_scope(v),
            _ => unreachable!("every field of a checklist item is read above"),
        }
    }
    let missing: Vec<String> = ITEM
        .iter()
        .filter(|f| f.required && !given.contains(&f.key))
        .map(|f| format!("`{}`", f.key))
        .collect();
    if !missing.is_empty() {
        c.error(
            &key.at,
            "required",
            format!("`{}` needs {}", key.text, missing.join(" and ")),
        );
    }
    Some(ChecklistItem {
        key: key.text.clone(),
        name: name?,
        value: value?,
        description,
        variants,
    })
}

/// An item's `value`. YAML reads a plain `29.90` as a number, which would show as 29.9, and a
/// plain `true` as a boolean, so either asks for quotes rather than showing pilots something the
/// author didn't write.
fn shown(c: &mut Checker, node: &Node) -> Option<String> {
    if matches!(node.kind, Kind::Number(_) | Kind::Bool(_)) {
        c.error(
            &node.at,
            "type",
            format!(
                "`value` is text, and YAML reads this as {}: put it in single quotes, as '30'",
                node.what()
            ),
        );
        return None;
    }
    c.text(node, "`value`")
}

fn check_field(_: &mut Checker, _: &Key, _: &Node, _: &mut features::EntryFields) {
    unreachable!("state sync's fields of an entry are the format's own")
}

fn emit_block(_: &str, blocks: &features::Blocks, out: &mut Out) {
    let checklist = &blocks.state_sync.checklist;
    if checklist.is_empty() {
        return;
    }
    out.line(0, "checklist:");
    for i in checklist {
        out.line(1, &format!("{}:", scalar(&i.key)));
        out.line(2, &format!("name: {}", scalar(&i.name)));
        out.line(2, &format!("value: {}", scalar(&i.value)));
        if let Some(d) = &i.description {
            out.line(2, &format!("description: {}", scalar(d)));
        }
        scope_lines(out, &i.variants);
    }
}

fn emit_fields(_: &features::EntryFields, _: &mut Out) {}

fn schema(_: &str, file: Schema) -> Value {
    let mut props = serde_json::Map::new();
    for f in ITEM
        .iter()
        .filter(|f| !(file == Schema::Module && f.profile_only))
    {
        let mut v = match f.key {
            "variants" => {
                json!({ "anyOf": [{ "type": "string" }, { "type": "array", "items": { "type": "string" } }] })
            }
            _ => json!({ "type": "string" }),
        };
        if let Value::Object(o) = &mut v {
            o.insert("description".into(), json!(f.about));
        }
        props.insert(f.key.into(), v);
    }
    let required: Vec<&str> = ITEM.iter().filter(|f| f.required).map(|f| f.key).collect();
    let mut keys = crate::levels::not_taken(Table::Item("checklist"));
    keys["pattern"] = json!("^[a-z][a-z0-9_]*$");
    json!({
        "type": "object",
        "propertyNames": keys,
        "additionalProperties": {
            "type": "object",
            "additionalProperties": false,
            "required": required,
            "properties": props,
        },
    })
}
