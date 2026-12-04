//! Pointer sync's module: the `displays` block, the instruments pointer sync plays presses into,
//! by the identifiers our FS Copilot fork's `pointer:` took
//! (record/areas/profiles/01-format-and-delivery.md, "Displays").

use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::blocks::{Field, field, profile_only};
use crate::bundle::{Out, VARIANTS, scalar};
use crate::check::{Checker, either};
use crate::features::{self, Module};
use crate::format::Resolved;
use crate::tree::{Key, Node};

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
    schema: |_| json!({}),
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
    /// Each display, the profile's first, then its modules'.
    pub displays: Vec<Display>,
}

/// One display, by its identifier or its full key.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Display {
    pub key: String,
    /// The variants it applies to, as plain IDs, or every variant when empty: its own `variants`
    /// expanded, or in a module, the variants of the imports that bring the module. A bundle
    /// writes it as `only`.
    pub only: Vec<String>,
}

impl Blocks {
    /// The displays one variant has.
    pub(crate) fn resolve(&self, variant: &str) -> Blocks {
        Blocks {
            displays: self
                .displays
                .iter()
                .filter(|d| d.only.is_empty() || d.only.iter().any(|o| o == variant))
                .cloned()
                .collect(),
        }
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
    let scope = c.scope().to_vec();
    for item in c.listed(node, ITEM, "Each display") {
        let only = if item.variants.is_empty() {
            scope.clone()
        } else {
            item.variants
        };
        // A module's displays join its profile's, and one named twice is one display, which
        // applies wherever either does.
        let displays = &mut c.profile.features.pointer_sync.displays;
        match displays.iter_mut().find(|d| d.key == item.name) {
            Some(d) => d.only = either(&d.only, &only),
            None => displays.push(Display {
                key: item.name,
                only,
            }),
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
        if d.only.is_empty() {
            out.line(1, &format!("- {}", scalar(&d.key)));
            continue;
        }
        out.line(1, &format!("- {}:", scalar(&d.key)));
        out.line(3, &format!("{VARIANTS}:"));
        for id in &d.only {
            out.line(4, &format!("- {}", scalar(id)));
        }
    }
}

fn emit_fields(_: &features::EntryFields, _: &mut Out) {}
