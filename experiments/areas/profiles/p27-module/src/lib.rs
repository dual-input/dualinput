//! p27's standalone module: does the WASM Vars API reach a cockpit component's `O:`
//! variable, as a SimConnect data definition of `O:<component path>:<name>` does (p25)?
//!
//! It runs one command each time a client writes the client data area
//! `DUALINPUT_P27_CMD`, and writes the answer to `DUALINPUT_P27_ANSWER`, so a probe
//! can name any path without a new build, since a module loads only at the sim's start.
//!
//!   CMD, 256 bytes:    u32 seq, u32 op, f64 value, name[64], path[176], each string
//!                      ending in a NUL
//!   ANSWER, 32 bytes:  u32 seq, i32 id, i32 error, u32 frame, f64 value, i32 unit, u32 0
//!
//! The ops, each on the user's aircraft:
//!   1  id = fsVarsGetOVarId(name, path)
//!   2  id = fsVarsRegisterOVar(name, path)
//!   3  fsVarsOVarGet on op 2's id, into value
//!   4  fsVarsOVarSet on op 2's id, to value
//!   5  fsVarsOVarGet on op 1's id
//!   6  fsVarsOVarSet on op 1's id
//! `error` is the call's FsVarError, or -2 when the id was negative and nothing ran.
//!
//! `L:DUALINPUT_P27_STAGE` says how far it got: 1 init began, 2 SimConnect_Open
//! succeeded, 3 the areas are made. `L:DUALINPUT_P27_FRAMES` counts frames every 30,
//! and `L:DUALINPUT_P27_EXC` counts SimConnect exceptions.

use std::ffi::{c_char, c_void};
use std::mem::size_of;
use std::ptr::{null_mut, read_unaligned};

// HANDLE is 64 bits inside a module, though pointers are 32 (read in MSFS 2024 SDK
// 1.7.3, WASM/include/MSFS/MSFS_WindowsTypes.h, as p03's module found).
type Handle = u64;

#[repr(C)]
struct Recv {
    size: u32,
    version: u32,
    id: u32,
}

#[repr(C)]
#[derive(Clone, Copy)]
struct Cmd {
    seq: u32,
    op: u32,
    value: f64,
    name: [u8; 64],
    path: [u8; 176],
}

#[repr(C)]
#[derive(Clone, Copy)]
struct Answer {
    seq: u32,
    id: i32,
    error: i32,
    frame: u32,
    value: f64,
    unit: i32,
    zero: u32,
}

const RECV_ID_EXCEPTION: u32 = 1;
const RECV_ID_CLIENT_DATA: u32 = 16;
// SIMCONNECT_RECV_CLIENT_DATA's dwData sits after SIMCONNECT_RECV and seven DWORDs.
const DATA_OFFSET: usize = 40;
const PERIOD_ON_SET: u32 = 3;
const UNUSED: u32 = u32::MAX;
const CMD_AREA: u32 = 1;
const ANSWER_AREA: u32 = 2;
const CMD_DEF: u32 = 1;
const ANSWER_DEF: u32 = 2;
const CMD_REQUEST: u32 = 1;
const USER: u32 = 0;
const SKIPPED: i32 = -2;

extern "C" {
    fn SimConnect_Open(handle: *mut Handle, name: *const c_char, hwnd: *mut c_void, user_event: u32, event: Handle, config_index: u32) -> i32;
    fn SimConnect_Close(handle: Handle) -> i32;
    fn SimConnect_CallDispatch(handle: Handle, dispatch: extern "C" fn(*const Recv, u32, *mut c_void), context: *mut c_void) -> i32;
    fn SimConnect_MapClientDataNameToID(handle: Handle, name: *const c_char, id: u32) -> i32;
    fn SimConnect_CreateClientData(handle: Handle, id: u32, size: u32, flags: u32) -> i32;
    fn SimConnect_AddToClientDataDefinition(handle: Handle, define_id: u32, offset: u32, size: u32, epsilon: f32, datum_id: u32) -> i32;
    fn SimConnect_SetClientData(handle: Handle, id: u32, define_id: u32, flags: u32, reserved: u32, size: u32, data: *const c_void) -> i32;
    fn SimConnect_RequestClientData(handle: Handle, id: u32, request_id: u32, define_id: u32, period: u32, flags: u32, origin: u32, interval: u32, limit: u32) -> i32;
    fn fsVarsGetOVarId(name: *const c_char, path: *const c_char, target: u32) -> i32;
    fn fsVarsRegisterOVar(name: *const c_char, path: *const c_char, target: u32) -> i32;
    fn fsVarsOVarGet(id: i32, unit: i32, result: *mut f64, target: u32) -> i32;
    fn fsVarsOVarSet(id: i32, unit: i32, value: f64, target: u32) -> i32;
    fn fsVarsRegisterLVar(name: *const c_char) -> i32;
    fn fsVarsLVarSet(lvar: i32, unit: i32, value: f64) -> i32;
    fn fsVarsGetUnitId(name: *const c_char) -> i32;
}

