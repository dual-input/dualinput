# Avatars: log

What our experiments found about showing one pilot's avatar on the other pilot's machine with MSFS multiplayer off, newest entry first.
The avatar shows as a figure: an object Dual Input spawns and moves.
SimConnect reads the avatar's position, ground speed, and facing every sim frame through `SIMCONNECT_OBJECT_ID_USER_AVATAR`, and `SimConnect_CameraGet` gives where the pilot looks, whether ChasePlane drives the camera or not.
The sim's own people stay invisible when a SimConnect client spawns them, GSX's people show, and a model of our own compiles from generated glTF, with its size and color set per object while it runs.
A figure of our own, balls and sticks whose joints are animations that read variables, poses in the cockpit as our dev page poses it, and one variable changes its color.
In a moving cockpit, a WASM module that writes the figure inside the sim's frame, turned by the aircraft's full attitude and led by 0.75 to 1 frame, holds it in its seat.
The figure's hand goes where the pilot clicks: the ray from the eye through the cursor, cast into the aircraft's interior model, lands within 2mm with no calibration and no control names, and a held press glides along the surface it touched.
A sidestick's grip moves with its own animations as a yoke does, though of the three sidestick airliners we could read, only the Fenix marks where the hand goes.
Many figures, each posed from its own object's variables, cost about 18µs a frame each in view and almost nothing out of view.
The 58P's and the Comanche's models are glTF with no compression, in vertex layouts of MSFS's own that the Rust glTF crate's readers don't take.
The probes are p01 to p28 in [experiments/areas/avatars](../../../experiments/areas/avatars), and their raw output is in [experiments/areas/avatars/results](../../../experiments/areas/avatars/results).
Every entry that ran in the sim was measured on MSFS 2024 SunRise 12.2.282174.999 between 2026-10-02 and 2026-10-05, at a gate at LQSA with the Cessna C152 Aerial Advertising unless the entry names another aircraft, on our development machine with GSX Pro 4.0.19 and ChasePlane 26.39.1 installed.

## 2026-12-17: With the pilot on foot, object 0 is the pilot, so our freeze held a joiner still and left their aircraft loose

