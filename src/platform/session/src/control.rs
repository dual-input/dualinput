//! Control: the one value of who flies, a generation and the pilot flying's ID, which every
//! change raises, and which rides the session channel as its own key
//! (record/areas/session/02-units.md, "Control"; record/areas/network/01-between-machines.md,
//! "Control").

use kernel::{Cx, View};
use messages::cockpit::CAUGHT_UP;
use messages::net::PilotId;
use messages::session::{self as wire, Control, Keys, Phase};
use network::To;

use crate::{ControlPassed, Session, TakeControl};
use messages::hex;

/// A control value from another core, which replaces this core's when it outranks it.
pub(crate) fn arrived(me: &mut Session, control: Control, cx: &Cx) {
    let Some(held) = &mut me.held else {
        return;
    };
    if held.control.is_some_and(|c| !control.outranks(&c)) {
        return;
    }
    let before = held.control.replace(control);
    let became = control.pf == held.me && before.is_none_or(|b| b.pf != held.me);
    tracing::info!(
        generation = control.generation,
        pf = hex(&control.pf),
        "control passed"
    );
    cx.raise(ControlPassed {
        before,
        after: control,
        made_here: false,
    });
    if became {
        me.stamp_again(cx);
    }
}

/// Makes a change of control to `pf`, one generation past the highest this core has seen.
pub(crate) fn make(me: &mut Session, pf: PilotId, cx: &Cx) {
    let Some(held) = &mut me.held else {
        return;
    };
    let control = Control {
        generation: held.control.map_or(1, |c| c.generation + 1),
        pf,
    };
    let before = held.control.replace(control);
    tracing::info!(
        generation = control.generation,
        pf = hex(&pf),
        "this core passed control"
    );
    network::send(
        cx,
        wire::CHANNEL,
        To::Crew,
        &Keys {
            control: Some(control),
            values: Vec::new(),
        },
    );
    cx.raise(ControlPassed {
        before,
        after: control,
        made_here: true,
    });
    if pf == held.me {
        me.stamp_again(cx);
    }
}

/// Who flies once this pilot doesn't: a member in the flight, and with `anyone`, any other
/// member when none is. Of several, it's one whose link is up and whose cockpit is caught up,
/// since the crew follows the cockpit that gets control, and of those, the first who joined.
pub(crate) fn next_pilot_flying(me: &Session, anyone: bool) -> Option<PilotId> {
    let mine = me.me()?;
    me.members()
        .into_iter()
        .filter(|m| *m != mine && (anyone || me.in_flight(m)))
        .min_by_key(|m| {
            let caught_up = me.member_key(CAUGHT_UP, m).unwrap_or(false);
            (!me.in_flight(m), !me.linked(m), !caught_up)
        })
}

/// A pass this core makes itself, as its pilot flying leaves the flight or the session, to
/// `next_pilot_flying`. Returns whether it passed.
pub(crate) fn pass_on(me: &mut Session, anyone: bool, cx: &Cx) -> bool {
    let Some(mine) = me.me() else {
        return false;
    };
    if me.pf() != Some(mine) {
        return false;
    }
    match next_pilot_flying(me, anyone) {
        Some(to) => {
            make(me, to, cx);
            true
        }
        None => false,
    }
}

/// What a core back from a restart does about control, from what the crew has told it so far.
///
/// If it held control, it passes it on as soon as it knows of someone to pass it to, so a pilot
/// flying back from a crash never returns holding it. If nobody holds a control value, it makes
/// one naming its own pilot, since without one nobody sets the session's aircraft or may take
/// control, but only once it has heard from everyone it remembers: a member whose core
/// restarted too knows no more than this one, while another may know who flies. When several
/// cores make one, the value naming the lowest pilot ID wins on all of them.
pub(crate) fn after_restart(me: &mut Session, cx: &Cx) {
    let Some(held) = me.held.as_ref().filter(|h| h.restarted) else {
        return;
    };
    let (mine, heard_all) = (held.me, held.unheard.is_empty());
    let settled = if held.control.is_some() {
        let anyone = heard_all && me.preflight().phase != Phase::Ended;
        let passed = pass_on(me, anyone, cx);
        if passed {
            tracing::info!("this core restarted holding control, so it passed control on");
        }
        passed || heard_all
    } else {
        if heard_all {
            tracing::info!(
                "no member holds a control value after this core's restart, so it makes control itself"
            );
            make(me, mine, cx);
        }
        heard_all
    };
    if settled && let Some(held) = &mut me.held {
        held.restarted = false;
    }
}
/// `TakeControl`, once every guard allowed it.
pub(crate) fn take(me: &mut Session, _: TakeControl, cx: &mut Cx) {
    if let Some(mine) = me.me() {
        if let Some(held) = &mut me.held {
            held.restarted = false;
        }
        make(me, mine, cx);
    }
    me.settle(cx);
}

pub(crate) fn build_take(me: &Session, _: &View) -> Option<TakeControl> {
    me.held().then_some(TakeControl)
}

/// The session crate's own guard on control: the take-control input is live only while its
/// pilot is in the flight, after preflight, so nobody takes control in the main menu or at
/// the gate before the countdown (record/areas/session/01-roles-and-members.md, "The PF").
pub(crate) fn own_guard(me: &Session, _: &TakeControl, _: &View) -> Result<(), String> {
    let Some(mine) = me.me() else {
        return Err("There's no session".into());
    };
    if !me.in_flight(&mine) {
        return Err("You can take control once you're in the session's flight".into());
    }
    if me.preflight().phase != Phase::Ended {
        return Err("You can take control once preflight has ended".into());
    }
    Ok(())
}
