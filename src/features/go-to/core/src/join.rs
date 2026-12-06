//! Join: the world map's requests, each sent once the one before has answered, so a step that
//! fails stops the rest and says which it was (record/areas/session/02-units.md, "Go to").

use std::collections::VecDeque;
use std::time::Duration;

use kernel::{Cx, Handle, TimerId};
use messages::go_to::{Join, JoinState, Outcome, Said, Spot, Step};
use messages::sim::{DepartureStart, Stage, WorldMapOutcome, WorldMapRequest};
use session::Session;
use sim_service::{SimAwareness, SimCx, SimService};

use crate::{GoTo, Wanted};

/// How long the flight's load has to begin once the world map started it. The sim loaded within
/// 0.7s in our probes p08 and p10, and with no departure it showed an error dialog and loaded
/// nothing, which would otherwise leave Join running for good (measured on MSFS 2024, 2026-10-05
/// and 2026-10-06, record/areas/interface/log.md, "Code in the menu's document sets the world
/// map's departure" and "Our copy of BlurPage brings our script into the menu").
const LOAD_BEGINS: Duration = Duration::from_secs(10);

/// One Join, from its press until its last step answers.
pub(crate) struct Run {
    now: bool,
    spot: Spot,
    wanted: Wanted,
    steps: VecDeque<Step>,
    /// The step on its way, and its call.
    asked: Option<(Step, Handle)>,
    /// Once the flight has started: the timer that gives up on its load beginning, until it does.
    launched: Option<Option<TimerId>>,
}

/// `JOIN`: starts a Join, while Join can run.
pub(crate) fn start(me: &mut GoTo, Join { now }: Join, cx: &mut Cx) -> Result<(), String> {
    let state = me.join_state(
        cx.read::<Session>(),
        cx.read::<SimAwareness>(),
        cx.read::<SimService>(),
    );
    if state != JoinState::Ready {
        return Err(format!("Join can't run now: {state:?}"));
    }
    let session = cx.read::<Session>();
    let (Some(spot), Some(wanted)) = (
        session.key(messages::go_to::SPOT).flatten(),
        GoTo::wanted(cx),
    ) else {
        return Err("Join can't run now: the pilot flying's spot isn't known".into());
    };
    // The spot and its start come after the aircraft, in case selecting an aircraft resets the
    // departure's start as selecting the departure does (unverified): a reset start began the
    // flight airborne (measured on MSFS 2024, 2026-12-06, record/areas/interface/log.md, "The
    // world map's search takes coordinates").
    let mut steps = VecDeque::from([Step::Aircraft, Step::Livery, Step::Spot]);
    if now {
        steps.extend([Step::Launch, Step::Ready]);
    }
    tracing::info!(now, ?spot, ?steps, "Join started");
    me.run = Some(Run {
        now,
        spot,
        wanted,
        steps,
        asked: None,
        launched: None,
    });
    next(me, cx);
    Ok(())
}

/// Sends the next step's request, or ends the run once none is left.
fn next(me: &mut GoTo, cx: &Cx) {
    let Some(run) = me.run.as_mut() else {
        return;
    };
    let Some(step) = run.steps.pop_front() else {
        if !run.now {
            say(me, Outcome::SetUp);
        }
        me.run = None;
        return;
    };
    let request = match step {
        Step::Spot => WorldMapRequest::DepartureSpot {
            lat: run.spot.lat,
            lon: run.spot.lon,
            start: departure_start(&run.spot),
        },
        Step::Aircraft => WorldMapRequest::Aircraft {
            folder: run.wanted.folder.clone(),
            title: Some(run.wanted.title.clone()),
        },
        Step::Livery => WorldMapRequest::Livery {
            name: run.spot.livery.clone(),
            title: run.wanted.title.clone(),
        },
        Step::Launch => {
            // The load's signals and the launch's answer come by separate paths, SimConnect and the
            // menu script's socket, so Join follows the load from the launch on, whichever comes
            // first: in p10, `FlightLoaded` came 200ms after `launchFlight`
            // (record/areas/interface/log.md, "Our copy of BlurPage brings our script into the
            // menu").
            run.launched = Some(Some(cx.timer(LOAD_BEGINS, load_late)));
            WorldMapRequest::LaunchFlight
        }
        Step::Ready => WorldMapRequest::ReadyToFly,
    };
    run.asked = Some((step, cx.sim().world_map(request)));
}

