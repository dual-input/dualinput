# Sync: live sync

```text
Purpose:     How a change made in one cockpit reaches every other cockpit while a session runs.
Depends on:  01-profile-entries.md, ../product/03-v1-scope.md (state sync, the connection)
Decides:     What crosses the wire, the order changes apply in, how a conflict resolves, how Dual Input checks that a write landed, and how it keeps a change from applying twice.
```

> **Note**
> Stage 11b's tentative decision on [the banner's content](../interface/decisions.md#the-banner-carries-what-a-pilot-must-see-without-the-efb-and-the-rest-shows-where-its-acted-on) changes [checking that a write landed](#checking-that-a-write-landed)'s notification until the apps' design confirms it (user, 2026-11-01): it names the control with no article, to fit any profile's name, as "Couldn't sync Beacon", and drops the line asking for a bug report.
> The log's line stays, and [the EFB app has no button that marks the moment](../interface/decisions.md#mark-the-moment-leaves-the-efb-app), though `recording.mark` stays in the core.

> **Note**
> From 2026-12-02, so that a write function can wait between its actions, two rules in [keeping a change from applying twice](#keeping-a-change-from-applying-twice) change, as [the sync units](05-units.md)' note of 2026-12-02 gives them (user, 2026-12-02): an event entry's token lasts while its write runs and 1s after the write's last action, and a reading that a write function passes on its way to its value isn't a pilot's change.

> **Note**
> In [checking that a write landed](#checking-that-a-write-landed), the log gets a line for each write that never lands, and the notification still shows once per entry per flight, since one line per entry hid 39 heading-bug writes that never landed behind a first that looked like rounding ([sync log](log.md#2026-11-16-the-drift-after-a-handover-was-the-hosts-heading-bug-which-no-write-moved-after-its-first-and-every-_set-preset-that-missed-took-the-value-of-its-first-call); user, 2026-11-17).

A state entry crosses the wire as its new value, and each receiving machine moves its cockpit to that value through the entry's write, then reads it back to check.
Events and pointer presses cross as what happened.
All three travel in one stream, in an order every machine agrees on, so a page key always lands before a press on the page it opened.
When two pilots change one shared entry at once, every machine ends on the same value.

The flying machine is the PF's, and a following machine is any other pilot's.
The entry's write is what the engine does with an entry's `write` field ([01-profile-entries](01-profile-entries.md#writing-a-value)).

## Values, not events

When the PM turns the beacon on, the PM's machine sees `beacon` change in its state object, and sends "beacon is now 1".
The PF's machine writes 1 through the entry's write, whatever the aircraft needs for that, such as a variable, an absolute event, or a compare-then-toggle.

So how the PM changed the beacon doesn't matter: a click, a key binding, and a home cockpit switch all change the same value, and only the value travels.
An entry writes the cause, the variable the aircraft computes the control from, not a readout the aircraft displays, because the aircraft can rebuild the readout from the cause.
On the Baron 58TC and 58P, the behavior XML rewrites `A:GENERAL ENG MIXTURE LEVER POSITION:n` from `L:BKSQ_MixtureLeverPosition_n` at 2 Hz (read in bksq-aircraft-baronpro 0.1.1, `model.base\BaronProfessional_Base_INT.xml`), so an entry that wrote the stock variable would see its write undone within half a second if the XML runs as read (unverified, and a write to the stock mixture on a running 58P, read back for 2s, would settle it), and the mixture entry reads and writes the `L:` variable instead.

A watch-only entry, one whose `write` is `none`, crosses the wire too, and the receiving machine compares it with its own value instead of writing it ([01-profile-entries](01-profile-entries.md#writing-a-value)).
In v1 a mismatch goes in the run's log at info ([recording and bug reports](../product/03-v1-scope.md#recording-and-bug-reports)), and the rest of the pre-sync checklist, a Soon pick, acts on it ([04-room-for-later](../product/04-room-for-later.md#profiles)).

## One stream, in causal order

State changes, events, and pointer presses travel in one stream, which [04-room-for-later](../product/04-room-for-later.md#channels) calls the cockpit channel.
Each message carries a vector clock, which tells whether a message was sent after its sender saw another one.
The clock has one counter for each pilot ID and core restart count, so a core that restarts starts a counter of its own ([architecture's tentative decisions](../architecture/decisions.md#a-pilot-keeps-their-id-through-a-core-restart-and-the-core-counts-its-restarts)).
A message names its entry, and each of its clock's counters by pilot ID and restart count, in full.
A receiver holds back a message until it has every message that one depended on.

Say pilot A presses a page key, pilot B sees the page open and presses the display, and B's press reaches pilot C before A's key does.
C holds B's press until A's key arrives, then applies the key, then the press.

A receiver's vector clock is its record of what it applied, and it acknowledges by sending that clock once a second on a one-off channel of the cockpit-stream crate's own ([02-units](../network/02-units.md#the-heartbeat-and-clock-offsets)).
A core that restarts after a crash comes back as a late joiner, with no replay ([04-order-and-recovery](04-order-and-recovery.md#a-core-that-restarts)).

Every message in the stream carries the control value it was made under.
A receiver drops what the superseded PF made under the value it lost only when the new PF's vector clock doesn't include it, whether it arrives live or in a replay ([a change of control](04-order-and-recovery.md#a-change-of-control)).
A receiver skips these, and counts each as applied ([04-order-and-recovery](04-order-and-recovery.md#the-cockpit-stream)):

- the messages a change of control drops;
- presses that arrive during its catch-up, except in the catch-up preflight's end starts, where they queue and apply once its writes are made ([03-catch-up](03-catch-up.md#while-catch-up-runs)), or for a display whose panel hasn't announced itself;
- changes to an entry the aircraft drives itself;
- in a replay, all but the last of a run of PF-owned changes.

A stepped write that takes several frames, such as a heading stepped one detent per frame, finishes before the next message in the stream applies, so a later event can't overtake it.
The one exception is a new value for the same entry, which cuts the remaining steps short and steps toward the new value instead.
A press counts as applied once its panel has played it through to the release.

A machine sends each state entry's newest value at most 20 times a second, and anything it's holding goes out before its next event or press.
Every message, live or replayed, waits only what's left of the gap its sender left before it, capped at 2s ([04-order-and-recovery](04-order-and-recovery.md#the-cockpit-stream)).

The flight model travels apart from the stream, from the flying machine to every following machine, and only its newest sample matters.
The PF's yoke, rudder, and toe brakes travel in its samples, because they move nearly every frame while the PF hand-flies ([01-between-machines](../network/01-between-machines.md#control)).

Each machine sends to every other directly, over a link between every pair of machines ([01-between-machines](../network/01-between-machines.md#the-link-between-two-cores)), because routing everything through the flying machine would add a hop between following machines and have to re-form at every handover.

## When two pilots change one entry

Say the battery is shared, and within the network delay, 50ms in this hypothetical, the PF switches it off and the PM switches it on.
Each machine applies its own change at once and then receives the other's, so without a rule the PF's battery ends on and the PM's off, and the two cockpits stay crossed for the rest of the flight.

So each machine keeps, for every state entry, the stamp of the value it holds: the vector clock of the message that set it, the ID of the pilot who made the change, and who was PF at that moment.
A pilot ID is the identifier each pilot's machine has for the session, a version 4 UUID ([architecture's spine](../architecture/01-spine.md#ids)).
An arriving change to a shared entry applies only if its stamp wins:

- If one change was made after its sender saw the other, the later one wins.
- If neither sender saw the other's change, the change from the flying machine wins, and between two following machines, the one from the lower pilot ID, compared as lowercase text.
- Of two changes from one pilot under two restart counts that the rules above can't order, the higher restart count wins ([04-order-and-recovery](04-order-and-recovery.md#the-cockpit-stream)).
- The PF here is whoever was PF when the change was made, which the stamp records, so a handover between a change and its arrival can't make two machines judge one pair differently.

Every machine compares the same two stamps by the same rules, so every machine picks the same winner, whatever order the messages arrived in.
The pilot whose change lost sees their control move back a moment later.
A change the stream still holds is withdrawn when an arriving change beats it ([the conflict rule](05-units.md#the-conflict-rule)).
Entries that belong to the PF never conflict, because only the flying machine sends them, and their stamps can order [catch-up](03-catch-up.md#choosing-the-order).
A machine puts back a change its sim reports that it may not send, such as a PF-owned entry on a following machine ([04-order-and-recovery](04-order-and-recovery.md#putting-back)).

Two pilots firing the same toggle event at once flip it twice and cancel, because an event carries no value to compare, and events stay best effort.

In a session that isn't interrupted, every shared entry ends on the same value on every machine, provided the transport delivers every message, resending what's lost, and every write lands, which the next section checks.

## Checking that a write landed

Every state entry has something to read, so after writing, the receiving machine checks the entry's readings against the value it wrote:

1. A value the engine writes is pending until a reading of the entry equals it.
2. A write gets one attempt, with no retry, since in our 2026-10-05 tests every write that landed did so on the first try, and the A220's heading write, which it ignores, didn't land after 3 retries (measured on MSFS 2024, [sync log](log.md#2026-10-05-two-writes-in-one-frame-land-in-the-order-sent-and-a-write-shows-within-2-frames)).
3. A value still pending 1.5s after its write is flagged.

A two-instance bench in the sim starts from these rules at sync's stage of step 8, and settles them there, with the engine's own writes in [keeping a change from applying twice](#keeping-a-change-from-applying-twice) ([checking a write](05-units.md#checking-a-write)).
The cases the bench tests, from node 4's review, such as a knob turned a detent a frame and a `toggle` over a lamp that lights late, are in [01-format-and-delivery](../profiles/01-format-and-delivery.md#checking-a-write).

The 1.5s leaves time for an aircraft that updates the variable an entry reads on a slower loop than the one that takes the write.
On six studied aircraft, a variable or event we wrote showed in the value we read within 2 frames (measured on MSFS 2024, 2026-10-05, [sync log](log.md#2026-10-05-two-writes-in-one-frame-land-in-the-order-sent-and-a-write-shows-within-2-frames)).
A readout the aircraft computes from a write takes longer: the Fenix's FCU heading followed a write to `L:E_FCU_HEADING` after 203ms to 255ms, and its battery bus and a battery lamp followed a write to `L:S_OH_ELEC_BAT1` after 1.2s (measured on MSFS 2024, 2026-10-05, [sync log](log.md#2026-10-05-the-a220s-fcp-ignores-stock-autopilot-events-the-a350-takes-a-command-at-most-every-2-frames-and-the-fenix-reads-a-counters-jump-as-that-many-detents)).

A flag does two things, once per entry per flight:

- The run's log gets a line at info carrying the entry, the value wanted, and the reading, as the EFB app's button that marks the moment writes one ([recording and bug reports](../product/03-v1-scope.md#recording-and-bug-reports)).
- The [notification banner](../product/03-v1-scope.md#notification-banner) shows a notification naming the entry, such as "Couldn't sync the beacon. After your flight, send a bug report from the desktop app."

With one attempt, nothing repeats a write function's actions ([what the open questions still hold](05-units.md#what-the-open-questions-still-hold)).

Two cases get past the check:

- A shadow value has nothing to read back ([01-profile-entries](01-profile-entries.md#keeping-a-shadow-value)).
- A write that sets the readout but not the cause reads back correctly while the system stays wrong, such as an L-1011 fuel pump switch written without the `H:FUEL` its flight engineer's script listens for (measured on MSFS 2024, 2026-11-09, [sync log](log.md#2026-11-09-stage-14s-session-in-the-sim-passed-in-four-aircraft-and-no-aircraft-took-an-h-event-our-module-fired)).
  The IDE's two-instance write test catches it ([01-profile-entries](01-profile-entries.md#what-the-ide-does-with-a-profile)).

## Keeping a change from applying twice

A value written twice stays the same, so state entries that read a value can't double-apply.
The risk is confined to events and shadow values: a duplicate fires an event entry's action a second time, and moves a shadow value one step too far.
The engine filters, in this order:

1. **Copies of a message.**
   A message's number is its sender's own counter in its vector clock, under the sender's pilot ID and restart count, and a receiver starts a sender's numbers afresh when it sees a higher restart count for that sender ([architecture's spine](../architecture/01-spine.md#the-session-file-and-a-core-that-restarts)).
   A message the receiver's clock already covers is a copy, and the receiver drops it, whether it came directly, through the relay, or both, or in what a reconnecting machine replays.
2. **The input event double-fire.**
   On the A2A PA-24, the sim reported each input event twice: of 53 same-name, same-value pairs, 43 were 17ms to 21ms apart, 9 were 37ms to 40ms apart, and the 53rd, a course knob dragged through the same value, was a real repeat 261ms apart (measured on MSFS 2024, 2026-08-23, fsc-editor, `docs/sim-vars/build/v1-log.md`, "Stage 2 verified live. The double-fire is frame-locked, and tighter than measured.").
   The double-fire is tied to frames: on the PA-24, 7 of 9 clicks at 31 fps reported twice, each second report exactly one frame after the first, 32ms to 34ms apart at 31 fps and 49ms to 51ms at 20.4 to 21 fps, and a key or button held down reported one press and one release, with no repeats (measured on MSFS 2024, 2026-10-05, [sync log](log.md#2026-10-05-the-pa-24s-double-fire-comes-one-frame-apart-at-31-and-21-fps-and-a-held-key-doesnt-repeat)).
   Other aircraft are untested.
   So the engine drops a report with the same name and value as one from the last 3 frames, but never one more than 200ms after it, because at a low frame rate 3 frames could reach the 261ms repeat.
3. **Our own writes.**
   For a state entry, a reading that equals a pending value is the engine's own write: it clears that value and every value pending before it on that entry, and a reading that equals no pending value is a pilot's change ([its own echo](05-units.md#its-own-echo)).
   For an event, the engine keeps one token for each event it fires, and the next matching occurrence on that machine uses the token up instead of being sent.
   A token that no occurrence uses expires after 1s, because an aircraft that masks the event never reports it, and the token would otherwise swallow a pilot's next press.
   A `K:` event uses the same tokens.
   A `K:` event sent with SimConnect's `_EX1` call carries a spare value that reaches every listener and could tag it as ours (measured on MSFS 2024, 2026-10-01, [flight-controls log](../flight-controls/log.md#2026-10-01-a-value-sent-back-at-10000001-reached-our-own-masking-group-and-the-777-ignored-re-sent-values)), but the legacy call the PMDG 777 needs carries no spare value ([01-profile-entries](01-profile-entries.md#what-a-profile-says-once-per-aircraft)).
4. **One click firing several names**, which the entry's `ignore` covers ([01-profile-entries](01-profile-entries.md#ignoring-a-consequence)).

A pointer press that also changes a state entry applies once too: the stream carries the press before the change it caused, so the receiver replays the press, and the state change then arrives as a value its cockpit already holds.

## Open questions

- Whether the double-fire stays within 3 frames on aircraft other than the PA-24, and below 21 fps; below 5 fps one frame lasts longer than the 200ms cap, so the filter would let the second report through.
  A case in the sim and a bench case at 4 fps settle it ([what the open questions still hold](05-units.md#what-the-open-questions-still-hold)).
- What the bench's cases change in the starting rules for checking a write and for the engine's own writes, such as one attempt per write and a token that expires after 1s.
