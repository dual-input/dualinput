//! What the core and our WASM module trade through the sim's client data areas, the slots:
//! each routine's slot, which the core writes and the module reads, and each routine's report
//! slot and the module's status slot, which the module writes and the core reads
//! (record/areas/core/03-sim-seam-and-wasm-module.md, "Its slots").
//!
//! The module reads a slot in place, as the bytes of a `#[repr(C)]` struct, so the slots'
//! structs live in files named `slots.rs`, which build.rs hashes into `SLOTS_HASH`. A module
//! from another build then ignores a feed whose header carries another hash, rather than
//! reading its bytes as a struct laid out differently.

pub mod slots;

use bytemuck::{Pod, Zeroable};
use slots::{EVENT_BYTES, EventsSlot};

/// The name of the module's status slot.
pub const STATUS: &str = "DUALINPUT_MODULE_STATUS";

/// A routine, by the name its slot carries, such as `HOLD` for `DUALINPUT_ROUTINE_HOLD`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct RoutineId {
    pub name: &'static str,
    /// Whether it asks the routine host to freeze the aircraft. A module that stopped can't
    /// lift that freeze, so the core lifts it when the last such routine ends
    /// (record/areas/architecture/log.md, 2026-10-23).
    pub freezes: bool,
}

impl RoutineId {
    /// The client data area the core writes the routine's feeds into. `routineWrites` in
    /// tools/bench/cores.ts builds the same name, so change both together.
    pub fn slot(self) -> String {
        format!("DUALINPUT_ROUTINE_{}", self.name)
    }

    /// The client data area the module writes the routine's reports into, which only the
    /// module can write. `REPORT_PREFIX` in src/engines/stand-in-sim/src/lib.rs names the
    /// same prefix, so change both together.
    pub fn report_slot(self) -> String {
        format!("DUALINPUT_REPORT_{}", self.name)
    }
}

/// Preflight's routine, which holds the pilot's aircraft frozen.
pub const HOLD: RoutineId = RoutineId {
    name: "HOLD",
    freezes: true,
};

/// The platform's routine that reads the camera each frame while a feature subscribes to it.
pub const CAMERA: RoutineId = RoutineId {
    name: "CAMERA",
    freezes: false,
};

/// The platform's routine that makes the events only code in the sim can, or that an aircraft
/// takes only from there, for whichever features act through sim variables: `H:` events, the
/// HTML events; input events' presets; and a profile's `K:` events.
pub const EVENTS: RoutineId = RoutineId {
    name: "EVENTS",
    freezes: false,
};

/// One event `Events` makes in the sim, in call order.
#[derive(Clone, Debug, PartialEq)]
pub enum SimEvent {
    /// An `H:` event, its name with no `H:`, as an instrument receives it: the L-1011's engineer
    /// panel answers `onInteractionEvent("FUEL")` for `H:FUEL` (read in inibuilds-aircraft-l1011
    /// 1.0.8, html_ui/Pages/VCockpit/Instruments/L1011_COCKPIT/ENGINEER_PANEL/L1011_ENGINEER_PANEL.js).
    H(String),
    /// An input event's preset, its name with no `B:`, with the value `_Set` takes.
    Preset { name: String, value: Option<f64> },
    /// A `K:` event, its name with no `K:`, with its values in the event's order.
    Key { name: String, values: Vec<KeyValue> },
}

/// One of a `K:` event's values: an integer, as SimConnect's `DWORD` carries one, or the name of
/// one of the aircraft's components, such as an electrical line, which the sim turns into the
/// component's index as it runs the event's calculator code, as the C172's avionics switch sends
/// `'BUS_1_To_AVIONICS_BUS_1'_n` (record/areas/profiles/01-format-and-delivery.md, the note of
/// stage 25c). `component_name_problem` in src/engines/profile-engine/src/names.rs lets a name
/// hold only letters, digits, and `_`, so it never holds the slot's `,` or the code's `'`, and
/// the two change together.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum KeyValue {
    Number(i64),
    Named(String),
}

impl KeyValue {
    /// The value as the slot writes it: a number as itself, and a name in quotes, as `'BUS_1'`.
    fn text(&self) -> String {
        match self {
            KeyValue::Number(n) => n.to_string(),
            KeyValue::Named(name) => format!("'{name}'"),
        }
    }

    fn read(text: &str) -> Option<KeyValue> {
        match text.strip_prefix('\'').and_then(|t| t.strip_suffix('\'')) {
            Some(name) => Some(KeyValue::Named(name.to_string())),
            None => text.parse().ok().map(KeyValue::Number),
        }
    }
}

impl SimEvent {
    /// How the event is written into a slot, with no 0 byte.
    fn text(&self) -> String {
        match self {
            SimEvent::H(name) => format!("H{name}"),
            SimEvent::Preset { name, value: None } => format!("B{name}"),
            SimEvent::Preset {
                name,
                value: Some(value),
            } => format!("B{name}={value}"),
            SimEvent::Key { name, values } if values.is_empty() => format!("K{name}"),
            SimEvent::Key { name, values } => {
                let values: Vec<String> = values.iter().map(KeyValue::text).collect();
                format!("K{name}={}", values.join(","))
            }
        }
    }

