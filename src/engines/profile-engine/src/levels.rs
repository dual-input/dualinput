//! Each level's files: its JSON Schema, which an editor's YAML support completes a profile's
//! fields from, and its declarations, the whole world a profile's scripts are type-checked
//! against. The builder's `levels` command writes them into `levels/<n>/`, where they're
//! committed, and a release freezes them (record/areas/profiles/02-units.md, "Levels").

use serde_json::{Map, Value, json};

use crate::blocks::{self, Field, Table};
use crate::features::{self, Module};
use crate::names::Allowed;

/// Each part of the declarations, with the level it came in at.
///
/// TypeScript checks with `noLib`, so these are the scripts' whole world. Level 1's first part
/// is the JavaScript the sandbox runs, which tools/javascript-types.ts generates from
/// TypeScript's own libraries and the globals javascript/sandbox.json lists, so a script that
/// names something the sandbox lacks, such as `Date` or `Math.random`, fails its type check
/// (record/areas/architecture/02-code-map.md, "One loop").
///
/// `PRELUDE` in src/engines/sync-engine/src/script.rs defines at run time what the second part
/// declares, so change both together.
const DECLARATIONS: &[(u32, &str)] = &[
    (1, include_str!("../javascript/javascript.d.ts")),
    (
        1,
        r#"// Names, which say what something in the sim is, and never act.
interface Variable {
  readonly __name: "variable";
}
interface Event {
  readonly __name: "event";
}
/** An event whose values say what a write sends, so write() takes no value: a K: event with `value` among them, or a B() with its own. */
interface ValueEvent {
  readonly __name: "value-event";
}
/** A variable with the value a write sets it to after its unit, so write() takes no other. */
interface ValueVariable {
  readonly __name: "value-variable";
}
interface Value {
  readonly __name: "value";
}
/** In a name's values, the place the written value goes. */
declare const value: Value;

/** An L: variable, in its unit, Number when left out. */
declare function L(name: string, unit?: Unit): Variable;
/** An L: variable in its default unit, Number, with the value a write sets it to. */
declare function L(name: string, value: number | Value): ValueVariable;
/** An L: variable in its unit, with the value a write sets it to. */
declare function L(name: string, unit: Unit, value: number | string | Value): ValueVariable;
/** A Z: variable, which the SDK also calls L:1:, one for each instance of an aircraft, in its unit, Number when left out. */
declare function Z(name: string, unit?: Unit): Variable;
/** A Z: variable in its default unit, Number, with the value a write sets it to. */
declare function Z(name: string, value: number | Value): ValueVariable;
/** A Z: variable in its unit, with the value a write sets it to. */
declare function Z(name: string, unit: Unit, value: number | string | Value): ValueVariable;
/**
 * An O: variable, a cockpit component's own: the component's path from Dev Mode's behaviors debugger, then `:` and the variable's name, as O('CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar'), in its unit, Number when left out. Leave off any `@alias`.
 *
 * In a flight, Dual Input checks that the path names a component of the aircraft. It can't check that the path reaches the button itself rather than a component above it, or that the component has the variable: either reads 0, and a write to it moves nothing in the cockpit. A press's value is its template's: 1 where the animation reads `100 (O:_ButtonAnimVar) *`, and 100 where it reads `(O:_ButtonAnimVar)`. A variable where the component only keeps a control's state, as the C172's flaps keep the handle's position in HANDLING_Flaps_Position, reads the state, but a write to it moved nothing; move such a control through its B:, K:, or L: name.
 */
declare function O(name: string, unit?: Unit): Variable;
/** An O: variable in its default unit, Number, with the value a write sets it to. */
declare function O(name: string, value: number | Value): ValueVariable;
/** An O: variable in its unit, with the value a write sets it to. */
declare function O(name: string, unit: Unit, value: number | string | Value): ValueVariable;
/** An A: variable, with its index in the name, in its unit. */
declare function A(name: string, unit: Unit): Variable;
/** An A: variable in its unit, with the value a write sets it to. */
declare function A(name: string, unit: Unit, value: number | string | Value): ValueVariable;
/** An input event. */
declare function B(name: string): Event;
/** An input event's preset, with the value a write of it sends, as B('UNKNOWN_COVER_PITOT_Set', 1). */
declare function B(name: string, value: number | Value): ValueEvent;
/** A K: event, with its values in the order the SDK gives them, a text among them being a component's name, as K('ELECTRICAL_LINE_CONNECTION_SET', 'BUS_1_To_AVIONICS_BUS_1'); a write puts its value where `value` stands, or after them. */
declare function K(name: string, ...values: (number | string)[]): Event;
declare function K(name: string, ...values: (number | string | Value)[]): ValueEvent;
/** An H: event. */
declare function H(name: string): Event;

/** The spacing of a repeated write's actions, or a wait's length. */
type Pace = "1 frame" | `${number} frames` | `${number}ms`;

// Each step of a chain offers only the call that means something after it, so a completion
// shows what comes next: every() spaces the repeats of one action, so it comes after repeat().
/** The one action write() hands the engine, which repeat() can send more than once. */
interface Write {
  /** Sends the action this many times, at the aircraft's pace. */
  repeat(times: number): RepeatedWrite;
}
/** An action sent the times repeat() gave, which every() can space out. */
interface RepeatedWrite {
  /** Sets the spacing between this write's actions, in place of the aircraft's pace. */
  every(pace: Pace): void;
}

/** Hands the engine one action: a variable set to the value. */
declare function write(target: Variable, value: number | string): Write;
/** Hands the engine one action: the name's values, then the value, or the value alone. */
declare function write(target: Event, value?: number | string): Write;
/** Hands the engine one action: the name's values, with the function's own value where `value` stands. */
declare function write(target: ValueEvent | ValueVariable): Write;

/** In a state entry's function, says what the entry will read once its writes land, where the sim reads back another value than the one written, as one it rounds; called at most once a run. */
declare function expect(reading: number | string): void;

/**
 * Sends the writes after it this long after the writes before it, as for a button held between its push and its release, for the cockpit's animation and sound.
 *
 * Avoid it where you can: while it waits, every other cockpit change from the crew waits behind it, so where the cockpit acts on an event of its own for the press, as a long press's, write that event instead. The function doesn't pause, so `state` after a wait still reads the cockpit as it was when the function ran. A wait with no write after it does nothing.
 */
declare function wait(pace: Pace): void;
"#,
    ),
];