/// How the joiner's flight starts at the pilot flying's spot: in the air while they are, and on
/// the ground ready for takeoff, engines running, or shut down, as theirs are. Flight-model sync
/// then puts the aircraft at the pilot flying's altitude and heading, which the world map's starts
/// don't take. A cold and dark start puts the joiner on foot beside the aircraft (measured on MSFS
/// 2024, 2026-12-06, record/areas/interface/log.md, "The world map's search takes coordinates").
fn departure_start(spot: &Spot) -> DepartureStart {
    match (spot.on_ground, spot.engines) {
        (false, _) => DepartureStart::Airborne,
        (true, true) => DepartureStart::ReadyForTakeoff,
        (true, false) => DepartureStart::ShutDown,
    }
}

/// The menu script's answer to a step, or a failure for one no menu script could answer.
pub(crate) fn answered(me: &mut GoTo, call: Handle, outcome: WorldMapOutcome, cx: &Cx) {
    let Some(run) = me.run.as_mut() else {
        return;
    };
    let Some((step, _)) = run.asked.filter(|(_, asked)| *asked == call) else {
        return;
    };
    run.asked = None;
    tracing::info!(?step, ?outcome, "a step of Join answered");
    match (step, outcome) {
        (Step::Launch, WorldMapOutcome::Done) => {
            // The flight starts, so Join now says so, and presses Ready to fly once the load
            // shows it, which it may have already.
            say(me, Outcome::SetUp);
            let stage = cx.read::<SimAwareness>().stage;
            stage_changed(me, stage, cx);
        }
        (Step::Ready, WorldMapOutcome::Done) => me.stop(cx),
        (_, WorldMapOutcome::Done) => next(me, cx),
        // The joiner lacks the livery, and keeps the aircraft's own.
        (Step::Livery, WorldMapOutcome::NoMatch) => next(me, cx),
        (step, _) => fail(me, step, cx),
    }
}

/// Follows the flight's load once Join has started it: Ready to fly once the load reaches its
/// button and the launch has answered, the run's end once the flight is up, and a failure if the
/// load ends back at the menu.
pub(crate) fn stage_changed(me: &mut GoTo, stage: Stage, cx: &Cx) {
    let Some(run) = me.run.as_mut() else {
        return;
    };
    let Some(late) = run.launched else {
        return;
    };
    match stage {
        Stage::Loading => {
            if let Some(timer) = late {
                cx.cancel_timer(timer);
            }
            run.launched = Some(None);
        }
        Stage::ReadyToFly if run.asked.is_none() && run.steps.front() == Some(&Step::Ready) => {
            next(me, cx)
        }
        // The flight has started, by Join's press or the pilot's own.
        Stage::Flying => me.stop(cx),
        // Back at the menu once the load had begun, or the sim gone.
        Stage::Menu if late.is_none() => fail(me, Step::Launch, cx),
        Stage::Closed => fail(me, Step::Launch, cx),
        _ => {}
    }
}

fn load_late(me: &mut GoTo, _: TimerId, cx: &mut Cx) {
    if let Some(run) = me.run.as_mut() {
        run.launched = Some(None);
    }
    tracing::info!("the flight Join started didn't begin to load");
    fail(me, Step::Launch, cx);
}

fn fail(me: &mut GoTo, step: Step, cx: &Cx) {
    say(me, Outcome::Failed { step });
    me.stop(cx);
}

/// Something for the part to show, about the run going now.
fn say(me: &mut GoTo, outcome: Outcome) {
    let Some(run) = &me.run else {
        return;
    };
    let n = me.said.as_ref().map_or(1, |said| said.n + 1);
    me.said = Some(Said {
        n,
        now: run.now,
        aircraft: run.wanted.title.clone(),
        outcome,
    });
}

impl GoTo {
    /// Ends the run going now, if one is.
    pub(crate) fn stop(&mut self, cx: &Cx) {
        if let Some(Run {
            launched: Some(Some(timer)),
            ..
        }) = self.run.take()
        {
            cx.cancel_timer(timer);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PARKED: Spot = Spot {
        lat: 47.444_871,
        lon: -122.301_528,
        on_ground: true,
        engines: false,
        livery: None,
    };

    #[test]
    fn the_start_follows_the_pilot_flyings_engines_and_the_ground() {
        assert_eq!(departure_start(&PARKED), DepartureStart::ShutDown);
        let running = Spot {
            engines: true,
            ..PARKED
        };
        assert_eq!(departure_start(&running), DepartureStart::ReadyForTakeoff);
        let flying = Spot {
            on_ground: false,
            ..running
        };
        assert_eq!(departure_start(&flying), DepartureStart::Airborne);
    }
}
