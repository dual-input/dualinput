use messages::module::slots::EventsSlot;
use messages::module::{EVENTS, KeyValue, RoutineId, SimEvent, slot_events};

use crate::{Frame, Routine, Wants};

/// The platform's routine that makes the events a profile names from code in the sim, for
/// whichever features act through sim variables: `H:` events, presets, and `K:` events, which
/// `key_code` spells. Only code in the sim can fire an `H:` event or call a preset: the SDK
/// documents no SimConnect route to an `H:` event, and `SimConnect_SetInputEvent` takes only the
/// names `SimConnect_EnumerateInputEvents` lists, which holds no presets
/// (record/areas/sync/log.md, "Writes to input events go through our WASM module, since
/// SimConnect's list has none of their presets").
///
/// The routine host carries them out once every routine's frame has run, in the order they were
/// fed, so a write function's `H:`, `B:`, and `K:` actions keep their call order. Each feed is
/// carried out once, since a `_Toggle` preset fired twice puts the switch back.
#[derive(Default)]
pub struct Events {
    due: Vec<SimEvent>,
}

/// A profile's `K:` event as calculator code, which our module runs, so an aircraft gets it as
/// its own cockpit's code sends it. The code takes the event's values from its stack, the first
/// value pushed last, and a count before the name for more than one, so `COVER_SET` with 2 and 1
/// is `1 2 (>K:2:COVER_SET)`, as the C172's pitot cover runs it. That cover ignored the same
/// values sent through SimConnect (measured on MSFS 2024, 2026-11-27,
/// record/areas/profiles/log.md, "The C172's pitot cover takes `K:COVER_SET` from calculator
/// code and not through SimConnect, and flips only when its preset gets 1, so `B()` takes a value
/// of its own").
///
/// A component's name goes as the code's `'BUS_1_To_AVIONICS_BUS_1'_n`, from which the sim takes
/// the component's index as it runs the code, as the C172's avionics switch sends its line
/// (record/areas/profiles/01-format-and-delivery.md, the note of stage 25c).
pub fn key_code(name: &str, values: &[KeyValue]) -> String {
    let mut code: Vec<String> = values
        .iter()
        .rev()
        .map(|v| match v {
            KeyValue::Number(n) => n.to_string(),
            KeyValue::Named(name) => format!("'{name}'_n"),
        })
        .collect();
    code.push(match values.len() {
        0 | 1 => format!("(>K:{name})"),
        count => format!("(>K:{count}:{name})"),
    });
    code.join(" ")
}

impl Routine for Events {
    const ID: RoutineId = EVENTS;
    const FEED_ONCE: bool = true;
    type Slot = EventsSlot;
    type Report = ();

    fn on_slot(&mut self, slot: &EventsSlot) {
        self.due.extend(slot_events(slot));
    }

    fn frame(&mut self, _: &Frame, want: &mut Wants) {
        for event in self.due.drain(..) {
            match event {
                SimEvent::H(name) => want.fire_h(&name),
                SimEvent::Preset { name, value } => want.call_preset(&name, value),
                SimEvent::Key { name, values } => want.fire_key(&name, &values),
            }
        }
    }
}
