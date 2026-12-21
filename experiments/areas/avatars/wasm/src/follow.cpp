/*
 * crosscheck-p12-follow: writes one AI object's position every frame from
 * inside the sim, for experiments/areas/avatars/p12-wasm.mjs.
 *
 * Writes from outside the sim stuttered against a moving cockpit
 * (record/areas/avatars/log.md, 2026-10-03). Update_StandAlone runs after the
 * sim's update and before model behaviors, an Asobo developer wrote
 * (devsupport.flightsimulator.com/t/15196), so a write here sees this frame's
 * aircraft pose before the frame is drawn.
 *
 * The probe drives it through L: variables, all CROSSCHECK_P12_:
 *
 *   MODE     0 off; 1 fsVarsAVarSet at an offset from the aircraft;
 *            2 SimConnect_SetDataOnSimObject at that offset;
 *            3 fsVarsAVarSet on the seat object's own position
 *   OBJECT   the object's SimConnect ID
 *   SEAT     the seat object's SimConnect ID, for mode 3
 *   FWD, RIGHT, UP   modes 1 and 2: where to put the object, in meters from
 *                    the aircraft's reference point, turned by heading only;
 *                    mode 3: UP is meters above the seat object
 *
 *   LEAD     frames to write ahead: the aircraft's pose is carried on by LEAD
 *            times what it changed since the previous frame, position and
 *            attitude both. In p13 the module's writes sat a frame behind the
 *            drawn aircraft, and the seat object read a frame behind it too
 *            (record/areas/avatars/log.md).
 *   SIGN_PITCH, SIGN_BANK   how A:PLANE PITCH DEGREES and A:PLANE BANK DEGREES
 *            map to nose up and right wing down: +1, -1, or 0 to turn the
 *            offset by heading only, as versions before 0.4.0 did
 *   CAL_FWD, CAL_RIGHT, CAL_UP   the seat object's parked offset, for the
 *            calibration below
 *   CAL_RESET   set to 1 to restart the calibration; the module sets it to 0
 *
 * Every mode gives the object the aircraft's heading, pitch, and bank. It
 * reports back through ALIVE (every frame), FRAMES (every frame it wrote),
 * ERRORS, LAST_ERROR (an FsVarError, or 1000 + a SimConnect exception), and
 * SEAT_FWD, SEAT_RIGHT, SEAT_UP: where the seat object is from the aircraft's
 * reference point, read inside this frame, turned by heading only.
 *
 * The calibration predicts where the seat object is every frame, from its
 * parked offset turned by each of the four pairs of signs, once from this
 * frame's aircraft pose and once from the previous frame's. CAL_NOW_PP,
 * _PN, _NP, _NN and CAL_PREV_PP, ... hold each prediction's running RMS error
 * in meters, P and N for the sign of pitch then bank. The sim carries the seat
 * object through pitch and roll itself, so the pair near zero is the
 * convention, and NOW against PREV says which frame's pose the seat follows.
 *
 * From 0.5.0, for the hand sphere (CROSSCHECK_HandSphere, in this package):
 *
 *   SCALE, COLOR   copied every frame onto the object's own Z: variables,
 *            CROSSCHECK_SCALE (0 to 100) and CROSSCHECK_COLOR (0 to 3), which
 *            the sphere's model reads; Z_SCALE_READ reads the first one back
 *   MODE 4   on the cursor ray: RAY_DIST meters from the camera, through the
 *            point RAY_X, RAY_Y on the screen (-1 to 1, right and up), with
 *            the screen's width over height in RAY_ASPECT and the camera's
 *            field of view taken as vertical, or horizontal if FOV_IS_H is 1
 *   MODE 5   held where it was: on entering, the module turns the last ray
 *            point into an offset from the aircraft, puts it in FWD, RIGHT,
 *            and UP, and carries on as mode 1
 *   CAM_PITCH_SIGN, CAM_YAW_SIGN   +1 or -1, turning the camera's pitch to
 *            nose up positive and its yaw to right positive
 *
 * and it writes the camera's world pose, read inside the frame, to CAM_P,
 * CAM_B, CAM_H (FsPBH's three fields, degrees), CAM_FOV, and CAM_OK.
 *
 * From 0.6.0, a second object, for the figure's other hand:
 *
 *   OBJECT2, FWD2, RIGHT2, UP2, SCALE2, COLOR2   placed every frame as mode 1
 *            places the first object, with the same LEAD and signs, while MODE
 *            isn't 0, whatever the first object is doing
 *
 * From 0.7.0, for p60, which asks whether the sim can carry an object along by
 * the velocity it's given, so nobody has to guess how long the next frame
 * takes, as LEAD does (the figures shake in flight with the frame rate free):
 *
 *   MODE 6   carried: placed as mode 1 places it, best with LEAD 0, and given
 *            the aircraft's VELOCITY WORLD X, Y, and Z every frame
 *   CARRY_POS    1 places it every frame; 0 only on entering mode 6 and when
 *                CARRY_FIX is set to 1, which the module sets back to 0, and
 *                gives it the aircraft's attitude every frame either way
 *   CARRY_SPIN   1 adds the seat's own velocity as the aircraft turns, from
 *                how far turning moved the seat in the frame just done
 *   CARRY_TURN   1 gives it the aircraft's ROTATION VELOCITY BODY X, Y, and Z
 *   CARRY_BODY   1 gives it the aircraft's VELOCITY BODY X, Y, and Z in place of
 *                VELOCITY WORLD, with nothing for the seat's turning, as our FS
 *                Copilot work did for traffic aircraft (from 0.7.1)
 *   CARRY_TRIM   with CARRY_BODY, how much of each frame's shortfall to add to
 *                a correction kept on top of that velocity, 0 for none: for an
 *                object whose own drag slows it within each frame, such as a
 *                parachute (from 0.7.2)
 *   CARRY_ROT_H, CARRY_ROT_P, CARRY_ROT_B   with CARRY_BODY, degrees added to
 *                the heading, pitch, and bank it's given, with its velocity and
 *                turning given in its own frame as turned, to tell whether an
 *                object's drag depends on which way it faces (from 0.7.3)
 *
 * and from 0.7.3, OBJ_H, OBJ_P, and OBJ_B, the seat object's heading, pitch,
 * and bank as read inside the frame, so a turn the object doesn't keep shows.
 *
 * and in every mode it writes ERR_FWD, ERR_RIGHT, and ERR_UP, where the seat
 * object is from where FWD, RIGHT, and UP say, in meters in the aircraft's own
 * frame, turned by heading, pitch, and bank with the signs given; OBJ_VX,
 * OBJ_VY, and OBJ_VZ, the seat object's VELOCITY WORLD in feet a second, all
 * read inside the frame before anything is written; and DT, the frame's time.
 */