pub fn declarations(level: u32) -> String {
    let mut parts: Vec<String> = DECLARATIONS
        .iter()
        .filter(|(at, _)| *at <= level)
        .map(|(_, text)| text.to_string())
        .collect();
    if level >= 1 {
        parts.push(unit_type());
    }
    parts.join("\n")
}

/// `Unit`, the type of a variable's unit, from units.txt: each unit's spelling, so TypeScript
/// completes them inside a write function, and any other text, since the sim may read a unit
/// the SDK names nowhere (src/engines/profile-engine/src/units.rs says why).
fn unit_type() -> String {
    let spellings: Vec<String> = crate::units::units()
        .iter()
        .map(|u| format!("  | \"{}\"", u.spelling))
        .collect();
    format!(
        "/** A variable's unit: one the SDK lists, or any other text the sim reads. */\ntype Unit =\n{}\n  | (string & {{}});\n",
        spellings.join("\n")
    )
}

/// Which file a schema is for. An editor picks one by the file's folder, as the builder takes a
/// file in `profiles/aircraft/` as a profile and one it imports as a module, so a module's schema
/// leaves out what only a profile holds (record/areas/profiles/02-units.md, "Levels").
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Schema {
    Profile,
    Module,
}

impl Schema {
    /// The schema's file in `levels/<n>/`.
    pub fn file_name(self) -> &'static str {
        match self {
            Schema::Profile => "profile.json",
            Schema::Module => "module.json",
        }
    }
}

