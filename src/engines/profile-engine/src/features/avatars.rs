//! Avatars' module: the `seats` block, where each seated figure sits, and the `location` and
//! `deadband` fields of an entry, where the figure's hand reaches for a change no click made
//! (record/areas/profiles/01-format-and-delivery.md, "Seats" and "State entries").

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::blocks::{Field, Table, field, profile_only};
use crate::bundle::{Out, scalar, variant_lines};
use crate::check::Checker;
use crate::features::{self, Module};
use crate::levels::Schema;
use crate::tree::{Key, Kind, Node};
use crate::variants::applies;

pub(crate) const MODULE: Module = Module {
    blocks: &[profile_only(
        "seats",
        1,
        "Where each seated figure sits, by the seat's key",
    )],
    state_fields: &[
        profile_only(
            "location",
            1,
            "Where the control is, [x, y, z] in meters from the aircraft's reference point, x left, y up, z forward, or a map from variant ID to a point, for the figure's hand",
        ),
        field(
            "deadband",
            1,
            "With a location, the smallest change of the entry's number, in its own units, that brings the hand",
        ),
    ],
    event_fields: &[profile_only(
        "location",
        1,
        "Where the control is, [x, y, z] in meters from the aircraft's reference point, or a map from variant ID to a point, for the figure's hand",
    )],
    check_block,
    check_field,
    emit_block,
    emit_fields,
    items: |_| SEAT,
    listed: |_| &[],
    schema,
};

/// The fields of one seat.
const SEAT: &[Field] = &[
    profile_only("name", 1, "The seat's name, which a pilot reads").with_required(),
    profile_only(
        "hip",
        1,
        "Where the figure's hip sits, [x, y, z] in meters from the aircraft's reference point",
    )
    .with_required(),
    profile_only(
        "knees",
        1,
        "Where the knees are, [up, forward] in meters from the hip, in the seat's own frame",
    )
    .with_required(),
    profile_only(
        "feet",
        1,
        "Where the feet are, [up, forward] in meters from the hip, in the seat's own frame",
    )
    .with_required(),
    profile_only(
        "eye",
        1,
        "Where the eyes are, [up, forward] in meters from the hip, in the seat's own frame",
    )
    .with_required(),
    profile_only(
        "facing",
        1,
        "Which way the seat faces, in degrees from the nose, positive to the right, 0 unless given",
    ),
    profile_only(
        "take_radius",
        1,
        "How near its eye the camera takes the seat, in meters, 0.4 unless given",
    ),
    profile_only(
        "variants",
        1,
        "The variant IDs the seat applies to, and -<id> for one it leaves out",
    ),
];

/// Avatars' blocks of a profile.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Blocks {
    pub seats: Vec<Seat>,
}

/// A seat, in meters, in the frame a `location` uses.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Seat {
    /// Its ID, which a pose carries.
    pub key: String,
    pub name: String,
    pub hip: [f64; 3],
    /// `[up, forward]` from the hip, in the seat's own frame.
    pub knees: [f64; 2],
    pub feet: [f64; 2],
    pub eye: [f64; 2],
    /// Degrees from the nose, positive to the right.
    pub facing: f64,
    pub take_radius: Option<f64>,
    /// Its `variants`, as written, which apply as an entry's do; none for every variant.
    pub variants: Vec<String>,
}

/// Avatars' fields of an entry.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct EntryFields {
    pub location: Option<Location>,
    pub deadband: Option<f64>,
}

/// Where a control is: one point for every variant, or a point for each variant that has the
/// control there. An aircraft takes the point of the most specific variant it carries that the
/// map gives one, so the IFD's presets take `basic`'s point unless `ifd` has its own, and an
/// aircraft that carries none of the map's variants gets no location.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub enum Location {
    Everywhere([f64; 3]),
    ByVariant(Vec<(String, [f64; 3])>),
}

impl Location {
    /// The point an aircraft that carries the variants `carried`, the most specific first, takes,
    /// with the variant whose point it is; none for one point for every variant.
    pub fn at<S: AsRef<str>>(&self, carried: &[S]) -> Option<(Option<&str>, [f64; 3])> {
        match self {
            Location::Everywhere(p) => Some((None, *p)),
            Location::ByVariant(points) => carried.iter().find_map(|c| {
                points
                    .iter()
                    .find(|(v, _)| v == c.as_ref())
                    .map(|(v, p)| (Some(v.as_str()), *p))
            }),
        }
    }
}

impl Blocks {
    pub(crate) fn resolve(&self, carried: &[String]) -> Blocks {
        Blocks {
            seats: self
                .seats
                .iter()
                .filter(|s| applies(&s.variants, carried))
                .cloned()
                .collect(),
        }
    }
}