#include <MSFS/MSFS.h>
// DWORD and HANDLE, which SimConnect.h assumes (fsc-editor, link/src/module.cpp).
#include <MSFS/MSFS_WindowsTypes.h>
#include <MSFS/MSFS_Vars.h>
#include <MSFS/MSFS_Camera.h>
#include <SimConnect.h>
#include <cmath>
#include <cstdio>

namespace
{
const double PI      = 3.14159265358979323846;
const double RAD     = PI / 180.0;
const double EARTH_M = 6371000.0;
const double FT      = 0.3048;

const SIMCONNECT_DATA_DEFINITION_ID DEF_POS = 1;

struct Pos
{
    double lat, lon, alt, hdg, pitch, bank;
};

HANDLE h_sim = 0;

FsUnitId u_number, u_degrees, u_feet, u_fps, u_rps;
FsAVarId a_lat, a_lon, a_alt, a_hdg, a_pitch, a_bank;
FsAVarId a_vel[3], a_turn[3], a_vel_body[3];
FsLVarId l_carry_pos, l_carry_spin, l_carry_turn, l_carry_fix, l_carry_body, l_carry_trim, l_err[3], l_obj_v[3], l_dt;
FsLVarId l_carry_rot[3], l_obj_att[3];

// Where the seat object is from where it should be, forward, right, and up in meters, read this frame, and whether it was read.
double err_now[3] = {0, 0, 0};
bool   err_fresh  = false;
// CARRY_TRIM's correction, in meters a second along VELOCITY BODY X, Y, and Z: right, up, and forward.
double trim[3] = {0, 0, 0};
// A shortfall bigger than this is a jump or a new spot, not drag, and the cap keeps a wrong correction from running away.
const double TRIM_IGNORE = 0.5, TRIM_MOST = 5.0;
FsLVarId l_alive, l_mode, l_object, l_seat, l_fwd, l_right, l_up, l_frames, l_errors, l_last_error;
FsLVarId l_seat_fwd, l_seat_right, l_seat_up, l_lead;
FsLVarId l_sign_pitch, l_sign_bank, l_cal_fwd, l_cal_right, l_cal_up, l_cal_reset;
FsLVarId l_cal_now[4], l_cal_prev[4];

// The four sign pairs, pitch then bank, in the order of the CAL_ names.
const double SIGNS[4][2]  = {{1, 1}, {1, -1}, {-1, 1}, {-1, -1}};
const char*  SUFFIXES[4]  = {"PP", "PN", "NP", "NN"};
double       ms_now[4]    = {0, 0, 0, 0};
double       ms_prev[4]   = {0, 0, 0, 0};
bool         cal_started  = false;
// Each frame's squared error is mixed in at this weight: about a 2s memory
// at 30 frames a second.
const double CAL_WEIGHT = 0.02;

// The aircraft's pose in the previous frame, for the lead and the calibration.
Pos  prev{};
bool have_prev = false;

FsLVarId l_scale, l_color, l_z_scale_read, l_cam_p, l_cam_b, l_cam_h, l_cam_fov, l_cam_ok;
FsLVarId l_ray_x, l_ray_y, l_ray_dist, l_ray_aspect, l_fov_is_h, l_cam_pitch_sign, l_cam_yaw_sign;

// The object's own Z: variables, registered again when the object changes.
double   z_target = 0;
FsZVarId z_scale = -1, z_color = -1;

// The second object's L: variables and its own Z: variables.
FsLVarId l_object2, l_fwd2, l_right2, l_up2, l_scale2, l_color2;
double   z_target2 = 0;
FsZVarId z_scale2 = -1, z_color2 = -1;

// The last ray point and the aircraft pose of the same frame, for mode 5.
Pos  last_ray{}, last_ray_aircraft{};
bool have_ray  = false;
int  last_mode = 0;

double get(FsLVarId id)
{
    double v = 0;
    (void)fsVarsLVarGet(id, u_number, &v);
    return v;
}

void put(FsLVarId id, double v) { (void)fsVarsLVarSet(id, u_number, v); }

void fail(double code)
{
    put(l_errors, get(l_errors) + 1);
    put(l_last_error, code);
}

// SimConnect reports a rejected write as an exception on the next dispatch,
// not as a failed call.
void CALLBACK on_dispatch(SIMCONNECT_RECV* data, DWORD, void*)
{
    if (data->dwID == SIMCONNECT_RECV_ID_EXCEPTION)
        fail(1000.0 + static_cast<SIMCONNECT_RECV_EXCEPTION*>(data)->dwException);
}

bool read_pose(Pos& a, FsObjectId object)
{
    FsVarParamArray none;
    return fsVarsAVarGet(a_lat, u_degrees, none, &a.lat, object) == FS_VAR_ERROR_NONE &&
           fsVarsAVarGet(a_lon, u_degrees, none, &a.lon, object) == FS_VAR_ERROR_NONE &&
           fsVarsAVarGet(a_alt, u_feet, none, &a.alt, object) == FS_VAR_ERROR_NONE &&
           fsVarsAVarGet(a_hdg, u_degrees, none, &a.hdg, object) == FS_VAR_ERROR_NONE &&
           fsVarsAVarGet(a_pitch, u_degrees, none, &a.pitch, object) == FS_VAR_ERROR_NONE &&
           fsVarsAVarGet(a_bank, u_degrees, none, &a.bank, object) == FS_VAR_ERROR_NONE;
}

// The point fwd, right, and up meters from the aircraft in its own frame, as
// meters north, east, and up of its reference point: turned by heading, then
// pitch and bank with the signs given (0 leaves them out). Yaw, then pitch,
// then roll, the usual aerospace order, with nose up and right wing down
// positive once the signs are applied.
void neu(const Pos& a, double fwd, double right, double up, double sign_pitch, double sign_bank, double& north,
         double& east, double& rise)
{
    const double th = sign_pitch * a.pitch * RAD;
    const double ph = sign_bank * a.bank * RAD;
    const double ps = a.hdg * RAD;
    const double down = -up;
    // Roll about the forward axis, then pitch about the right axis, then yaw.
    const double y1 = std::cos(ph) * right - std::sin(ph) * down;
    const double z1 = std::sin(ph) * right + std::cos(ph) * down;
    const double x2 = std::cos(th) * fwd + std::sin(th) * z1;
    const double z2 = -std::sin(th) * fwd + std::cos(th) * z1;
    north = std::cos(ps) * x2 - std::sin(ps) * y1;
    east  = std::sin(ps) * x2 + std::cos(ps) * y1;
    rise  = -z2;
}

// The same point as a position.
Pos place(const Pos& a, double fwd, double right, double up, double sign_pitch, double sign_bank)
{
    double north, east, rise;
    neu(a, fwd, right, up, sign_pitch, sign_bank, north, east, rise);
    return Pos{a.lat + (north / EARTH_M) / RAD, a.lon + (east / (EARTH_M * std::cos(a.lat * RAD))) / RAD,
               a.alt + rise / FT, a.hdg, a.pitch, a.bank};
}

// The inverse of place: where p is from a, in a's own frame, forward, right,
// and up, turned back through bank, pitch, and heading.
void body_full(const Pos& a, const Pos& p, double sign_pitch, double sign_bank, double& fwd, double& right, double& up)
{
    const double north = (p.lat - a.lat) * RAD * EARTH_M;
    const double east  = (p.lon - a.lon) * RAD * EARTH_M * std::cos(a.lat * RAD);
    const double down  = -(p.alt - a.alt) * FT;
    const double th = sign_pitch * a.pitch * RAD;
    const double ph = sign_bank * a.bank * RAD;
    const double ps = a.hdg * RAD;
    // Undo the yaw, then the pitch, then the roll.
    const double x2 = std::cos(ps) * north + std::sin(ps) * east;
    const double y1 = -std::sin(ps) * north + std::cos(ps) * east;
    const double x1 = std::cos(th) * x2 - std::sin(th) * down;
    const double z1 = std::sin(th) * x2 + std::cos(th) * down;
    fwd             = x1;
    right           = std::cos(ph) * y1 + std::sin(ph) * z1;
    up              = -(-std::sin(ph) * y1 + std::cos(ph) * z1);
}

// A vector given in the frame of one attitude, as VELOCITY BODY X, Y, and Z, right, up, and forward, given in the frame of
// another: out to north, east, and down through the first, undoing body_full's turns, then in through the second as body_full
// turns a position.
void reframe(const Pos& from, const Pos& to, double sign_pitch, double sign_bank, double (&v)[3])
{
    double th = sign_pitch * from.pitch * RAD, ph = sign_bank * from.bank * RAD, ps = from.hdg * RAD;
    const double down_b = -v[1];
    const double y1     = std::cos(ph) * v[0] - std::sin(ph) * down_b;
    const double z1     = std::sin(ph) * v[0] + std::cos(ph) * down_b;
    const double x2     = std::cos(th) * v[2] + std::sin(th) * z1;
    const double down   = -std::sin(th) * v[2] + std::cos(th) * z1;
    const double north  = std::cos(ps) * x2 - std::sin(ps) * y1;
    const double east   = std::sin(ps) * x2 + std::cos(ps) * y1;
    th = sign_pitch * to.pitch * RAD, ph = sign_bank * to.bank * RAD, ps = to.hdg * RAD;
    const double x2b = std::cos(ps) * north + std::sin(ps) * east;
    const double y1b = -std::sin(ps) * north + std::cos(ps) * east;
    const double x1b = std::cos(th) * x2b - std::sin(th) * down;
    const double z1b = std::sin(th) * x2b + std::cos(th) * down;
    v[0]             = std::cos(ph) * y1b + std::sin(ph) * z1b;
    v[1]             = -(-std::sin(ph) * y1b + std::cos(ph) * z1b);
    v[2]             = x1b;
}

// Meters between two positions.
double apart(const Pos& p, const Pos& q)
{
    const double north = (q.lat - p.lat) * RAD * EARTH_M;
    const double east  = (q.lon - p.lon) * RAD * EARTH_M * std::cos(p.lat * RAD);
    const double up    = (q.alt - p.alt) * FT;
    return std::sqrt(north * north + east * east + up * up);
}

// The aircraft's pose carried on by lead times its change since prev.
Pos ahead(const Pos& a, const Pos& prev, double lead)
{
    double dh = a.hdg - prev.hdg;
    if (dh > 180) dh -= 360;
    if (dh < -180) dh += 360;
    return Pos{a.lat + (a.lat - prev.lat) * lead, a.lon + (a.lon - prev.lon) * lead, a.alt + (a.alt - prev.alt) * lead,
               a.hdg + dh * lead,                 a.pitch + (a.pitch - prev.pitch) * lead, a.bank + (a.bank - prev.bank) * lead};
}

// And its toBody: where p is from a, forward, right, and up, in meters.
void body(const Pos& a, const Pos& p, double& fwd, double& right, double& up)
{
    const double north = (p.lat - a.lat) * RAD * EARTH_M;
    const double east  = (p.lon - a.lon) * RAD * EARTH_M * std::cos(a.lat * RAD);
    const double h     = a.hdg * RAD;
    fwd                = north * std::cos(h) + east * std::sin(h);
    right              = -north * std::sin(h) + east * std::cos(h);
    up                 = (p.alt - a.alt) * FT;
}

bool write_pose(FsObjectId target, const Pos& p, bool position = true)
{
    FsVarParamArray  none;
    const FsVarError errors[] = {
        position ? fsVarsAVarSet(a_lat, u_degrees, none, p.lat, target) : FS_VAR_ERROR_NONE,
        position ? fsVarsAVarSet(a_lon, u_degrees, none, p.lon, target) : FS_VAR_ERROR_NONE,
        position ? fsVarsAVarSet(a_alt, u_feet, none, p.alt, target) : FS_VAR_ERROR_NONE,
        fsVarsAVarSet(a_hdg, u_degrees, none, p.hdg, target),
        fsVarsAVarSet(a_pitch, u_degrees, none, p.pitch, target),
        fsVarsAVarSet(a_bank, u_degrees, none, p.bank, target),
    };
    for (FsVarError e : errors)
        if (e != FS_VAR_ERROR_NONE)
        {
            fail(static_cast<double>(e));
            return false;
        }
    return true;
}

// Three of one object's values, such as VELOCITY WORLD X, Y, and Z.
bool read3(const FsAVarId (&ids)[3], FsUnitId unit, FsObjectId object, double (&v)[3])
{
    FsVarParamArray none;
    for (int i = 0; i < 3; i++)
        if (fsVarsAVarGet(ids[i], unit, none, &v[i], object) != FS_VAR_ERROR_NONE) return false;
    return true;
}

bool write3(const FsAVarId (&ids)[3], FsUnitId unit, FsObjectId object, const double (&v)[3])
{
    FsVarParamArray none;
    for (int i = 0; i < 3; i++)
    {
        const FsVarError e = fsVarsAVarSet(ids[i], unit, none, v[i], object);
        if (e != FS_VAR_ERROR_NONE)
        {
            fail(4000 + static_cast<double>(e));
            return false;
        }
    }
    return true;
}
} // namespace