/// The level's JSON Schema for one kind of file, from the format's tables, as pretty JSON with a
/// final line break. It requires the fields the tables mark required, takes in each field the
/// kinds of name the checker takes there, and leaves to the checker the checks that depend on
/// another field, such as `wrap: true` needing `range`.
/// A schema for an item's keys that refuses each key of the format's own that the checker refuses
/// there, as `blocks::taken_keys` gives them for `item`.
pub(crate) fn not_taken(item: Table) -> Value {
    let keys: Vec<&str> = blocks::taken_keys(item).iter().map(|(k, _)| *k).collect();
    json!({ "not": { "enum": keys } })
}

pub fn schema(level: u32, file: Schema) -> String {
    let module = file == Schema::Module;
    let kept = |f: &&Field| f.level <= level && !(module && f.profile_only);
    let fields = |table: &[Field], each: &dyn Fn(&Field) -> Value| -> Map<String, Value> {
        table
            .iter()
            .filter(kept)
            .map(|f| {
                let mut v = each(f);
                if let Value::Object(o) = &mut v {
                    o.insert("description".into(), json!(f.about));
                }
                (f.key.to_string(), v)
            })
            .collect()
    };
    let required = |table: &[Field]| -> Vec<&str> {
        table
            .iter()
            .filter(kept)
            .filter(|f| f.required)
            .map(|f| f.key)
            .collect()
    };
    let object = |props: Map<String, Value>, required: &[&str]| {
        let mut o = json!({ "type": "object", "additionalProperties": false, "properties": props });
        if !required.is_empty() {
            o["required"] = json!(required);
        }
        o
    };
    // A name made by one of the calls the checker's rule takes there.
    let name = |allowed: Allowed| {
        let calls: Vec<&str> = allowed.calls().iter().map(|c| c.word()).collect();
        json!({ "type": "string", "pattern": format!(r"^\s*({})\s*\(.*\)\s*$", calls.join("|")) })
    };
    let event_name = name(Allowed::Event);
    let variable_name = name(Allowed::Variable);
    let ignored = name(Allowed::Ignore);
    let name_or_names = json!({ "anyOf": [ignored, { "type": "array", "items": ignored }] });
    let text_or_texts = json!({ "anyOf": [{ "type": "string" }, { "type": "array", "items": { "type": "string" } }] });
    let range =
        json!({ "type": "array", "items": { "type": "number" }, "minItems": 2, "maxItems": 2 });
    // `Pace::parse` in format.rs reads the same spellings, so change both together.
    let pace = json!({ "type": "string", "pattern": r"^\s*0*[1-9][0-9]*\s*(frame|frames|ms)\s*$" });
    let steps = object(
        fields(blocks::STEPS, &|f| match f.key {
            "inc" | "dec" => event_name.clone(),
            "step" => json!({ "type": "number", "exclusiveMinimum": 0 }),
            "wrap" => json!({ "type": "boolean" }),
            "range" => range.clone(),
            "pace" => pace.clone(),
            _ => json!({}),
        }),
        &required(blocks::STEPS),
    );
    let toggle = object(
        fields(blocks::TOGGLE, &|_| event_name.clone()),
        &required(blocks::TOGGLE),
    );
    let mut count = object(
        fields(blocks::COUNT, &|f| match f.key {
            "step" => json!({ "type": "number", "exclusiveMinimum": 0 }),
            "wrap" => json!({ "type": "boolean" }),
            "range" => range.clone(),
            "count" => variable_name.clone(),
            _ => event_name.clone(),
        }),
        &required(blocks::COUNT),
    );
    count["anyOf"] = json!(["inc", "dec", "set", "count"].map(|f| json!({ "required": [f] })));
    // A state entry's write is a name, a function, or `none`, or a map that toggles or steps; an
    // event entry's is a name or a function alone, since an event has no value of the cockpit's
    // to compare or step from.
    let state_write = json!({ "anyOf": [{ "type": "string" }, toggle, steps] });
    let event_write = json!({ "type": "string", "not": { "pattern": r"^\s*none\s*$" } });
    // A block that lists names, `import` or `displays`: one name, or a list of names and of list
    // items written as a key with the fields `item` holds below it, as `- gns-430:` with
    // `variants:`.
    // In a module, which holds none of those fields, a keyed item has nothing below it.
    let listed = |item: &[Field]| {
        let held = object(
            fields(item, &|f| match f.key {
                "variants" | "exclude" => text_or_texts.clone(),
                _ => json!({}),
            }),
            &[],
        );
        let keyed = json!({
            "type": "object",
            "minProperties": 1,
            "maxProperties": 1,
            "additionalProperties": { "anyOf": [{ "type": "null" }, held] },
        });
        let name = json!({ "type": "string" });
        json!({ "anyOf": [name, { "type": "array", "items": { "anyOf": [name, keyed] } }] })
    };
    // Each feature's blocks or fields of one kind, `of` picking which, after the format's own.
    let with_features = |own: Map<String, Value>, of: fn(&Module) -> &'static [Field]| {
        let mut all = own;
        for m in features::MODULES {
            all.extend(fields(of(m), &|f| match (m.listed)(f.key) {
                [] => (m.schema)(f.key),
                item => listed(item),
            }));
        }
        all
    };
    let entry = |table: &[Field], of: fn(&Module) -> &'static [Field], event: bool| {
        object(
            with_features(
                fields(table, &|f| match f.key {
                    "name" | "notes" => json!({ "type": "string" }),
                    "on" => name(Allowed::On),
                    "read" => json!({ "anyOf": [name(Allowed::Read), count.clone()] }),
                    "write" if event => event_write.clone(),
                    "write" => state_write.clone(),
                    "tolerance" => json!({ "type": "number", "exclusiveMinimum": 0 }),
                    "default" => json!({ "type": "number" }),
                    "owner" => json!({ "enum": f.words }),
                    "variants" => text_or_texts.clone(),
                    "ignore" => name_or_names.clone(),
                    _ => json!({}),
                }),
                of,
            ),
            &required(table),
        )
    };
    // Each entry is one kind or the other: a state entry requires `read`, an event entry `on`,
    // and neither takes the other's, so an entry matches exactly one.
    let mut entry_keys = not_taken(Table::StateEntry);
    entry_keys["pattern"] = json!("^[a-z][a-z0-9_]*$");
    let entries = json!({
        "type": "object",
        "propertyNames": entry_keys,
        "additionalProperties": { "oneOf": [
            entry(blocks::STATE_ENTRY, |m| m.state_fields, false),
            entry(blocks::EVENT_ENTRY, |m| m.event_fields, true),
        ] },
    });
    let aircraft = object(
        fields(blocks::AIRCRAFT, &|f| match f.key {
            "variants" => json!({
                "type": "object",
                "minProperties": 1,
                "propertyNames": not_taken(Table::Aircraft),
                "additionalProperties": text_or_texts.clone(),
            }),
            _ => pace.clone(),
        }),
        &required(blocks::AIRCRAFT),
    );
    // A module holds no top-level block that's required, since each is a profile's alone.
    let top = object(
        with_features(
            fields(blocks::TOP, &|f| match f.key {
                "maker" | "name" | "authors" => json!({ "type": "string" }),
                "status" => json!({ "enum": f.words }),
                "aircraft" => aircraft.clone(),
                "import" => listed(blocks::IMPORT_ITEM),
                "state" => entries.clone(),
                _ => json!({}),
            }),
            |m| m.blocks,
        ),
        &required(blocks::TOP),
    );
    let what = match file {
        Schema::Profile => "profile",
        Schema::Module => "module",
    };
    let mut schema = json!({
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "title": format!("A Dual Input {what}, at level {level} of the format"),
    });
    if let (Value::Object(s), Value::Object(t)) = (&mut schema, top) {
        s.extend(t);
    }
    let mut text = serde_json::to_string_pretty(&schema).expect("a schema should encode");
    text.push('\n');
    text
}