fn check_block(c: &mut Checker, _: &Key, node: &Node) {
    let Some(seats) = c.map(node, "`seats`") else {
        return;
    };
    for (key, value) in seats {
        if c.key_taken(
            key,
            "a seat's key",
            ("a seat", "seat"),
            Table::Item("seats"),
        ) {
            continue;
        }
        if let Some(seat) = seat(c, key, value) {
            c.profile.features.avatars.seats.push(seat);
        }
    }
}

fn seat(c: &mut Checker, key: &Key, node: &Node) -> Option<Seat> {
    let fields = c.map(node, "A seat")?;
    let mut seat = Seat {
        key: key.text.clone(),
        name: String::new(),
        hip: [0.0; 3],
        knees: [0.0; 2],
        feet: [0.0; 2],
        eye: [0.0; 2],
        facing: 0.0,
        take_radius: None,
        variants: Vec::new(),
    };
    let mut given = Vec::new();
    for (k, value) in fields {
        let Some(field) = c.field(SEAT, k, false, "field of a seat") else {
            continue;
        };
        given.push(field.key);
        match field.key {
            "name" => seat.name = c.text(value, "`name`").unwrap_or_default(),
            "hip" => seat.hip = point::<3>(c, value, "`hip`", "[x, y, z]")?,
            "knees" => seat.knees = point::<2>(c, value, "`knees`", "[up, forward]")?,
            "feet" => seat.feet = point::<2>(c, value, "`feet`", "[up, forward]")?,
            "eye" => seat.eye = point::<2>(c, value, "`eye`", "[up, forward]")?,
            "facing" => seat.facing = c.number(value, "`facing`").unwrap_or(0.0),
            "take_radius" => {
                let r = c.number(value, "`take_radius`")?;
                if r <= 0.0 {
                    c.error(
                        &value.at,
                        "type",
                        "`take_radius` is a number of meters above 0",
                    );
                    return None;
                }
                seat.take_radius = Some(r);
            }
            "variants" => seat.variants = c.variant_list(value),
            _ => unreachable!("every field of a seat is read above"),
        }
    }
    let missing: Vec<String> = SEAT
        .iter()
        .filter(|f| f.required && !given.contains(&f.key))
        .map(|f| format!("`{}`", f.key))
        .collect();
    if !missing.is_empty() {
        c.error(
            &key.at,
            "required",
            format!("The seat `{}` needs {}", key.text, missing.join(" and ")),
        );
        return None;
    }
    Some(seat)
}

/// `N` numbers, written as a list, `form` saying their order.
fn point<const N: usize>(c: &mut Checker, node: &Node, what: &str, form: &str) -> Option<[f64; N]> {
    if let Kind::Seq(items) = &node.kind
        && items.len() == N
    {
        let mut out = [0.0; N];
        for (slot, item) in out.iter_mut().zip(items) {
            let Kind::Number(n) = item.kind else {
                break;
            };
            *slot = n;
        }
        if items.iter().all(|i| matches!(i.kind, Kind::Number(_))) {
            return Some(out);
        }
    }
    c.error(
        &node.at,
        "point",
        format!("{what} is {N} numbers, {form}, in meters"),
    );
    None
}

fn check_field(c: &mut Checker, key: &Key, node: &Node, fields: &mut features::EntryFields) {
    match key.text.as_str() {
        "location" => {
            fields.avatars.location = match &node.kind {
                Kind::Map(points) => {
                    let mut by = Vec::new();
                    for (variant, point_node) in points {
                        c.variants_named
                            .push((variant.text.clone(), variant.at.clone()));
                        if let Some(p) = point::<3>(c, point_node, "A location", "[x, y, z]") {
                            by.push((variant.text.clone(), p));
                        }
                    }
                    ties(c, points);
                    Some(Location::ByVariant(by))
                }
                _ => point::<3>(c, node, "`location`", "[x, y, z]").map(Location::Everywhere),
            };
        }
        "deadband" => {
            if let Some(d) = c.number(node, "`deadband`") {
                if d < 0.0 {
                    c.error(
                        &node.at,
                        "type",
                        "`deadband` is a change of the entry's number, 0 or above",
                    );
                } else {
                    fields.avatars.deadband = Some(d);
                }
            }
        }
        _ => unreachable!("every field avatars adds to an entry is read above"),
    }
}

