//! Pointer sync's module: the `displays` block, the instruments pointer sync plays presses into,
//! by the identifiers our FS Copilot fork's `pointer:` took
//! (record/areas/profiles/01-format-and-delivery.md, "Displays").

use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::blocks::{Field, field, profile_only};
use crate::bundle::{Out, VARIANTS, scalar, variant_item_text};
use crate::check::Checker;
use crate::features::{self, Module};
use crate::format::Resolved;
use crate::tree::{Key, Node};
use crate::variants::applies;

pub(crate) const MODULE: Module = Module {
    blocks: &[field(
        "displays",
        1,
        "The instruments pointer sync plays presses into: an identifier, for every instrument that carries it, or a full key, identifier|query, for one",
    )],
    state_fields: &[],
    event_fields: &[],
    check_block,
    check_field,
    emit_block,
    emit_fields,
    items: |_| &[],
    listed: |_| ITEM,
    // levels.rs writes `displays`' schema from `ITEM`, as it writes `import`'s.
    schema: |_, _| json!({}),
};

/// The fields of a display written as a key, as `- AS530:` with `variants:` below it.
const ITEM: &[Field] = &[profile_only(
    "variants",
    1,
    "The variant IDs the display applies to, and -<id> for one it leaves out",
)];

/// Pointer sync's blocks of a profile.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Blocks {
    /// Each display, the profile's first, then its modules'. A display named twice is two items,
    /// one for each list, since it applies wherever either does, and one list can't always say
    /// that.
    pub displays: Vec<Display>,
}

/// One display, by its identifier or its full key.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Display {
    pub key: String,
    /// Its `variants`, as written, or in a module, those of one import that brings the module;
    /// none for every variant.
    pub variants: Vec<String>,
}

impl Blocks {
    /// The displays an aircraft that carries the variants `carried` has, each key once.
    pub(crate) fn resolve(&self, carried: &[String]) -> Blocks {
        let mut displays: Vec<Display> = Vec::new();
        for d in self
            .displays
            .iter()
            .filter(|d| applies(&d.variants, carried))
        {
            if !displays.iter().any(|had| had.key == d.key) {
                displays.push(d.clone());
            }
        }
        Blocks { displays }
    }
}

/// The displays the loaded profile names.
pub fn displays(profile: &Resolved) -> Vec<&str> {
    profile
        .features
        .pointer_sync
        .displays
        .iter()
        .map(|d| d.key.as_str())
        .collect()
}

fn check_block(c: &mut Checker, _: &Key, node: &Node) {
    let scope = c.scope().clone();
    for item in c.listed(node, ITEM, "Each display") {
        // A module's display applies where the imports that bring the module do, so it takes
        // one item for each of their lists.
        let lists = if !item.variants.is_empty() || scope.is_every() {
            vec![item.variants]
        } else {
            scope.lists().to_vec()
        };
        let displays = &mut c.profile.features.pointer_sync.displays;
        for variants in lists {
            let display = Display {
                key: item.name.clone(),
                variants,
            };
            if !displays.contains(&display) {
                displays.push(display);
            }
        }
    }
}

fn check_field(_: &mut Checker, _: &Key, _: &Node, _: &mut features::EntryFields) {
    unreachable!("pointer sync adds no field to an entry")
}

fn emit_block(_: &str, blocks: &features::Blocks, out: &mut Out) {
    let displays = &blocks.pointer_sync.displays;
    if displays.is_empty() {
        return;
    }
    out.line(0, "displays:");
    for d in displays {
        if d.variants.is_empty() {
            out.line(1, &format!("- {}", scalar(&d.key)));
            continue;
        }
        out.line(1, &format!("- {}:", scalar(&d.key)));
        out.line(3, &format!("{VARIANTS}:"));
        for item in &d.variants {
            out.line(4, &format!("- {}", variant_item_text(item)));
        }
    }
}

fn emit_fields(_: &features::EntryFields, _: &mut Out) {}