extern "C" MSFS_CALLBACK void module_init(void)
{
    u_number  = fsVarsGetUnitId("number");
    u_degrees = fsVarsGetUnitId("degrees");
    u_feet    = fsVarsGetUnitId("feet");
    u_fps     = fsVarsGetUnitId("feet per second");
    u_rps     = fsVarsGetUnitId("radians per second");

    a_lat = fsVarsGetAVarId("PLANE LATITUDE");
    a_lon = fsVarsGetAVarId("PLANE LONGITUDE");
    a_alt = fsVarsGetAVarId("PLANE ALTITUDE");
    a_hdg   = fsVarsGetAVarId("PLANE HEADING DEGREES TRUE");
    a_pitch = fsVarsGetAVarId("PLANE PITCH DEGREES");
    a_bank  = fsVarsGetAVarId("PLANE BANK DEGREES");
    const char* AXES = "XYZ";
    for (int i = 0; i < 3; i++)
    {
        char name[48];
        (void)snprintf(name, sizeof(name), "VELOCITY WORLD %c", AXES[i]);
        a_vel[i] = fsVarsGetAVarId(name);
        (void)snprintf(name, sizeof(name), "ROTATION VELOCITY BODY %c", AXES[i]);
        a_turn[i] = fsVarsGetAVarId(name);
        (void)snprintf(name, sizeof(name), "VELOCITY BODY %c", AXES[i]);
        a_vel_body[i] = fsVarsGetAVarId(name);
        (void)snprintf(name, sizeof(name), "CROSSCHECK_P12_OBJ_V%c", AXES[i]);
        l_obj_v[i] = fsVarsRegisterLVar(name);
    }
    l_err[0]     = fsVarsRegisterLVar("CROSSCHECK_P12_ERR_FWD");
    l_err[1]     = fsVarsRegisterLVar("CROSSCHECK_P12_ERR_RIGHT");
    l_err[2]     = fsVarsRegisterLVar("CROSSCHECK_P12_ERR_UP");
    l_carry_rot[0] = fsVarsRegisterLVar("CROSSCHECK_P12_CARRY_ROT_H");
    l_carry_rot[1] = fsVarsRegisterLVar("CROSSCHECK_P12_CARRY_ROT_P");
    l_carry_rot[2] = fsVarsRegisterLVar("CROSSCHECK_P12_CARRY_ROT_B");
    l_obj_att[0]   = fsVarsRegisterLVar("CROSSCHECK_P12_OBJ_H");
    l_obj_att[1]   = fsVarsRegisterLVar("CROSSCHECK_P12_OBJ_P");
    l_obj_att[2]   = fsVarsRegisterLVar("CROSSCHECK_P12_OBJ_B");
    l_carry_pos  = fsVarsRegisterLVar("CROSSCHECK_P12_CARRY_POS");
    l_carry_spin = fsVarsRegisterLVar("CROSSCHECK_P12_CARRY_SPIN");
    l_carry_turn = fsVarsRegisterLVar("CROSSCHECK_P12_CARRY_TURN");
    l_carry_fix  = fsVarsRegisterLVar("CROSSCHECK_P12_CARRY_FIX");
    l_carry_body = fsVarsRegisterLVar("CROSSCHECK_P12_CARRY_BODY");
    l_carry_trim = fsVarsRegisterLVar("CROSSCHECK_P12_CARRY_TRIM");
    l_dt         = fsVarsRegisterLVar("CROSSCHECK_P12_DT");

    l_alive      = fsVarsRegisterLVar("CROSSCHECK_P12_ALIVE");
    l_mode       = fsVarsRegisterLVar("CROSSCHECK_P12_MODE");
    l_object     = fsVarsRegisterLVar("CROSSCHECK_P12_OBJECT");
    l_seat       = fsVarsRegisterLVar("CROSSCHECK_P12_SEAT");
    l_fwd        = fsVarsRegisterLVar("CROSSCHECK_P12_FWD");
    l_right      = fsVarsRegisterLVar("CROSSCHECK_P12_RIGHT");
    l_up         = fsVarsRegisterLVar("CROSSCHECK_P12_UP");
    l_frames     = fsVarsRegisterLVar("CROSSCHECK_P12_FRAMES");
    l_errors     = fsVarsRegisterLVar("CROSSCHECK_P12_ERRORS");
    l_last_error = fsVarsRegisterLVar("CROSSCHECK_P12_LAST_ERROR");
    l_seat_fwd   = fsVarsRegisterLVar("CROSSCHECK_P12_SEAT_FWD");
    l_seat_right = fsVarsRegisterLVar("CROSSCHECK_P12_SEAT_RIGHT");
    l_seat_up    = fsVarsRegisterLVar("CROSSCHECK_P12_SEAT_UP");
    l_lead       = fsVarsRegisterLVar("CROSSCHECK_P12_LEAD");
    l_sign_pitch = fsVarsRegisterLVar("CROSSCHECK_P12_SIGN_PITCH");
    l_sign_bank  = fsVarsRegisterLVar("CROSSCHECK_P12_SIGN_BANK");
    l_cal_fwd    = fsVarsRegisterLVar("CROSSCHECK_P12_CAL_FWD");
    l_cal_right  = fsVarsRegisterLVar("CROSSCHECK_P12_CAL_RIGHT");
    l_cal_up     = fsVarsRegisterLVar("CROSSCHECK_P12_CAL_UP");
    l_cal_reset  = fsVarsRegisterLVar("CROSSCHECK_P12_CAL_RESET");
    l_scale          = fsVarsRegisterLVar("CROSSCHECK_P12_SCALE");
    l_color          = fsVarsRegisterLVar("CROSSCHECK_P12_COLOR");
    l_z_scale_read   = fsVarsRegisterLVar("CROSSCHECK_P12_Z_SCALE_READ");
    l_cam_p          = fsVarsRegisterLVar("CROSSCHECK_P12_CAM_P");
    l_cam_b          = fsVarsRegisterLVar("CROSSCHECK_P12_CAM_B");
    l_cam_h          = fsVarsRegisterLVar("CROSSCHECK_P12_CAM_H");
    l_cam_fov        = fsVarsRegisterLVar("CROSSCHECK_P12_CAM_FOV");
    l_cam_ok         = fsVarsRegisterLVar("CROSSCHECK_P12_CAM_OK");
    l_ray_x          = fsVarsRegisterLVar("CROSSCHECK_P12_RAY_X");
    l_ray_y          = fsVarsRegisterLVar("CROSSCHECK_P12_RAY_Y");
    l_ray_dist       = fsVarsRegisterLVar("CROSSCHECK_P12_RAY_DIST");
    l_ray_aspect     = fsVarsRegisterLVar("CROSSCHECK_P12_RAY_ASPECT");
    l_fov_is_h       = fsVarsRegisterLVar("CROSSCHECK_P12_FOV_IS_H");
    l_cam_pitch_sign = fsVarsRegisterLVar("CROSSCHECK_P12_CAM_PITCH_SIGN");
    l_cam_yaw_sign   = fsVarsRegisterLVar("CROSSCHECK_P12_CAM_YAW_SIGN");
    l_object2        = fsVarsRegisterLVar("CROSSCHECK_P12_OBJECT2");
    l_fwd2           = fsVarsRegisterLVar("CROSSCHECK_P12_FWD2");
    l_right2         = fsVarsRegisterLVar("CROSSCHECK_P12_RIGHT2");
    l_up2            = fsVarsRegisterLVar("CROSSCHECK_P12_UP2");
    l_scale2         = fsVarsRegisterLVar("CROSSCHECK_P12_SCALE2");
    l_color2         = fsVarsRegisterLVar("CROSSCHECK_P12_COLOR2");
    for (int i = 0; i < 4; i++)
    {
        char name[48];
        (void)snprintf(name, sizeof(name), "CROSSCHECK_P12_CAL_NOW_%s", SUFFIXES[i]);
        l_cal_now[i] = fsVarsRegisterLVar(name);
        (void)snprintf(name, sizeof(name), "CROSSCHECK_P12_CAL_PREV_%s", SUFFIXES[i]);
        l_cal_prev[i] = fsVarsRegisterLVar(name);
    }

    // Off until the probe says otherwise, whatever an earlier session left.
    put(l_mode, 0);

    if (FAILED(SimConnect_Open(&h_sim, "CROSSCHECK p12 follow", nullptr, 0, 0, 0)))
    {
        h_sim = 0;
        return;
    }
    (void)SimConnect_AddToDataDefinition(h_sim, DEF_POS, "PLANE LATITUDE", "degrees");
    (void)SimConnect_AddToDataDefinition(h_sim, DEF_POS, "PLANE LONGITUDE", "degrees");
    (void)SimConnect_AddToDataDefinition(h_sim, DEF_POS, "PLANE ALTITUDE", "feet");
    (void)SimConnect_AddToDataDefinition(h_sim, DEF_POS, "PLANE HEADING DEGREES TRUE", "degrees");
    (void)SimConnect_AddToDataDefinition(h_sim, DEF_POS, "PLANE PITCH DEGREES", "degrees");
    (void)SimConnect_AddToDataDefinition(h_sim, DEF_POS, "PLANE BANK DEGREES", "degrees");
}

