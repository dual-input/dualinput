//! The pilot's aircraft and the objects in the sim, as the routine host reaches them through
//! the sim's Vars and Events APIs, and the freeze through the module's own SimConnect
//! connection (record/areas/core/03-sim-seam-and-wasm-module.md, "Wants and the sim's APIs").

use std::ffi::{CStr, CString, c_void};
use std::ptr;
use std::sync::atomic::{AtomicBool, Ordering};

use messages::module::slots::CameraRead;
use routine_host::{Flag, Ids, Key, KeyValue, Named, Sim, Space, key_code};

use crate::vars;

use crate::bindings::{
    FS_OBJECT_ID_USER_AIRCRAFT, FS_VAR_ERROR_NONE, FS_VAR_UPDATE_OP_REMOVE, FS_VAR_UPDATE_OP_RESET,
    FsAVarId, FsCameraData, FsEventId, FsObjectId, FsUnitId, FsVarParamArray,
    FsVarParamTypeInteger, FsVarParamVariant, FsVarParamVariant__bindgen_ty_1, FsVarTypeFlags,
    FsVarUpdateOp, HANDLE, KEY_AXIS_AILERONS_SET, KEY_AXIS_ELEVATOR_SET, KEY_AXIS_LEFT_BRAKE_SET,
    KEY_AXIS_RIGHT_BRAKE_SET, KEY_AXIS_RUDDER_SET, SIMCONNECT_EVENT_FLAG_GROUPID_IS_PRIORITY,
    SIMCONNECT_GROUP_PRIORITY_HIGHEST, SIMCONNECT_OBJECT_ID_USER_AIRCRAFT,
    SimConnect_MapClientEventToSimEvent, SimConnect_TransmitClientEvent, execute_calculator_code,
    fsCameraGet, fsEventsTriggerKeyEvent, fsVarsAVarGet, fsVarsGetAVarId, fsVarsGetUnitId,
    fsVarsRegisterVarsStatusUpdateHandler, fsVarsUnregisterVarsStatusUpdateHandler,
};

/// The client event each flag's `_SET` event takes on the module's own connection, and the
/// event's name. The connection maps no other client event, so one added there takes the next
/// ID, 3.
fn freeze_event(flag: Flag) -> (u32, &'static CStr) {
    match flag {
        Flag::LatitudeLongitude => (0, c"FREEZE_LATITUDE_LONGITUDE_SET"),
        Flag::Altitude => (1, c"FREEZE_ALTITUDE_SET"),
        Flag::Attitude => (2, c"FREEZE_ATTITUDE_SET"),
    }
}

/// Set when the sim removes or resets variables, which fsc-editor's module heard on an
/// aircraft change (measured on MSFS 2024, 2026-08-27, fsc-editor,
/// `docs/sim-vars/build/v1-log.md`, "2026-08-27 — The typed variable API works, and the sim
/// announces invalidation"). The next read then looks every ID up again, rather than trust
/// one the sim may have dropped.
static FORGET: AtomicBool = AtomicBool::new(false);

/// The sim's handler for the status of its variables.
unsafe extern "C" fn on_vars_status(
    _: FsVarTypeFlags,
    operation: FsVarUpdateOp,
    _: FsObjectId,
    _: *mut c_void,
) {
    if operation == FS_VAR_UPDATE_OP_REMOVE || operation == FS_VAR_UPDATE_OP_RESET {
        FORGET.store(true, Ordering::Relaxed);
    }
}

/// Starts hearing the sim's removes and resets of its variables.
pub(crate) fn listen() {
    // SAFETY: the handler reads nothing through its pointer, which is null. `true` is the
    // header's default for its last parameter, `bUseObjIdSpecialValue`.
    unsafe { fsVarsRegisterVarsStatusUpdateHandler(Some(on_vars_status), ptr::null_mut(), true) };
}