    /// The event a slot's text holds, a preset's or a `K:` event's name ending at the first `=`.
    /// Such a name holding one would read as a shorter name with a value, so `sent_name_problem`
    /// in src/engines/profile-engine/src/names.rs keeps `=` out of every name a profile sends,
    /// and the two change together.
    fn read(text: &str) -> Option<SimEvent> {
        match text.split_at_checked(1)? {
            ("H", name) => Some(SimEvent::H(name.to_string())),
            ("B", rest) => Some(match rest.split_once('=') {
                Some((name, value)) => SimEvent::Preset {
                    name: name.to_string(),
                    value: Some(value.parse().ok()?),
                },
                None => SimEvent::Preset {
                    name: rest.to_string(),
                    value: None,
                },
            }),
            ("K", rest) => Some(match rest.split_once('=') {
                Some((name, values)) => SimEvent::Key {
                    name: name.to_string(),
                    values: values
                        .split(',')
                        .map(KeyValue::read)
                        .collect::<Option<_>>()?,
                },
                None => SimEvent::Key {
                    name: rest.to_string(),
                    values: Vec::new(),
                },
            }),
            _ => None,
        }
    }
}

/// `events` as the slots they take, each batch in call order, since a batch longer than one slot
/// goes in several feeds.
pub fn event_slots(events: &[SimEvent]) -> Vec<EventsSlot> {
    let mut slots = Vec::new();
    let mut slot: EventsSlot = Zeroable::zeroed();
    let mut used = 0;
    for event in events {
        let text = event.text();
        let bytes = text.as_bytes();
        if used + bytes.len() + 1 > EVENT_BYTES && used > 0 {
            slots.push(std::mem::replace(&mut slot, Zeroable::zeroed()));
            used = 0;
        }
        let Some(place) = slot.names.get_mut(used..used + bytes.len()) else {
            continue;
        };
        place.copy_from_slice(bytes);
        used += bytes.len() + 1;
        slot.count += 1;
    }
    if slot.count > 0 {
        slots.push(slot);
    }
    slots
}

/// The events one slot holds, in call order. A name that doesn't read is left out, which only a
/// feed from another build could hold, and a slots hash keeps those out.
pub fn slot_events(slot: &EventsSlot) -> Vec<SimEvent> {
    slot.names
        .split(|&b| b == 0)
        .take(usize::from(slot.count))
        .filter_map(|text| SimEvent::read(std::str::from_utf8(text).ok()?))
        .collect()
}

/// The camera's referentials `Camera` reads, which `SimConnect.h` numbers in
/// `SIMCONNECT_POSITION_REFERENTIAL` and `MSFS_Camera.h` in `FsPositionReferential` alike
/// (read in MSFS 2024 SDK 1.8.1): the aircraft's frame, and the world's.
pub const REFERENTIAL_SIMOBJECT: u32 = 1;
pub const REFERENTIAL_WORLD: u32 = 2;

/// What the module writes into its status slot once a second. Its layout never changes,
/// so a core reads the status of a module from any build, and can say which build it is.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Pod, Zeroable)]
#[repr(C)]
pub struct ModuleStatus {
    /// The module's count of seconds since it started, which stops when the module does.
    pub counter: u64,
    /// The `SLOTS_HASH` of the module's build.
    pub slots_hash: u64,
    /// The module's `VERSION`, padded with zero bytes.
    pub version: [u8; 16],
}

impl ModuleStatus {
    pub fn new(counter: u64, slots_hash: u64, version: &str) -> ModuleStatus {
        let mut padded = [0; 16];
        for (to, from) in padded.iter_mut().zip(version.bytes()) {
            *to = from;
        }
        ModuleStatus {
            counter,
            slots_hash,
            version: padded,
        }
    }

    /// The module's version, as the text it wrote.
    pub fn version(&self) -> String {
        let text = self.version.split(|&b| b == 0).next().unwrap_or_default();
        String::from_utf8_lossy(text).into_owned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_batch_reads_back_in_call_order() {
        let events = vec![
            SimEvent::H("FUEL".into()),
            SimEvent::Preset {
                name: "ELECTRICAL_Battery_1_Toggle".into(),
                value: None,
            },
            SimEvent::Key {
                name: "COVER_SET".into(),
                values: vec![KeyValue::Number(2), KeyValue::Number(1)],
            },
            SimEvent::Preset {
                name: "INSTRUMENT_ALTIMETER_1_Set".into(),
                value: Some(16_272.5),
            },
            SimEvent::Key {
                name: "ELEVATOR_TRIM_SET".into(),
                values: vec![KeyValue::Number(-16_383)],
            },
            SimEvent::Key {
                name: "ELECTRICAL_LINE_CONNECTION_SET".into(),
                values: vec![
                    KeyValue::Named("BUS_1_To_AVIONICS_BUS_1".into()),
                    KeyValue::Number(1),
                ],
            },
            SimEvent::Key {
                name: "TOGGLE_EXTERNAL_POWER".into(),
                values: Vec::new(),
            },
        ];
        let slots = event_slots(&events);
        assert_eq!(slots.len(), 1);
        assert_eq!(slot_events(&slots[0]), events);
    }

    #[test]
    fn a_batch_longer_than_a_slot_goes_in_several_in_order() {
        let events: Vec<SimEvent> = (0..2_000)
            .map(|i| SimEvent::H(format!("EVENT_{i}")))
            .collect();
        let slots = event_slots(&events);
        assert!(slots.len() > 1);
        let back: Vec<SimEvent> = slots.iter().flat_map(slot_events).collect();
        assert_eq!(back, events);
    }

    #[test]
    fn a_name_too_long_for_a_slot_is_left_out_and_the_rest_go() {
        let events = vec![
            SimEvent::H("X".repeat(EVENT_BYTES + 1)),
            SimEvent::H("FUEL".into()),
        ];
        let back: Vec<SimEvent> = event_slots(&events).iter().flat_map(slot_events).collect();
        assert_eq!(back, [SimEvent::H("FUEL".into())]);
    }
}