**Asked:** in the first case of `tools/sim/go-to.ts`, why could a joiner on foot still not walk, though `Follow` takes their avatar along as it turns their aircraft ([the entry of 2026-12-06](#2026-12-06-joins-turn-to-the-pilot-flyings-heading-stood-a-joiner-on-foot-inside-the-wing-and-simconnect-moves-the-avatar-on-foot-but-doesnt-turn-it))?

**Expected:** that the Vars API's write didn't move the avatar, or that the sim stood it back under the wing.

**Found:** on MSFS 2024 SunRise 12.2.282174.999, with the user at the sim in the Black Square Baron 58P Professional on KSFO's apron, on a build of b7335858:

- **The carry works.**
  The sim stood the avatar 3.04m behind the aircraft's reference point and 1.68m to its left, at the world map's heading of 111°.
  In the frame that turned the aircraft to 300°, the Vars API's write moved the avatar 7.04m, to 3.03m behind and 1.68m left, and the sim left it there as the stage went to Flying ([p48](../../../experiments/areas/avatars/results/p48-joiner-place-2026-12-17-17-48-41.txt)).
- **The avatar then didn't move for the 18s the user tried to walk.**
  In the same start with the core killed before the flight loaded, they walked at once, and stopped as p49 sent the three `K:FREEZE_*_SET` events to object 0 ([p49](../../../experiments/areas/avatars/results/p49-joiner-held-2026-12-17-17-51-29.txt)).
  p49 took the world map for the flight, so its first two phases ran before the flight and say nothing.
- **Object 0 means whoever the pilot is**, though `SimConnect.h` (MSFS 2024 SDK 1.8.1) calls it both `SIMCONNECT_OBJECT_ID_USER` and `SIMCONNECT_OBJECT_ID_USER_AIRCRAFT`.
  With the user walking throughout, 4.5s a step ([p50](../../../experiments/areas/avatars/results/p50-freeze-on-foot-2026-12-17-17-55-50.txt)):

  | The three events | Walked | The aircraft's flags | The avatar's flags |
  | --- | --- | --- | --- |
  | None | 13.85m | Off | Off |
  | On, to object 0 | 0.00m | Off | On |
  | Off, to object 0 | 13.56m | Off | Off |
  | On, to the aircraft's own ID | 13.60m | On | Off |
  | Off, to object 0 | 13.44m | On | Off |
  | Off, to the aircraft's own ID | 13.49m | Off | Off |

  The aircraft's own ID was 606208, which `SimConnect_RequestDataOnSimObjectType` gave for `SIMCONNECT_SIMOBJECT_TYPE_USER_AIRCRAFT` within a frame.
  A read of `A:PLANE LATITUDE` on object 0 still gives the aircraft, so it's events that go to the pilot.
- So `Follow` asked for the freeze, the aircraft's flags stayed off, and the module sent the events to the avatar again each frame.
  The walk under preflight's freeze on 2026-12-06 ([core log](../core/log.md#2026-12-06-preflights-freeze-sent-through-simconnect-holds-the-aircraft-and-leaves-a-pilot-on-foot-free-to-walk-and-lets-go-when-preflight-ends-the-pilot-leaves-or-the-core-dies)) missed it because the freeze went on while the user sat, and the module sends nothing once the flags read on.
- The last two rows show a second fault: a freeze that went on while the pilot sat didn't come off when they were on foot, as at preflight's end.

- **The flight controls went the same way.**
  `Follow` sends the pilot flying's axes through `fsEventsTriggerKeyEvent`, so a crew member outside would see no aileron or yoke move in a control check.
  With the user on foot, `K:AXIS_AILERONS_SET` and the other four moved nothing to object 0, and moved the 58P's yoke, surfaces, and brakes to its own ID, the left aileron to 12.21°, at the highest priority and at `SIMCONNECT_GROUP_PRIORITY_STANDARD` ([p51](../../../experiments/areas/avatars/results/p51-controls-on-foot-2026-12-17-18-01-51.txt)).
  They moved the same with a maskable group on the five events at 10,000,000, where the core's sits, though p51 didn't check that the group held back the pilot's hardware meanwhile.
- **A synced switch isn't affected, by what we could check.**
  `K:HEADING_BUG_SET`, `K:KOHLSMAN_SET`, and `K:AP_ALT_VAR_SET_ENGLISH` sent by the EFB's page and by a cockpit panel's reached the aircraft with the user on foot, and through SimConnect to object 0 all three missed ([p52](../../../experiments/areas/avatars/results/p52-keys-on-foot-2026-12-17-18-02-43.txt)).
  State sync sends a profile's `K:` events as calculator code from our module, and that reaches the aircraft too: a Run of the 58P profile's landing gear motor breaker, which sends `K:ELECTRICAL_BUS_TO_CIRCUIT_CONNECTION_TOGGLE` so, pulled the breaker with the user on foot.
  `K:SIM_RATE_INCR` to object 0 took the sim from 1 to 2 with the user on foot.

**Changed:**

- Our module asks the sim for the aircraft's own object ID at each send of the freeze, and sends the freeze and its release there.
- With the pilot on foot, it sends `Follow`'s axes there too (user, 2026-12-17).
  A seated pilot's go as before, through `fsEventsTriggerKeyEvent`, since that route has carried every crewed flight.

On the build with both, in the same join on the same day, the user started on foot, all three of the aircraft's flags read on, and the joiner's aileron, elevator, and rudder followed a stand-in pilot flying's swings of ±0.85 over 18s with the user on foot throughout.
The user walked around freely, and saw the pilot flying's controls move from outside.
Whether they sat down and got out again meanwhile we didn't note, so the change of route as a pilot does is unseen.

The core's own unfreeze, for a module that stopped while it held the freeze ([the module's status](../core/03-sim-seam-and-wasm-module.md#the-modules-status)), still goes to object 0, so with the pilot on foot it leaves the aircraft frozen.
**Affects:** [03-sim-seam-and-wasm-module](../core/03-sim-seam-and-wasm-module.md)'s first note, and the flight model's note on a joiner on foot, now [where does a joiner's aircraft go as they enter the flight?](https://github.com/dual-input/memory/blob/main/notes/how-it-works/where-does-a-joiners-aircraft-go-as-they-enter-the-flight.md)

## 2026-12-15: An outfit with a tiny mesh on the sim's skeleton hides the sim's avatar, and the sim offers it only with a texture.cfg

**Asked:** can our package add something a pilot picks in Customize Identity that hides the sim's own avatar, and does the pilot still walk around with it ([issue 7](https://github.com/dual-input/dualinput/issues/7))?

**Expected:** an avatar of our own in the sim's list of ready-made ones, as the Otto the Pilot add-on adds a copilot by replacing `defaultcopilot.spb` (documented, [its page](https://flightsim.to/addon/118669/otto-the-pilot-native-msfs-2024-co-pilot-avatar-1), read in a search result, since the site refuses automated reads).

**Found:** on MSFS 2024 1.9.36.0, with the user at the sim and [p47](../../../experiments/areas/avatars/p47-invisible-avatar):

- The sim puts an avatar together from parts, each a `.part.cfg` that names a model and the sections of the body it covers (read in fs24-asobo-proceduralgeneration-character-pilot, `proceduralassets\characters\proceduralpart\asobo_pilot\fullbody\adult_male\fullbody_pilot_01.part.cfg`).
- A part of ours in `ProceduralAssets\Characters\ProceduralPart\FullBody\` showed under Apparel > Uniforms, and it replaces no file of the sim's.
  A list of our own in place of the sim's `defaultavatar.spb` added nothing to the ready-made avatars.
- A part needs a `texture\texture.cfg` beside it, though ours has no texture.
  Without one, the sim gave its menu the part with no name, no picture, and type 0, which the menu draws as a crossed-out circle, and picking it did nothing, whichever of three models it named.
  With one, all five models in the same run showed their pictures.
- What the model holds decides whether it loads:

  | Model | In Customize Identity | On a walkaround |
  | --- | --- | --- |
  | One loose triangle, 1 level of detail | loads forever, but the pick holds | no avatar; normal from a cold and dark start at a stand, and sunk into the ground from a runway start, twice |
  | One node and no mesh, as the sim's own "no glasses" part has | loads forever | not tried |
  | Tiny triangles skinned to the sim's bones, 1 level of detail | loads, and can be picked | no avatar, at normal height from both starts |
  | The same with 6 levels of detail, two ways | loads, and can be picked | not tried |
  | Tiny loose triangles, 6 levels of detail | loads, and can be picked | not tried |

- Once the package was gone, the avatar that had worn the part went back to a normal one.
- The outfit as our package ships it, under its own name and picture, showed under Uniforms, loaded, and could be picked, and the pilot walked around with no avatar, at normal height, from a runway start and from a parked one (reported by the user).
- The copilot's "None" has no match for the pilot: the menu sends the sim only a tab's name and a tile's number, and the sim makes each tab's list (read in fs-base-ui, `html_ui\Global\pkg\base.bundle.js`).

How the runway start behaves with the sim's own avatar wasn't tried, and neither was the part on a female avatar.

**Changed:** our package ships the outfit, `DUALINPUT_FIGURE_INVISIBLE`, with the skinned model at 1 level of detail, the smallest that stood at its height.
`tools/figure.ts` compiles it beside the figure, and the Figures tab's guide gives the steps the user took.
An outfit, rather than no avatar at all, also keeps the object a pilot on foot walks as, whose place the core reads for the crew's figures ([2026-10-02](#2026-10-02-the-avatars-own-object-id-gives-its-position-speed-and-facing-every-sim-frame)).

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/notes/how-it-works/how-does-a-pilot-hide-the-sims-own-avatar.md), [03-v1-scope](../product/03-v1-scope.md#avatar-sync), [01-the-build](../build/01-the-build.md#files-compiled-with-the-sim), and [the Figures tab](../interface/decisions.md#the-figures-tab-holds-the-pilots-figure-and-explains-what-its-figures-can-do).

## 2026-12-06: With no model and no seats to read, a pilot back in the seat after a walkaround sees no figure of their own

**Asked:** does 92778d4b, which reads every camera in the aircraft as inside when avatars has no model and no seats, keep the pilot's own figure out of their view once they sit back down?
It checks part of the entry "[Preflight's freeze held the pilot's avatar on foot, …](#2026-12-06-preflights-freeze-held-the-pilots-avatar-on-foot-and-with-no-model-or-seats-to-read-a-pilot-who-sat-down-stayed-a-figure-on-foot)".

**Expected:** no figure in view, since a pilot's own figure inside the aircraft hides its head.

**Found:** on MSFS 2024 SunRise 12.2.282174.999, with the user alone at the sim in the C172SP Classic Passengers, which the core logged as streamed, with main's C172 profile, which gives no seats, on the dev build of 61efccbd.
The user walked around the aircraft during preflight and sat back down, and no figure stood in front of the camera, in the cockpit view or in a chase view (reported by the user, 2026-12-06).

What the same fix and 4562f4f3 change on another machine is still unchecked, and waits for a session with a crew member: a crew member back in their seat showing as a head in the aircraft, a figure at a wheel's chock showing there on both machines, and a pilot on foot staying put while the other taxis.

**Changed:** nothing.

## 2026-12-06: Join's turn to the pilot flying's heading stood a joiner on foot inside the wing, and SimConnect moves the avatar on foot but doesn't turn it

**Asked:** in the first case of `tools/sim/go-to.ts`, can a joiner who starts on foot walk once Join has placed their aircraft?
And can SimConnect move the avatar on foot, so it could go along with the aircraft when flight-model sync turns it?

**Expected:** Join's placement as its bench case had it, with the pilot on foot where the sim stood them.
We had only read the avatar's place, through `SIMCONNECT_OBJECT_ID_USER_AVATAR` ([2026-10-02](#2026-10-02-the-avatars-own-object-id-gives-its-position-speed-and-facing-every-sim-frame)), and never written it.

**Found:** on MSFS 2024 SunRise 12.2.282174.999, with the user at the sim in the Black Square Baron 58P Professional on KSFO's apron, and the pilot flying a bench core on a stand-in sim:

- In each of 3 runs, Join placed the joiner's aircraft 0.00m from the pilot flying's spot and 0.00° from their heading of 300° true, on the ground with its engines off, with no slide, and the pilot started on foot beside it.
- The pilot couldn't walk: the turn from the world map's start heading to the pilot flying's had swung the left wing and engine over the spot where the sim stood the avatar (reported by the user, 2026-12-06).
  p44 read the avatar 3.5m forward and 5.6m left of the aircraft's reference point.
- The joiner's core started `Follow` as the sim's stage went to `ReadyToFly`, 1.3s before it went to `Flying`, so the aircraft had turned before the pilot took control, and the sim still stood the avatar where the wing came to rest.
  When the sim picks the avatar's spot is unmeasured, and it's no later than the turn, so turning the aircraft earlier wouldn't keep the wing off the pilot.
- p44, run twice: a `SimConnect_SetDataOnSimObject` write of `A:PLANE LATITUDE` and `A:PLANE LONGITUDE` to the avatar moved it 4.00m onto the written point, by the first sample 210ms and 227ms after the write, and it stayed there 3s with its altitude unchanged ([first run](../../../experiments/areas/avatars/results/p44-move-avatar-2026-12-06-17-45-50.txt), [second run](../../../experiments/areas/avatars/results/p44-move-avatar-2026-12-06-17-46-23.txt)).
  The pilot walked afterward.
- A write of `A:PLANE HEADING DEGREES TRUE` to the avatar turned it 0.1° at most, and the sim raised no exception for either write.

**Changed:** the user took the fix as a patch (user, 2026-12-06).

- When `Follow` first places the aircraft after this pilot entered the flight, it moves the pilot's avatar by the same turn and shift, so the avatar stays as far ahead of the aircraft and to its side as it stood.
  In the frame it writes the aircraft's pose, it writes the avatar's `A:PLANE LATITUDE` and `A:PLANE LONGITUDE`, and leaves its altitude and its facing as they were, so after Go to's 171° turn, from the world map's 111° true ([p43](../../../experiments/areas/interface/results/p43-world-map-coordinates-2026-12-06-08-59-26.txt)) to the pilot flying's 300° true, a pilot who faced the aircraft faces away from it.
- The write goes through the routine host's write on an object, which our module carries through the Vars API's `fsVarsAVarSet` to `FS_OBJECT_ID_USER_AVATAR`, the ID SimConnect's `SIMCONNECT_OBJECT_ID_USER_AVATAR` also has.
  p44 moved the avatar through SimConnect, so whether the Vars API's write moves it too is unverified until Go to's case runs again in the sim.
  If it doesn't, the fallback is to carry this one write through our module's own SimConnect connection, as the freeze goes, which leaves `Follow` as it is.
- `Follow` moves an avatar only within 100m of the aircraft's reference point, since what the sim gives for the avatar during the Ready to fly cutscene is unmeasured, and a place read wrong would carry the pilot far off.
- It moves the avatar only when the placement moves the aircraft 100m or less, as Join's does, so a pilot on foot whose aircraft loaded at another stand or airport stays where they stand (user, 2026-12-06).
  A longer move would carry them at their old altitude above sea level, which at another airport is under the ground or above it, and p44 measured only a 4m move on a level apron.
- It moves the avatar whether or not the pilot is on foot, since a seated pilot's avatar, parked in the aircraft, keeps its spot in it the same way.
  Go to's engines-running and airborne joins, both seated, will check that the write leaves a seated pilot as they were.
- A playback of the recorder also writes its first sample at once, so an author on foot beside the aircraft goes with it to where the recording starts.
- A routine test turns the aircraft 171° with the pilot by its door, and flight-model's bench case of a joiner 10m from the pilot flying's stand loads the joiner's aircraft facing north with the joiner on foot by its door, and checks that the placement's turn to east leaves them by the door within 5cm, facing where they faced.
  On our development machine, with MSFS taking 42% of the CPU, the case passed in 3 runs, and with the carry turned off it failed with the joiner 14.14m from the door.
  The scenario's first test failed on its timing budgets in all 4 runs, with the carry and without, as it did under load on 2026-11-12 ([flight-model results](../../../experiments/areas/flight-model/results/2026-11-12-stage-16-bench-flight-model-second-rerun.txt)).

**Affects:** the flight model's first frames, now [where does a joiner's aircraft go as they enter the flight?](https://github.com/dual-input/memory/blob/main/notes/how-it-works/where-does-a-joiners-aircraft-go-as-they-enter-the-flight.md)

## 2026-12-06: A figure on foot stands at its pilot's place on the earth, so a pilot who stays out while the aircraft takes off stays where they stand

**Asked:** what the crew sees when one pilot walks around after landing while the other takes off (user, 2026-12-06).

**Expected:** what [01-avatars](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-are-the-figures-known-limits.md) gave as a known limit: on the other machine, the walker's figure stands off by up to 400ms of the aircraft's travel.

**Found:** from the code and arithmetic, with nothing run in the sim.

- The walker's machine follows the aircraft, so `Follow` draws it there 400ms behind where the flying machine draws it ([how a following PC draws the aircraft](https://github.com/dual-input/memory/blob/main/notes/how-it-works/how-does-a-following-pc-draw-the-aircraft.md)).
  The walker's core put their place in the frame of that aircraft, and the flying machine placed the figure at the same spot in the frame of its own aircraft, 400ms further along.
  So on the flying machine a pilot standing still slid along with the aircraft: about 6m from where they stood at 30 kt GS, and 25m at 120 kt GS, and rose with it once it climbed.
- `Figure` turned a figure on foot by the aircraft's pitch and bank, so the figure leaned as the aircraft did, in a climb and beside a parked aircraft that sits nose-high.
- In the aircraft's frame, a figure kept its spot on the aircraft even where the two machines draw the aircraft a little apart.
  They draw it apart only while it moves, since `Follow` writes the flying machine's pose 400ms late, and a parked aircraft's pose doesn't change in 400ms.
  Two PCs with the same scenery also agreed on the ground's elevation (seen on MSFS 2024, 2026-11-12, [does a frozen aircraft know it's on the ground?](https://github.com/dual-input/memory/blob/main/notes/findings/does-a-frozen-aircraft-know-its-on-the-ground.md)).
  So while the aircraft is parked, a figure placed on the earth lands where the aircraft's frame put it: a pilot standing at a wheel's chock shows at that chock on both machines.
- The sim doesn't let a pilot get out while the aircraft moves (user, 2026-12-06), so a pilot is on foot beside a moving aircraft only when their crew member moves it while they're out.

**Changed:** the user agreed the change (user, 2026-12-06).

- The pose's `Body::OnFoot` carries the avatar's `A:PLANE LATITUDE` and `A:PLANE LONGITUDE` in degrees, `A:PLANE ALTITUDE` in feet MSL, and `A:PLANE HEADING DEGREES TRUE`, and so does `Figure`'s slot.
  The core turns them into the aircraft's frame only for a click on foot and its hand.
- Each frame, `Figure` turns a figure on foot's place into the frame through the aircraft's pose with its pitch and bank taken out, so the figure stands upright, its hips straight above its feet.
- `Figure` carries each figure on foot's eased place and facing through the aircraft's motion since the last frame, since the spring that smooths another pilot's steps would otherwise trail a pilot standing still by its steady lag: 6.2m beside an aircraft at 62 m/s GS, the 120 kt above (arithmetic).
- A routine test has the aircraft take off past a figure on foot.
  A bench case has the bench's pilot flying, James, take off at 40 m/s GS while the other pilot, Adam, stands 6m off the left side, and checks that on James's machine Adam's figure stays within 5cm of where he stands, upright.

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/parts/figures.md), whose first known limit becomes a pilot walking alongside a moving aircraft, who shows on another machine 400ms of its travel behind, about 1m at 5 kt GS.

## 2026-12-06: Preflight's freeze held the pilot's avatar on foot, and with no model or seats to read, a pilot who sat down stayed a figure on foot

**Asked:** why did three things go wrong with figures in the user's C172 flights of 2026-12-05, on Dual Input 0.3.0 built from 30804f3a, with the user and a crew member each on their own PC, each starting cold and dark at a stand, in a C172 whose profile gives no seats?

- Preflight froze the pilot's walkaround.
- Back in the seat after a walkaround, the user's own figure stood in front of their camera.
- The crew member's figure stood off the right wing while they sat inside, and moved with the aircraft as it taxied.

**Expected:** one cause behind the last two, since both are figures on foot where a pilot sat.

**Found:** by replaying both PCs' recordings, made on MSFS 2024 SunRise 12.2.282174.999 in the streamed C172SP G1000 Passengers, on 30804f3a with log lines added to avatars.
The crew member's replay matched its run at every checkpoint.
The user's differed from its run's checkpoints from the first figure feed on, for a reason the replay doesn't show, so its sim inputs are the recording's, but what avatars did with them may not be exactly what the run did.

- **Preflight's freeze landed on the avatar.**
  Our module sent `K:FREEZE_LATITUDE_LONGITUDE_SET`, `K:FREEZE_ALTITUDE_SET`, and `K:FREEZE_ATTITUDE_SET` through `fsEventsTriggerKeyEvent`, which takes no object, and with the pilot on foot they held the avatar still:
  - On the user's PC, `SIMCONNECT_OBJECT_ID_USER_AVATAR` reported no change through the first flight's 341s on foot under the freeze, and the last flight's 124s, and the avatar turned 30ms after the last flight's freeze lifted.
  - On the crew member's PC, the avatar held where it spawned, beside the door of their copy of the aircraft, while `Follow` moved that copy 18m to where the user's aircraft stood, which left the avatar 16.4m off its right side.
    `Follow` asks for the freeze too, so it stayed on past preflight, and the crew member got in through the sim's own enter-aircraft.
    On foot in a later flight, still following, their avatar reported no change for at least 105s.
  - The routine host turns on each flag that reads off, every frame (read in `src/platform/routine-host/src/freeze.rs`, `carry_out`), and the aircraft's flags stayed off, so the module sent the events again each frame.
- **With no model and no seats to read, no camera was inside.**
  Both PCs streamed the C172, so neither had model files to read, and with no seats, the box around the seats' eyes was empty, and `inside_seats` returned false for every camera.
  Avatars keeps the figure a pilot had while their camera is outside and they hold no seat, so a pilot back from a walkaround stayed a figure on foot for the rest of the flight, and the heads the Figures tab's note promises for a profile with no seats never showed.
  - **The user's own figure:** a pilot's own figure on foot stands wherever the sim puts the avatar, and with the pilot seated, the sim parked the avatar 0.25m left, 0.57m down, and 0.68m forward of the C172's reference point, 1.84m ahead of the eye, which sat at [0.24, 0.65, -1.16] (meters, in the aircraft's frame: x left, y up, z forward).
    Turning the tab's "Walkaround" switch under "Your figure" on and off, five times in 4s, showed and hid it, and "Inside the aircraft" changed nothing.
  - **The crew member's figure:** in the last flight, 570 of the 571 poses the user's PC took from the crew member put them on foot at [-16.39, -1.15, -0.99] in the same frame, where the freeze had held them, and a figure on foot stands in the aircraft's frame, so it moved with the aircraft as it taxied.
    The crew's "Inside the aircraft" switch stayed on through the taxi, and when the user turned it off, then "Walkaround" 1s later, only the second hid the figure.
- **A streamed aircraft never counts as one whose model can't be read.**
  Avatars starts the model's job only once the aircraft has a package folder, and a streamed one has none, so the job never runs, and so never fails, and the Figures tab's note and the match check's item never show, where [A machine that can't read the models](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-do-the-figures-do-when-a-pc-cant-read-the-aircrafts-model.md) says they do.

**Changed:**

- Our module sends the freeze's events through its own SimConnect connection to `SIMCONNECT_OBJECT_ID_USER_AIRCRAFT`, which `SimConnect.h` names the pilot's aircraft, apart from the avatar's own ID.
  That it freezes the aircraft with the pilot on foot is unverified until a pilot walks in the sim under preflight's freeze.
- On a PC with no model and a profile with no seats, avatars counts every camera in the aircraft as inside, so a pilot back from a walkaround is a head at their camera, in an outside view too (user, 2026-12-06).
- `Follow`'s axis events still go through `fsEventsTriggerKeyEvent`, so whether they reach the aircraft while the following pilot is on foot is unverified.
  The core masks the same events, so sending them through SimConnect needs a check, with two pilots in the sim, that our own mask doesn't take them.
- Nothing changed for a streamed aircraft's note.

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/parts/figures.md) and [the sim seam](../core/03-sim-seam-and-wasm-module.md), each through a note at its top.

**Evidence:** in [results](results), `2026-12-05-c172-figures-users-pc.txt` and `2026-12-05-c172-figures-crew-members-pc.txt`, the replays' lines, and `2026-12-05-c172-figures-probe.patch`, the log lines added for them.

## 2026-11-18: The 58P's gear follows `GEAR ANIMATION POSITION` through the sim's own templates, which `aircraft-model` doesn't read

**Asked:** why does `aircraft-model` leave the 58P's nose gear stowed, as [the entry below](#2026-11-17-with-the-camera-read-in-our-module-a-pilot-following-in-flight-keeps-their-seat-and-their-click-lands-on-the-switch) found, and what would posing the gear where the sim draws it take?

**Expected:** that the sim's templates drive the gear, as [p22](#2026-10-03-on-foot-outside-the-click-ray-lands-within-1cm-on-the-exterior-and-the-pilot-clicks-from-up-to-6m-away) found.

**Found:** read in bksq-aircraft-baronpro 0.1.1 and the MSFS 2024 SDK 1.8.1, with the 58P's exterior posed offline by `experiments/areas/avatars/lib/animate.mjs`.

- **The 58P keys its gear with the sim's own templates.**
  `BaronProfessional_Base_EXT.xml` keys `Gear_C`, `Gear_L`, and `Gear_R` with `ASOBO_GEAR_Center_Template`, `ASOBO_GEAR_Left_Template`, and `ASOBO_GEAR_Right_Template`, and the nose wheel's steering with `ASOBO_GEAR_Steering_Template`, and each use gives only `ANIM_NAME`.
  `aircraft-model` takes an animation from a use of one of the sim's templates only when the use gives `ANIM_CODE` (`leaf` in `src/engines/aircraft-model/src/behavior.rs`), so these give it nothing.
- **The templates read the sim's gear variables.**
  In the SDK's `ModelBehaviorDefs\Asobo\Exterior.xml`, the gear templates animate from `A:GEAR ANIMATION POSITION:<ID>`, in percent over an `ANIM_LENGTH` of 100, through `ASOBO_GT_Anim_Sim`, and the steering template from `(A:GEAR STEER ANGLE:0, degrees) dnor` over 360.
- **The 58P's gear animations run 200 frames:** 0 to 100 extend the gear, and 100 to 200 compress the strut.
  The file's rest pose holds the main gear at frame 100, extended, and the nose gear at frame 0, stowed.
- **Posed at a `GEAR ANIMATION POSITION` of 50, the nose tire's lowest point sits 1.145m below the model's origin, and at 75, 1.041m.**
  The replay found the ground 1.07m below the origin beside the nose, so the sim draws the parked struts about three quarters of the way (inferred).
- The Bonanza Pro keys its gear with the same templates, and A2A's Comanche copies them into a template of its own that hands `GEAR ANIMATION POSITION` to `ASOBO_GT_Anim_Sim` (read in their behavior XML, 2026-11-18).

Unverified: whether `A:GEAR ANIMATION POSITION:<ID>` carries the strut's compression, about 50 in the air and about 75 parked, or reads 100 once extended.
Posing from it puts the nose wheel within about 10cm of where the sim draws it either way, inside the tire's 0.36m.

**Changed:** nothing in the code.
Posing the gear takes two rules in `aircraft-model`'s walk of the templates: one for a use that gives `ANIM_SIMVAR`, and a table for the sim's gear and steering templates.
The user deferred it, since the gear isn't a control, and a click there brings no hand rather than a wrong one (user, 2026-11-18).

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-are-the-figures-known-limits.md), through a known limit.

**Evidence:** the files named above; the offline posing's scripts weren't kept.

## 2026-11-17: With the camera read in our module, a pilot following in flight keeps their seat and their click lands on the switch

**Asked:** stage 16b's session in the sim, with the platform's `Camera` reading the camera in our module: does a pilot whose 58P follows a bench core's aircraft in flight keep their seat, and does their click put their hand on the switch, at about 85 m/s and 130 m/s, in active pause, with ChasePlane off, and after they take control in flight?
Does a click on the exterior on foot bring a hand, since `Camera` reports only when the sim gives both referentials?
And what does our module's update cost with `Camera` added?

**Expected:** every case to pass, since [p30](#2026-11-17-inside-our-module-before-the-routines-write-a-following-machines-camera-reads-at-the-eye-in-every-referential) read the camera at the eye inside the module before the routine host's frame.

**Found:** with `tools/sim/camera.ts`, on MSFS 2024 SunRise 12.2.282174.999, 2026-11-17, in the Black Square Baron 58P at a stand, with a bench core as the pilot flying.
The 58P's profile locates no switch, so the script judged each click against the pilot's own click on the same knob at the stand.

- **Following at 85 m/s**, the pilot kept their seat, their eye at most 1.7cm from the stand's over 73 feeds, and the click's hand landed 1.3cm from the stand's.
- **At 130 m/s**, the eye stayed within 3.0cm over 71 feeds, and the hand landed 3.3cm off.
- **In active pause**, the hand landed 1.3cm off.
- **With ChasePlane off**, the hand landed 3.3cm off.
  The pilot moved the camera to bring the knob into view after turning ChasePlane off, then clicked, so the click followed a camera that had just moved.
- **Flying**, after the pilot took control in flight and engaged the autopilot at about 160 knots, the eye stayed within 0.8cm over 78 feeds, and the hand landed 2.8cm off.
- **On foot**, the figure stood on the ground, and clicks around the nose wheel brought no hand.
  A replay of the recording, by a build that logged each click's cast, showed each click cast from the camera's `WORLD` reading, 1.0m above the crouching figure's feet, beside the nose.
  So `Camera` reports on foot, and `fsCameraGet` gives `SIMOBJECT` there too.
  A ray from that spot toward the aircraft's center met the nose's skin 0.75m away.
  Rays cast up from the ground under the aircraft met both main tires, 1.5m either side of the center, and under the nose a gear door 0.3m up: our posed exterior has the nose gear stowed, so a ray through where the sim draws the nose wheel meets nothing.
  That's the gap [p22 found](#2026-10-03-on-foot-outside-the-click-ray-lands-within-1cm-on-the-exterior-and-the-pilot-clicks-from-up-to-6m-away): the sim's templates drive the gear, and `aircraft-model` leaves it as the file stores it.
  In a second run, a click on the nose's skin on foot brought a hand on the nose, where its ray met it.
- **Our module's update**, over the 300 frames before each reading, against the stage 16 figures in [how long does our module's update take with Lead or Follow?](https://github.com/dual-input/memory/blob/main/notes/findings/how-long-does-our-modules-update-take-with-lead-or-follow.md): 91µs to 180µs at p99 with `Lead`, and 207µs to 335µs with `Follow`.

  | Routines running | p50 | p99 | Most |
  | --- | --- | --- | --- |
  | `Lead`, `Figure`, and `Camera`, on the stand | 52µs | 219µs | 250µs |
  | The same, in the second run | 52µs | 131µs | 169µs |
  | `Follow`, `Figure`, and `Camera`, in flight | 65µs | 293µs | 519µs |
  | `Lead`, `Figure`, and `Camera`, in flight | 58µs | 335µs | 348µs |

**Changed:**

- The user accepted our module's update as measured, against the 91µs to 335µs at p99 they accepted for stage 16 (user, 2026-11-17).
- The exterior's gear stays as its file stores it, a known limit of [01-avatars](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-are-the-figures-known-limits.md), and posing it from the sim is deferred ([the entry above](#2026-11-18-the-58ps-gear-follows-gear-animation-position-through-the-sims-own-templates-which-aircraft-model-doesnt-read); user, 2026-11-18).
- `tools/sim/camera.ts` asks for the left main wheel on foot, and with ChasePlane off, for the knob in view before the head holds still.

**Affects:** [stage 16b](../build/plan.md#16b-a-following-pilots-camera), whose session this is, and [01-avatars](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-are-the-figures-known-limits.md), through a known limit.

**Evidence:** the script's reports, [the first run](results/2026-11-17-stage-16b-session-first-run.txt) and [the on-foot retry](results/2026-11-17-stage-16b-session-on-foot-retry.txt), and [the replays' casts on foot](results/2026-11-17-stage-16b-session-on-foot-replay.txt).

## 2026-11-17: Inside our module, before the routines write, a following machine's camera reads at the eye in every referential

**Asked:** on a following 58P in flight, which reading of the camera stays at the pilot's eye after `Follow`'s write: `SimConnect_CameraGet` from outside the sim, as the core reads it, in each of its four referentials, or `fsCameraGet` inside our module, before or after the routine host's frame?

**Expected:** a reading inside the module before the routine host's frame, if the sim places the camera from the pose before `Follow`'s write, as [the entry below](#2026-11-17-on-a-following-machine-the-camera-reads-one-frame-of-the-aircrafts-motion-behind-the-seat-on-every-axis) inferred.

**Found:** with [p30](../../../experiments/areas/avatars/p30-following-camera/run.ts), on MSFS 2024 SunRise 12.2.282174.999, 2026-11-17, in the Black Square Baron 58P at a stand.
A bench core flew as the pilot flying, and its stand-in aircraft climbed 3,000 ft straight up, then flew straight at 40 m/s, 85 m/s, and 130 m/s, turned, and climbed, while the 58P followed it.
The sim ran at 30 fps, and ChasePlane 26.39.1 drove the camera in every phase but the last.
Each cell is how far the reading sat from the pilot's eye, along the aircraft, at the median:

| Reading | At 40 m/s | At 85 m/s | At 130 m/s |
| --- | --- | --- | --- |
| One frame of the aircraft's travel, for comparison | 1.33m | 2.83m | 4.33m |
| `SIMOBJECT`, `EYEPOINT`, or `SIMOBJECT_DATUM`, from outside the sim | 1.33m behind | 2.82m behind | 4.31m behind |
| `WORLD` from outside the sim, through the pose read at period `SIM_FRAME` that arrived just before it | 0.00m | 0.01m | 0.02m |
| Any of the four inside our module, before the routine host's frame | 0.00m | 0.01m | 0.02m |
| Any of the four inside our module, after the routine host's frame | 1.33m behind | 2.82m behind | 4.31m behind |

- **The pose the module read after the routine host's frame was the one `Follow` wrote**, 2.83m ahead of the pose before it, at 85 m/s, and the camera then sat where the pose before had put it.
  So the sim places the camera from the pose before `Follow`'s write, and a reading turned into the aircraft's frame after the write lands one frame of travel behind.
- **Climbing straight up at 91 m/s**, the shifted readings sat 2.98m below the eye, and the module's reads before the routine host's frame sat within 6cm.
- **`WORLD` through the pose read beside it** stayed within 2cm at p99 at each speed in straight flight, over 1,090 reads, and one read of 304 in the climb straight up was 0.74m off.
  It lands right only because SimConnect sent that frame's pose before the camera's answer, an order no document promises.
- **In the turn**, the readings that didn't shift spread up to 0.43m, inside the module and from outside alike, so the camera itself moved, and ChasePlane, which drove it, moves the camera in a bank (unverified: no turn ran with ChasePlane off).
  In the last phase, level at 85 m/s with ChasePlane off, those readings held within 1mm of each other, 0.21m behind where they sat on the stand with ChasePlane on.
- **`fsCameraGet` gives what `SimConnect_CameraGet` gives:** on the stand, the same place within 1mm, with the yaw in its second angle and the roll in its third.

**Changed:** the design, which [stage 16b](../build/plan.md#16b-a-following-pilots-camera) builds: the platform reads the camera through a routine of its own in our module, `Camera`, behind a subscription of the sim service's, `cameras`, and avatars subscribes in place of its call to `camera` each frame (user, 2026-11-17).
The routine host reads it during `Camera`'s frame, before it carries out any routine's writes, so it reads what p30 read before the routine host's frame.
`WORLD` through a pose read from outside the sim also gave the eye, and the user chose the module's read, since it leans on no order of SimConnect's messages, and the platform's, since reading the camera is the sim seam's work, which any feature may need.

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/parts/figures.md), [03-sim-seam-and-wasm-module](../core/03-sim-seam-and-wasm-module.md), [the code map](../architecture/02-code-map.md), and [testing](../build/02-testing.md), each through a note at its top.

**Evidence:** [p30's report](../../../experiments/areas/avatars/results/p30-following-camera-2026-11-17-17-36-34.txt), with every reading from outside the sim in [its `.ndjson`](../../../experiments/areas/avatars/results/p30-following-camera-2026-11-17-17-36-34.ndjson) and every frame inside our module in [its `-module.csv`](../../../experiments/areas/avatars/results/p30-following-camera-2026-11-17-17-36-34-module.csv).

## 2026-11-17: On a following machine the camera reads one frame of the aircraft's motion behind the seat, on every axis

**Asked:** is the shift [the entry below](#2026-11-12-on-a-following-machine-in-flight-the-camera-reads-1m-to-3m-behind-the-pilots-seat-so-the-crew-sees-that-pilot-as-a-head-in-the-cabin) found one frame of the aircraft's travel, as it guessed with no frame rate logged, and does it run along the aircraft's motion on every axis?

**Expected:** one frame, from that entry's arithmetic.

**Found:** from replays of both pilots' recordings of the first flight with friends, made on MSFS 2024 SunRise 12.2.282174.999 on 2026-11-11 and replayed on 2026-11-17 by a build of the release's tree that logged every camera read, with the frame rate of the sim's `Frame` event before it, and every sample `Follow` was fed.
Both replays matched every checkpoint.
The velocity `Follow` drew at a read is the samples' body velocity 400ms before it.

- **A read sits behind the seat's eye by the body velocity `Follow` drew times one frame's time, on each axis.**
  On the host's PC, over 66,311 reads in flight, the shift along the aircraft was 0.98 of that frame's travel at the median, 0.85 at p10, and 1.10 at p90.
  The shifts up and sideways each followed the velocity on their own axis over one frame, at 0.95 and 0.99 of it.
- **It follows each frame's time, not a fixed delay.**
  The host's sim ran at 25 fps to 76 fps, and the shift divided by the velocity followed the frame's time: 29.4ms at 30 fps to 35 fps, 17.3ms at 45 fps to 60 fps, and 12.8ms over 60 fps, against frames of 30.1ms, 18.3ms, and 13.2ms.
  Read by read, the two correlate at 0.91.
  So the faster the sim runs, the smaller the shift: 1.0m to 1.6m at the host's 68 fps to 76 fps, and 2.6m to 3.1m at the joiner's 30 fps, from 70 m/s to 100 m/s.
- **Nothing shifts while the pilot flies, or while a following aircraft stands still:** within 3cm of the seat's eye at the median on both PCs, and within 8cm at p99 flying over 20 m/s.
- **A correction from outside the sim leaves decimeters.**
  Adding back the drawn velocity times the `Frame` event's frame time leaves a read from 0.13m behind to 0.21m ahead of the eye at p10 and p90 on the host's PC, and from 0.16m behind to 0.73m ahead on the joiner's, whose sim reported 30 fps at every read, so its frame rate told nothing of each frame's time.

The mechanism this fits, unverified: the sim places the camera from the pose before `Follow`'s write, and `SimConnect_CameraGet` turns that place into the aircraft's frame through the pose after it, while the pilot's own view draws both from one pose.

**Changed:** nothing in the code.
[p30](../../../experiments/areas/avatars/p30-following-camera/run.ts) reads the camera on a following 58P in flight in each of `SimConnect_CameraGet`'s four referentials from outside the sim, and through `fsCameraGet` from inside our module on both sides of the routine host's frame, to find a reading the write doesn't shift.

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/parts/figures.md), whose note on the shift had it fit one frame, unverified.

**Evidence:** [results/2026-11-17-camera-shift-against-speed-and-frame-rate.txt](results/2026-11-17-camera-shift-against-speed-and-frame-rate.txt).

## 2026-11-12: On a following machine in flight the camera reads 1m to 3m behind the pilot's seat, so the crew sees that pilot as a head in the cabin

**Asked:** in [stage 16](../build/plan.md#16-flight-model-sync)'s first flight with friends, the pilot flying saw the other pilot, whose camera was in a pilot's seat, as a head and a hand floating in the rear of the cabin.
Where did the following pilot's own core read its camera?

**Expected:** at the seat's eye, since `SimConnect_CameraGet`'s `SIMOBJECT` referential gave the camera in the aircraft's frame at up to 185 kt GS ([entry below](#2026-10-03-in-the-right-seat-the-figures-hands-followed-the-yoke-rules-with-the-right-hand-on-the-yoke-and-the-module-held-it-in-its-seat-at-up-to-185-kt-gs)), in an aircraft the sim flew.

**Found:** from a replay of each pilot's recording of the flight, 2026-11-11, on MSFS 2024 SunRise 12.2.282174.999, with a temporary log line in avatars' `camera_read` for every 10th read, since taken out.

| The pilot's PC | While that pilot flew | While they followed, on the ground | While they followed, in flight |
| --- | --- | --- | --- |
| The host's | z = -0.14m at the median, -0.15m to -0.06m | -0.14m to -0.12m | -1.0m to -3.2m at the median of each 30s, -4.6m at most |
| The joiner's | -0.15m at the median, -0.14m at p90, -1.53m to 0.26m, with 12 of 4,177 reads sent as a head | -0.13m to -0.12m | -2.7m to -3.2m at the median of each 30s, -3.7m at most |

- z is the camera's place along the aircraft, forward positive, and the 58P profile's two seats have their eyes at -0.144m.
  The camera's x and y read the same following as flying.
- **In flight, a following pilot's core took them out of their seat and sent a head at the place it read**: in the 30s windows whose median passed 0.9m behind the seat, 6,602 of the host's 6,665 logged reads and all 364 of the joiner's gave a head.
  The host's other 63 are 62 in the window where the shift first passed 1m and one read at -0.45m.
  We haven't looked at when the joiner's 12 heads while flying fell.
  On the host's PC the shift grew as the aircraft began to move, with 30s medians of -0.23m to -0.38m, before it passed 1m.
- The shift fits one frame of the aircraft's travel: at a ground speed of 85 m/s, which we take for the Baron's cruise since the logs hold no speed, 1/30s is 2.8m and 1/60s 1.4m (arithmetic; neither PC's frame rate was logged).
  `Follow` writes the frozen aircraft's pose once a frame, so the sim may answer `SimConnect_CameraGet` with the camera where the last frame's pose put it, against the pose this frame wrote (unverified).
- The pilot's own view isn't shifted: both pilots flew and followed from their seats with the cockpit where it belongs.
- The stage's sessions in the sim couldn't show this: their only following machine was the real one, whose own figure no one sees, and the second pilot's camera was a constant.
- The click's ray is cast from the same camera, so a following pilot's hand may reach the wrong place too (read in `src/features/avatars/core/src/mouse.rs`, `cast`; unverified in the sim).

Both recordings replayed with every checkpoint matching, the host's on another CPU than recorded it, an AMD Ryzen 9 9950X against our AMD Ryzen 7 7800X3D.

**Changed:** nothing in the code yet.
A correction worked out in the core, the aircraft's velocity times the frame's time, would leave the head moving by decimeters wherever frame times vary, since 5ms more or less at 85 m/s is 0.43m (arithmetic).
What would settle the fix is a read, on a following 58P in flight, of the camera in each of `SimConnect_CameraGet`'s referentials beside the pose `Follow` wrote that frame, to find a reading the pose's write doesn't shift.

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/parts/figures.md), through a note at its top.

**Evidence:** [results/2026-11-12-camera-read-on-a-following-machine.txt](results/2026-11-12-camera-read-on-a-following-machine.txt), and the flight's logs, which [does a following aircraft move smoothly between two real PCs?](https://github.com/dual-input/memory/blob/main/notes/findings/does-a-following-aircraft-move-smoothly-between-two-real-pcs.md) names.

## 2026-11-11: With Steam's overlay open, the window under the cursor is still the sim's

**Asked:** [01-avatars' known limits](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-are-the-figures-known-limits.md) leave a click on another program's window over the sim's view bringing a hand, and name a check of the window under the cursor that would stop it.
Would that check swallow every click while an overlay such as Steam's is open over the sim?

**Expected:** no prediction: an overlay can be a window of its own or drawn inside the game's.

**Found:** in [stage 16](../build/plan.md#16-flight-model-sync)'s two sessions in the sim, on MSFS 2024 SunRise 12.2.282174.999, 2026-11-11, `tools/sim/flight-model.ts` read `WindowFromPoint` under the cursor and the foreground window 5 times a second while the pilot opened Steam's overlay with Shift and Tab, clicked over the cockpit, and closed it.

- In the first session all 34 reads gave the sim's own window, `FlightSimulator2024` with the class `AceApp`, under the cursor and in front, and the pilot confirmed the overlay had opened (user, 2026-11-11).
  Steam draws its overlay inside the sim's window, so a check of the window under the cursor passes a click made through it.
- In the second session the pilot also used Discord and the Claude app during the step, and the reads gave each of those windows while the cursor was over it, and 5 reads gave another program's window with the sim still in front, 4 of them the Claude app's.
  That's the case the check is for: another program's window under the cursor while the sim reads as in front.

**Changed:** nothing in the code.
The check would swallow no click through Steam's overlay, and it can't tell a click on the overlay from one on the cockpit, so a hand still comes for a click in the overlay.

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/parts/figures.md), whose known limit can take the check when a stage builds it.

**Evidence:** [the first session's report](../../../experiments/areas/flight-model/results/2026-11-11-stage-16-session-first-run.txt) and [the second's](../../../experiments/areas/flight-model/results/2026-11-11-stage-16-session-second-run.txt).

## 2026-11-05: A click that took the focus from the sim left a figure's hand out, and the rest of the session passed

**Asked:** the checks left from [the session's first half](#2026-11-05-the-session-in-the-sim-the-figure-spawns-and-sits-the-sim-sizes-it-by-its-257m-at-rest-sphere-and-a-pilot-on-foot-read-as-seated), in the Baron 58P at KPVD, with a real core and the scripted second pilot: on foot, a flight restart, a hand on a yoke that moves, the yoke's buttons, the hand that seemed to stay after a click on the sim's menus, `profile-author`'s seat objects, and the two budgets.

**Expected:** the checks to pass, and each budget to hold or to say how far off it is.

**Found:** measured on MSFS 2024 1.9.21.0.

- **On foot:** with `E:IS AVATAR` fixed, the second pilot's `Figure` read this pilot as `on-foot`, and the seat emptied.
- **A flight restart:** through two restarts the second pilot's figure stayed in its seat and posed, seen from the cockpit and from outside, and its head then turned on command (user).
  Neither the core's log nor the module's says whether a restart resets the sim's variables, so [the case about a reset](https://github.com/dual-input/memory/blob/main/parts/figures.md) passes for a restart and stays open for a reset (unverified).
- **A yoke that moves:** the second pilot's hand stayed on its yoke through the yoke's full travel (user), so a frame maps to an animation's time as `aircraft-model` takes it, as far as the eye can tell.
- **The yoke's buttons:** in the 58P they're nodes below `Yoke_L` and `Yoke_R` (read in bksq-aircraft-baronpro 0.1.1, `BaronProfessional_Base_INT.gltf`), and a click on the autopilot disconnect brought a `thumb`.
- **The hand that stayed:** a click that takes the focus from the sim reads as in front at its press and not at its release, and the helper crossed the mouse only while the sim's window was in front, so the press crossed and the release didn't.
  The hand stayed out for 38s in one case, until the next click.
  With a left release crossing whatever is in front, a hand on a yoke button and one on a panel switch each let go within about 3s of a hold with Alt+Tab in the middle of it.
- **The sim's menus:** a click on the top menu bar brought a `point` for as long as the click, about 1s each, and it let go, so the first half's hand that stayed was this focus bug or a held press (unverified which).
- **`profile-author`'s seat objects:** `SimConnect_RequestDataOnSimObjectType` takes no flags, so its answers carry no tags, and `sim-client` read the first bytes of `SEAT_DEFAULT_Pilot` as a tag and lost the answer.
  The stand-in sent tags, which hid it.
  With the answers read in order, the tool lists `SEAT_DEFAULT_Pilot`.
- **The module's update:** Developer Mode's WASM Debug window reads 0ms for a standalone module ([core log](../core/log.md)), so `experiments/areas/avatars/p29-sim-session/update-timer.patch` times `module.frame()` with WASI's clock, and `update-times.mjs` reads it each 300 frames.
  Stages 16 and 18 share this budget and can apply the same patch.

  | State, with two figures | p50, median of windows | p99, median of windows | Most |
  | --- | --- | --- | --- |
  | Before the session | 3µs | 11µs | 115µs |
  | Seated, both idle | 86µs | 146µs | 272µs |
  | Seated, the second pilot's head turning | 85µs | 136µs | 262µs |
  | Seated, the second pilot clicking | 85µs | 139µs | 316µs |
  | This pilot on foot | 80µs | 127µs | 392µs |

  The cost barely moves with what the figures do, so it's the work done every frame, not the writes.
  An earlier run of the same seated idle read 68µs and 113µs, so runs differ by about a quarter.
  The sim has flagged our modules' DLLs as a debug build beside a release WASM build ([architecture log](../architecture/log.md)), which may inflate these, and we haven't timed the module outside Developer Mode (unverified).
- **The sim's frame:** `crowd.mjs` spawned 50 figures at each level's distance and showed 48, with the frame rate uncapped and the sim in front, at 54.8 fps before and 54.7 fps after, and the screenshots show each crowd in view.

  | Each figure in view | Still | Every joint moving |
  | --- | --- | --- |
  | LOD0, about 2m to 3m from the camera | 64µs | 105µs |
  | LOD1, from about 8m | 43µs | 81µs |
  | LOD2, from about 30m | 35µs | 63µs |
  | p28's figure, the budget | 16µs to 21µs | 26µs to 37µs |

  Moving includes the module writing all 27 joints each frame, which `Figure` doesn't do for a joint that didn't move.
  The first run is invalid: the sim's object IDs come in clusters millions apart, and the probe's range of 24 million stalled the sim for seconds just before each still measurement.
- The parked 58P's pitch is −1.4°, which over about 0.9m of hips comes to about 2cm, the offset the figure on foot holds (arithmetic).

**Changed:**

- A left release crosses whatever is in front, and a press or a notch with the cursor off the sim's window doesn't cross ([core helper](../core/04-core-helper.md)).
- `sim-client` reads an answer with no tags in the definition's order, and the stand-in answers a by-type read so.
- The user accepted both budgets as measured for this stage: two figures in the cockpit cost about 0.13ms to 0.21ms of an 18ms frame, and the module about 0.14ms (user, 2026-11-05).
- New seats start from the 58P's tuned knees, feet, and eye, and the Figures tab says when an aircraft has no profile (user, 2026-11-05).

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/parts/figures.md), [04-core-helper](../core/04-core-helper.md), [the code map](../architecture/02-code-map.md), and [stage 17](../build/plan.md#17-avatars).

**Evidence:** [the update times](../../../experiments/areas/avatars/results/p29-update-times-2026-11-05-17-45-50.ndjson), [the crowd](../../../experiments/areas/avatars/results/p29-crowd-2026-11-05-18-27-18.ndjson), its [invalid first run](../../../experiments/areas/avatars/results/p29-crowd-2026-11-05-18-22-52.ndjson), and [the objects near the aircraft](../../../experiments/areas/avatars/results/p29-titles-2026-11-05-18-00-15.ndjson).

## 2026-11-05: A pilot's own figure on foot stands on its avatar, a frame behind, since the spring left it 150ms late and a lead overshoots every stop

**Asked:** the user saw their own figure trail their avatar on foot, and asked how late it was and whether it could be pinned.
Then, with it pinned and led by a frame, they saw a flicker at each stop, and asked whether the lead caused it.

**Expected:** about 2 to 3 frames in transit plus 100ms from the spring, whose steady lag is 2 divided by its rate of 20 (arithmetic), and from burst screenshots we'd written down about 0.2s to 0.3s.

**Found:** measured on MSFS 2024 1.9.21.0, in the Baron 58P at KPVD, at about 30 fps, by `experiments/areas/avatars/p29-sim-session/own-figure-lag.mjs`, which reads the avatar and the figure on `SIM_FRAME` and finds the delay that best lines up their paths.

| How the figure gets its place | Delay | Gap moving, median | Gap moving, max | After a stop |
| --- | --- | --- | --- | --- |
| From the core, on the spring | 150ms | 31cm | 93cm | Arrives within 3cm in 168ms |
| From the avatar in `Figure`, led by a frame | 0ms | 2cm | 8cm | One step too far, then snaps back |
| From the avatar in `Figure`, with no lead | 30ms | 5cm | 9cm | Takes its last step and holds |

The first run's median speed was 2.03 m/s and its top speed 6.13 m/s, and the others kept to about 2 m/s, since the user only walked.

- `Figure` can read the avatar through `FS_OBJECT_ID_USER_AVATAR`, `FS_OBJECT_ID_MAX + 1`, on the same `A:PLANE` variables as an aircraft.
- The avatar stops dead: at each of 11 stops with the lead on, its step went from 6.7cm to 0 in one frame.
  The figure stepped 6.5cm to 6.8cm more, 5cm to 8cm past it, and stepped back the frame after.
- The lead by a frame is right while walking, so a write lands a frame after the read, as in an aircraft.
- The avatar's `A:GROUND VELOCITY` and `A:VELOCITY WORLD X` and `Z` fell to 0 on the same frame its step did, so its speed gives a lead no warning of a stop, and neither does its place.
  `A:VELOCITY BODY Z` read 0 throughout.
- The figure stands about 2cm off the avatar when both are still, whichever way it faces, and that didn't change between the runs; the aircraft's tilt, which turns the figure's hips off vertical, is the likely cause (unverified).
- A burst of screenshots with the camera looking down at the led figure shows it in one spot on screen, where the spring's burst showed it swinging around the camera.
  At that spot the camera cuts the chest ball open, as a large arch across the lower half of the view, with the hips and limbs inside it, also cut.

**Changed:**

- The figure's slot gains `own`, and `Figure` places this pilot's own figure on foot on the avatar's place with no spring, no lead, and no ease on its facing.
  If the sim doesn't give the avatar's place, it goes where the core feeds, with no spring.
- The user judged it by eye: no flicker, and the lag is noticeable but acceptable at this stage (user, 2026-11-05).
- The same run settled that this pilot's own figure on foot hides its head and neck and fades its hands, as in a seat (user, 2026-11-05).
- The arch waits for the later pass on the figure (user, 2026-11-05).

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/parts/figures.md), and [stage 17](../build/plan.md#17-avatars).

**Evidence:** [the spring](../../../experiments/areas/avatars/results/p29-own-figure-lag-2026-11-05-17-10-42.ndjson), [the lead](../../../experiments/areas/avatars/results/p29-own-figure-lag-2026-11-05-17-32-10.ndjson), [the lead, with the avatar's speeds](../../../experiments/areas/avatars/results/p29-own-figure-lag-2026-11-05-17-38-19.ndjson), and [no lead](../../../experiments/areas/avatars/results/p29-own-figure-lag-2026-11-05-17-46-58.ndjson).

## 2026-11-05: The session in the sim: the figure spawns and sits, the sim sizes it by its 2.57m at-rest sphere, and a pilot on foot read as seated

**Asked:** stage 17's checks in the sim, in the Baron 58P at KPVD, with a real core and a scripted second pilot on a bench core (`experiments/areas/avatars/p29-sim-session/second-pilot.ts`).
The session stopped early at the user's word, so part of the list is still open.

**Expected:** the checks in [stage 17's tests](../build/plan.md#17-avatars) to pass, and the sim to size the figure by either of two spheres, unknown until now.

**Found:** measured on MSFS 2024 1.9.21.0.

- The figure spawned from our `PANEL_PATCH` package, and ending `profile-author` removed every figure it made, so closing a connection removes its AI objects.
- The sim sizes the figure by its meshes at rest, hidden telescope pieces included: Debug LODs drew a sphere around the cockpit, and the level followed `minSize` as documented.

  | Distance from the reference point | Level, at `minSize` 40 and 12 | Size on screen |
  | --- | --- | --- |
  | A seat away | LOD0 | 375% |
  | 7m | LOD0 | 50.4% |
  | 10m | LOD1 | 35.8% |
  | 20m | LOD1 | 18.2% |
  | 35m | LOD2 | 10.5% |

  Each reading comes to about 368 divided by the camera's distance in meters, at the default cockpit zoom.
- A click passed through the pilot's own figure to the switch behind it (user).
  Their own arms cover what's behind them, which the user wants gone.
- The second pilot's figure took the 58P's right yoke, and its click brought its other hand to the panel, in the sim.
- The chase view kept the pilot's seat, and the camera moved back into the cabin made them a head, read from the order the user went through the views.
- A pilot on foot stayed seated.
  The core logged `the sim refused a call of avatars'` with exception 7, `NAME_UNRECOGNIZED`, then 3, at the load: SimConnect takes `IS AVATAR` with no prefix, as p01's comment had said, and `sim-client` passed `E:IS AVATAR` on.
- `profile-author` listed no seat objects within 50m in this flight, where the checklist expected `SEAT_DEFAULT_Pilot`, and we haven't looked into why.
  It seeded the right seat from `PILOT_1`, and the left seat is that seat's mirror.
- The real pilot's pose held a `point` hand from 12:13:14 to at least 12:14:25 while their camera menu was open, so a click on the sim's own menus may bring a hand, and it may stay (unverified).
- The legs as first seeded were wrong: the seat's `feet` stretched the shin to the floor in a hairpin, where the probes' figure had short legs that curve and hang.
  The knee had 6 segments, against the probes' tuned 12, with no reason recorded anywhere, and it showed kinks.
- `node tools/bench.ts session` passed 22 of 23 with the sim running.
  `both pilots ready` failed its check that no input takes over 1ms, slowest 2,566µs.
  With the sim closed, on the tree with the seats, `avatars` and `session` passed all 42, so the load from the sim is the likely cause (unverified).

**Changed:**

- The user tuned the figure in `tools/figure-viewer`, whose new Legs section draws at once: hips 0.16m, knee arc 0.249m in 12 segments, bend 50°, shin 0.0945m.
  LOD00 draws 60,160 triangles and 70 draw calls, LOD01 5,328, and LOD02 2,192.
- `minSize` is 100 and 18, so by the readings above LOD0 holds to about 3.7m and LOD1 to about 20m (arithmetic; we haven't watched the switch since).
- The 58P's profile has its two seats, hip `[±0.282, 0.212, -0.09]`, knees `[-0.044, 0.218]`, feet `[-0.198, 0.51]`, and eye `[0.643, -0.054]`.
- `sim-client` and the stand-in take `E:` off a variable's name, with a test, built and installed but not yet run in the sim.
- The user passed walking, running, and crouching for this stage with visual issues, and moved those and translucent arms and hands to a later pass, with the pilot's own arms hidden if translucency fails (user, 2026-11-05).

**Still to do in the sim:** on foot again with the fix, a live figure's `Z:` values across a reset, a hand on a yoke that moves, the 58P's yoke buttons, `Figure` against 0.1ms with two figures, and frame time against p28.

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-are-the-figures-known-limits.md), and [stage 17](../build/plan.md#17-avatars).

## 2026-11-05: The figure's closest level of detail draws 47,104 triangles, since the pilots sit an arm's length apart

**Asked:** how round the figure's closest level of detail should be, with the user's direction of no compromise there, since the pilots sit side by side.

**Expected:** 24 rings, 48 segments, and 24 stick sides to be enough, against today's 10, 16, and 10.

**Found:** the user compared three in `tools/figure-viewer`, each at 46 draw calls.

| Rings, segments, stick sides | Triangles as posed | Vertices |
| --- | --- | --- |
| 10, 16, 10 | 4,128 | 4,435 |
| 24, 48, 24 | 26,880 | 18,958 |
| 32, 64, 32 | 47,104 | 30,834 |

The second could also work, and the third is smoother (user, 2026-11-05).
The user took the third: figures in the cockpit are always close, and most flights have no more than two of them.
Its `LOD00.bin` is 384 KB as compiled.
What its triangles cost a frame isn't measured, and the session in the sim measures it against p28's figure.

**Changed:** `DETAILS` in `model.ts` holds 32, 64, 32 at LOD00, the old LOD00 at LOD01 with 4,128 triangles, and the old LOD01 at LOD02 with 1,688.
`BUDGET` in `tools/lib/figure.ts` is 48,000, 6,000, and 2,500 triangles, which keeps LOD01 and LOD02 under the 7,500 and 2,500 of Asobo's characters (read in the MSFS 2024 SDK, `LodProcessingPresets/Characters.xmlod`).
The `minSize` of each stays at 40, 12, and 0 until the session in the sim shows which bounding sphere the sim measures: at rest, the hidden 2.56m telescope pieces make it 2.57m against about 0.7m for the figure, and a switch at 20m is a `minSize` of about 22 by the first and about 6 by the second, at a 60° vertical field of view (arithmetic).

**Affects:** [stage 17's budget for the figure](../build/plan.md#17-avatars).

## 2026-11-04: A large model costs the loop about 0.23ms a megabyte at each load, and the A350's and A220's cockpits are attachments we don't read

**Asked:** the user accepted the 58P's 5.6ms on the loop at each load, and asked what happens with a large aircraft, such as an A350 or an A380.

**Expected:** the same cost, growing with the model's size.

**Found:** measured on our development machine, with no sim running, each aircraft's model built as the model's job builds it, in the first preset of each.

| Aircraft | Model | Triangles | Built | On the loop at the load | In a recording at each load |
| --- | --- | --- | --- | --- | --- |
| Baron 58P | 29.2 MB | 802,277 | 0.18s | 5.8ms | 14.0 MB |
| Bluebird 757-200, `bbs-757-200-pw` | 582.9 MB | 15,512,386 | 4.07s | 136.8ms | 238.6 MB |

- So the 757 runs past three of [01-avatars' budgets](https://github.com/dual-input/memory/blob/main/parts/figures.md): 60 MB for the model and 2s for the job, both set for the 58P, and the loop's 1ms, and its cast stays well inside, at 31µs at p99.
  The model stays in memory through the flight, and while it's handed over the core holds up to three copies, about 1.7 GB for the 757 (arithmetic from the kernel's copy and the recording's).
- The A380 ships as `.fsc`, so its `aircraft.cfg` isn't on disk: the job fails at once, and the pilot gets the tab's note and the crew the match item, as [a machine that can't read the models](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-do-the-figures-do-when-a-pc-cant-read-the-aircrafts-model.md) has it (read in inibuilds-aircraft-a380, in Official2024).
- The A350 and the A220 are modular: `common/model/interior.xml` names a `Helper.gltf` with nothing in it, and a preset's `attached_objects.cfg` attaches the real cockpit (read in inibuilds-aircraft-a350, in `A350-1000_Default_Cabin`).
  `aircraft-model` doesn't read attachments, so the job built a model of 0 triangles and called it taken: no click brought a hand, and nothing said why.
  p27 ran in the A350 on three cockpit files it was pointed at, which `aircraft-model`'s walk doesn't find.
- The PMDG 777-300ER's job fails too, with `the model names no glTF`, which we haven't looked into.

**Changed:** a cockpit with no triangles now fails the job, so it reads as a model that machine can't read, with a test and a bench case.
The user accepted the loop's cost as a known limit, and left the deadband's run to tuning in the sim (user, 2026-11-04); 01-avatars' note at the top and its known limits say so.

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-are-the-figures-known-limits.md).
Reading a modular aircraft's attachments is unplanned, and whatever does will meet the sizes above, since the A350's parts come to 4.3 GB of glTF and buffers, every level of detail included.

## 2026-11-04: The bench runs 17 of 01-avatars' 19 cases on an aircraft of our own, the hands keep their times, and the model costs the loop 5.6ms a load against a budget of 1ms

**Asked:** whether avatars does on two cores what [its cases for the bench](https://github.com/dual-input/memory/blob/main/parts/figures.md) say, off the sim, on an aircraft package of our own, and whether the 58P's model stays inside [its budgets](https://github.com/dual-input/memory/blob/main/parts/figures.md).

**Expected:** the cases to pass, with the times as written, and the model taken within the 1ms of a handler, since the design reads the buffer in place.

**Found:** measured on our development machine, with no sim running.

- `tools/bench/scenarios/avatars.ts` runs every case but two, each with two cores, the stand-in sim and core helper, and the routine host built natively, and every recording replays.
  The `Follow` case waits for [stage 16](../build/plan.md#16-flight-model-sync), and the 58P's budgets stay a measurement by hand, since its files can't be in the tree.
- By the core's own stamps, after a left tap the left hand took the yoke 652ms later, against 650ms, and the right let go 604ms after that, against 600ms; a wheel tap held through three notches went home after 2,322ms, against 2,300ms.
- The 58P's model, by `tests/installed.rs`: built in 0.28s against 2s, 29.2 MB against 60 MB, a cast with its posing at 86µs at p99 against 500µs, and `Model::take` in 0.43ms.
  A recording keeps it at 14.0 MB with zstd at each load, which is the figure [the recording's budgets](../recording/01-recording-and-bug-reports.md#budgets) left to this stage.
- `Model::take` isn't the whole cost, which `tests/installed.rs` can't see.
  For a 29.2 MB buffer, the kernel decoded a job's result a byte at a time in 25.8ms, and now borrows and copies it whole in 2.6ms; the recording's copy takes 2.5ms.
  With the take, that's about 5.6ms on the loop at each load, against the budget's 1ms.
  Getting under 1ms would mean sharing input bytes between the kernel, the recording, and a job's handler, which every unit's input goes through.
- A code review of the whole stage found paths where a broken aircraft file aborted or hung the core: posing code asking for a huge `case`, a string a loop doubled, a glTF accessor's count, nodes that are their own ancestors, deep XML, and templates and macros that fan out.
  Each now ends in an error or a limit, with a test.
- The same review found the hands wrong in ways the slot's kinds can't show, each fixed with a test: a hand going between rest and a grip jumped in one frame, one letting go of the yoke held up a new press by up to 600ms, and a tremor during a press took a hand off the horn.
- A deadband's run isn't quite one reach: changes under the `deadband` don't extend the hand's time on the spot, so below about 3 units a second with a `deadband` of 2 the hand goes home and reaches again, and an entry's first change always brings a hand, having no value to measure from.

**Changed:** [the plan's stage 17](../build/plan.md#17-avatars) has its bench, and 01-avatars' list for the sim gains whether a live figure's `Z:` values survive a reset of the sim's variables, which the stand-in can't show.
Whether the 1ms budget moves, and whether the deadband's run changes, are the user's to decide.

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/parts/figures.md), the code map's 1ms for a handler in [what a handler sees and does](../architecture/02-code-map.md#what-a-handler-sees-and-does).

## 2026-10-25: Stage 17 settles five items 01-avatars left open: a run of its own, the seat in the pose, an info item for a model a machine can't read, VR as a known limit, and an eye on what the figure costs

**Asked:** at the start of the build's stage for avatars ([stage 17](../build/plan.md#17-avatars)), the user decided the items [01-avatars](https://github.com/dual-input/memory/blob/main/parts/figures.md) left to it that its code depends on, and how much the figure's cost weighs now.

**Expected:** the design's defaults where it had them, a walk alone on foot, and the figure's cost left to the passenger feature that p28 measured for ([entry below](#2026-10-05-each-figure-poses-from-its-own-objects-variables-and-costs-frame-time-in-view-and-almost-none-out-of-view)).

**Found:**

- On foot, the figure runs with a gait of its own past a speed, rather than a walk whose stride and cadence rise with the avatar's speed (user, 2026-10-25).
  Both are tuned by eye, off the sim in a viewer and then in this stage's session in the sim, as the item on how the legs step has it.
- The seat stays in the pose, rather than moving to a session key, since a seat lasts only as long as the camera that took it, and a pose goes out at least every 1s (user, 2026-10-25).
- A model a machine can't read is a match-check item, at a new level of its own, `info`, under the warning and the error: the crew sees in preflight that avatar interaction isn't supported in that pilot's copy of the aircraft, so a pilot learns why their clicks bring no hand before they fly (user, 2026-10-25).
  The user chose `info` over a warning because the item states a limit rather than something gone wrong.
- How avatars tells that a pilot is in VR stays a known limit for v1, since no headset is at hand to settle it (user, 2026-10-25).
- The figure's cost is weighed now rather than in a later pass for many figures (user, 2026-10-25): a model with no more triangles, nodes, and materials than its look needs, with levels of detail; `Figure` changing a joint, and writing it, only when it moved past what shows; and its frame time measured in the sim against p28's figure.
  Writes cost nothing p28 could measure, and drawing and animating changed joints cost the rest (same entry below), so the savings come from changing less and drawing less.

**Changed:** the notes at the top of [01-avatars](https://github.com/dual-input/memory/blob/main/parts/figures.md) give these, and [stage 17](../build/plan.md#17-avatars) builds them.

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/parts/figures.md), [the session's units](../session/02-units.md#the-match-check), whose match check gains the `info` level.

## 2026-10-17: The 58P's models need no glTF compression but carry MSFS's own vertex layouts, and no Rust crate reads them, their behavior files, and their code as the core needs

**Asked:** for node 6.13's [aircraft-model engine](https://github.com/dual-input/memory/blob/main/parts/figures/aircraft-model.md), what the 58P's and the Comanche's model files hold, and which Rust crates read glTF, behavior XML, and calculator code, and cast a ray, within the loop's rules ([one loop](../architecture/02-code-map.md#one-loop)).

**Expected:** plain glTF, as the probes' own reader took it ([entry below](#2026-10-03-a-clicks-ray-cast-into-the-cockpit-model-finds-the-control-the-pilot-clicked-with-no-names-but-the-run-couldnt-pin-down-the-field-of-view)), and a crate for each job.

**Found:** a research agent read the installed packages and the crates' sources; no sim ran.

- The 58P's interior and exterior models draw 467,188 and 440,174 triangles as their scenes instance them, and none is skinned (read in bksq-aircraft-baronpro 0.1.1, `BaronProfessional_Pressurized_INT.gltf` and `_EXT.gltf`).
- In both aircraft's four LOD0 files, `extensionsRequired` is only `MSFT_texture_dds`, nothing is compressed or quantized, positions are float, indices unsigned short, and animations float and linear (read in the same package and a2a-aircraft-pa24 2.1.3).
  Normals, texture coordinates, and colors are signed bytes and shorts that core glTF doesn't allow without `normalized` or `KHR_mesh_quantization`.
- `gltf` 1.4.1 refuses `MSFT_texture_dds` unless its `allow_empty_texture` feature is on, and its typed readers end in `unreachable!()` on those texture coordinates and colors (read in gltf 1.4.1, `src/mesh/mod.rs`); its open issue #478 reports the panic for colors (documented).
- `roxmltree` refuses `A2A_Templates.xml`, which the Comanche's cockpit includes, for a `#` in its element names, and `quick-xml` 0.42 reads it (read in both crates' tokenizers).
- Of the BVH crates, `bvh` 0.13 turns on rayon by default and comes to about 415 MB at 2.6 million triangles, `obvhs` 0.4 calls `Instant::now()` in one of its builders, and `parry3d` 0.31 brings about 10 crates, while Clippy's rules see only our own crates.
- No Rust crate runs MSFS's calculator code; the probes' own operator set ran 310 of the 58P's 406 animation and visibility codes, and most of the rest failed on template parameters and `@` macros left unexpanded.

**Changed:** the aircraft model is four engines of our own, three of them small, on `serde_json` and `quick-xml`, as [the aircraft model](https://github.com/dual-input/memory/blob/main/parts/figures/aircraft-model.md) designs them.

**Affects:** [01-avatars](https://github.com/dual-input/memory/blob/main/parts/figures.md).

**Evidence:** [the research's report](../../../experiments/areas/avatars/results/2026-10-17-aircraft-model-research.txt).

## 2026-10-05: Each figure poses from its own object's variables, and costs frame time in view and almost none out of view

**Asked:** does one sim draw many of our figures, each posed from variables of its own object, and what do 2, 20, and 180 cost in frame time with every joint moving every frame ([the plan](../product/plan.md)'s step 6; [04-room-for-later](../product/04-room-for-later.md#people-beyond-the-crew))?
Then, where's the ceiling, and what does a figure out of view or hidden behind the aircraft cost?

**Expected:** joints would follow object variables as [p17's sphere's size and color did](#2026-10-03-a-model-of-our-own-compiles-from-generated-gltf-and-its-size-and-color-follow-variables-of-its-own-object), and nobody had measured the cost.

**Found:** `CROSSCHECK_FigureZ` is p24's figure with every joint and its color read from `Z:` variables of its own object.
p28 spawned it through SimConnect on a grid of 40 a row, 1.5m apart, ahead of or behind the aircraft, froze each one, and a WASM module wrote all 28 of every figure's `Z:` variables every frame, moving every joint ("moving"), holding a pose of its own ("written, still"), or writing nothing ("not written").
Each frame rate is a 10s average, with the frame rate uncapped and frame generation off unless the setup says otherwise:

- The figures stood in poses and colors of their own, at 20 and at 180, so each follows its own object's variables.
- In the PA-24 runs, writing cost nothing we could measure: "written, still" matched "not written" within 0.7ms of frame time at every count, either way, up to 28,000 `Z:` values a frame.
  In the A380 with traffic moving, "written, still" ran 2.2ms slower at 400 figures and 4.8ms slower at 1,000, but within 0.8ms at 180, 600, and 800, which reads as the traffic's noise (unverified).
- The figures' cost, in the A2A PA-24 on EGLL runway 27R, looking forward at them:

  | Figures | Not written | Written, still | Moving |
  | --- | --- | --- | --- |
  | 0 | 53.3 fps, 18.8ms | | |
  | 180 | 44.3 fps | 44.5 fps | 41.1 fps |
  | 400 | 37.4 fps | 37.4 fps | 32.2 fps |
  | 800 | 30.4 fps | 30.2 fps | 22.1 fps |
  | 1,000 | 28.4 fps | 28.1 fps | 19.5 fps |

  A still figure in view adds 16µs to 21µs to the frame, and moving every joint adds 10µs to 16µs more.
- Where the figures stood against the camera, in frame time added by 1,000 figures, or by 800 in the PA-24:

  | Setup | Not written | Moving |
  | --- | --- | --- |
  | PA-24, figures ahead, looking forward | +14.7ms | +26.8ms |
  | PA-24, figures ahead, looking backward | +1.1ms | +1.8ms |
  | iniBuilds A380 with Beyond ATC injecting traffic, figures ahead, looking forward | +16.3ms | +34.6ms |
  | A380, figures behind, looking forward | +1.3ms | +1.1ms |
  | A380, figures behind, looking backward through the aircraft from its cockpit | +13.0ms | +25.1ms |

  The A380's frame rate was about 21 fps with no figures, so a figure costs the same time whatever else the sim draws.
  Behind the aircraft and looking forward, every count stayed within about 3ms of none, the noise of a 10s average with traffic moving.
- The `L:` name table held 6,517 names before and after 1,000 figures, so `Z:` variables don't add to it.
- With the frame rate capped at 30 fps, 180 moving figures held 31.0 fps, so a cap hides the cost below it.

**Changed:** the sim skips drawing, and most animating, for figures outside the view, but draws figures hidden inside it almost in full.
So a cabin of passengers behind a pilot looking forward costs little, and the same pilot looking back at a closed cockpit door pays for most of the cabin: hidden figures cost about 80% of what they cost in view, and in the A380, 180 figures in view cost 3.4ms standing still and 7.2ms moving.
The cost is drawing and animating changed joints, and in the PA-24 runs not our writes, so a passenger feature saves by changing fewer joints less often and drawing less: a lower update rate, fewer figures moving at once, a lighter model, and a seated level of detail without legs, kept for aisle seats, since a seat map says who sits there and anyone not seated shows as a head alone (user, 2026-10-05).
Those wait for the passenger feature.

**Affects:** [04-room-for-later](../product/04-room-for-later.md#people-beyond-the-crew).

**Evidence:** `experiments/areas/avatars/results/p28-many-figures-2026-10-05-18-18-00` (capped at 30 fps, the PA-24 at KSEA), `-18-32-07`, `-18-35-24`, `-18-46-28`, and `-18-49-45` (the PA-24 on EGLL 27R), and `-18-57-34`, `-19-04-40`, and `-19-13-17` (the A380), each `.txt` and `.ndjson`; each report states its setup and grid.

## 2026-10-04: In the A350, the pilot cut the hand's time on the spot to 150ms and its hover to 500ms at 1.5cm, and sent it back in 0.3s on a curve that eases out

**Asked:** with p26's sidestick rules in the iniBuilds A350's right seat, what timing makes the hands look right, after the pilot found p26's far too long and far ([entry below](#2026-10-04-in-the-a220s-right-seat-the-figures-right-hand-held-the-first-officers-sidestick-and-nothing-moved-that-stick))?
p27 was also written to run in the iniBuilds A380 with the A350's cockpit standing in, since the A380's models can't be read ([entry below](#2026-10-04-of-the-three-sidestick-airliners-we-could-read-only-the-fenix-marks-a-grip-and-each-sticks-grip-moves-with-its-own-two-animations)).

**Expected:** we had no values to predict.
The pilot tuned them by eye, in a file the probe read again whenever it changed.

**Found:**

- In the iniBuilds A350-900, parked at latitude −0.90°, heading 169.6° true, p27 ran 7 times, from 2 to 17 minutes each, 49 minutes in all.
  None of the runs loaded the A380, so the stand-in hasn't run.
  From the second run on, the probe corrected the module's placement for WGS 84 ([entry below](#2026-10-04-the-modules-sphere-earth-put-a-point-26m-forward-of-the-a350s-reference-point-14cm-off-and-wgs-84s-radii-account-for-all-of-it)).
- p27 hung the cockpit's three models at the interior's `AP_A359_Cockpit`, 1.418m up and 25.026m forward of the reference point, and took the pilot's eye from the variant's `cameras.cfg` (read in inibuilds-aircraft-a350 1.2.6).
  The first run started from the Pilot view, with the camera 2.2cm from that eye, so the files' frame is SimConnect's `SIMOBJECT` frame within about 2cm.
  The other six started from other views, 22.8cm to 173.3cm from the eye, so they don't check it.
- The A350's CoPilot camera isn't the pilot's mirrored, so the figure's eye was the pilot's mirrored across the centerline, with the seat point 0.678m below it and 0.062m forward, as in p26.
- p27 kept p26's hand rules, with the first officer's stick as the 4 nodes under the parent of its grip, `FO_JOY_HANDLE`, among them the takeover button `SIDE_STICK_DISCO_FO`.
  It doesn't pose the cockpit, whose animation code sits in the compiled `<Strings>` table, so the grip stays where the file stores it.
- The hand settings each run printed, from the tuning file:

  | Run | On the spot, then hovering | Reach out | Way back | Sag | Stick hand's center |
  | --- | --- | --- | --- | --- | --- |
  | 4 | 150ms, then 500ms at 1.5cm | not printed | not printed | not printed | one hand's radius out of the grip's surface |
  | 5 | 150ms, then 500ms at 1.5cm | not printed | not printed | not printed | on the grip's surface |
  | 6 | 150ms, then 500ms at 1.5cm | 0.15s | 0.8s | 12cm | on the grip's surface, printed as 0.0cm out |
  | 7 | 150ms, then 500ms at 1.5cm | 0.15s | 0.3s, easing out at power 3 | 6cm | on the grip's surface, printed as 0.0cm out |

  The first three runs printed no hand settings, and the probe's file keeps only its last version, so what they ran is unknown.
  The fourth and fifth runs' stick hand comes from the grip point each printed, which moved 3.8cm, the hand's radius, between them.
  In the sixth run, the tuning file changed to 0.3s and 6cm only 0.8s before the run ended, so the run went with 0.8s and 12cm.
- What the settings do, in the probe's last version:
  - After a release, the hand stays on the spot, then hovers off it, and with no new press the hands go home when the hover ends, 650ms after the release, where p26 sent them home 2.25s after it.
  - Going out, a hand follows its target on a spring damped just enough not to overshoot, and from still it gets 95% of the way in the reach time.
  - Going back, to rest or to the stick, a hand follows a curve that sags down and in toward its shoulder, by the sag at its middle and at most 30% of the way's length, and eases out by 1 − (1 − t)³, leaving at full speed and slowing into place.
    A way back of 60cm or more takes the back time, and a shorter one less, by the square root of its length, down to a third of it.
  - With its center on the grip's surface, the stick hand sinks half its ball, 3.8cm in radius, into the grip.
- The pilot's verdicts are in p27's comments, not in its runs, all from 2026-10-04:
  - p26's 0.25s on the spot, 2s, and 5cm were far too long and far.
  - The spring's straight way back was too linear, which brought the sag.
  - The minimum-jerk profile of human reaching (Flash and Hogan, 1985), slow to start and slow to stop, looked uncanny on a figure of balls and sticks, where a snap looks right, which brought the ease-out.
    Which run showed it isn't recorded; the sixth printed no easing (unverified).
  - The pilot asked for the stick hand half inside the grip, so it looks like it holds the grip.

  Nothing records a verdict on the seventh run's values, which are the probe's defaults.
- The runs' results:

  | Run | Minutes | Left taps | Right taps | Right thumb | Drags | Hands home |
  | --- | --- | --- | --- | --- | --- | --- |
  | 1 | 16.9 | 54 | 0 | 0 | 16 | 6 |
  | 2 | 3.0 | 99 | 6 | 0 | 21 | 9 |
  | 3 | 2.1 | 7 | 14 | 0 | 5 | 17 |
  | 4 | 7.1 | 68 | 28 | 0 | 34 | 38 |
  | 5 | 4.9 | 94 | 0 | 0 | 30 | 27 |
  | 6 | 4.9 | 18 | 0 | 0 | 1 | 11 |
  | 7 | 10.5 | 72 | 70 | 7 | 26 | 58 |

  With 500ms of hover, the hands went home after 38 of the fourth run's 96 taps and 58 of the seventh's 142, where with p26's 2s they went home 18 times in 175 taps.
  In the seventh run, the right thumb pressed `SIDE_STICK_DISCO_FO` 6 times and the grip once.
- Every press and every look met the cockpit model, so its three files, 2,563,959 triangles, left no gap a ray found.
- The module wrote the figure with 0 errors in every run, at 27.8 to 28.6 frames a second.
  Its frame count carries on from run to run while the flight stays loaded, since the probe never resets it, so each run's own count is the difference from the run before: 28,130 frames in the first run, and 83,000 in all by the end of the seventh.

**Changed:** p27's values are settings the pilot chose by eye in the A350, and they disagree with the ones the yoke probes left in the tentative decisions:

- A released hand stays 150ms on the spot, where p20 settled on 0.25s ([entry below](#2026-10-03-during-a-drag-the-cursor-keeps-moving-and-gliding-on-the-touched-surfaces-plane-keeps-the-hand-on-a-lever-where-a-fresh-cast-falls-through)).
- It hovers 1.5cm off the spot for 500ms before the hands go home, where p21 hovered 5cm off it for 2s, and the pilot found that the hands felt right in the Baron ([entry below](#2026-10-03-with-a-run-of-clicks-treated-as-one-session-115-taps-took-9-swaps-instead-of-one-swap-a-click)).
- The stick hand's center sits on the grip's surface, where the yoke hand's sits one hand's radius out of the horn's ([tentative decisions](https://github.com/dual-input/memory/blob/main/notes/how-it-works/how-does-a-figures-hand-hold-the-yoke.md)).

p21's 2s kept the hands as they were through a run of clicks, 115 taps in 9 sessions, and p27's 500ms sent them home after 58 of 142 taps; no run records whether the pilot saw that as a fault.
Neither set of values ran in the other's aircraft, so whether the difference comes from the controls, the cockpits, or the pilot's eye after more hours with the figure is unknown.
[6.13](../architecture/plan.md#613-avatars) picks the values.

**Affects:** [the avatars' tentative decisions](https://github.com/dual-input/memory/blob/main/parts/figures/hands.md), whose hand timing and yoke hand come from the yoke probes and whose hand rules leave sidesticks out, [6.13](../architecture/plan.md#613-avatars), and the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** p27's seven runs in [experiments/areas/avatars/results](../../../experiments/areas/avatars/results), `p27-a350-figure-2026-10-04-16-05-53`, `-16-22-59`, `-16-26-14`, `-16-28-31`, `-16-35-41`, `-16-40-42`, and `-16-45-44`, each `.txt` and `.ndjson`, whose `tune` lines hold the settings; the pilot's verdicts in the comments of [p27-a350-figure.mjs](../../../experiments/areas/avatars/p27-a350-figure.mjs).

## 2026-10-04: The module's sphere earth put a point 26m forward of the A350's reference point 14cm off, and WGS 84's radii account for all of it

**Asked:** does `crosscheck-p12-follow` place the figure where we mean it to go in the A350, whose seats sit about 26m forward of the aircraft's reference point?

**Expected:** yes, since the module had held GSX's passenger in the C152 and our figure in the Baron ([entry below](#2026-10-03-in-the-right-seat-the-figures-hands-followed-the-yoke-rules-with-the-right-hand-on-the-yoke-and-the-module-held-it-in-its-seat-at-up-to-185-kt-gs)).

**Found:**

- The module turns the seat's offset into latitude and longitude on a sphere of 6,371km (read in [wasm/src/follow.cpp](../../../experiments/areas/avatars/wasm/src/follow.cpp), `place()`).
  `lib/frames.mjs` and `lib/pose.mjs`, which turn the `WORLD` camera into the aircraft's frame for the probes, use the same sphere.
- In the A350-900, parked at latitude −0.90°, heading 169.6° true, [tools/frames.mjs](../../../experiments/areas/avatars/tools/frames.mjs) compared the camera in `SimConnect_CameraGet`'s `SIMOBJECT` referential with the camera in its `WORLD` referential turned into the aircraft's frame on that sphere, with the camera about 26m forward of the reference point.
  On the sphere, a point 26m forward lands 14.0cm aft and 3.2cm left of where it's meant to go.
  With WGS 84's radii of curvature at that latitude in place of the sphere's radius, the two cameras agreed within 0.1cm, so the sim's latitudes and longitudes are WGS 84's.
  The tool's output wasn't saved, and these numbers are in p27's header.
- The error is the offset times how far WGS 84's radius in that direction strays from 6,371km: at −0.90°, the north radius is 0.56% shorter and the east one 0.11% longer, and at LQSA's 43.8°N, 0.08% shorter and 0.27% longer (arithmetic).
  Anywhere on the earth it's at most 0.56%, so a seat within 2m of its reference point lands within 1.1cm (arithmetic).
- From p27's second run on, the probe sent the module the offset that lands right on the sphere: the seat's offset turned to north, east, and down, north and east scaled by the sphere's radius over WGS 84's at the aircraft's latitude, and turned back, every 33ms tick.
  At the seat, 25.8m forward and 0.52m right of the reference point, that came to 14.0cm forward and 3.0cm right of the true offset in each run.
  p27's first run placed the figure without the correction, and no run measured where the corrected figure landed.

**Changed:** a figure placed on a sphere earth moves by up to 0.56% of its distance from the reference point, 14cm at an A350's seat, so whatever places the figure in the product uses WGS 84's radii at the aircraft's latitude.
The same holds for turning the `WORLD` camera into the aircraft's frame, which the probes do on the same sphere.

**Affects:** [the avatars' tentative decisions](https://github.com/dual-input/memory/blob/main/parts/figures/hands.md), whose module places the figure and whose ray turns the `WORLD` camera into the aircraft's frame, and [6.13](../architecture/plan.md#613-avatars).

**Evidence:** [tools/frames.mjs](../../../experiments/areas/avatars/tools/frames.mjs), and `moduleOffset()` and the header in [p27-a350-figure.mjs](../../../experiments/areas/avatars/p27-a350-figure.mjs); the correction each run sent is in its `figure` line, such as [p27's second run](../../../experiments/areas/avatars/results/p27-a350-figure-2026-10-04-16-22-59.txt).

## 2026-10-04: In the A220's right seat, the figure's right hand held the first officer's sidestick, and nothing moved that stick

**Asked:** can the figure hold a sidestick at rest, as p25's held the Baron's yoke, with first-try rules for a sidestick in the right seat, while the pilot clicks from the left seat?

**Expected:** the right-seat yoke rules would carry over with the stick in the yoke's place, the grip taken from the mesh, since nothing in the A220 marks one ([entry below](#2026-10-04-of-the-three-sidestick-airliners-we-could-read-only-the-fenix-marks-a-grip-and-each-sticks-grip-moves-with-its-own-two-animations)).

**Found:**

- In the Synaptic A220-300, parked, p26 placed `CROSSCHECK_Figure` on a seat point through `crosscheck-p12-follow` 0.6.0, every frame, led by 1 frame.
  The A220 has no `PILOT_` node, so the seat point sat 0.678m below the copilot's eye from `cameras.cfg` and 0.062m forward, as the Baron's `PILOT_1` sits under its copilot's eye (read in synaptic-aircraft-a220 1.0.10, and in bksq-aircraft-baronpro 0.1.1, `BaronProfessional_Base_INT.gltf` and `cameras.cfg`).
- The camera started 0.8cm from `cameras.cfg`'s Pilot eye, so the cockpit model's space is `SIMOBJECT`'s within about 1cm, as in the Baron ([entry below](#2026-10-03-one-hand-holds-the-yoke-through-its-whole-travel-posed-from-the-aircrafts-own-code-while-the-other-taps-and-they-swap-by-side)).
- The hand rules, all settings:
  - At rest, the right hand holds the first officer's stick, and the left rests.
  - A press more than 5cm right of the seat's centerline is the right hand's, which lets go of the stick to tap, and any other press is the left hand's.
  - A press on the first officer's stick, any of the 8 nodes under `FO_YOKE_PITCH`, is the right thumb, and the hand keeps hold.
  - A drag glides on the surface it touched ([entry below](#2026-10-03-during-a-drag-the-cursor-keeps-moving-and-gliding-on-the-touched-surfaces-plane-keeps-the-hand-on-a-lever-where-a-fresh-cast-falls-through)).
  - After a release, the hand stays 0.25s on the spot, then hovers 5cm off it, and 2s later both hands go home, as p21 ran the yoke ([entry below](#2026-10-03-with-a-run-of-clicks-treated-as-one-session-115-taps-took-9-swaps-instead-of-one-swap-a-click)).
  - Each hand eases along a straight line toward where it goes, out and back alike: each 33ms tick closes 1 − e^(−dt/0.06s) of what's left, 95% of the way in 0.18s.
- The stick hand's center sat one hand's radius, 3.8cm, out from where the line from the copilot's eye to the middle of the grip's mesh meets `FO_STICK_HANDLE`'s surface, 3.8cm short of that middle, held in the grip's own frame.
- p26 posed the two sticks every tick from `Sidestick.xml`'s code on `L:A22X L Sidestick X` and `Y` and their `R` forms, and nothing else, since the A220's other animations sit in templates whose parameters `lib/cockpit-files.mjs` doesn't fill in.
- Over the run, `L:A22X R Sidestick X` and `Y` read 0 throughout, while the captain's pair, read as `number`, ranged from −0.27 to 0.16 and from −0.25 to 0.69.
  So nothing wrote the first officer's pair, and that stick stayed centered.
- Of the run's 179 presses, all but one came in the A220: the left hand tapped 142 times and the right hand 32, and the right thumb pressed the first officer's stick 4 times, 3 on its grip and once on its takeover button, `SIDE_STICK_DISCO_FO`.
  Over the run, 46 presses were drags, and the hands went home 18 times.
- The run went on past the A220.
  The sim paused 21.6 minutes in, for 29 minutes; the pilot clicked for 20s more, then ended the flight and loaded the iniBuilds A380, with no press, and then the A350, and the 60-minute cap ended the run.
  So the module's count at the end, 0 frames, came after two flights had loaded and says nothing about the A220 ([entry above](#2026-10-04-in-the-a350-the-pilot-cut-the-hands-time-on-the-spot-to-150ms-and-its-hover-to-500ms-at-15cm-and-sent-it-back-in-03s-on-a-curve-that-eases-out)).
  Nor do the head's 6,443 looks that met the cockpit and 11,166 that met nothing, which count the pause and the other two aircraft too.
- The pilot found the 0.25s on the spot, the 2s, and the 5cm far too long and far (the pilot, 2026-10-04, in the header of [p27-a350-figure.mjs](../../../experiments/areas/avatars/p27-a350-figure.mjs)).
  The record names no fault with the rules themselves.

**Changed:** p27 kept these rules in the A350 and tuned the timing ([entry above](#2026-10-04-in-the-a350-the-pilot-cut-the-hands-time-on-the-spot-to-150ms-and-its-hover-to-500ms-at-15cm-and-sent-it-back-in-03s-on-a-curve-that-eases-out)).
In the A220, a hand on the first officer's stick stays still whatever is flown, since nothing moves that stick.

**Affects:** [the avatars' tentative decisions](https://github.com/dual-input/memory/blob/main/parts/figures/hands.md), whose hand rules leave sidesticks out.

**Evidence:** [p26's run](../../../experiments/areas/avatars/results/p26-a220-figure-2026-10-04-15-02-35.txt), and its record, `p26-a220-figure-2026-10-04-15-02-35.ndjson`, whose system events show the pause and the flights that followed.

## 2026-10-04: Of the three sidestick airliners we could read, only the Fenix marks a grip, and each stick's grip moves with its own two animations

**Asked:** does the Synaptic A220's sidestick carry what our yoke hand holds, a `[VR]` section and `HANDLING_` hand nodes, and can the figure hold a sidestick as it holds a yoke?
Then the same for the other aircraft installed on our development machine.

**Expected:** sidesticks would carry hand nodes like the yokes' `HANDLING_Yoke_1_Hand_Left` and `_Right`, which we take to be for the sim's VR hands (unverified).

**Found:**

- No sim ran: two tools read the files of 12 aircraft packages, synaptic-aircraft-a220 1.0.10, fnx-aircraft-320 and fnx-aircraft-319-321 2.4.0.4720, inibuilds-aircraft-a350 1.2.6, inibuilds-aircraft-a380 1.0.0, inibuilds-aircraft-l1011 1.0.8, pmdg-aircraft-77w 2.4.143, fsreborn-aircraft-phenom300e 1.0.24, a2a-aircraft-aerostar600 1.0.6, a2a-aircraft-pa24 2.1.3, bksq-aircraft-baronpro 0.1.1, and bksq-aircraft-bonanzapro 0.1.1.
- The A380 and the Phenom 300E come from the Marketplace and ship their files as `.fsc`, which we can't read, so neither has a `.cfg` or a glTF to check.
  The Fenix A319 and A321 package's 28 models have no hand or stick nodes.
- The rest mark their controls this way:

  | Aircraft | Controls | `[VR]` section | Hand nodes |
  | --- | --- | --- | --- |
  | Synaptic A220 | sidesticks | none | none |
  | Fenix A320 | sidesticks | none | `HANDLING_Yoke_1_Hand`, on the captain's stick only |
  | iniBuilds A350 | sidesticks | every key empty | none |
  | iniBuilds L-1011 | yokes | names `CPT_JOY_HANDLE`, the A350's stick grip, which no L-1011 model has | `HANDLING_Yoke_1_Hand_Left`, `_Right`, and the same for `Yoke_2` |
  | PMDG 777-300ER | yokes | none | none |
  | A2A Aerostar 600 | yokes | none | none |
  | A2A Comanche, Black Square Baron and Bonanza | yokes | names the yoke and its two animations | `HANDLING_Yoke_1_Hand_Left`, `_Right`, and `_Wheel_Center` |

- Each stick's grip is a mesh that the stick's roll and pitch animations turn, so a point fixed in the grip's own frame follows the stick.
  Posed at the start, middle, and end of each animation, the top of each grip moves this far from where it sits at the middle frame:

  | Aircraft | Grip nodes | Grip size | Side to side | Fore and aft | What drives the animations |
  | --- | --- | --- | --- | --- | --- |
  | Synaptic A220 | `CPT_STICK_HANDLE`, `FO_STICK_HANDLE` | 10 × 19 × 11cm | 4.2cm each way | 6.3cm and 5.3cm | `L:A22X L Sidestick X` and `Y`, as `(L:A22X L Sidestick X, Percent) neg 2 / 50 +` in `Sidestick.xml` |
  | Fenix A320 | `Misc_Sidestick_Pitch_Captain_3`, `Misc_Sidestick_Pitch_FO_3` | 10 × 15 × 16cm | 3.9cm each way | 3.9cm each way | `L:N_FC_SIDESTICK_CAPT_PITCH` and `_BANK`, -1000 to 1000 (read in fnx-aircraft-320 2.4.0.4720, `ModelBehaviorDefs\fnx32x\Templates\Interactions.xml`), through Fenix's `FNX32X_Interact_Sidestick_Template` |
  | iniBuilds A350 | `CPT_JOY_HANDLE`, `FO_JOY_HANDLE` | 8 × 14 × 14cm | 8.8cm and 5.3cm | 7.2cm each way | compiled code in the behavior file's `<Strings>` table (read in inibuilds-aircraft-a350 1.2.6, `A350_Interior.behavior.xml`) |

  The A220's code centers its stick at the middle frame.
  We haven't read the Fenix's or the A350's code, so their middle frame may not be the stick's center, which the A350's uneven 8.8cm and 5.3cm suggest (unverified).
- The Fenix's `HANDLING_Yoke_1_Hand` sits under the captain's grip, `Misc_Sidestick_Pitch_Captain_3`, 2.1cm from the middle of the grip's mesh, within its bounds, as the yokes' hand nodes sit inside their horns.
  Its name has no `_Left` or `_Right`, so the names the yoke rule looks for don't find it.
  The first officer's stick repeats the captain's pivots with `_FO` for `_Captain`, but has no hand node.
- Nothing moves the A220's first officer's stick: its animations read `L:A22X R Sidestick X` and `Y`, which nothing wrote in that run (measured on MSFS 2024, 2026-10-04, [entry above](#2026-10-04-in-the-a220s-right-seat-the-figures-right-hand-held-the-first-officers-sidestick-and-nothing-moved-that-stick)).
- `lib/cockpit-files.mjs` finds a part's animation code in a `<UseTemplate>` block that holds an `ANIM_CODE`.
  The Fenix's sidestick blocks name a template and a variable instead, and the A350's code sits in the compiled `<Strings>` table, so for those two our copy of the model can't pose the stick yet.

**Changed:** the figure can hold a sidestick as it holds a yoke, by a point fixed in the grip's frame and posed from the stick's own animations.
Only the Fenix marks that point, and only on the captain's stick, so elsewhere it comes from the grip's mesh or from the profile author.
Posing the Fenix's and the A350's sticks needs the template expanded and the compiled strings resolved.
The hand rules still need a sidestick version, since a pilot holds the stick with the outboard hand and never hands it to the other.

**Affects:** [the avatars' tentative decisions](https://github.com/dual-input/memory/blob/main/parts/figures/hands.md), whose grip rule names only yoke nodes and whose hand rules leave sidesticks out, and the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [tools/grips.mjs](../../../experiments/areas/avatars/tools/grips.mjs) and its [run](../../../experiments/areas/avatars/results/grips-2026-10-04.txt), and [tools/stick.mjs](../../../experiments/areas/avatars/tools/stick.mjs) and its [run](../../../experiments/areas/avatars/results/stick-2026-10-04.txt).

## 2026-10-03: In the right seat, the figure's hands followed the yoke rules with the right hand on the yoke, and the module held it in its seat at up to 185 kt GS

**Asked:** driven as a session would drive it, does the figure look right?
Its hands go where the pilot clicks, by the yoke rules with the right hand holding the copilot's yoke, in front of the right seat, at rest, its head looks where the pilot looks, and the module holds it in the right seat, parked and in flight.

**Expected:** the rules would carry over with the right hand on the yoke at rest, and the module, which held GSX's seated passenger in a flying C152 ([entry below](#2026-10-03-over-three-minutes-of-flying-leads-of-075-and-1-frame-both-hold-the-figure-and-whats-left-reads-as-inertia)), would hold our figure too.

**Found:**

- In the Black Square Baron 58P, p25 placed `CROSSCHECK_Figure` on the right seat's node `PILOT_1` through `crosscheck-p12-follow`, every frame, turned by the aircraft's full attitude and led by 1 frame.
  The module wrote it in 34,739 frames with no error over 19 minutes: about 10 minutes of clicks while parked, then flight up to 185 kt GS, read as `A:GROUND VELOCITY`.
- The Baron marks grips only on the pilot's yoke.
  Its copilot's yoke repeats the pilot's yoke's hierarchy, `YokePitch_R`, `YokeRoll_R`, and `Yoke_R`, moved by the same two animations, but `Yoke_R` is turned 180° from `Yoke_L`.
  Grip nodes placed under `Yoke_R` missed the copilot's yoke.
  Placed relative to `YokeRoll_R` as they sit relative to `YokeRoll_L`, a ray from the copilot's eye met the horn 1.7cm before each grip, as it meets the pilot's ([entry below](#2026-10-03-one-hand-holds-the-yoke-through-its-whole-travel-posed-from-the-aircrafts-own-code-while-the-other-taps-and-they-swap-by-side)).
- The pilot clicked from the left seat for the figure in the right seat: the left hand tapped 128 times and the right hand 36, 26 of those taps drags, and the yoke changed hands 14 times over 33 sessions.
  All 3 thumb presses were on the copilot's wheel itself, `Yoke_R`, not on its buttons.
- The middle of the pilot's view met the cockpit on 2,906 of 5,737 looks, and on the rest the figure looked the way the pilot looked.
- The pilot judged that the figure held its seat in flight and looked good, except that some part of it missed a frame now and then.
  Which part, and why, is unknown.
  A telescope switching pairs on a frame before its length moves, if visibility and translation update on different frames, would show that way, and so would a late placement (both unverified).

**Changed:** the yoke rules and the module's placement carry over to the right seat with our own figure.
Where a copilot's yoke repeats the pilot's, its grips can come from the pilot's, relative to the yoke's roll node.
The missed frame needs looking into when the product builds the figure.
A click on a yoke's wheel itself still falls under the thumb rule, which needs a rule of its own ([entry below](#2026-10-03-one-hand-holds-the-yoke-through-its-whole-travel-posed-from-the-aircrafts-own-code-while-the-other-taps-and-they-swap-by-side)).

**Affects:** [the avatars' tentative decisions](https://github.com/dual-input/memory/blob/main/parts/figures/hands.md) and the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p25's run](../../../experiments/areas/avatars/results/p25-figure-hands-2026-10-03-15-04-36.txt), and its record with the figure's per-tick writes taken out.

## 2026-10-03: A probe can screenshot the sim window, and a screenshot can show a home folder's path and a person's name

**Asked:** can a probe take a screenshot at each pose for us to judge afterward, so the pilot only has to point the view?

**Expected:** a copy of the window's client area would work with the sim in a window, and would come back black in exclusive fullscreen (unverified).

**Found:**

- p24 copies the sim window's client area with .NET's `Graphics.CopyFromScreen`, after `SetProcessDPIAware`, at 2401×1360 pixels, the window's size as p20 measured it.
  None of the shots over 7 runs came back black: their mean brightness ran from 87 to 138 out of 255.
- A full shot is about 5.9MB as PNG, 159MB for a run of 27, so p24 also writes a JPEG 1,200 pixels wide with the top 100 pixels cut off, about 120KB.
- The full shots show the home folder's path in the title bar of Devmode's Project Editor.
  The Baron's GTN shows, on its start screen, the name its license is registered to, readable in the full shot.

**Changed:** a probe can screenshot each pose for us to read afterward.
p24's screenshots stay out of the tree ([experiments/areas/avatars/.gitignore](../../../experiments/areas/avatars/.gitignore)), and one goes in only after someone has read it.

**Affects:** the probes in [experiments/areas/avatars](../../../experiments/areas/avatars).

**Evidence:** the capture in [p24-figure.mjs](../../../experiments/areas/avatars/p24-figure.mjs), and the shot lines in [p24's last run](../../../experiments/areas/avatars/results/p24-figure-2026-10-03-12-44-14.txt).

## 2026-10-03: Sticks that telescope, two fixed pieces shown by the stick's length, end at the hands and feet

**Asked:** with neither a stretching scale nor a skin usable ([entry below](#2026-10-03-the-sim-doesnt-play-a-scale-animation-that-stretches-a-stick-along-its-length), [entry below](#2026-10-03-a-skinned-stick-took-the-sim-down-in-an-in-sim-build-and-a-crashed-sim-held-fspackagetool-until-it-was-closed)), can a stick reach any length from what the sim has shown it plays: fixed meshes, translation, and visibility from a variable?

**Expected:** yes, since p17's sphere showed visibility from a variable, and p24's hands landed by translation.

**Found:**

- Each arm, thigh, and shin is 7 pairs of fixed pieces, from 2cm to 1.28m long.
  One piece of a pair runs forward from the stick's base, and the other back from the node at its end, 1% thinner, so where they overlap one surface is always in front.
  A pair of length s covers any length from s to 2s, and visibility rules on the stick's length show only the pair that fits: 84 pieces, 12 shown at a time.
- fspackagetool compiled all 32 of the model's meshes at their source dimensions.
- In the Black Square Baron 58P, parked, at rest, with both hands on the panel, and with both feet on the pedals, every stick ended at its hand, knee, or foot, and the knee drew as one even tube.
- In the runs before, the colors looked paler in the sim than in the dev page, which the pilot put down to the sim's HDR.
  In this run, after the pilot turned HDR off, the screenshots show them as the dev page does.

**Changed:** the figure's limbs reach whatever length the variables give, with no scale animation and no skin.
The figure is 207 nodes, 32 meshes, 28 animations, and 84 visibility rules.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p24's run](../../../experiments/areas/avatars/results/p24-figure-2026-10-03-12-44-14.txt), and `TELESCOPE` in [figure/model.mjs](../../../experiments/areas/avatars/figure/model.mjs).

## 2026-10-03: A skinned stick took the sim down in an in-sim build, and a crashed sim held fspackagetool until it was closed

**Asked:** can a skinned stick, its near ring bound to a joint at its base and its far ring to the node at its end, stretch by that node's translation alone?

**Expected:** yes, since the sim plays GSX's skinned people from a variable (p04).

**Found:**

- In the dev page, every vertex of a stick's far ring sat one stick radius from its ball's center, at rest and reaching.
- In the sim, Build and Mount of the skinned model in the Project Editor took the sim down.
  The build had copied the model's XML and never wrote its glTF or buffer.
- With the sim closed, fspackagetool failed twice after 121s with an empty `_RPTErrors.xml`, once on the skinned model and once on the telescoping one.
  Something of the crashed sim that `build.mjs`'s check for `FlightSimulator2024.exe` didn't catch was still running, and once the pilot closed it, the telescoping model built in 16s.
  Which process it was is unknown.
- So the standalone failures came from the crashed sim, and whether the skin caused the crash is unknown.
  The skin's layout was unusual, though the glTF 2.0 spec allows it: six skins of two joints each, `JOINTS_0` as unsigned shorts, and inverse bind matrices that put each stick's mesh in its base joint's frame rather than where the stick sits in the model.

**Changed:** we set skins aside for the telescope ([entry above](#2026-10-03-sticks-that-telescope-two-fixed-pieces-shown-by-the-sticks-length-end-at-the-hands-and-feet)).
After a crash, the sim has to be closed in full before fspackagetool runs.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** the skinned model, `experiments/areas/avatars/figure/model.mjs` at commit f5205b3, and the package folder's file times, read when it happened; no run file.

## 2026-10-03: The sim doesn't play a scale animation that stretches a stick along its length

**Asked:** why did every stick run past its hand or foot?

**Expected:** each stick's scale animation, from (1, 1, 0) to (1, 1, 1.5) along the stick, would stretch it to its length, as it does in the dev page.

**Found:**

- In the Black Square Baron 58P, parked, with each stick size a mesh of its own 1m long, every arm, thigh, and shin drew its full 1m from its base, past its hand or foot.
  The hands and feet, placed by translation, landed where the dev page puts them.
- fspackagetool kept the animation as written, 2 keys from (1, 1, 0) to (1, 1, 1.5).
- With the first key at (1, 1, 0.01), the sticks drew at 1m again.
- p17's scale animation, from 0.5 to 5 the same on all three axes, played.

**Changed:** a stick can't stretch by a scale animation along its length, and the stretch moved to a skin, then to the telescope ([entry above](#2026-10-03-sticks-that-telescope-two-fixed-pieces-shown-by-the-sticks-length-end-at-the-hands-and-feet)).
Why is unknown: the sim may play only a scale that's the same on all three axes, or only one of the three components (unverified).

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** p24's runs [with a first key of 0](../../../experiments/areas/avatars/results/p24-figure-2026-10-03-12-18-15.txt) and [of 1cm](../../../experiments/areas/avatars/results/p24-figure-2026-10-03-12-25-37.txt).

## 2026-10-03: fspackagetool rewrote a mesh that nodes shared under different uneven scales

**Asked:** why did the sticks draw thinner than the balls at the knee, when both had the leg's radius?

**Expected:** each node's scale would size the one shared stick, as it does in the dev page.

**Found:**

- The model used one unit stick, radius 1 and length 1, under nodes scaled (0.015, 0.015, 1) for the arms, (0.018, 0.018, 1) for the thighs and shins, and (0.018, 0.018, 0.028) for the knee's segments.
- fspackagetool's compiled model kept every node's scale and rewrote that mesh to radius 0.044 and length 2.913.
  0.044 is 0.015 times 2.913, the arm's scale times a factor we can't account for.
- The sphere mesh, shared by balls each scaled the same on all three axes, kept its radius of 1.
- With each stick size a mesh of its own, its radius and any fixed length in its vertices and no scale on its node, the compiled meshes kept their dimensions.

**Changed:** the figure's meshes carry their sizes in their vertices, and only balls carry a scale, the same on all three axes.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p24's run](../../../experiments/areas/avatars/results/p24-figure-2026-10-03-11-58-55.txt), whose screenshots showed the thin sticks, and the compiled models read after this run and after the next build.

## 2026-10-03: Build and Mount gives a freshly spawned figure a rebuilt model with no restart

**Asked:** can we change the figure's model while the sim runs, when a build with fspackagetool needs the sim closed and a restart?

**Expected:** the SDK documents that the Project Editor's Build package button "temporarily" adds the package to the sim, and that its right-click menu has Build and Mount ([The Project Editor](https://docs.flightsimulator.com/msfs2024/retail/devmode/editors/project-editor/the-project-editor/)).

**Found:**

- With `crosscheck-figure` installed in Community, a build of the project in the Project Editor, then a fresh spawn, drew the old model, and so did a spawn after the build had reloaded the flight.
- Build and Mount, from the package's right-click menu, then a fresh spawn, drew the rebuilt model: a test build's 30cm nose showed at once, over the Community copy.
- Before building, the Project Editor upgraded the package's SimObject asset group from `Type Version="0"` to `"1"`, and Build and Mount asked for the package's order hint, `CUSTOM_SIMOBJECTS` for a SimObject of our own.
  We didn't separate which of Build and Mount and the order hint made the second try work.

**Changed:** a change to the figure's model reaches the sim in about a minute, with no restart: `build.mjs --write-only`, Build and Mount, and a fresh spawn.
`build.mjs` writes the asset group's version and the order hint, so the Project Editor shouldn't ask again (unverified).

**Affects:** [figure/build.mjs](../../../experiments/areas/avatars/figure/build.mjs).

**Evidence:** p24's runs [after the build](../../../experiments/areas/avatars/results/p24-figure-2026-10-03-11-50-36.txt) and [after Build and Mount](../../../experiments/areas/avatars/results/p24-figure-2026-10-03-12-07-09.txt).

## 2026-10-03: Our own figure poses in the sim from its variables, plays between frames smoothly, and changes color through `ASOBO_property_animation`

**Asked:** does a figure of our own pose in the sim as our dev page poses it?
It's a glTF that [figure/model.mjs](../../../experiments/areas/avatars/figure/model.mjs) generates, balls and sticks whose joints are animations reading variables.
Does a value between two of an animation's frames play smoothly?
And can `ASOBO_property_animation` change its color from a variable?

**Expected:** the joints would follow, since p17's sphere scaled from a variable.
We had no prediction for values between frames.
The extension animates a texture's offset in A2A's Aerostar (read in a2a-aircraft-aerostar600, `EXTERIOR_LOD07.gltf`), and an Asobo developer wrote that the sim plays it only linearly ([thread](https://devsupport.flightsimulator.com/t/animated-material-uv-offset-via-asobo-property-animation-blender-undocumented-export-requirements-interpolation-mode-ignored-both-at-export-and-at-runtime/18336)), but nothing we found said a base color could be its target.

**Found:**

- In the Black Square Baron 58P, parked, p24 spawned `CROSSCHECK_Figure`, a StaticObject in our `crosscheck-figure` package, on the copilot's seat node `PILOT_1` with the aircraft's attitude.
  It set the figure's 27 joints and its color as global `L:` variables through SimConnect, and took a screenshot at each pose.
- The head turned through yaw, pitch, and roll, the head and chest leaned, the hands went to `JpiButton_R` and `FUEL_Lever_Mixture_2`, and the legs bent at the knee to rest and to the copilot's pedals.
  The dev page, drawn from the camera that `SimConnect_CameraGet` gave, put the head, hands, and feet where the screenshots show them, by eye.
- A value between frames plays smoothly.
  Moving the head right a sixth of a frame at a time, 1.67cm a frame, from frame 57, moved the red pixels' center by 1.3, 1.8, 1.6, 1.5, 1.8, and 1.3 pixels a step, with no stall and jump, and by 0.8 to 1.3 pixels in a second run.
- The color animation targets `materials/0/pbrMetallicRoughness/baseColorFactor` and `materials/1/pbrMetallicRoughness/baseColorFactor`, and fspackagetool kept it.
  The figure took each palette color, its body and its lighter chest together, and a value halfway between red and blue showed violet.
  The red pixels counted 84,426 while it was red, about 1,260 while it was blue, green, yellow, purple, teal, or pink, 16,791 while orange, and 80,041 back at red.
- The knee's 10 segments drew 1m long, fanned out from the knee.
  Each segment's 2.8cm length was a fixed scale on a node with no mesh, which fspackagetool kept as written, so the sim ignored it.
  With the length on the mesh's own node, the knee curved.

**Changed:** one figure model shows any palette color from one variable, with no hidden copy of each part for each color as p17's sphere had.
A fixed length belongs on a mesh's own node or in its vertices ([entry above](#2026-10-03-fspackagetool-rewrote-a-mesh-that-nodes-shared-under-different-uneven-scales)).

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** p24's runs [first](../../../experiments/areas/avatars/results/p24-figure-2026-10-03-11-42-56.txt), [after the knee fix](../../../experiments/areas/avatars/results/p24-figure-2026-10-03-11-58-55.txt), and [with the camera compared](../../../experiments/areas/avatars/results/p24-figure-2026-10-03-12-18-15.txt).

## 2026-10-03: Inside, with the cockpit posed, a fresh cast stays on a posed lever but still falls through one the file holds still

**Asked:** with the cockpit posed from its own code, as the exterior is, does a fresh cast follow a drag inside as well as it does outside, in place of the glide?

**Expected:** a fresh cast would stay on posed levers and fall through unposed ones, as it did before posing ([entry below](#2026-10-03-during-a-drag-the-cursor-keeps-moving-and-gliding-on-the-touched-surfaces-plane-keeps-the-hand-on-a-lever-where-a-fresh-cast-falls-through)).

**Found:**

- In the Black Square Baron 58P, parked, p23 posed 102 of the cockpit's 499 animations from their code, among them both mixture levers, `FUEL_Lever_Mixture_1` and `_2`.
  The throttle and prop levers are driven by sim templates, so they stayed as the file stores them; 346 animations are template-driven, and 44 more keep their own state.
- On posed parts, 4 drags of a mixture lever and one of a yoke button, a fresh cast was a median 0.9cm from the glide, and 6.5cm at the 90th percentile.
  It fell more than 5cm behind the glide point on 52 of 268 casts, mostly in one 8.1s mixture drag, where it landed on the lever's stem and the prop lever beside it.
- On unposed throttle levers, 2 drags, a fresh cast was a median 11.6cm and 14.4cm from the glide, and fell behind it on 36 of 55 casts.
- On flat panels and knobs, the two agreed within 0.3cm to 2.0cm, except in one 13.7s drag across panels at different depths, at a median 7.9cm.

**Changed:** posing a lever keeps a fresh cast on it most of the time, and an unposed lever still lets it fall through.
Both a glide and a fresh cast follow the cursor, which doesn't stay on a lever's knob as it slides, so for a posed part the hand could instead hold the spot it pressed, in the part's own frame, as the thumb holds a yoke button (unverified).

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p23's run](../../../experiments/areas/avatars/results/p23-cockpit-recast-2026-10-03-11-27-34.txt), whose log has every fresh cast of each drag.

## 2026-10-03: Outside, a drag should follow a fresh cast, since the plane of the first spot leaves curved skin

**Asked:** on the aircraft's outside, where the skin curves, should the hand follow a drag by gliding on the plane of the spot first pressed, as inside (p20), or by casting the ray afresh onto the model?
The question came from the pilot.

**Expected:** a fresh cast would stay on the skin, and might jump from part to part.

**Found:**

- In the Black Square Baron 58P, on foot, the pilot made 19 drags across the nose, nacelles, wings, ailerons, and flaps, with a green ball gliding and a blue one following a fresh cast up to 20 times a second, the part being dragged posed again for each.
- Over 797 fresh casts, the glide was a median 15.5cm from where the fresh cast met the skin, and 2.1m at the 90th percentile.
  Over a turbocharged nacelle, the glide plane left the skin by a median 3.9m.
- The fresh cast left the part first pressed on 537 of the 797 casts, onto the next panel of skin, such as from `BaronNose` to `NoseDoor` and `Wings.031`.
  A cast against that part alone missed it on 529 casts, so it can't serve.
- The pilot judged the fresh cast right with "no question".
- The pilot also saw the hand inside the model in some areas, on the wing among them.
  We haven't found why; the wing's flex animation stays as the file stores it (entry below), so where the sim flexes the wing, the hit may lie off its skin (unverified).

**Changed:** outside, a drag follows a fresh cast onto the posed model.
Inside it glides, because a fresh cast fell through a lever the model didn't pose; with the cockpit posed as the exterior is, a fresh cast may serve there too (unverified).

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p22's run with both balls](../../../experiments/areas/avatars/results/p22-exterior-hand-2026-10-03-11-18-41.txt), whose log has every fresh cast of each drag.

## 2026-10-03: On foot outside, the click ray lands within 1cm on the exterior, and the pilot clicks from up to 6m away

**Asked:** can the hand follow clicks on the aircraft's outside, on the walkaround or in an external view, by casting the click's ray into the exterior model?
And does `SimConnect_CameraGet` still give the camera in the aircraft's frame when the user's object is the avatar on foot?

**Expected:** the `SIMOBJECT` referential might follow the avatar on foot, so p22 also built the ray from the `WORLD` referential, whose angles we fitted against `SIMOBJECT` in the cockpit first (lib/frames.mjs).

**Found:**

- In the Black Square Baron 58P, parked, the pilot looked around in the cockpit for 6s in each of two runs, 193 pairs of readings each, over 340° to 349° of yaw and 138° to 177° of pitch.
  Both runs gave the same fit with 0.00° of error: the `WORLD` referential's yaw, in SimConnect.h's `Bank` field, is the camera's true heading, and its pitch is the camera's angle below the horizon.
  `WORLD`'s position, turned into the aircraft's frame by its heading, pitch, and bank, sat a median 0.1cm from `SIMOBJECT`'s.
- On foot, with the camera 1.6m above the avatar's position, the pilot clicked yellow balls on the exterior's nose, tail, both wingtips, and fin top, from 1.7m to 11.3m away.
  The `WORLD` ray landed 0cm to 1cm from each (RMS 0.14°), and the `SIMOBJECT` ray 0cm to 7cm (RMS 0.39°), so `SIMOBJECT` stays in the aircraft's frame on foot too.
  In the other run the pilot didn't aim at the balls, so its ball clicks say nothing.
- The exterior model, `BaronProfessional_Pressurized_EXT.gltf`, has 479,609 triangles.
  23 of its 51 animations posed from their own code, and 55 visibility codes ran.
  The gear and wheels, which sim templates drive, and the wing flex, cover flags, and props, whose code keeps its own state from frame to frame, stayed as the file stores them.
- Over the two runs' free clicks, 188 of 242 presses hit the exterior; the rest hit nothing in the model.
  The avatar stood a median 1.8m and 2.6m from the spot it touched, from 1.0m to 5.8m, so the pilot often clicks from beyond arm's reach.

**Changed:** the hand reaches the aircraft's outside the same way it reaches the cockpit, with either referential.
The figure's arm needs to reach several meters, or the figure to step closer.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** p22's runs [without the balls aimed](../../../experiments/areas/avatars/results/p22-exterior-hand-2026-10-03-11-06-55.txt) and [with them](../../../experiments/areas/avatars/results/p22-exterior-hand-2026-10-03-11-12-06.txt).

## 2026-10-03: With a run of clicks treated as one session, 115 taps took 9 swaps instead of one swap a click

**Asked:** once the thumb on the far horn leaves the yoke with the holding hand, do the hands stop swapping for every click, if they stay swapped through a run of clicks and the tapping hand hovers near the panel between them?
The pilot also found the 0.3s overlap wrong when a hand leaves the yoke to tap: the hand stayed on the yoke while the switch it was going to press had already moved, since the sim acts on a click at once.

**Expected:** a pilot working one side of the panel swaps hands once, not for every switch.

**Found:**

- In the Black Square Baron 58P, parked, in a run with only the thumb fix, all three right-thumb presses on the right horn left the left hand on the yoke, and five clicks on `ELECTRICAL_Switch_Magneto_1` swapped the hands four times.
- p21 then took a run of clicks with one hand as one session: the hands go home only 2s after the last release, the tapping hand hovers 5cm off its last spot between clicks, and a hand leaving the yoke to tap moves at once, with the overlap kept only for going home.
- Over the next run, 115 taps (64 left, 51 right, 40 of them drags) took 9 swaps and 9 sessions.
  Each swap was the first click after a pause of 1.1s to 20.9s, or a click on the other side of the wheel from the one before.
- All 8 right-thumb presses on the right horn left the left hand on the yoke.
- The pilot found that the hands felt right.

**Changed:** the hands swap once for each run of clicks on one side, and the tapping hand reaches its switch as the sim moves it.
On the other pilot's machine, where Dual Input applies the change itself, it could hold the change until the hand arrives, for an overlap, at that much more delay; that's a product decision.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** p21's runs [with the thumb fix](../../../experiments/areas/avatars/results/p21-yoke-hands-2026-10-03-10-33-01.txt) and [with sessions](../../../experiments/areas/avatars/results/p21-yoke-hands-2026-10-03-10-38-26.txt), whose logs have every press with the hands' choice.

## 2026-10-03: On the horn's surface the yoke hand looks right, and a thumb on the far horn must not take the yoke from the holding hand

**Asked:** with the yoke hand moved onto the horn's surface, buttons on the pilot's own yoke pressed by a thumb, and the yoke handed over with an overlap, do the hands behave as a pilot's would?
The overlap came from the pilot: someone moving an object from one hand to the other takes it with the new hand before letting go with the old.

**Expected:** a pilot presses a yoke button with the thumb of the hand on that side, without letting go of the yoke.

**Found:**

- In the Black Square Baron 58P, parked, over two runs of p21, the pilot raised no fault with the yoke hand on the horn's surface, 3.1cm out from each grip node.
- In the first run the pilot worked the left side of the panel: the left hand tapped 16 times, and the hands swapped 16 times, once for each tap.
- In the second the pilot pressed buttons on the yoke: the left thumb pressed `HANDLING_Yoke_Push_AP_Disconect_1` and `YokeCwsButton_1` 6 times, and the right thumb pressed `YokeIdentButton_1` and `OatMapCompassLightButton_1` 6 times.
  Each right-thumb press handed the yoke to the right hand, so the left hand let go after the 0.3s overlap, then took the yoke back as the press ended, a fault the pilot saw.
  The probe now leaves the yoke with the hand holding it: during a press on the far horn, both hands are on the yoke.

**Changed:** a thumb press on the yoke never moves the yoke from the hand holding it.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** p21's runs [with the hand on the surface](../../../experiments/areas/avatars/results/p21-yoke-hands-2026-10-03-10-25-24.txt) and [with thumbs](../../../experiments/areas/avatars/results/p21-yoke-hands-2026-10-03-10-30-11.txt).

## 2026-10-03: One hand holds the yoke through its whole travel, posed from the aircraft's own code, while the other taps and they swap by side

**Asked:** can the figure's free hand hold the yoke's grip while the pilot moves the yoke, posed from the code the aircraft's own behavior XML plays the yoke with, while the other hand taps where the pilot clicks, the two swapping by which side of the wheel the click is on?

**Expected:** the grips would hold, since posed offline they sat level either side of the wheel ([entry below](#2026-10-03-aircraft-mark-their-yoke-grips-with-the-same-node-names-and-the-yokes-own-animations-put-them-on-a-level-wheel)).

**Found:**

- In the Black Square Baron 58P, parked, p21 posed the yoke 1,703 times across its whole travel, frames 0 to 100 of both animations, running the aircraft's own code on 3 variables it watched every frame.
  The module (`crosscheck-p12-follow` 0.6.0) placed the two hands as two objects.
- The pilot saw the yoke hand stay with the yoke, and its one fault was that it sat inside the yoke.
  The grip nodes sit inside the horns: with the yoke centered, a ray from the pilot's eye to each meets the horn's surface 1.7cm before it.
  The probe now puts the hand there, one ball's radius out, 3.1cm from the node, and keeps that spot in the node's own frame, so it rolls with the yoke (checked offline at a quarter roll).
- Of 37 taps, the left hand made 18 and the right 19, and the hands swapped 16 times.
  A click on the yoke itself counts by its side like any other: the first press hit `Yoke_L` 13.6cm left of the wheel, so the left hand tapped and the right took the yoke.
- The probe ran all 51 of the 58P's visibility codes from 18 variables, and 13 rays passed a hidden part to hit what was behind it.
- The seat object `SEAT_DEFAULT_Pilot` sat 0.283m left of SimConnect's reference point, and the model's `PILOT_1` node 0.282m right of the model's origin, with forward and up within 3mm of each other.
  So in the Baron `PILOT_1` is the copilot's seat, and if the cabin is symmetric, the model's origin lines up with the reference point within about 3mm, as in the Comanche ([entry below](#2026-10-03-the-cockpit-models-own-space-lines-up-with-simconnects-within-8mm-but-the-models-input-event-ids-arent-the-names-the-sim-lists)).

**Changed:** in the Baron, the figure's free hand holds the yoke from the aircraft's own files, with nothing picked by hand, and sits on the horn's surface.
Clicks on the yoke itself need a rule of their own.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p21's run](../../../experiments/areas/avatars/results/p21-yoke-hands-2026-10-03-10-17-37.txt), whose log has every press with the hands' choice and the yoke's pose every 0.5s.

## 2026-10-03: Aircraft mark their yoke grips with the same node names, and the yoke's own animations put them on a level wheel

**Asked:** where on the yoke does the figure's free hand go, and can Dual Input find that point in an aircraft's files instead of a profile author picking it?

**Expected:** a profile author would pick a grip point by hand in the profile IDE.

**Found:**

- Both aircraft we read name their pilot's yoke and its two animations in `aircraft.cfg`, under `[VR]`: `yoke_node`, `yoke_anim_x`, and `yoke_anim_y` (read in bksq-aircraft-baronpro 0.1.1 and a2a-aircraft-pa24 2.1.3).
- Under each one's pilot yoke, moving with it, sit three empty nodes: `HANDLING_Yoke_1_Hand_Left`, `HANDLING_Yoke_1_Hand_Right`, and `HANDLING_Yoke_1_Wheel_Center`.
  Black Square's Bonanza Pro has the same hand nodes, and the iniBuilds L-1011 has them as well as `HANDLING_Yoke_2_Hand_Left` and `_Hand_Right` for its second yoke (read in bksq-aircraft-bonanzapro 0.1.1 and inibuilds-aircraft-l1011 1.0.8).
  The SDK's [aircraft.cfg page](https://docs.flightsimulator.com/msfs2024/retail/content-configuration/cfg-files/aircraft.cfg/) doesn't mention them, so we don't know what reads them.
- Posed by the model's own yoke animations at the middle of their travel, the two hand nodes sit level, either side of the wheel's center:

  | Aircraft | Hands apart | Level within | Fore-aft travel | Roll, full left to full right |
  | --- | --- | --- | --- | --- |
  | Baron | 25.6cm | 0.0cm | 14.7cm | −85° to 85° |
  | Comanche | 23.0cm | 0.3cm | 28.1cm | −69° to 74° |

  `lib/animate.mjs` maps a frame to a time as the SDK documents it, the frame over the component's animation length times the glTF animation's own duration ([Animation XML Properties](https://docs.flightsimulator.com/msfs2024/retail/content-configuration/models/animation-xml-properties/)), which we haven't measured in the sim.
- The Baron stores its yoke at frame 0 of both animations, rolled full left and pushed full forward.
  In a run of p20 in the Baron 58P, where rays meet the model as the file stores it, rays hit the two yokes (`Yoke_L` and `Yoke_R`) on 21 of 204 presses.
- What drives the yoke differs by aircraft.
  The Baron's interior XML plays its animations from `(A:YOKE X POSITION WITH AP LINEAR, Percent)` and `(A:YOKE Y POSITION WITH AP, Percent)`, each halved and added to 50.
  The Comanche's plays them from `(L:YokeBank_Anim,number)` and `(L:YokePitch_Anim,number)`, negated, halved, and added to 50.

**Changed:** the figure's free hand can hold the yoke at an anchor the aircraft already has, posed from the variables that drive the yoke.
A profile author needs to pick a grip only where an aircraft has no such nodes.
The click ray needs the same posed yoke, or the yoke as the file stores it catches rays.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [tools/yoke.mjs](../../../experiments/areas/avatars/tools/yoke.mjs) prints each aircraft's anchors across the travel, from [lib/animate.mjs](../../../experiments/areas/avatars/lib/animate.mjs); the [Baron run](../../../experiments/areas/avatars/results/p20-click-calibrate-2026-10-03-09-31-46.txt).

## 2026-10-03: A quick, still right press is a click, and a held or moved one turns the view

**Asked:** the sim's right button both clicks controls and, held, turns the view.
Can the hand follow right clicks without following the view turns?
And does a drag that glides on the touched surface's plane alone hold up over more presses?

**Expected:** a right click would be short and still, and a view turn longer or moving, so a right press can be judged at its release.

**Found:**

- In the A2A Comanche, parked, the pilot pressed the right button 16 times in the last of three runs.
  The 14 presses that came up within 300ms, with the cursor moving under 5px and the mouse under 20 counts, put the hand where they were pressed, 12 of them on `LEVER_Primer` alternating with left clicks and 2 on the left wall.
  The other 2, held 395ms with 46 counts of mouse movement and 210ms with 34 counts, turned the view and brought no hand.
- A right click's hand shows at its release, since only the release tells a click from a view turn.
- Across the two runs before it, the pilot made 169 left presses, 84 of them drags.
  In the first, which still logged a fresh cast at every move, drags on the pilot's yoke put the fresh cast 10cm to 16cm from the glide, because the yoke stood elsewhere in the sim than in the model, and drags on the radios' knobs and glass 0cm to 4.3cm.

**Changed:** the hand follows both buttons: a left press at once and through its drag, and a right press at its release when it's quick and still.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** p20's runs with [the fresh cast still logged](../../../experiments/areas/avatars/results/p20-click-calibrate-2026-10-03-08-58-04.txt), [the glide alone](../../../experiments/areas/avatars/results/p20-click-calibrate-2026-10-03-09-01-22.txt), and [right clicks](../../../experiments/areas/avatars/results/p20-click-calibrate-2026-10-03-09-04-10.txt).

## 2026-10-03: During a drag the cursor keeps moving, and gliding on the touched surface's plane keeps the hand on a lever where a fresh cast falls through

**Asked:** with the hand at the raw hit and no control names, how should it follow a press that's held and dragged: does MSFS 2024 keep moving the cursor while the pilot drags a lever, and does gliding along the plane of the surface first touched beat casting the ray again at every move?

**Expected:** the plane would follow a drag across a panel seen from an angle, and a fresh cast would fall behind a lever, since the model holds the lever where its file stores it.
We didn't know whether the sim locks or hides the cursor during a lever drag.

**Found:**

- In the A2A Comanche, parked, the pilot pressed 42 times: 14 taps, 2 holds, and 26 drags across the panel, the side wall, the throttle quadrant, the G5 displays, and the copilot's yoke.
  For the close-up presses on the G5s, the camera sat 0.5m forward of the default eye, and the ray followed it.
- The cursor kept moving with the mouse through every drag, levers included.
  On the throttle it ran down and right as the lever came back, then back up, with no jump or lock, and sample by sample it moved the way the mouse's own counts did.
- On flat surfaces the plane and a fresh cast agreed: medians of 0 to 1.5cm on `MAIN_DASH` and `BlackPanel`.
- On the levers they split: a fresh cast was a median 8cm and 65cm from the plane on two drags of `LEVER_RPM_2`, and 22cm on `LEVER_Mixture_Rod`, landing on the floor and pedals behind levers that had moved in the sim, while the plane kept the hand at the lever.
- Where the sphere's 1.45cm radius met a knob and its bezel, it showed dark ragged patches, as if cut away (pilot's screenshot).
  Its material is single-sided and partly emissive (`tools/sphere.mjs`), so the patches aren't its inside.
  Shadows from the knob and bezel, with a shadow map's ragged edge, are our guess (unverified).

- The pilot found that the hand felt right, and that its 0.5s on the spot after a release was a little long.

**Changed:** a held press follows the cursor's ray across the plane of the surface it first touched.
A fresh cast stays useful only where the plane meets a curve or an edge.
The hand leaves 0.25s after a release.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p20's second run](../../../experiments/areas/avatars/results/p20-click-calibrate-2026-10-03-08-47-25.txt), whose log has every press and each drag's path; its releases are logged under the kinds `tap`, `hold`, and `drag`, a bug since fixed.

## 2026-10-03: The ray through the cursor needs no calibration: CameraGet's field of view is the view's height, and clicks land within 2mm at any zoom and window shape

**Asked:** what turns a click into the ray from the pilot's eye, for any pilot: which signs, whether `SimConnect_CameraGet`'s field of view is the view's width or its height, and whether any offset is added?
p19 couldn't settle it, because it never knew what the pilot meant to click ([entry below](#2026-10-03-a-clicks-ray-cast-into-the-cockpit-model-finds-the-control-the-pilot-clicked-with-no-names-but-the-run-couldnt-pin-down-the-field-of-view)).

**Expected:** a fit to clicks on known spots would settle the signs and offsets, and only a second zoom and a second window shape could tell a width from a height.

**Found:**

- In the A2A Comanche, parked, a small yellow ball sat 3cm in front of a known spot, and the pilot clicked its center: 10 spots from the left wall across the panel to the right wall and the overhead, then 4 more zoomed in, then 4 more with the window resized to fullscreen.
- One rule lands all 18 clicks within 2mm of their spots, with nothing fitted:
  - `CameraGet`'s `fov`, in radians, is the view's height, and the view's width follows the window's shape
  - the screen's right is the model's −x
  - in the `SIMOBJECT` referential, a positive yaw (SimConnect.h's `Bank` field) turns the view right and a positive pitch turns it down
  - no offset in either angle

  | Pass | `fov` | Window | Off by, RMS |
  | --- | --- | --- | --- |
  | First | 41.1° | 2401×1360 | 0.11° |
  | Zoomed | 19.8° | 2401×1360 | 0.14° |
  | Fullscreen | 55.9° | 5120×1440 | 0.14° |

- Fitted to all 18 clicks, every sign and offset came out as in that rule, with the scale at 1.000 and a pitch offset of −0.05°.
  The best mirrored fit was off by 24.6°.
- p19's ray took the `fov` as the view's width, and it was off by 12.7° on these clicks.
  It pulled every ray toward the middle of the screen by the window's aspect ratio, so its error grew with a click's distance from the middle, which fits the pilot's report from p19.
- The probe stopped at a bug in its report line before the free clicks, so the numbers above come from replaying its recorded clicks with the fixed code.

**Changed:** the ray needs no calibration by anyone: the same rule, fed the live camera and window size, holds for any zoom and window shape.
The hand can go where the pilot clicks to within the model's own accuracy.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p20's run](../../../experiments/areas/avatars/results/p20-click-calibrate-2026-10-03-08-41-26.txt), and the ray and fit in [lib/pick.mjs](../../../experiments/areas/avatars/lib/pick.mjs).

## 2026-10-03: A click's ray cast into the cockpit model finds the control the pilot clicked, with no names, but the run couldn't pin down the field of view

**Asked:** without any input event or variable name, can the hand go where the pilot clicks: the ray from the camera through the cursor, cast into the aircraft's interior model, and the hit point taken as the hand's position?

**Expected:** hits on the controls clicked, once the ray's signs and field of view were right.
p17's ray, built from the camera's WORLD pose, came out mirrored left to right, so p19 cast every click under all 16 combinations of screen mirror, yaw sign, pitch sign, and field of view taken as vertical or horizontal, and the sphere followed the combination that had named a mapped control most often.

**Found:**

- In the A2A Comanche, parked, the pilot clicked 52 times.
  The interior model `PA24_250_INTERIOR_LOD00.gltf` reads as plain glTF, 650,660 triangles in 150ms, and a cast over it takes about 1ms.
- `SimConnect_CameraGet`'s position in the `SIMOBJECT` referential was 0.010m forward, 0.303m left, and 0.539m up.
  The Comanche's eyepoint plus its Pilot camera's `InitialXyz` give 0.011m, 0.305m, and 0.543m (read in a2a-aircraft-pa24 2.1.3, `cameras.cfg`).
  So that referential gives the camera in the model's own space, to within 4mm.
  The probe instead shifted the camera 3.3cm, from its `WORLD` position turned by heading alone, which ignores the parked aircraft's pitch.
- The combination that the sphere followed for 40 clicks named the controls of an engine start, `SWITCH_magnetos_ORLB` and `Pushbutton_Starter`, five times each, and hit `FUEL_Switch_Pump_1` and `LEVER_CABIN_VENTILATION_RIGHT` on the control at the screen's left and right edges.
  It took the screen's right as the model's −x, a camera yaw to the right as positive, a look down as positive pitch, and `CameraGet`'s field of view of 1.062 radians as horizontal.
- That combination named a mapped control on only 24 of the 52 clicks, and fits after the run couldn't settle the field of view.
  The Comanche's panel has controls close together on both sides, so a ray from almost any combination passes near some control, and a mirrored combination scored as well as the unmirrored one.
- The misses fall where the model differs from what the pilot saw:
  - the pilot's yoke and the copilot's yoke, at the pose the file stores, block rays to switches behind them; the model has a `Yoke_Right_Hider` component, and we don't know whether the copilot's yoke was hidden in the sim
  - rays to the GPS units hit `BlackPanel`, because the GPS units are attachments with models of their own (`attachments/a2a/Gtn750` and the others), not part of the interior model
  - rays to the throttle quadrant hit `throttle_base` and the dash behind the levers, which the file stores at one end of their travel
- The pilot reported that "direct rays were better than rays cast to the far side of the cockpit".
- In a second run of 38 clicks, the combination that named the most mapped controls, 15, took the field of view as vertical, with the same signs: the rule p20 later measured ([entry above](#2026-10-03-the-ray-through-the-cursor-needs-no-calibration-cameragets-field-of-view-is-the-views-height-and-clicks-land-within-2mm-at-any-zoom-and-window-shape)).
  The next best named 11.

**Changed:** the hand can follow clicks through the model's geometry alone, so it doesn't depend on how an aircraft names its controls.
Settling the field of view needs clicks whose target is known, which is p20's job.
A cockpit's moving and hidden parts need their state from the sim, or they block and misplace hits.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** p19's [first run](../../../experiments/areas/avatars/results/p19-click-hand-2026-10-03-08-13-37.txt) and [second run](../../../experiments/areas/avatars/results/p19-click-hand-2026-10-03-08-26-59.txt), whose logs have every click under all 16 combinations.

## 2026-10-03: The cockpit model's own space lines up with SimConnect's within 8mm, but the model's input event IDs aren't the names the sim lists

**Asked:** can the hand sphere go to a control from the aircraft's model files alone: the control's node position in the interior glTF, tied to SimConnect's frame, and picked by the input event that changed?

**Expected:** the model's origin at SimConnect's reference point, and the input event IDs in the behavior XML matching the sim's list.

**Found:**

- In the A2A Comanche (a2a-aircraft-pa24 2.1.3), parked, `tools/controls.mjs` placed 103 of the 125 interactive components of `PA24_250_INTERIOR.xml` on a node of the interior glTF; the other 22 take their node from a template the tool doesn't expand.
- The seat objects `SEAT_DEFAULT_Pilot` and `SEAT_DEFAULT_Copilot` sit on the model's nodes `PILOT_1` and `PILOT_2`.
  Read through SimConnect, both sit where the model puts those nodes, with the model's +x to the left, y up, and z forward, once shifted by 0.008m forward, 0.001m right, and 0.007m up.
  The two seats agree on that shift within 0.005m.
- The Comanche's `reference_datum_position` is `0,0,0` (read in a2a-aircraft-pa24 2.1.3, `flight_model.cfg`), so this run can't tell whether SimConnect reports the model's origin or the reference datum.
- None of the sim's 318 input events matched the map, so the sphere never moved.
  The behavior XML names an input event by its component's ID, such as `SWITCH_avionics_master`, and the sim lists it with a suffix, such as `SWITCH_AVIONICS_MASTER_TOGGLE` or `SWITCH_BATTERY_MASTER_2STATES` (measured in the Comanche on 2026-10-01, [run-a2a-pa24-comanche-2026-10-01-18-20-15](../../../experiments/areas/aircraft/results/run-a2a-pa24-comanche-2026-10-01-18-20-15.ndjson)).

**Changed:** a control's position comes from the model files to within a centimeter.
Picking the control by input event name failed on this aircraft's naming alone, and an aircraft whose controls run on its own code may not use input events at all (unverified), so we're looking for a link that doesn't go through the developer's names.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p18's run](../../../experiments/areas/avatars/results/p18-hand-controls-2026-10-03-07-41-44.txt), and the mapper in [experiments/areas/avatars/tools/controls.mjs](../../../experiments/areas/avatars/tools/controls.mjs).

## 2026-10-03: A model of our own compiles from generated glTF, and its size and color follow variables of its own object

**Asked:** can we build a model of our own, and change its size and color from outside the sim in real time, per object?

**Expected:** size, since an animation can key scale; color only by switching between colored parts, since the SDK's behavior files we searched have no color template.

**Found:**

- `tools/sphere.mjs` writes a plain glTF 2.0 sphere: a node `hand_scale` with a scale animation `CROSSCHECK_Scale`, over four balls in red, green, blue, and yellow.
  `fspackagetool` compiled it as a `SimObject` asset group in our probe package, adding `ASOBO_asset_optimized` with no errors, and the sim spawned it, `CROSSCHECK_HandSphere`, as a `StaticObject`.
- Its model reads two variables of its own object: the scale animation's `ANIM_CODE` reads `(Z:CROSSCHECK_SCALE)`, and each ball's `VISIBILITY_CODE` compares `(L:1:CROSSCHECK_COLOR)` with its index.
  The module set both every frame on the sphere alone, with `fsVarsZVarSet` and the sphere's object ID.
- The pilot saw the color change every 1.5s and the size sweep up, and the module read `Z:CROSSCHECK_SCALE` back as written, with no errors.
  So a model reads its object's own variables under both spellings, `Z:` and `L:1:`.
- Placed 0.6m along the ray from the camera through the cursor, the sphere moved mirrored left to right and didn't sit on the controls the pilot clicked.
  We set the ray aside, because a hand that follows the cursor all the time isn't what a pilot does.

**Changed:** Dual Input can build its own figure from generated glTF and drive its parts per object at runtime: position, size, and color, by switching between colored parts.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p17's run](../../../experiments/areas/avatars/results/p17-hand-2026-10-03-07-27-25.txt), and the sphere's sources in [experiments/areas/avatars/wasm](../../../experiments/areas/avatars/wasm).

## 2026-10-03: Over three minutes of flying, leads of 0.75 and 1 frame both hold the figure, and what's left reads as inertia

**Asked:** at length, which of the two best leads from p15 holds the seated figure better ([entry below](#2026-10-03-nose-up-and-right-wing-down-are-negative-and-turned-by-full-attitude-a-wasm-written-figure-holds-its-seat))?

**Expected:** 0.75 frames, which looked best in 8s steps.

**Found:** the pilot flew the C152 for about 3 minutes, from 111 kt down to 62 kt, with pitch from −13° to 15° and bank up to 32°, switching between 0.75 frames (36s in all) and 1 frame (136s) 12 times.
Both held GSX's seated passenger well, and the slight lag left behind felt like the passenger's inertia rather than an error, the pilot reported.

**Changed:** either lead serves, so the choice between them can wait for our own figure and wider flying.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p16's run](../../../experiments/areas/avatars/results/p16-ab-lead-2026-10-03-07-07-05.txt), whose log has each switch with the speed, pitch, and bank at that moment.

## 2026-10-03: Nose up and right wing down are negative, and turned by full attitude a WASM-written figure holds its seat

**Asked:** with the seat offset turned by pitch and bank as well as heading, does a WASM-written figure hold its seat while the pilot rocks and pitches, and what are the signs of `A:PLANE PITCH DEGREES` and `A:PLANE BANK DEGREES`?
The earlier runs turned the offset by heading only ([entry below](#2026-10-03-led-by-one-frame-a-wasm-written-figure-sits-in-the-seat-of-a-flying-aircraft-but-doesnt-hold-still)).

**Expected:** the sim carries the seat object through pitch and roll itself, so the right signs would predict it closely.

**Found:**

- Over 12s with the pitch between −12° and 16° and the bank between −29° and 35°, the module (`crosscheck-p12-follow` 0.4.0) predicted `SEAT_C152_Pax` every frame from its parked offset, turned by heading, pitch, and bank under each of the four sign pairs.
  Predicted from the previous frame's aircraft pose with both signs negative, its RMS error was 0.006m.
  The other three pairs from the previous frame were 0.06m to 0.08m off, and all four from the current frame's pose were about 1.77m off.
- So nose up is negative `A:PLANE PITCH DEGREES`, right wing down is negative `A:PLANE BANK DEGREES`, and the sim places the seat object from the previous frame's aircraft pose, turned about `A:PLANE LATITUDE`, `A:PLANE LONGITUDE`, and `A:PLANE ALTITUDE` by the usual heading, pitch, bank order.
- Turned by those signs and carried on by a lead of the aircraft's change since the previous frame, position and attitude both, GSX's seated passenger held its seat through rocking and pitching best at 0.75 frames, nearly as well at 1 frame, and worse at 1.25 frames and on the seat object led by 2 frames, the pilot judged.
  It still sat a little off the seat, which the pilot puts down to GSX's model rather than to the placement.
- The module wrote every frame of every step with no error.

**Changed:** a WASM module writing inside the sim's frame, turning by full attitude and leading by about 0.75 frames, holds a figure in its seat in a rocking aircraft well enough to build on, without editing the aircraft's files.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p15's run](../../../experiments/areas/avatars/results/p15-attitude-2026-10-03-07-03-58.txt); the pilot pressed Page Down in every step, so the presses don't separate them.

## 2026-10-03: Led by one frame, a WASM-written figure sits in the seat of a flying aircraft, but doesn't hold still

**Asked:** where does a figure written from inside the sim's frame land in a flying aircraft's cabin, and can a lead put it in the seat?
In p12 the wand sat by the tail ([entry below](#2026-10-03-written-from-inside-the-sims-frame-by-a-wasm-module-an-object-keeps-up-with-a-flying-aircraft)), so p13 and p14 used GSX's seated passenger, `FSDT_Passenger_CASUAL_M_0030_SEATED`, whose origin is at its feet, placed 0.45m below the seat point.

**Expected:** a write from `Update_StandAlone` would land in the frame it's made.

**Found:**

- With no lead (p13), the passenger sat outside, behind the C152's cabin: a meter or two back when written at the seat's parked offset from the aircraft, and further back when written on the seat object's own position.
  The pilot's screen recording shows both through the rear window.
- From inside the frame, `SEAT_C152_Pax` read 1.4m to 1.8m behind the aircraft's reference point at 84 to 114 kt, against 0.10m ahead parked, and SimConnect from outside read it 1.8m to 2.3m behind.
  At about 32 frames a second that's about one frame of travel, so the seat object's reported position is a frame old (inference).
- p14 moved the passenger on by what the aircraft moved since the previous frame, times a lead, at 76 to 97 kt:
  - at the parked offset, led one frame: inside the cabin at the passenger seat, sitting too high;
  - at the parked offset, led two frames: outside, ahead of the aircraft, seen through the windshield;
  - on the seat object, led two frames: inside the cabin at the seat, sitting too high.
- In no step did the passenger sit exactly in the seat or hold perfectly still, the pilot reported, and the recording shows it shifting between frames.
- The module wrote every frame of every step with no error.

**Changed:** a write from `Update_StandAlone` shows a frame after the aircraft is drawn, so a WASM-written figure needs a one-frame lead and still wobbles.
For a figure that must sit still, attaching it through the aircraft's own files is the route measured to work ([entry below](#2026-10-03-a-model-attached-through-the-aircrafts-own-files-holds-still-in-flight)), and the WASM writer is a rougher fallback.
Why it wobbles is unknown: frame times vary, and the parked offset turns by heading only while the pilot rocked the wings.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** p13's runs, the last [from 06:41:53](../../../experiments/areas/avatars/results/p13-seat-follow-2026-10-03-06-41-53.txt), and [p14's run](../../../experiments/areas/avatars/results/p14-lead-frames-2026-10-03-06-50-09.txt).
The pilot's screen recordings of both are kept out of the repository, because they show the home folder's path.

## 2026-10-03: Written from inside the sim's frame by a WASM module, an object keeps up with a flying aircraft

**Asked:** does an object written every frame from inside the sim, by a WASM module, hold still in a moving cockpit, where writes from outside stuttered ([entry below](#2026-10-03-writes-from-outside-the-sim-place-an-object-in-a-moving-cockpit-but-cant-hold-it-still))?

**Expected:** yes along the flight path, since `Update_StandAlone` sees each frame's aircraft pose before the frame is drawn.

**Found:**

- Our module, `crosscheck-p12-follow`, ran: its `L:CROSSCHECK_P12_ALIVE` counted 16 frames in 0.5s.
  It wrote the wand in all 301 frames of each 10s step, with both `fsVarsAVarSet`, given the wand's SimConnect object ID as its `FsObjectId`, and `SimConnect_SetDataOnSimObject` from inside the module, and neither returned an error.
- In a Cessna 152 at 97 to 109 kt, the pilot judged both module steps better than writes from outside: the wand no longer lagged along the flight path, and the pilot pressed once in each module step and not at all in the outside step.
- The wand still lagged when the aircraft pitched and rolled.
  The module turned its offset by heading only and wrote no pitch or bank, so that part is ours.
- The pilot saw the wand near the tail rather than at the seat, while SimConnect read it 0.37m behind the aircraft's reference point and the avatar's object 2.24m behind.
  Why the two disagree is unknown.

**Changed:** writing from inside the sim's frame keeps a figure up with a flying aircraft, so the WASM route works for aircraft whose files Dual Input doesn't edit.
Where to write it, and how to follow pitch and roll, are still open.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p12's run](../../../experiments/areas/avatars/results/p12-wasm-2026-10-03-06-29-23.txt), and the module's source in [experiments/areas/avatars/wasm](../../../experiments/areas/avatars/wasm).

## 2026-10-03: A model attached through the aircraft's own files holds still in flight

**Asked:** do GSX's seated passengers, attached through the Fenix's own `attached_objects.cfg` ([entry below](#2026-10-03-gsx-keeps-its-passengers-aboard-by-adding-its-model-to-the-aircrafts-own-attachments)), hold still in flight with nothing outside the sim moving them?

**Expected:** yes, since the sim draws them as part of the aircraft.

**Found:** in the Fenix A320 (`A:TITLE` `FenixA320 CFM SL`) at 218 to 244 kt and about 5,100 ft AGL, we set every `L:FSDT_GSX_PASSENGER_SEAT_*` to 1 through SimConnect, and the passengers showed and held still in their seats for the 11s the pilot watched.
The only objects within 500m were the aircraft, the avatar's object, and `SEAT_DEFAULT_Pilot`, so no separate object carried the passengers for GSX's program to move.
The process check matched `Couatl64_boot`, which stays after Couatl is quit from its tray, so whether GSX's own program was running is unknown, and with no object to move it couldn't have moved them.

**Changed:** attaching through the aircraft's files is a measured way to keep a figure still in a flying aircraft, on aircraft whose package Dual Input can edit.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p11's run](../../../experiments/areas/avatars/results/p11-fenix-attached-2026-10-03-06-12-41.txt), and a read-only listing of objects within 500m taken right after it.

## 2026-10-03: GSX keeps its passengers aboard by adding its model to the aircraft's own attachments

**Asked:** how does GSX keep its seated passengers still in a flying aircraft, when the object we spawned from its files stayed behind ([entry below](#2026-10-03-the-sim-doesnt-carry-an-object-of-category-viewer-with-the-aircraft))?

**Expected:** no prediction; GSX's own program is packed and its scripts encrypted.

**Found** (read in files, not run):

- GSX adds a section to the aircraft package's own preset `attached_objects.cfg`, and keeps the original beside it as `attached_objects.cfg.gsx`.
  In `fnx-aircraft-320`, preset `FNX_320_CFM_SL`, the added `[sim_attachment.2]` gives `attachment_root = SimObjects/GroundVehicles/FSDT_Passengers_Seats`, `attachment_file = model.FNX_A320_01/FSDT_Passengers_Seats.xml`, and `attach_to_model = exterior`.
  GSX also rewrote the package's `layout.json` to match the larger file.
- The same section is in 24 presets: every preset of `fnx-aircraft-320` and `fnx-aircraft-319-321`, three of `inibuilds-aircraft-a350`, and one of `pmdg-aircraft-77w`, the packages enabled in `%APPDATA%\Virtuali\Airplanes\PaxAirplanes_2024.json`.
- The attached model is 192 nodes at seat positions in meters from the aircraft's reference point, with no mesh and no animation of its own.
  Its XML hangs a seated figure on each node with `<ModelAttachments>`, each shown while its `L:FSDT_GSX_PASSENGER_SEAT_*` and `L:FSDT_GSX_INTPAX_VISIBLE` are set, and each figure plays its own idle animation.
- The PMDG 777 attaches its own copilot figure the same way, `[sim_attachment.5]` with `attach_to_model = "interior"` (read in pmdg-aircraft-77w 2.4.143).
- GSX's in-sim module, `fsdt-msfs-bridge.wasm`, exports only `module_init` and `module_deinit` and imports `set_named_variable_value` and `execute_calculator_code`, so it can set the `L:` variables and can't move an object.

**Changed:** the sim carries a model smoothly only when the aircraft's own files attach it, and GSX gets there by editing those files on the user's machine.
A Dual Input figure could be attached the same way, with its parts moved by its own animations reading `CROSSCHECK_` `L:` variables, since an attached model's animations run on the aircraft it's attached to ([Model Attachments](https://docs.flightsimulator.com/msfs2024/retail/models-and-textures/modeling/model-attachments/)).
Then a frame of lag in our writes moves a hand late, not the whole figure against the cockpit.
Editing another developer's aircraft package is a product decision, and it has to coexist with GSX's own edit of the same file.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** the subagent's read of the Fenix package and GSX Pro 4.0.19 on our development machine; the files belong to Fenix and FSDreamTeam, so nothing of them is in the repository.

## 2026-10-03: The sim doesn't carry an object of category Viewer with the aircraft

**Asked:** does the sim carry GSX's per-aircraft seat object with the aircraft by itself?
The pilot has seen GSX's seated passengers sit still in a flying Fenix A320, GSX's in-sim module does no per-frame writes, and the object's `sim.cfg` gives `category = Viewer`, which the SDK lists without explaining (read in fsdreamteam-gsx-pro 4.0.19, `modules/fsdt-msfs-bridge.wasm` and `SimObjects/GroundVehicles/FSDT_Passengers_Seats`).

**Expected:** no prediction.

**Found:** we spawned `FSDT_Passengers_Seats_FNX_A320_01`, whose `A:CATEGORY` read `Viewer`, at a Cessna 152's position at 94 kt, and wrote nothing to it.
In 20s it moved 0m over the ground while the aircraft flew 945m on, so the sim leaves it where it's put.
In a second run started in active pause, the passengers showed once we set their `L:FSDT_GSX_PASSENGER_SEAT_*` variables and `L:FSDT_GSX_INTPAX_VISIBLE` to 1 through SimConnect, and when the pilot unpaused, they stayed where they were while the aircraft flew on.

**Changed:** category Viewer isn't how GSX keeps its passengers with the aircraft, and how it does is still unknown.
The route for our figure stays a WASM module writing inside the sim's frame.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p10's run](../../../experiments/areas/avatars/results/p10-viewer-2026-10-03-05-35-26.txt).

## 2026-10-03: Writes from outside the sim place an object in a moving cockpit but can't hold it still

**Asked:** can a SimConnect client outside the sim keep an object fixed in the cockpit of a flying aircraft by writing its position every frame?

**Expected:** the object would trail by the distance the aircraft covers while a write reaches the sim, and writing it that far ahead would cancel the trail.

**Found:**

- In a Cessna 152 at 88 to 97 kt and 31 to 32 frames a second, SimConnect reported the seat objects and the seated avatar's object about 2.3m behind the aircraft's reference point, against 0.10m ahead parked.
  So it reports those objects about 50ms behind the aircraft in the same frame's data.
- p08 aimed `Marshaller_Stick` at that in-flight reading of `SEAT_C152_Pax` and wrote it every frame, and the pilot saw it trail toward the tail.
- p09 aimed it at the seat's parked position instead, and swept the lead from 0ms to 300ms, 5s a step.
  The wand showed about where intended at the lowest leads, and the pilot saw it stutter and lag at every step.
- Frame to frame, the wand's reading moved by a median of 0.5m to 0.8m (95th percentile about 2m), against 0.4m (0.8m to 1.2m) for the avatar's object, while the aircraft covered about 1.5m a frame.
  Each 33ms of lead moved the wand's reading about 1.6m forward, and no lead steadied it.

**Changed:** a figure in the cockpit of a flying aircraft can't be driven from outside the sim.
A file read we did alongside found no SimConnect call, WASM API, or separate package that attaches an object to another developer's aircraft: every attach mechanism, such as `attached_objects.cfg`, `<ModelAttachments>`, and the `[PILOT]` section, is declared in the aircraft's own files ([attached_objects.cfg](https://docs.flightsimulator.com/msfs2024/retail/content-configuration/cfg-files/attached_objects.cfg/), [Model Attachments](https://docs.flightsimulator.com/msfs2024/retail/models-and-textures/modeling/model-attachments/)).
What's left is writing from inside the sim: a WASM module can set another object's variables with `fsVarsAVarSet`, which takes a target object (read in MSFS 2024 SDK 1.7.3, `WASM/include/MSFS/MSFS_Vars.h`), from `Update_StandAlone`, which an Asobo developer described as running after the sim's update and before model behaviors ([thread](https://devsupport.flightsimulator.com/t/update-standalone-and-when-it-gets-executed/15196)).
Whether that holds a figure still is untested.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p08's run](../../../experiments/areas/avatars/results/p08-in-flight-2026-10-03-05-11-58.txt) and [p09's run](../../../experiments/areas/avatars/results/p09-lead-2026-10-03-05-18-42.txt).

## 2026-10-03: SimConnect_CameraGet includes a Tobii head tracker's rotation, and its position is in meters

**Asked:** does a head tracker's movement show in `SimConnect_CameraGet`, and what are the axes and unit of its position?

**Expected:** ChasePlane mixes head tracking into the pose it gives the camera, since `CP.dll` logs `tobii_raw`, `applied_pose`, and `output_pose` (read in p42-util-chaseplane 26.39.1).
No prediction for the sim's own camera with ChasePlane off.
The pilot expected no translation from the tracker, which they believe a recent MSFS update broke (unverified).

**Found:**

- The pilot moved only their head, with a Tobii tracker running and their hand off the mouse.
  `A:CAMERA GAMEPLAY PITCH YAW` held at −6.3° and 1.3° throughout, so it doesn't include the tracker.
- With ChasePlane on, turning the head moved `SimConnect_CameraGet`'s pitch from −60° to 31° and its yaw from −87° to 73°, in the `SIMOBJECT` referential.
  Its position moved too, by up to 0.31m during the step where the pilot rose and sank in the seat.
- With ChasePlane disabled, turning the head moved the pitch from −80° to 11° and the yaw from −122° to 59°, and leaning rolled the camera by up to 21°.
  The position didn't move: every axis stayed within 0.0002m.
- From the `WORLD` referential's latitude, longitude, and altitude, the probe worked out where the camera was in meters from the aircraft's reference point.
  Against those, the `SIMOBJECT` and `EYEPOINT` positions are in meters, with x pointing left, y up, and z forward (correlation 1.000 on each axis, slope 1.00).
- ChasePlane's `L:p42_cp_r_x`, `_y`, and `_z` are in meters too, with x pointing right, y up, and z forward (slopes 1.00, 0.94, and 0.99).

**Changed:** `SimConnect_CameraGet` is the one source that follows the mouse, ChasePlane, and a head tracker, so it's what Dual Input reads to turn the other pilot's head.
With ChasePlane off, the sim's own camera carries the tracker's rotation and none of its translation, so a lean shows only with ChasePlane on.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p07's run](../../../experiments/areas/avatars/results/p07-tracker-2026-10-02-22-16-05.txt).

## 2026-10-03: SimConnect_CameraGet gives where the pilot looks, with ChasePlane driving the camera or not

**Asked:** what tells Dual Input where the pilot looks in the cockpit, whether or not ChasePlane drives the camera?

**Expected:** `A:CAMERA GAMEPLAY PITCH YAW` would read 0 with ChasePlane on and track the look with it off, as in p03 ([entry below](#2026-10-02-seat-objects-place-the-other-pilot-in-the-cockpit-and-the-seated-avatar-doesnt-turn-with-the-look)).
ChasePlane moves the sim's camera through Asobo's Camera API (read in p42-util-chaseplane 26.39.1, `ChasePlaneModule.wasm`, which imports `fsCameraAcquire`, `fsCameraSet`, and `fsCameraGet`), and Asobo staff wrote that from the sim's Sim Update 6 beta, 1.8.8.0, `SimConnect_CameraGet` returns the active camera even when nobody has acquired it ([thread](https://devsupport.flightsimulator.com/t/cameraapi-cameraget-behavior-requires-clarification/17697)).
ChasePlane's overlay adds `L:p42_cp_r_pitch` and `L:p42_cp_r_yaw` to the aircraft's attitude to show where the camera points (read in the same package, `P42ChasePlane_overlay.js`).
So we expected `SimConnect_CameraGet` to report where the pilot looks in both states, and the two `L:` variables to track it with ChasePlane on.

**Found:**

- With ChasePlane on, `SimConnect_CameraGetStatus` reported `ACQUIRED_BY_OTHER`, and with ChasePlane disabled in its own settings, `NOT_ACQUIRED`.
  Our client never acquired the camera.
- In both states, we sent `SimConnect_CameraGet` about every 100ms for 8s in each of the `SIMOBJECT`, `WORLD`, and `EYEPOINT` referentials, and got 77 replies in each, with no SimConnect exception.
- Its rotation is in degrees, and two fields of `SIMCONNECT_DATA_PBH` carry a different angle from the one `SimConnect.h` names.
  With ChasePlane on, the first, `Pitch`, carried the pitch, from −65° to 57°.
  The second, `Bank`, carried the yaw, from −115° to 96°.
  The third, `Heading`, carried the roll: it followed `L:p42_cp_r_roll` and stayed within 0.2° of 0 in the `SIMOBJECT` referential.
- With ChasePlane on, `L:p42_cp_r_pitch` and `L:p42_cp_r_yaw` tracked the look too.
  CameraGet's pitch was the negative of `L:p42_cp_r_pitch` (correlation −0.995), and its yaw matched `L:p42_cp_r_yaw` (0.996).
  With ChasePlane disabled, both held still.
- With ChasePlane disabled, CameraGet's pitch and yaw were the negatives of `A:CAMERA GAMEPLAY PITCH YAW:0` and `:1` in degrees (−0.996 each).
- In the `SIMOBJECT` referential the camera's position read about 0.22, 0.52, and −2.21 on x, y, and z, and moved by 0.02 to 0.04 while ChasePlane ran, and not at all without it.
  We don't know the axes or the unit.
  In meters the movement would be 2cm to 4cm, and a read taken after moving the camera a known distance would settle it.
  In `WORLD` it read latitude, longitude, and an altitude of 513.9, which matches the aircraft's 1,684 ft MSL in meters.

**Changed:** `SimConnect_CameraGet` gives where the pilot looks, both from ChasePlane's camera and from the sim's own, so Dual Input can turn the head of the other pilot's figure without asking anyone to disable ChasePlane.
Whether a head tracker's movement shows in it is unmeasured.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p06's run](../../../experiments/areas/avatars/results/p06-camera-2026-10-02-22-02-56.txt), whose file name carries the time in UTC.

## 2026-10-02: Writing a GSX person's animation frame makes it walk, and a seated one moves on its own

**Asked:** can Dual Input make a figure walk rather than slide, and sit in a seat?

**Expected:** each GSX person's model plays the animation frame whose number one variable of its own object holds.
The passengers' model XML passes `(A:VELOCITY BODY Y,m/s)` to `ASOBO_GT_Anim_Code`, the cleaner's passes `(A:WAGON FRONT LINK ORIENTATION, number)`, and each `sim.cfg` lists which frames are the idle and walk loops at 30 frames a second (read in fsdreamteam-gsx-pro 4.0.19, `SimObjects/GroundVehicles/FSDT_Passengers` and `FSDT_cleaning_crew`).
p02, in the [entry below](#2026-10-02-a-gsx-person-shows-and-follows-where-we-write-it-and-the-sims-own-people-stay-invisible), wrote `A:VELOCITY BODY Z`, which nothing in the model reads.
GSX's seated people are separate objects, whose model plays its clip with `typeParam="AutoPlay,Random"` and no variable (read in the same package, `FSDT_Passengers_Seated`).

**Found:**

- Every sim frame we wrote walk-loop frames to `A:VELOCITY BODY Y` on `FSDT_Passenger_CASUAL_M_0030`, and to `A:WAGON FRONT LINK ORIENTATION` on `FSDT_cleaning_crew_M_0020`.
  Both walked in place: the pilot pressed Page Down, the probe's signal that a figure's legs were moving, about 1.3s after each appeared.
- The objects, released with `SimConnect_AIReleaseControl` and frozen with `K:FREEZE_LATITUDE_LONGITUDE_SET`, `K:FREEZE_ALTITUDE_SET`, and `K:FREEZE_ATTITUDE_SET`, kept what we wrote: frame 245 read back as 245, and 165 as 165.000002.
- The passenger then kept 4m in front of the avatar for 30s.
  While the pilot walked, we advanced its walk frame by the distance it covered, at the rate its 3.57m stride sets, and while the pilot stood, we played its idle loop by time.
  It spent 349 sim frames walking and 582 idling, and the pilot judged its steps close enough to tune later.
- `FSDT_Passenger_CASUAL_M_0030_SEATED`, of `A:CATEGORY` `StaticObject`, sat on `SEAT_C152_Pax` and moved on its own, breathing and shifting, with nothing written.
  Its feet were at the seat object's position, so it sat a seat's height too high: the model's origin is at its feet, while the seat object marks where a person sits.

**Changed:** a figure Dual Input ships can walk under our own writes, built as GSX's people are: one clip whose frame is a variable of the figure's own object.
A seated figure needs only a position, and with its origin at the hip it would sit on an aircraft's seat objects with no offset.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p04's run](../../../experiments/areas/avatars/results/p04-walk-2026-10-02-21-50-46.txt) for walking, and [p05's run](../../../experiments/areas/avatars/results/p05-seated-2026-10-02-21-55-07.txt) for sitting.
The p04 run from 21:50:18 was a false start, and nothing here uses it.

## 2026-10-02: Seat objects place the other pilot in the cockpit, and the seated avatar doesn't turn with the look

**Asked:** what can Dual Input read and show of the other pilot in the cockpit?

**Expected:** no prediction.

**Found:**

- The C152 has seat objects, `SEAT_C152_Pilot` and `SEAT_C152_Pax`, of `A:CATEGORY` `SimpleObjectSim`, which `SimConnect_RequestDataOnSimObjectType` lists within 50m.
  From the aircraft's reference point, the pilot's sits 0.10m forward, 0.23m left, and 0.14m down, and the passenger's 0.10m forward, 0.21m right, and 0.13m down.
- Seated, the avatar's object sits exactly on `SEAT_C152_Pilot`.
- While the pilot looked around for 8s, the avatar's object's heading held at 26.66° true, the aircraft's heading.
- A standing GSX passenger placed on `SEAT_C152_Pax` was drawn in the cockpit view, standing and clipping through the aircraft.
- With ChasePlane driving the camera, `A:CAMERA GAMEPLAY PITCH YAW` read 0 at both indexes.
  With ChasePlane disabled in its own settings but its bridge, `CP MSFS Bridge.exe`, still running, `A:CAMERA GAMEPLAY PITCH YAW` tracked the look: pitch −77.5° to 74.6°, yaw −156.7° to 119.7°.
- `L:p42_cp_rendered_camera_sequence` advanced every frame, and `L:p42_cp_rendered_camera_valid` stayed 0.

**Changed:** on an aircraft with seat objects, Dual Input can read both seats' positions, and the figure goes in the other pilot's seat.
Where the pilot looks has to come from the camera, not the avatar, and the [entry above](#2026-10-03-simconnect_cameraget-gives-where-the-pilot-looks-with-chaseplane-driving-the-camera-or-not) finds a source that works with ChasePlane.

**Affects:** the ideas [Avatar sync](../product/ideas.md#avatar-sync) and [Seat awareness](../product/ideas.md#seat-awareness).

**Evidence:** [p03's run](../../../experiments/areas/avatars/results/p03-cockpit-2026-10-02-21-42-04.txt).

## 2026-10-02: A GSX person shows and follows where we write it, and the sim's own people stay invisible

**Asked:** can Dual Input show the other pilot's avatar by spawning a figure and writing its position every frame?

**Expected:** the sim's own people, titled `CharacterSim_...`, would stay invisible, as developers on the DevSupport forum reported ([2024 thread](https://devsupport.flightsimulator.com/t/simconnect-injections-in-fs2024/11769), [2026 thread](https://devsupport.flightsimulator.com/t/charactersim/18104)).
No prediction for anything else.

**Found:**

- The sim's own people near the gate had `A:CATEGORY` `ProceduralCharacter` and `A:TITLE` `CharacterSim_Female_Heavy` and `CharacterSim_Male_Thin`.
  We spawned both with `SimConnect_AICreateSimulatedObject_EX1`, and `CharacterSim_Male_Thin` again with `SimConnect_AICreateSimulatedObject`.
  Each was created and read back at the spot we gave, and the pilot saw nothing.
- `SimConnect_EnumerateSimObjectsAndLiveries` lists no `CharacterSim_` title for any object type, so these titles turn up only as live objects near the pilot.
- The same call lists GSX's people among its ground vehicles, with titles starting `FSDT_`.
  Five of them showed 4m in front of the pilot: `FSDT_Passenger_CASUAL_M_0030`, `FSDT_Passenger_BUSINESS_F_0024`, `FSDT_Passenger_PILOT_02`, `FSDT_Marshaller_02`, and `FSDT_cleaning_crew_M_0020`, each with `A:CATEGORY` `GroundVehicle`.
  The pilot pressed Page Down on seeing each one, about 2s after it appeared.
- `Marshaller_Stick`, a marshaller's wand with `A:CATEGORY` `StaticObject`, showed too, and `SEAT_C152_Pilot`, with `SimpleObjectSim`, didn't.
- We released and froze the casual passenger, then every sim frame wrote it 4m in front of where the avatar had been 300ms earlier, facing the way the avatar faced.
  In 30s, 930 writes ran with no exception.
  The figure kept up with the pilot, turned with them, and stayed on the ground, but slid: writing `A:VELOCITY BODY Z` from the avatar's ground speed didn't start its walk.

**Changed:** the sim's own people are out as the figure.
A person shows when a package ships it as a SimObject with a model of its own, as GSX does, so Dual Input would ship its own figure that way rather than depend on GSX.
Why the sim's own people stay invisible is unverified.
What starts a figure's walk is unknown, and reading how GSX's people are animated in their SimObject files would settle what a figure of ours needs.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p01's run](../../../experiments/areas/avatars/results/p01-avatar-2026-10-02-21-05-51.txt) for the sim's own people, the wand, and the seat, and [p02's run](../../../experiments/areas/avatars/results/p02-figures-2026-10-02-21-20-34.txt) for GSX's people and the figure that followed the avatar.
The other p02 run in the folder, from 21:19:43, was a false start, and nothing here uses it.

## 2026-10-02: The avatar's own object ID gives its position, speed, and facing every sim frame

**Asked:** can a SimConnect client read where the pilot's avatar is and which way it faces, and through which object ID?

**Expected:** `SIMCONNECT_OBJECT_ID_USER_AVATAR`, which the SDK's `SimConnect.h` defines, to give the avatar's position.
On the DevSupport forum, an Asobo developer wrote that "index 2" on `A:PLANE LATITUDE`, `A:PLANE LONGITUDE`, and `A:PLANE ALTITUDE` gives the avatar's position, and another developer got `UNRECOGNIZED_ID` reading object 2 ([thread](https://devsupport.flightsimulator.com/t/avatar-pilot-on-walk-around-mode-simvars-to-know-its-location/10684)).

**Found:**

- `SIMCONNECT_OBJECT_ID_USER_AVATAR` answered every sim frame, 31 times a second at that frame rate, with `A:PLANE LATITUDE`, `A:PLANE LONGITUDE`, `A:PLANE ALTITUDE`, `A:PLANE HEADING DEGREES TRUE`, `A:GROUND VELOCITY`, `A:SIM ON GROUND`, and `A:IS CROUCH`.
  Its `A:CATEGORY` reads `CharacterSim` and its `A:TITLE` is empty.
  `SimConnect_RequestDataOnSimObjectType` with type `SIMCONNECT_SIMOBJECT_TYPE_USER_AVATAR` listed it as object 32768.
- `A:GROUND VELOCITY` read about 3.9 kt walking and 5.8 kt running.
  `A:VELOCITY BODY Z`, `A:PLANE PITCH DEGREES`, `A:PLANE BANK DEGREES`, and `A:HAND ANIM STATE` stayed 0.
- `A:PLANE HEADING DEGREES TRUE` is the way the body faces.
  Walking a circle, it differed from the direction of travel by a median 6°.
  Walking backward, it held at 213° while the avatar moved the opposite way.
  Standing still and looking around, it swept through 250° in steps of about 2° a frame, and the pilot saw the avatar's body turn with the camera.
- `SIMCONNECT_OBJECT_ID_USER_CURRENT` gave the avatar on foot and the aircraft once the pilot sat down.
- The avatar's object stays while the pilot is seated, 0.3m from the aircraft's reference point, at the aircraft's heading.
  `E:IS AVATAR` and `E:IS AIRCRAFT`, read on object 0, swapped when the pilot sat down.
- Object ID 2 answered `UNRECOGNIZED_ID`, and on object 0, `A:PLANE LATITUDE:1` and `A:PLANE LATITUDE:2` both returned the aircraft's position, so "index 2" works as neither an object ID nor a variable index.
- `A:CAMERA GAMEPLAY PITCH YAW` stayed 0 at both indexes throughout, on foot and seated, with ChasePlane running, so the camera's direction is unmeasured.

**Changed:** one SimConnect request at the sim's frame rate gives Dual Input everything it needs to place the other pilot's figure on foot, and the heading turns the figure the way the pilot faces.

**Affects:** the idea [Avatar sync](../product/ideas.md#avatar-sync).

**Evidence:** [p01's run](../../../experiments/areas/avatars/results/p01-avatar-2026-10-02-21-05-51.txt) for the object IDs and the seated avatar, and [p02's run](../../../experiments/areas/avatars/results/p02-figures-2026-10-02-21-20-34.txt) for the heading.