extern "C" MSFS_CALLBACK void module_deinit(void)
{
    if (h_sim != 0) (void)SimConnect_Close(h_sim);
    h_sim = 0;
}

extern "C" MSFS_CALLBACK void Update_StandAlone(float dt)
{
    put(l_alive, get(l_alive) + 1);
    put(l_dt, dt);
    err_fresh = false;
    if (h_sim != 0) (void)SimConnect_CallDispatch(h_sim, on_dispatch, nullptr);

    const int    mode   = static_cast<int>(get(l_mode));
    const double object = get(l_object);
    const double seat   = get(l_seat);

    Pos a{};
    const bool have_aircraft = read_pose(a, FS_OBJECT_ID_USER_AIRCRAFT);

    // Where the seat object reads from inside this frame, written whatever the
    // mode, so the probe can compare it with SimConnect's reading from outside.
    Pos s{};
    const bool have_seat = seat > 0 && have_aircraft && read_pose(s, static_cast<FsObjectId>(seat));
    if (have_seat)
    {
        double f, r, u;
        body(a, s, f, r, u);
        put(l_seat_fwd, f);
        put(l_seat_right, r);
        put(l_seat_up, u);
        // And how far it is from where it should be, in the aircraft's own frame.
        body_full(a, s, get(l_sign_pitch), get(l_sign_bank), f, r, u);
        err_now[0] = f - get(l_fwd);
        err_now[1] = r - get(l_right);
        err_now[2] = u - get(l_up);
        for (int i = 0; i < 3; i++) put(l_err[i], err_now[i]);
        err_fresh = true;
        put(l_obj_att[0], s.hdg);
        put(l_obj_att[1], s.pitch);
        put(l_obj_att[2], s.bank);
        double v[3];
        if (read3(a_vel, u_fps, static_cast<FsObjectId>(seat), v))
            for (int i = 0; i < 3; i++) put(l_obj_v[i], v[i]);
    }

    // The calibration: where each sign pair puts the seat, from this frame's
    // pose and from the previous frame's, against where the seat object is.
    if (get(l_cal_reset) != 0)
    {
        for (int i = 0; i < 4; i++) ms_now[i] = ms_prev[i] = 0;
        cal_started = false;
        put(l_cal_reset, 0);
    }
    if (have_seat && have_prev)
    {
        const double cf = get(l_cal_fwd), cr = get(l_cal_right), cu = get(l_cal_up);
        for (int i = 0; i < 4; i++)
        {
            const double e_now  = apart(place(a, cf, cr, cu, SIGNS[i][0], SIGNS[i][1]), s);
            const double e_prev = apart(place(prev, cf, cr, cu, SIGNS[i][0], SIGNS[i][1]), s);
            ms_now[i]  = cal_started ? ms_now[i] + CAL_WEIGHT * (e_now * e_now - ms_now[i]) : e_now * e_now;
            ms_prev[i] = cal_started ? ms_prev[i] + CAL_WEIGHT * (e_prev * e_prev - ms_prev[i]) : e_prev * e_prev;
            put(l_cal_now[i], std::sqrt(ms_now[i]));
            put(l_cal_prev[i], std::sqrt(ms_prev[i]));
        }
        cal_started = true;
    }

    // The aircraft's pose carried on by the lead.
    const Pos  a_ahead = have_prev ? ahead(a, prev, get(l_lead)) : a;
    const Pos  s_ahead = have_prev && have_seat ? ahead(s, Pos{s.lat - (a.lat - prev.lat), s.lon - (a.lon - prev.lon),
                                                               s.alt - (a.alt - prev.alt), s.hdg, s.pitch, s.bank},
                                                          get(l_lead))
                                                : s;
    // The frame before's pose, for the seat's own velocity as the aircraft turns.
    const Pos  before      = prev;
    const bool have_before = have_prev;
    prev      = a;
    have_prev = have_aircraft;

    // The camera's world pose: position as latitude, longitude, and altitude
    // in meters (p06, record/areas/avatars/log.md).
    FsCameraData cam{};
    const bool   have_cam = fsCameraGet(FS_POSITION_REFERENTIAL_WORLD, &cam);
    put(l_cam_ok, have_cam ? 1 : 0);
    if (have_cam)
    {
        put(l_cam_p, cam.pbh.p);
        put(l_cam_b, cam.pbh.b);
        put(l_cam_h, cam.pbh.h);
        put(l_cam_fov, cam.fov);
    }

    // The point on the ray through the cursor, RAY_DIST from the camera.
    if (have_cam && have_aircraft)
    {
        const double aspect = get(l_ray_aspect) > 0 ? get(l_ray_aspect) : 16.0 / 9.0;
        const double half   = std::tan(cam.fov / 2);
        const double tv     = get(l_fov_is_h) != 0 ? half / aspect : half;
        const double th     = get(l_fov_is_h) != 0 ? half : half * aspect;
        const double cr = get(l_ray_x) * th, cu = get(l_ray_y) * tv;
        const double n    = std::sqrt(1 + cr * cr + cu * cu);
        const double dist = get(l_ray_dist) > 0 ? get(l_ray_dist) : 0.7;
        const Pos    c{cam.position.x, cam.position.y, cam.position.z / FT, get(l_cam_yaw_sign) * cam.pbh.b,
                    get(l_cam_pitch_sign) * cam.pbh.p, 0};
        last_ray          = place(c, dist / n, dist * cr / n, dist * cu / n, 1, 0);
        last_ray_aircraft = a;
        have_ray          = true;
    }

    // The second object, placed as mode 1 places the first.
    const double object2 = get(l_object2);
    if (mode != 0 && object2 > 0 && have_aircraft)
    {
        const FsObjectId target2 = static_cast<FsObjectId>(object2);
        if (object2 != z_target2)
        {
            z_scale2  = fsVarsRegisterZVar("CROSSCHECK_SCALE", target2);
            z_color2  = fsVarsRegisterZVar("CROSSCHECK_COLOR", target2);
            z_target2 = object2;
        }
        if (fsVarsZVarSet(z_scale2, u_number, get(l_scale2), target2) != FS_VAR_ERROR_NONE) fail(3002);
        if (fsVarsZVarSet(z_color2, u_number, get(l_color2), target2) != FS_VAR_ERROR_NONE) fail(3003);
        (void)write_pose(target2, place(a_ahead, get(l_fwd2), get(l_right2), get(l_up2), get(l_sign_pitch), get(l_sign_bank)));
    }

    if (mode == 0 || object <= 0)
    {
        last_mode = mode;
        return;
    }
    if (!have_aircraft)
    {
        fail(-1);
        return;
    }
    const FsObjectId target = static_cast<FsObjectId>(object);

    // The object's own Z: variables, for the sphere's size and color.
    if (object != z_target)
    {
        z_scale  = fsVarsRegisterZVar("CROSSCHECK_SCALE", target);
        z_color  = fsVarsRegisterZVar("CROSSCHECK_COLOR", target);
        z_target = object;
    }
    if (fsVarsZVarSet(z_scale, u_number, get(l_scale), target) != FS_VAR_ERROR_NONE) fail(3000);
    if (fsVarsZVarSet(z_color, u_number, get(l_color), target) != FS_VAR_ERROR_NONE) fail(3001);
    double z_read = -1;
    (void)fsVarsZVarGet(z_scale, u_number, &z_read, target);
    put(l_z_scale_read, z_read);

    // Entering mode 5: the last ray point, as an offset from the aircraft of
    // the same frame, then carried on as mode 1.
    if (mode == 5 && last_mode != 5 && have_ray)
    {
        double f, r, u;
        body_full(last_ray_aircraft, last_ray, get(l_sign_pitch), get(l_sign_bank), f, r, u);
        put(l_fwd, f);
        put(l_right, r);
        put(l_up, u);
    }
    const bool entering = mode != last_mode;
    last_mode = mode;

    const Pos p = place(a_ahead, get(l_fwd), get(l_right), get(l_up), get(l_sign_pitch), get(l_sign_bank));

    if (mode == 1 || mode == 5)
    {
        (void)write_pose(target, p);
    }
    else if (mode == 6)
    {
        const bool fix = get(l_carry_fix) != 0;
        if (fix) put(l_carry_fix, 0);
        // Turned against the aircraft by CARRY_ROT, with body velocity only.
        const bool body   = get(l_carry_body) != 0;
        Pos        turned = p;
        if (body)
        {
            turned.hdg   = std::fmod(p.hdg + get(l_carry_rot[0]) + 720.0, 360.0);
            turned.pitch = p.pitch + get(l_carry_rot[1]);
            turned.bank  = p.bank + get(l_carry_rot[2]);
        }
        (void)write_pose(target, turned, get(l_carry_pos) != 0 || entering || fix);
        double v[3];
        if (body)
        {
            // The correction: what the object fell short by since the last frame, over that frame's time, added up, so a
            // steady drag is cancelled within a few frames. The shortfall is forward, right, and up, and VELOCITY BODY's axes
            // are right, up, and forward.
            const double gain = get(l_carry_trim);
            if (entering || gain == 0)
                for (double& t : trim) t = 0;
            const bool drag = err_fresh && dt > 0 && std::fabs(err_now[0]) < TRIM_IGNORE && std::fabs(err_now[1]) < TRIM_IGNORE &&
                              std::fabs(err_now[2]) < TRIM_IGNORE;
            if (gain != 0 && drag)
            {
                const double shortfall[3] = {err_now[1], err_now[2], err_now[0]};
                for (int i = 0; i < 3; i++)
                    trim[i] = std::fmax(-TRIM_MOST, std::fmin(TRIM_MOST, trim[i] - gain * shortfall[i] / dt));
            }
            if (read3(a_vel_body, u_fps, FS_OBJECT_ID_USER_AIRCRAFT, v))
            {
                for (int i = 0; i < 3; i++) v[i] += trim[i] / FT;
                reframe(p, turned, get(l_sign_pitch), get(l_sign_bank), v);
                (void)write3(a_vel_body, u_fps, target, v);
            }
            else fail(-7);
            double w[3];
            if (get(l_carry_turn) != 0 && read3(a_turn, u_rps, FS_OBJECT_ID_USER_AIRCRAFT, w))
            {
                reframe(p, turned, get(l_sign_pitch), get(l_sign_bank), w);
                (void)write3(a_turn, u_rps, target, w);
            }
            put(l_frames, get(l_frames) + 1);
            return;
        }
        if (!read3(a_vel, u_fps, FS_OBJECT_ID_USER_AIRCRAFT, v))
        {
            fail(-6);
            return;
        }
        // X is east, Y up, and Z north, in feet a second.
        if (get(l_carry_spin) != 0 && have_before && dt > 0)
        {
            const double sp = get(l_sign_pitch), sb = get(l_sign_bank);
            double n1, e1, r1, n0, e0, r0;
            neu(a, get(l_fwd), get(l_right), get(l_up), sp, sb, n1, e1, r1);
            neu(before, get(l_fwd), get(l_right), get(l_up), sp, sb, n0, e0, r0);
            v[0] += (e1 - e0) / dt / FT;
            v[1] += (r1 - r0) / dt / FT;
            v[2] += (n1 - n0) / dt / FT;
        }
        (void)write3(a_vel, u_fps, target, v);
        double w[3];
        if (get(l_carry_turn) != 0 && read3(a_turn, u_rps, FS_OBJECT_ID_USER_AIRCRAFT, w)) (void)write3(a_turn, u_rps, target, w);
    }
    else if (mode == 4)
    {
        if (!have_ray)
        {
            fail(-4);
            return;
        }
        // Carried on with the aircraft, as the seat placement is.
        (void)write_pose(target, Pos{last_ray.lat + (a_ahead.lat - a.lat), last_ray.lon + (a_ahead.lon - a.lon),
                                     last_ray.alt + (a_ahead.alt - a.alt), a.hdg, a.pitch, a.bank});
    }
    else if (mode == 3)
    {
        if (!have_seat)
        {
            fail(-3);
            return;
        }
        (void)write_pose(target, Pos{s_ahead.lat, s_ahead.lon, s_ahead.alt + get(l_up) / FT, a_ahead.hdg, a_ahead.pitch, a_ahead.bank});
    }
    else if (mode == 2 && h_sim != 0)
    {
        Pos copy = p;
        if (FAILED(SimConnect_SetDataOnSimObject(h_sim, DEF_POS, static_cast<SIMCONNECT_OBJECT_ID>(object), 0, 0,
                                                 sizeof(copy), &copy)))
            fail(2000);
    }
    put(l_frames, get(l_frames) + 1);
}