// The sim runs a module on one thread of its own, so nothing else touches these.
static mut SIM: Handle = 0;
static mut FRAMES: u32 = 0;
static mut EXCEPTIONS: u32 = 0;

unsafe fn report(name: &std::ffi::CStr, value: f64) {
    let lvar = fsVarsRegisterLVar(name.as_ptr());
    fsVarsLVarSet(lvar, fsVarsGetUnitId(c"number".as_ptr()), value);
}

// A NUL always ends the copy, since the client may fill the whole field.
fn c_string(field: &[u8]) -> Vec<u8> {
    let end = field.iter().position(|&b| b == 0).unwrap_or(field.len());
    let mut s = field[..end].to_vec();
    s.push(0);
    s
}

unsafe fn run(cmd: &Cmd) -> Answer {
    let name = c_string(&cmd.name);
    let path = c_string(&cmd.path);
    let (name, path) = (name.as_ptr() as *const c_char, path.as_ptr() as *const c_char);
    let unit = fsVarsGetUnitId(c"number".as_ptr());
    let mut answer = Answer { seq: cmd.seq, id: -1, error: SKIPPED, frame: FRAMES, value: cmd.value, unit, zero: 0 };
    answer.id = match cmd.op {
        1 | 5 | 6 => fsVarsGetOVarId(name, path, USER),
        _ => fsVarsRegisterOVar(name, path, USER),
    };
    if answer.id < 0 {
        return answer;
    }
    match cmd.op {
        3 | 5 => {
            let mut value = f64::NAN;
            answer.error = fsVarsOVarGet(answer.id, unit, &mut value, USER);
            answer.value = value;
        }
        4 | 6 => answer.error = fsVarsOVarSet(answer.id, unit, cmd.value, USER),
        _ => answer.error = 0,
    }
    answer
}

extern "C" fn dispatch(recv: *const Recv, _size: u32, _context: *mut c_void) {
    unsafe {
        match (*recv).id {
            RECV_ID_EXCEPTION => {
                EXCEPTIONS += 1;
                report(c"DUALINPUT_P27_EXC", EXCEPTIONS as f64);
            }
            RECV_ID_CLIENT_DATA if (*recv).size as usize >= DATA_OFFSET + size_of::<Cmd>() => {
                let request = read_unaligned((recv as *const u8).add(12) as *const u32);
                if request != CMD_REQUEST {
                    return;
                }
                let cmd: Cmd = read_unaligned((recv as *const u8).add(DATA_OFFSET) as *const Cmd);
                if cmd.op == 0 {
                    return;
                }
                let answer = run(&cmd);
                SimConnect_SetClientData(SIM, ANSWER_AREA, ANSWER_DEF, 0, 0, size_of::<Answer>() as u32, (&answer as *const Answer).cast());
            }
            _ => {}
        }
    }
}

#[no_mangle]
pub extern "C" fn module_init() {
    unsafe {
        report(c"DUALINPUT_P27_STAGE", 1.0);
        if SimConnect_Open(&raw mut SIM, c"DUALINPUT P27 module".as_ptr(), null_mut(), 0, 0, 0) != 0 {
            SIM = 0;
            return;
        }
        report(c"DUALINPUT_P27_STAGE", 2.0);
        SimConnect_MapClientDataNameToID(SIM, c"DUALINPUT_P27_CMD".as_ptr(), CMD_AREA);
        SimConnect_CreateClientData(SIM, CMD_AREA, size_of::<Cmd>() as u32, 0);
        SimConnect_AddToClientDataDefinition(SIM, CMD_DEF, 0, size_of::<Cmd>() as u32, 0.0, UNUSED);
        SimConnect_MapClientDataNameToID(SIM, c"DUALINPUT_P27_ANSWER".as_ptr(), ANSWER_AREA);
        SimConnect_CreateClientData(SIM, ANSWER_AREA, size_of::<Answer>() as u32, 0);
        SimConnect_AddToClientDataDefinition(SIM, ANSWER_DEF, 0, size_of::<Answer>() as u32, 0.0, UNUSED);
        SimConnect_RequestClientData(SIM, CMD_AREA, CMD_REQUEST, CMD_DEF, PERIOD_ON_SET, 0, 0, 0, 0);
        report(c"DUALINPUT_P27_STAGE", 3.0);
        SimConnect_CallDispatch(SIM, dispatch, null_mut());
    }
}

#[no_mangle]
pub extern "C" fn Update_StandAlone(_delta: f32) {
    unsafe {
        FRAMES = FRAMES.wrapping_add(1);
        if FRAMES % 30 == 0 {
            report(c"DUALINPUT_P27_FRAMES", FRAMES as f64);
        }
        if SIM != 0 {
            SimConnect_CallDispatch(SIM, dispatch, null_mut());
        }
    }
}

#[no_mangle]
pub extern "C" fn module_deinit() {
    unsafe {
        if SIM != 0 {
            SimConnect_Close(SIM);
            SIM = 0;
        }
    }
}