pub(crate) fn stop_listening() {
    // SAFETY: as in `listen`, with the same handler and arguments.
    unsafe { fsVarsUnregisterVarsStatusUpdateHandler(Some(on_vars_status), ptr::null_mut(), true) };
}

/// The IDs the sim gave the freeze's variables and their unit.
struct FreezeIds {
    bool_unit: FsUnitId,
    latitude_longitude: FsAVarId,
    altitude: FsAVarId,
    attitude: FsAVarId,
}

impl FreezeIds {
    /// Each ID from the sim, or None while any is missing, so the next read asks again.
    fn look_up() -> Option<FreezeIds> {
        // SAFETY: the sim reads each name, which outlives its call.
        let ids = unsafe {
            FreezeIds {
                bool_unit: fsVarsGetUnitId(c"bool".as_ptr()),
                latitude_longitude: fsVarsGetAVarId(c"IS LATITUDE LONGITUDE FREEZE ON".as_ptr()),
                altitude: fsVarsGetAVarId(c"IS ALTITUDE FREEZE ON".as_ptr()),
                attitude: fsVarsGetAVarId(c"IS ATTITUDE FREEZE ON".as_ptr()),
            }
        };
        let all = [
            ids.bool_unit,
            ids.latitude_longitude,
            ids.altitude,
            ids.attitude,
        ];
        all.iter().all(|&id| id >= 0).then_some(ids)
    }

    fn of(&self, flag: Flag) -> FsAVarId {
        match flag {
            Flag::LatitudeLongitude => self.latitude_longitude,
            Flag::Altitude => self.altitude,
            Flag::Attitude => self.attitude,
        }
    }
}

/// The pilot's aircraft and the objects in the sim, with the IDs the sim gave the freeze's
/// variables, looked up once and kept until the sim removes or resets its variables.
pub(crate) struct Aircraft {
    ids: Option<FreezeIds>,
    /// The module's own SimConnect connection, which sends the freeze's events.
    connection: HANDLE,
}

/// Whether `name` can go into calculator code as an event's name. A name that could close the
/// code's parenthesis or add a word to it is no event's, so it fires nothing. The brackets are
/// in the set because the C172 Classic's KR87 names its input events with a literal `[UID]`, as
/// `AS87_FREQUENCY_MHZ_[UID]`, and calculator code called their presets by those names (measured
/// on MSFS 2024, 2026-12-02, record/areas/profiles/log.md, "Calculator code calls the presets of
/// the C172 Classic's `[UID]` input events, so our module sends their names").
/// `sent_name_problem` in src/engines/profile-engine/src/names.rs refuses each event's name this
/// refuses, at load and as a write function runs, so change both together.
fn plain(name: &str) -> bool {
    !name.is_empty()
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.' | ':' | '[' | ']'))
}

/// Runs calculator code that gives no result.
fn calculate(code: &str) {
    let Ok(code) = CString::new(code) else {
        return;
    };
    // SAFETY: the sim reads the code, which outlives the call, and writes no result, since
    // each result's pointer is null.
    unsafe {
        execute_calculator_code(
            code.as_ptr(),
            ptr::null_mut(),
            ptr::null_mut(),
            ptr::null_mut(),
        )
    };
}

impl Aircraft {
    /// Maps the freeze's events on `connection`, the module's own, which stays open as long as
    /// the aircraft is used.
    pub(crate) fn new(connection: HANDLE) -> Aircraft {
        for flag in [Flag::LatitudeLongitude, Flag::Altitude, Flag::Attitude] {
            let (event, name) = freeze_event(flag);
            // SAFETY: SimConnect reads the name, which outlives the call.
            unsafe { SimConnect_MapClientEventToSimEvent(connection, event, name.as_ptr()) };
        }
        Aircraft {
            ids: None,
            connection,
        }
    }

    fn ids(&mut self) -> Option<&FreezeIds> {
        if self.ids.is_none() {
            self.ids = FreezeIds::look_up();
        }
        self.ids.as_ref()
    }
}