/// An error on each two of a `location` map's variants that one aircraft can carry with neither
/// more specific than the other, in practice two patterns. Picking one by the order of
/// `aircraft.variants` would let a reorder move a hand, and authors write that order for no
/// reason that means anything (user, 2026-12-05).
fn ties(c: &mut Checker, points: &[(Key, Node)]) {
    let named = |id: &str| points.iter().find(|(k, _)| k.text == id);
    let mut found: Vec<((String, String), (String, String))> = Vec::new();
    for w in c.witnesses() {
        let given: Vec<&(String, _, String)> = w
            .carried
            .iter()
            .filter(|(id, _, _)| named(id).is_some())
            .collect();
        let Some(&(_, kind, _)) = given.first().copied() else {
            continue;
        };
        let tied: Vec<(String, String)> = given
            .iter()
            .filter(|(_, how, _)| *how == kind)
            .map(|(id, _, path)| (id.clone(), path.clone()))
            .collect();
        for (i, a) in tied.iter().enumerate() {
            for b in &tied[i + 1..] {
                if !found.iter().any(|(x, y)| x.0 == a.0 && y.0 == b.0) {
                    found.push((a.clone(), b.clone()));
                }
            }
        }
    }
    for ((a, a_path), (b, b_path)) in found {
        let later = [&a, &b]
            .into_iter()
            .filter_map(|id| named(id))
            .max_by_key(|(k, _)| (k.at.line, k.at.column))
            .map(|(k, _)| k.at.clone());
        if let Some(at) = later {
            c.error(
                &at,
                "location-tie",
                format!(
                    "`{a}`'s `{a_path}` and `{b}`'s `{b_path}` can cover one aircraft, and neither is more specific, so neither point can win there: keep the point of one of them"
                ),
            );
        }
    }
}

fn emit_block(_: &str, blocks: &features::Blocks, out: &mut Out) {
    let seats = &blocks.avatars.seats;
    if seats.is_empty() {
        return;
    }
    out.line(0, "seats:");
    for s in seats {
        out.line(1, &format!("{}:", scalar(&s.key)));
        out.line(2, &format!("name: {}", scalar(&s.name)));
        out.line(2, &format!("hip: {}", list(&s.hip)));
        out.line(2, &format!("knees: {}", list(&s.knees)));
        out.line(2, &format!("feet: {}", list(&s.feet)));
        out.line(2, &format!("eye: {}", list(&s.eye)));
        if s.facing != 0.0 {
            out.line(2, &format!("facing: {}", s.facing));
        }
        if let Some(r) = s.take_radius {
            out.line(2, &format!("take_radius: {r}"));
        }
        variant_lines(out, 2, &s.variants);
    }
}

fn emit_fields(fields: &features::EntryFields, out: &mut Out) {
    match &fields.avatars.location {
        Some(Location::Everywhere(p)) => out.line(2, &format!("location: {}", list(p))),
        Some(Location::ByVariant(points)) => {
            out.line(2, "location:");
            for (v, p) in points {
                out.line(3, &format!("{}: {}", scalar(v), list(p)));
            }
        }
        None => {}
    }
    if let Some(d) = fields.avatars.deadband {
        out.line(2, &format!("deadband: {d}"));
    }
}

fn list(values: &[f64]) -> String {
    let items: Vec<String> = values.iter().map(|v| v.to_string()).collect();
    format!("[{}]", items.join(", "))
}

fn schema(key: &str, _: Schema) -> Value {
    let vec = |n: usize| json!({ "type": "array", "items": { "type": "number" }, "minItems": n, "maxItems": n });
    match key {
        "seats" => {
            let mut props = serde_json::Map::new();
            for f in SEAT {
                let mut v = match f.key {
                    "name" => json!({ "type": "string" }),
                    "hip" => vec(3),
                    "knees" | "feet" | "eye" => vec(2),
                    "facing" => json!({ "type": "number" }),
                    "take_radius" => json!({ "type": "number", "exclusiveMinimum": 0 }),
                    _ => {
                        json!({ "anyOf": [{ "type": "string" }, { "type": "array", "items": { "type": "string" } }] })
                    }
                };
                if let Value::Object(o) = &mut v {
                    o.insert("description".into(), json!(f.about));
                }
                props.insert(f.key.into(), v);
            }
            let required: Vec<&str> = SEAT.iter().filter(|f| f.required).map(|f| f.key).collect();
            json!({
                "type": "object",
                "propertyNames": crate::levels::not_taken(Table::Item("seats")),
                "additionalProperties": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": required,
                    "properties": props,
                },
            })
        }
        "location" => {
            json!({ "anyOf": [vec(3), { "type": "object", "additionalProperties": vec(3) }] })
        }
        "deadband" => json!({ "type": "number", "minimum": 0 }),
        _ => json!({}),
    }
}