impl Sim for Aircraft {
    /// The routine host asks once a frame, before any routine runs, so the freeze's IDs go
    /// at the same time as the host's own.
    fn reset(&mut self) -> bool {
        let reset = FORGET.swap(false, Ordering::Relaxed);
        if reset {
            self.ids = None;
        }
        reset
    }

    /// Fires the `H:` event as calculator code, `(>H:name)`, since the Events API's
    /// `fsEventsHEventCall` returned `FS_EVENTS_ERROR_FAIL` and reached no cockpit panel, while
    /// calculator code reached every one (measured on MSFS 2024, 2026-11-10,
    /// record/areas/sync/log.md).
    fn fire_h(&mut self, name: &str) {
        if plain(name) {
            calculate(&format!("(>H:{name})"));
        }
    }

    /// Calls a preset as calculator code, with its value first when it takes one, as in
    /// `90 (>B:INSTRUMENT_Heading_Bug_Set)`. Called through the Vars API's `fsVarsBVarCall`
    /// with a value, a preset took that value and then jammed: no later call, and not the
    /// pilot's own knob, moved its control until the flight loaded again, while calculator
    /// code took every value (measured on MSFS 2024, 2026-11-17, record/areas/sync/log.md,
    /// "`fsVarsBVarCall` with a value jams the input event for the rest of the flight, and
    /// calculator code from our module doesn't"). A value calculator code can't spell, such as
    /// NaN, calls nothing.
    fn call_preset(&mut self, name: &str, value: Option<f64>) {
        if !plain(name) {
            return;
        }
        match value {
            None => calculate(&format!("(>B:{name})")),
            Some(value) if value.is_finite() => calculate(&format!("{value} (>B:{name})")),
            Some(_) => {}
        }
    }

    /// Fires the `K:` event as calculator code, which `key_code` in the routine host spells, as
    /// a cockpit's own code fires it. The C172's covers ignored `K:COVER_SET` sent through
    /// SimConnect and took the same values as calculator code (measured on MSFS 2024,
    /// 2026-11-27, record/areas/profiles/log.md, "The C172's pitot cover takes `K:COVER_SET` from
    /// calculator code and not through SimConnect, and flips only when its preset gets 1, so
    /// `B()` takes a value of its own"). A component's name among the values goes into the code
    /// in quotes, so one that isn't plain fires nothing, as an event's name that isn't does.
    fn fire_key(&mut self, name: &str, values: &[KeyValue]) {
        let named_plain = values.iter().all(|v| match v {
            KeyValue::Named(n) => plain(n),
            KeyValue::Number(_) => true,
        });
        if plain(name) && named_plain {
            calculate(&key_code(name, values));
        }
    }

    /// Sends the event with its value as an integer, the type SimConnect sends an event's
    /// value as. The Events API's integer is unsigned, so a negative value goes as its two's
    /// complement, as SimConnect's `DWORD` carries one.
    fn key(&mut self, key: Key, value: i32) {
        let event = match key {
            Key::AxisAilerons => KEY_AXIS_AILERONS_SET,
            Key::AxisElevator => KEY_AXIS_ELEVATOR_SET,
            Key::AxisRudder => KEY_AXIS_RUDDER_SET,
            Key::AxisLeftBrake => KEY_AXIS_LEFT_BRAKE_SET,
            Key::AxisRightBrake => KEY_AXIS_RIGHT_BRAKE_SET,
        };
        let mut param = FsVarParamVariant {
            type_: FsVarParamTypeInteger,
            __bindgen_anon_1: FsVarParamVariant__bindgen_ty_1 {
                intValue: value as u32,
            },
        };
        let params = FsVarParamArray {
            size: 1,
            array: &mut param,
        };
        // SAFETY: the sim reads the one value, which outlives the call.
        unsafe { fsEventsTriggerKeyEvent(event as FsEventId, params) };
    }

    /// The camera through the Camera API, whose `FsCameraData` carries the same angles as
    /// `SimConnect_CameraGet`'s answer: the pitch in `pbh.p`, the yaw in `pbh.b`, and the roll
    /// in `pbh.h` (measured on MSFS 2024, 2026-11-17, record/areas/avatars/log.md, "Inside our
    /// module, before the routines write, a following machine's camera reads at the eye in every
    /// referential"). Its `fov` passes through as `SimConnect_CameraGet`'s view's height in
    /// radians, which is unverified for this API.
    fn camera(&mut self, referential: u32) -> Option<CameraRead> {
        let referential_id = i32::try_from(referential).ok()?;
        // SAFETY: FsCameraData holds numbers alone, which zeros fill.
        let mut data: FsCameraData = unsafe { std::mem::zeroed() };
        // SAFETY: the sim writes into `data`, which outlives the call.
        if !unsafe { fsCameraGet(referential_id, &mut data) } {
            return None;
        }
        // The struct is packed, so each value is copied out before it's used.
        let (x, y, z) = (data.position.x, data.position.y, data.position.z);
        let (pitch, yaw, roll) = (data.pbh.p, data.pbh.b, data.pbh.h);
        Some(CameraRead {
            position: [x, y, z],
            fov: data.fov,
            pitch: pitch as f32,
            yaw: yaw as f32,
            roll: roll as f32,
            referential,
        })
    }

    fn look_up(&mut self, object: u32, named: &Named) -> Option<Ids> {
        vars::look_up(object, named)
    }

    fn get(&mut self, object: u32, space: Space, ids: Ids) -> Option<f64> {
        vars::get(object, space, ids)
    }

    fn set(&mut self, object: u32, space: Space, ids: Ids, value: f64) {
        vars::set(object, space, ids, value);
    }

    /// A flag the sim can't read counts as off, so while a routine wants the freeze, the
    /// routine host sends it each frame rather than never sending it.
    fn frozen(&mut self, flag: Flag) -> bool {
        let Some(ids) = self.ids() else {
            return false;
        };
        let mut value = 0.0;
        let none = FsVarParamArray {
            size: 0,
            array: ptr::null_mut(),
        };
        // SAFETY: the sim writes the value into `value`, which outlives the call, and reads
        // no parameter, since `none` holds none.
        let error = unsafe {
            fsVarsAVarGet(
                ids.of(flag),
                ids.bool_unit,
                none,
                &mut value,
                FS_OBJECT_ID_USER_AIRCRAFT,
            )
        };
        error == FS_VAR_ERROR_NONE && value != 0.0
    }

    /// Sends the flag's `_SET` event to the pilot's aircraft, with 1 to turn it on or 0 to turn
    /// it off. A pilot on foot must stay free to walk while the aircraft holds still, and the
    /// Events API's `fsEventsTriggerKeyEvent` names no object. From it, preflight's freeze held
    /// the pilot's avatar still at a cold-and-dark start and left the aircraft's flags off
    /// (measured on MSFS 2024, 2026-12-05, record/areas/avatars/log.md, "Preflight's freeze
    /// held the pilot's avatar on foot, and with no model or seats to read, a pilot who sat down
    /// stayed a figure on foot"). So the event goes through the module's own connection to
    /// `SIMCONNECT_OBJECT_ID_USER_AIRCRAFT`, which `SimConnect.h` names the pilot's aircraft,
    /// apart from the avatar's own ID. That the sim then freezes the aircraft and leaves a pilot
    /// on foot free to walk is unverified until a walkaround under the freeze.
    fn set_frozen(&mut self, flag: Flag, on: bool) {
        // SAFETY: the call takes only numbers.
        unsafe {
            SimConnect_TransmitClientEvent(
                self.connection,
                SIMCONNECT_OBJECT_ID_USER_AIRCRAFT,
                freeze_event(flag).0,
                u32::from(on),
                SIMCONNECT_GROUP_PRIORITY_HIGHEST,
                SIMCONNECT_EVENT_FLAG_GROUPID_IS_PRIORITY,
            )
        };
    }
}
