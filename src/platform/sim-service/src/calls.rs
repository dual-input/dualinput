//! What a feature calls: `on_sim` at registration, and in a handler `cx.sim()` and
//! `cx.module()`. Each call returns at once, the kernel runs it on the service once the
//! feature's handler has returned, and whatever the sim answers reaches the feature's
//! `on_sim` with the call's handle (record/areas/core/03-sim-seam-and-wasm-module.md, "What
//! a feature calls").

use bytemuck::Pod;
use kernel::{Cx, Handle, Unit, UnitId};
use messages::module::slots::{CameraRead, CameraReport, CameraSlot};
use messages::module::{CAMERA, RoutineId};
use sim_client::message::{Camera, Data};
use sim_client::{InitPosition, Period, Value, Var};
use simconnect_types::SIMCONNECT_OBJECT_ID_USER;

use crate::connections::{Holder, Origin};
use crate::{SimEvent, SimService};

/// Registers what a unit hears from the sim.
pub trait SimUnit {
    type State;
    /// Hands `f` each value, exception, and loss that comes for the unit's calls.
    fn on_sim(&mut self, f: fn(&mut Self::State, SimEvent, &mut Cx)) -> &mut Self;
    /// Marks the unit's sim work as the loaded profile's, as state sync's watches and avatars'
    /// figures are: when the profile unloads, the service ends the unit's routines and closes
    /// its connection, taking what it set up and created with it. An unmarked unit keeps its
    /// connection and routines through an unload, since a test session reloads the profile in
    /// flight, and flight-model sync's `Follow` would otherwise end with it
    /// (record/areas/architecture/log.md, 2026-11-21).
    fn ends_with_profile(&mut self) -> &mut Self;
}

impl<S: 'static> SimUnit for Unit<'_, S> {
    type State = S;

    fn on_sim(&mut self, f: fn(&mut S, SimEvent, &mut Cx)) -> &mut Self {
        let hook = self.handler(f);
        let unit = self.id().place();
        self.registry()
            .state_mut::<SimService>()
            .hooks
            .insert(unit, hook);
        self
    }

    fn ends_with_profile(&mut self) -> &mut Self {
        let unit = self.id().place();
        self.registry()
            .state_mut::<SimService>()
            .with_profile
            .insert(unit);
        self
    }
}

/// The sim's calls, from a handler.
pub trait SimCx<'k> {
    fn sim(&self) -> Sim<'_, 'k>;
    fn module(&self) -> ModuleCalls<'_, 'k>;
}

impl<'k> SimCx<'k> for Cx<'k> {
    fn sim(&self) -> Sim<'_, 'k> {
        Sim { cx: self }
    }

    fn module(&self) -> ModuleCalls<'_, 'k> {
        ModuleCalls { cx: self }
    }
}

/// The calling unit's calls of the sim, on its own connection, which the service opens at
/// its first call.
pub struct Sim<'c, 'k> {
    cx: &'c Cx<'k>,
}

impl Sim<'_, '_> {
    /// Watches `vars` on the pilot's aircraft, as one tagged definition: their values
    /// arrive as `SimEvent::Values` with this handle.
    pub fn watch(&self, vars: &[Var], period: Period) -> Handle {
        self.watch_on(SIMCONNECT_OBJECT_ID_USER, vars, period)
    }

    /// Watches `vars` on the object `object`, such as `SIMCONNECT_OBJECT_ID_USER_AVATAR`, the
    /// pilot on foot, or an object the unit created.
    pub fn watch_on(&self, object: u32, vars: &[Var], period: Period) -> Handle {
        let (handle, origin) = self.origin();
        self.cx.call(
            SimService::watch_for,
            (origin, object, vars.to_vec(), period),
        );
        handle
    }

    /// Writes `values` into the variables of the watch `watch`, one for each, in its order.
    pub fn write(&self, watch: Handle, values: Vec<Value>) -> Handle {
        let (handle, origin) = self.origin();
        self.cx.call(SimService::write_for, (origin, watch, values));
        handle
    }

    /// Watches each of `vars` on the pilot's aircraft, on a definition of its own, so a refused
    /// variable fails only its own watch and a write takes no other variable with it. One call
    /// of the service makes them all, since a profile names any number of them and the kernel
    /// allows 1,000 queued calls in one input. Returns a handle for each, in order.
    pub fn watch_each(&self, vars: &[Var], period: Period) -> Vec<Handle> {
        let watches: Vec<(Origin, Var)> = vars
            .iter()
            .map(|var| (self.origin().1, var.clone()))
            .collect();
        let handles = watches.iter().filter_map(|(o, _)| o.handle).collect();
        self.cx.call(
            SimService::watch_each_for,
            (watches, SIMCONNECT_OBJECT_ID_USER, period),
        );
        handles
    }

    /// A definition of `var` on the pilot's aircraft that only `write` uses, for a target no
    /// watch reads.
    pub fn define(&self, var: &Var) -> Handle {
        self.definition(std::slice::from_ref(var))
    }

    /// A definition of `vars` that only `write` and `write_into` use: on the pilot's aircraft,
    /// or through `write_into` on an object the unit created, so one definition dresses every
    /// object.
    pub fn definition(&self, vars: &[Var]) -> Handle {
        let (handle, origin) = self.origin();
        self.cx
            .call(SimService::define_for, (origin, vars.to_vec()));
        handle
    }

    /// Writes `values` into the variables of `definition`, a `definition` or a watch of the
    /// unit's, on the object `object`, one for each, in its order.
    pub fn write_into(&self, definition: Handle, object: u32, values: Vec<Value>) -> Handle {
        let (handle, origin) = self.origin();
        self.cx.call(
            SimService::write_into_for,
            (origin, definition, object, values),
        );
        handle
    }

    /// Reads `vars` once on each object of `kind`, a `SIMCONNECT_SIMOBJECT_TYPE`, within
    /// `radius` meters of the pilot's aircraft. Each object's values arrive as
    /// `SimEvent::Polled` with this handle and its number among them, and an answer that
    /// found none has a count of 0.
    pub fn poll(&self, kind: i32, radius: u32, vars: &[Var]) -> Handle {
        let (handle, origin) = self.origin();
        self.cx
            .call(SimService::poll_for, (origin, kind, radius, vars.to_vec()));
        handle
    }

    /// Sends the sim's event `event`, such as `K:SIM_RATE_INCR`, with `value`, 0 for an event
    /// that takes none, to the pilot's aircraft. A profile's `K:` events go through our module
    /// instead, as sim variables sends them.
    pub fn key(&self, event: &str, value: u32) -> Handle {
        self.key_on(SIMCONNECT_OBJECT_ID_USER, event, value)
    }

    /// Sends the sim's event `event` to the object `object`, as avatars freezes each figure
    /// it creates.
    pub fn key_on(&self, object: u32, event: &str, value: u32) -> Handle {
        let (handle, origin) = self.origin();
        self.cx.call(
            SimService::key_for,
            (origin, object, event.to_string(), value),
        );
        handle
    }

    /// Hears each of the sim's `events` from now on, through a group that never masks. Each
    /// occurrence arrives as `SimEvent::Heard` with that event's handle. Returns a handle for
    /// each, in order, from one call of the service, as `watch_each` does.
    pub fn listen(&self, events: &[String]) -> Vec<Handle> {
        let listens: Vec<(Origin, String)> = events
            .iter()
            .map(|event| (self.origin().1, event.clone()))
            .collect();
        let handles = listens.iter().filter_map(|(o, _)| o.handle).collect();
        self.cx.call(SimService::listen_for, listens);
        handles
    }

    /// Reads each of the input events `names`, once and then at each change, as
    /// `SimEvent::Input` with that name's handle, or `SimEvent::Failed` for a name the loaded
    /// aircraft doesn't have. Returns a handle for each, in order.
    pub fn input(&self, names: &[String]) -> Vec<Handle> {
        let reads: Vec<(Origin, String)> = names
            .iter()
            .map(|name| (self.origin().1, name.clone()))
            .collect();
        let handles = reads.iter().filter_map(|(o, _)| o.handle).collect();
        self.cx.call(SimService::input_for, reads);
        handles
    }

    /// Creates an object of the SimObject titled `title`, such as `DUALINPUT_FIGURE_PILOT`, in
    /// `livery`, at `at`. Its ID arrives as `SimEvent::Created` with this handle, or an
    /// exception does, as for a title the sim lacks. The object goes with the unit's
    /// connection.
    pub fn create_ai(&self, title: &str, livery: &str, at: InitPosition) -> Handle {
        let (handle, origin) = self.origin();
        self.cx.call(
            SimService::create_for,
            (origin, title.to_string(), livery.to_string(), at),
        );
        handle
    }

    /// Creates an aircraft or a helicopter of the SimObject titled `title`, in `livery`, with
    /// the tail `tail`, at `at`, which no ATC flies. Its ID arrives as `SimEvent::Created` with
    /// this handle, or an exception does, as `create_ai`'s does.
    pub fn create_aircraft(
        &self,
        title: &str,
        livery: &str,
        tail: &str,
        at: InitPosition,
    ) -> Handle {
        let (handle, origin) = self.origin();
        let names = (title.to_string(), livery.to_string(), tail.to_string());
        self.cx
            .call(SimService::create_aircraft_for, (origin, names, at));
        handle
    }

    /// Takes an object the unit created away from the sim's AI, which would otherwise move it.
    pub fn release(&self, object: u32) -> Handle {
        let (handle, origin) = self.origin();
        self.cx.call(SimService::release_for, (origin, object));
        handle
    }

    /// Removes an object the unit created, unless its connection went and took it.
    pub fn remove(&self, object: u32) -> Handle {
        let (handle, origin) = self.origin();
        self.cx.call(SimService::remove_for, (origin, object));
        handle
    }

    /// Subscribes to the camera, which arrives each frame as `SimEvent::Camera` with this
    /// handle, in `SIMOBJECT`'s referential and in `WORLD`'s. The subscription lasts as long
    /// as the unit's connection, as `frames` does, and a second call only moves it to the new
    /// handle.
    ///
    /// The platform reads the camera in our WASM module, through its routine `Camera`, rather
    /// than through `SimConnect_CameraGet`, which on a following machine read it one frame of
    /// the aircraft's travel behind the pilot's eye (measured on MSFS 2024, 2026-11-17,
    /// record/areas/avatars/log.md, "2026-11-17: Inside our module, before the routines write, a
    /// following machine's camera reads at the eye in every referential").
    pub fn cameras(&self) -> Handle {
        let (handle, origin) = self.origin();
        self.cx.call(SimService::cameras_for, origin);
        handle
    }

    /// Subscribes to the sim's `Frame` event, which arrives as `SimEvent::Frame` with this
    /// handle once each frame the sim draws.
    pub fn frames(&self) -> Handle {
        let (handle, origin) = self.origin();
        self.cx.call(SimService::frames_for, origin);
        handle
    }

    /// Closes the unit's connection and ends its routines, taking what it set up and created in
    /// the sim with them, as a profile's unload does for a unit marked `ends_with_profile`, so
    /// the unit's next call opens an empty connection. The unit hears no loss, since it asked.
    pub fn close(&self) {
        self.cx.call(SimService::close_for, self.cx.unit());
    }

    /// Hands the menu script a world map request, as a `unit` message to the newest menu
    /// script's socket. Its answer arrives as `SimEvent::WorldMap` with this handle, or
    /// `SimEvent::Failed` once no menu script can answer it: at once when none is connected, or
    /// when the one it went to closes first.
    pub fn world_map(&self, request: messages::sim::WorldMapRequest) -> Handle {
        let (handle, origin) = self.origin();
        self.cx.call(SimService::world_map_for, (origin, request));
        handle
    }

    /// A new handle, and the call's origin with it.
    fn origin(&self) -> (Handle, Origin) {
        let handle = self.cx.handle();
        let origin = Origin {
            unit: self.cx.unit(),
            handle: Some(handle),
        };
        (handle, origin)
    }
}

/// The calling unit's routines in our WASM module.
pub struct ModuleCalls<'c, 'k> {
    cx: &'c Cx<'k>,
}

impl ModuleCalls<'_, '_> {
    /// Feeds `routine` a new `slot`, which the service writes into the routine's slot on the
    /// unit's connection, and again every 200ms until the next feed or `end`.
    pub fn feed<S: Pod>(&self, routine: RoutineId, slot: &S) {
        let body = bytemuck::bytes_of(slot).to_vec();
        self.cx
            .call(SimService::feed, (self.cx.unit(), routine, body));
    }

    /// Ends `routine`, which the routine host drops at its next frame.
    pub fn end(&self, routine: RoutineId) {
        self.cx.call(SimService::end, (self.cx.unit(), routine));
    }

    /// Reads each report `routine` makes, a `R`, as the module writes it: each arrives as
    /// `SimEvent::Report` with this handle. The read lasts as long as the unit's connection,
    /// so a unit calls it each time it starts the routine, and a second call for the same
    /// routine only moves its reports to the new handle.
    pub fn reports<R: Pod>(&self, routine: RoutineId) -> Handle {
        let handle = self.cx.handle();
        let origin = Origin {
            unit: self.cx.unit(),
            handle: Some(handle),
        };
        let size = size_of::<R>() as u32;
        self.cx
            .call(SimService::reports_for, (origin, routine, size));
        handle
    }
}

impl SimService {
    /// Maps the routine's report slot on the unit's connection and asks for it each time the
    /// module sets it, or, when the connection reads it already, hands its reports to the new
    /// call.
    fn reports_for(
        me: &mut SimService,
        (origin, routine, size): (Origin, RoutineId, u32),
        cx: &mut Cx,
    ) {
        let Some(call) = origin.handle else {
            return;
        };
        if me.client(origin, cx).is_none() {
            return;
        }
        let Some(holder) = me.holders.get_mut(&origin.unit.place()) else {
            return;
        };
        if let Some(read) = holder
            .reports
            .values_mut()
            .find(|(name, _)| *name == routine.name)
        {
            read.1 = call;
            return;
        }
        let (area, mut ops) = holder.client.area(&origin, &routine.report_slot(), size);
        let (request, op) = holder.client.read_area(&origin, area);
        ops.push(op);
        holder.reports.insert(request, (routine.name, call));
        me.make(origin, ops, cx);
    }

    /// A routine's report, which the module wrote into its report slot: the unit's latest
    /// `reports` call for the routine hears it, and `Camera`'s reaches the unit's `cameras`
    /// call as the camera.
    pub(crate) fn report_read(&self, unit: UnitId, request: u32, bytes: Vec<u8>, cx: &Cx) {
        let Some(holder) = self.holders.get(&unit.place()) else {
            return;
        };
        if let Some((_, call)) = holder.camera.filter(|(r, _)| *r == request) {
            let Some(bytes) = bytes.get(..size_of::<CameraReport>()) else {
                tracing::warn!("Camera's report held too few bytes");
                return;
            };
            let report: CameraReport = bytemuck::pod_read_unaligned(bytes);
            let (simobject, world) = (camera(&report.simobject), camera(&report.world));
            self.tell(
                unit,
                SimEvent::Camera {
                    call,
                    simobject,
                    world,
                },
                cx,
            );
        } else if let Some(&(_, call)) = holder.reports.get(&request) {
            self.tell(unit, SimEvent::Report { call, bytes }, cx);
        }
    }

    /// Maps `Camera`'s report slot on the unit's connection and asks for it each time the
    /// module sets it, then runs `Camera` if no other unit's subscription does, or, when the
    /// connection reads it already, hands the camera to the new call.
    fn cameras_for(me: &mut SimService, origin: Origin, cx: &mut Cx) {
        let Some(call) = origin.handle else {
            return;
        };
        if me.client(origin, cx).is_none() {
            return;
        }
        let Some(holder) = me.holders.get_mut(&origin.unit.place()) else {
            return;
        };
        if let Some((request, _)) = holder.camera {
            holder.camera = Some((request, call));
            return;
        }
        let size = size_of::<CameraReport>() as u32;
        let (area, mut ops) = holder.client.area(&origin, &CAMERA.report_slot(), size);
        let (request, op) = holder.client.read_area(&origin, area);
        ops.push(op);
        holder.camera = Some((request, call));
        me.make(origin, ops, cx);
        me.run_camera(cx);
    }

    fn watch_for(
        me: &mut SimService,
        (origin, object, vars, period): (Origin, u32, Vec<Var>, Period),
        cx: &mut Cx,
    ) {
        let Some(client) = me.client(origin, cx) else {
            return;
        };
        let (watch, ops) = client.watch_on(&origin, object, &vars, period);
        if let (Some(holder), Some(handle)) =
            (me.holders.get_mut(&origin.unit.place()), origin.handle)
        {
            holder
                .routes
                .insert(watch.request, (handle, period == Period::Once));
            holder.watches.insert(handle, watch);
        }
        me.make(origin, ops, cx);
    }

    fn write_for(
        me: &mut SimService,
        (origin, watch, values): (Origin, Handle, Vec<Value>),
        cx: &mut Cx,
    ) {
        let found = me
            .holders
            .get(&origin.unit.place())
            .and_then(|h| h.watches.get(&watch))
            .copied();
        let Some(client) = me.client(origin, cx) else {
            return;
        };
        match found.and_then(|watch| client.write(watch, &values)) {
            Some(op) => me.make(origin, vec![op], cx),
            None => {
                tracing::warn!(
                    unit = origin.unit.place(),
                    "a write named no watch of its unit, or values that don't fit it"
                );
                if let Some(call) = origin.handle {
                    me.tell(origin.unit, SimEvent::Failed { call }, cx);
                }
            }
        }
    }

    fn define_for(me: &mut SimService, (origin, vars): (Origin, Vec<Var>), cx: &mut Cx) {
        let Some(client) = me.client(origin, cx) else {
            return;
        };
        let (watch, ops) = client.define(&origin, &vars);
        if let (Some(holder), Some(handle)) =
            (me.holders.get_mut(&origin.unit.place()), origin.handle)
        {
            holder.watches.insert(handle, watch);
        }
        me.make(origin, ops, cx);
    }

    fn write_into_for(
        me: &mut SimService,
        (origin, definition, object, values): (Origin, Handle, u32, Vec<Value>),
        cx: &mut Cx,
    ) {
        let found = me
            .holders
            .get(&origin.unit.place())
            .and_then(|h| h.watches.get(&definition))
            .map(|watch| watch.on(object));
        let Some(client) = me.client(origin, cx) else {
            return;
        };
        match found.and_then(|watch| client.write(watch, &values)) {
            Some(op) => me.make(origin, vec![op], cx),
            None => {
                tracing::warn!(
                    unit = origin.unit.place(),
                    "a write named no definition of its unit, or values that don't fit it"
                );
                if let Some(call) = origin.handle {
                    me.tell(origin.unit, SimEvent::Failed { call }, cx);
                }
            }
        }
    }

    fn poll_for(
        me: &mut SimService,
        (origin, kind, radius, vars): (Origin, i32, u32, Vec<Var>),
        cx: &mut Cx,
    ) {
        let Some(client) = me.client(origin, cx) else {
            return;
        };
        let (request, ops) = client.poll(&origin, kind, radius, &vars);
        if let (Some(holder), Some(handle)) =
            (me.holders.get_mut(&origin.unit.place()), origin.handle)
        {
            // The client forgets a poll whose answers never all came, once enough newer ones
            // wait, and its handle goes with it.
            let Holder { client, polls, .. } = holder;
            polls.retain(|r, _| client.polling(*r));
            polls.insert(request, handle);
        }
        me.make(origin, ops, cx);
    }

    fn watch_each_for(
        me: &mut SimService,
        (watches, object, period): (Vec<(Origin, Var)>, u32, Period),
        cx: &mut Cx,
    ) {
        for (origin, var) in watches {
            SimService::watch_for(me, (origin, object, vec![var], period), cx);
        }
    }

    fn key_for(
        me: &mut SimService,
        (origin, object, event, value): (Origin, u32, String, u32),
        cx: &mut Cx,
    ) {
        let Some(client) = me.client(origin, cx) else {
            return;
        };
        let ops = client.key_on(&origin, object, &event, value);
        me.make(origin, ops, cx);
    }

    fn listen_for(me: &mut SimService, listens: Vec<(Origin, String)>, cx: &mut Cx) {
        for (origin, event) in listens {
            let Some(client) = me.client(origin, cx) else {
                continue;
            };
            let (client_event, ops) = client.listen(&origin, &event);
            if let (Some(holder), Some(handle)) =
                (me.holders.get_mut(&origin.unit.place()), origin.handle)
            {
                holder.listens.insert(client_event, handle);
            }
            me.make(origin, ops, cx);
        }
    }

    fn input_for(me: &mut SimService, reads: Vec<(Origin, String)>, cx: &mut Cx) {
        for (origin, name) in reads {
            let Some(client) = me.client(origin, cx) else {
                continue;
            };
            match client.input(&origin, &name) {
                sim_client::InputAsk::Waiting(ops) => me.make(origin, ops, cx),
                sim_client::InputAsk::Ready(ready) => me.input_ready(ready, cx),
            }
        }
    }

    /// One page of the list of input events: once the last has come, every read that waited
    /// for the list goes out by its name's hash.
    pub(crate) fn input_page(
        &mut self,
        unit: UnitId,
        request: u32,
        entry: u32,
        out_of: u32,
        events: Vec<sim_client::message::InputEvent>,
        cx: &Cx,
    ) {
        let Some(holder) = self.holders.get_mut(&unit.place()) else {
            return;
        };
        let readies = holder.client.input_page(request, entry, out_of, events);
        for ready in readies {
            self.input_ready(ready, cx);
        }
    }

    fn input_ready(&mut self, ready: sim_client::InputReady<Origin>, cx: &Cx) {
        let origin = ready.by;
        let Some(call) = origin.handle else {
            return;
        };
        let Some((request, hash)) = ready.found else {
            tracing::info!(
                name = ready.name,
                "the loaded aircraft has no input event of this name"
            );
            self.tell(origin.unit, SimEvent::Failed { call }, cx);
            return;
        };
        if let Some(holder) = self.holders.get_mut(&origin.unit.place()) {
            holder.input_reads.insert(request, call);
            holder.inputs.entry(hash).or_default().push(call);
        }
        self.make(origin, ready.ops, cx);
    }

    pub(crate) fn input_value(&mut self, unit: UnitId, request: u32, value: Value, cx: &Cx) {
        let Some(call) = self
            .holders
            .get_mut(&unit.place())
            .and_then(|h| h.input_reads.remove(&request))
        else {
            return;
        };
        let first = true;
        self.tell(unit, SimEvent::Input { call, value, first }, cx);
    }

    pub(crate) fn input_changed(&mut self, unit: UnitId, hash: u64, value: Value, cx: &Cx) {
        let calls = self
            .holders
            .get(&unit.place())
            .and_then(|h| h.inputs.get(&hash))
            .cloned()
            .unwrap_or_default();
        for call in calls {
            let value = value.clone();
            let first = false;
            self.tell(unit, SimEvent::Input { call, value, first }, cx);
        }
    }

    /// An event the unit listens for, which the sim handed to its group.
    pub(crate) fn heard(&self, unit: UnitId, event: u32, data: [u32; 5], cx: &Cx) {
        if let Some(&call) = self
            .holders
            .get(&unit.place())
            .and_then(|h| h.listens.get(&event))
        {
            self.tell(unit, SimEvent::Heard { call, data }, cx);
        }
    }

    fn create_for(
        me: &mut SimService,
        (origin, title, livery, at): (Origin, String, String, InitPosition),
        cx: &mut Cx,
    ) {
        let Some(client) = me.client(origin, cx) else {
            return;
        };
        let (request, op) = client.create(&title, &livery, at);
        if let (Some(holder), Some(handle)) =
            (me.holders.get_mut(&origin.unit.place()), origin.handle)
        {
            holder.creates.insert(request, handle);
        }
        me.make(origin, vec![op], cx);
    }

    fn create_aircraft_for(
        me: &mut SimService,
        (origin, (title, livery, tail), at): (Origin, (String, String, String), InitPosition),
        cx: &mut Cx,
    ) {
        let Some(client) = me.client(origin, cx) else {
            return;
        };
        let (request, op) = client.create_aircraft(&title, &livery, &tail, at);
        if let (Some(holder), Some(handle)) =
            (me.holders.get_mut(&origin.unit.place()), origin.handle)
        {
            holder.creates.insert(request, handle);
        }
        me.make(origin, vec![op], cx);
    }

    fn release_for(me: &mut SimService, (origin, object): (Origin, u32), cx: &mut Cx) {
        let Some(client) = me.client(origin, cx) else {
            return;
        };
        let op = client.release(object);
        me.make(origin, vec![op], cx);
    }

    fn remove_for(me: &mut SimService, (origin, object): (Origin, u32), cx: &mut Cx) {
        // A remove made as the unit leaves the flight runs after a profile's unload has closed
        // the unit's connection, which took the object with it, so a remove of an object the
        // connection doesn't hold makes no call, rather than opening a new connection to
        // remove what isn't there.
        let held = me
            .holders
            .get(&origin.unit.place())
            .is_some_and(|h| h.objects.contains(&object));
        if !held {
            return;
        }
        let Some(client) = me.client(origin, cx) else {
            return;
        };
        let op = client.remove(object);
        if let Some(holder) = me.holders.get_mut(&origin.unit.place()) {
            holder.objects.remove(&object);
        }
        me.make(origin, vec![op], cx);
    }

    fn frames_for(me: &mut SimService, origin: Origin, cx: &mut Cx) {
        let Some(client) = me.client(origin, cx) else {
            return;
        };
        let (event, op) = client.frames(&origin);
        if let (Some(holder), Some(handle)) =
            (me.holders.get_mut(&origin.unit.place()), origin.handle)
        {
            holder.frames.insert(event, handle);
        }
        me.make(origin, vec![op], cx);
    }

    /// An object a unit's create made: the create's handle, found by its request, hears the
    /// object's ID.
    pub(crate) fn assigned(&mut self, unit: UnitId, request: u32, object: u32, cx: &Cx) {
        let Some(holder) = self.holders.get_mut(&unit.place()) else {
            return;
        };
        let Some(call) = holder.creates.remove(&request) else {
            return;
        };
        holder.objects.insert(object);
        self.tell(unit, SimEvent::Created { call, object }, cx);
    }

    pub(crate) fn frame(&mut self, unit: UnitId, event: u32, rate: f32, speed: f32, cx: &Cx) {
        let Some(&call) = self
            .holders
            .get(&unit.place())
            .and_then(|h| h.frames.get(&event))
        else {
            return;
        };
        self.tell(unit, SimEvent::Frame { call, rate, speed }, cx);
    }

    /// Runs the platform's `Camera` while any unit's subscription is open, and ends it once
    /// none is, as a profile's unload closes the last subscriber's connection.
    pub(crate) fn run_camera(&mut self, cx: &mut Cx) {
        let platform = self.me();
        let wanted = self
            .holders
            .values()
            .any(|h| h.unit != platform && h.camera.is_some());
        if wanted == self.module.fed(platform, CAMERA) {
            return;
        }
        if wanted {
            let body = bytemuck::bytes_of(&CameraSlot {}).to_vec();
            SimService::feed(self, (platform, CAMERA, body), cx);
        } else {
            SimService::end(self, (platform, CAMERA), cx);
        }
    }

    /// A watch's values: the platform's own once-reads, or a unit's watch, routed by the
    /// request that asked for them.
    pub(crate) fn values(&mut self, unit: UnitId, data: &Data, cx: &Cx) {
        let me = self.me();
        let Some(holder) = self.holders.get_mut(&unit.place()) else {
            return;
        };
        let Some(values) = holder.client.values(data) else {
            return;
        };
        if let Some(&call) = holder.polls.get(&data.request) {
            if !holder.client.polling(data.request) {
                holder.polls.remove(&data.request);
            }
            let event = SimEvent::Polled {
                call,
                object: data.object,
                values,
                entry: data.entry,
                out_of: data.out_of,
            };
            self.tell(unit, event, cx);
            return;
        }
        if unit == me {
            if self.aware.read == Some(data.request) {
                self.aware.read = None;
                self.title_read(&values, cx);
            } else if self.aware.tail_read == Some(data.request) {
                self.aware.tail_read = None;
                self.tail_read(&values);
            }
            return;
        }
        let Some(&(watch, once)) = holder.routes.get(&data.request) else {
            return;
        };
        // A read once is over with its answer, and avatars makes one each frame on foot.
        if once {
            holder.routes.remove(&data.request);
            holder.watches.remove(&watch);
        }
        self.tell(unit, SimEvent::Values { watch, values }, cx);
    }
}

/// The camera as `Camera`'s report carries it, in the type `SimConnect_CameraGet`'s answer
/// comes in, which features read.
fn camera(read: &CameraRead) -> Camera {
    Camera {
        position: read.position,
        referential: read.referential,
        pitch: read.pitch,
        yaw: read.yaw,
        roll: read.roll,
        fov: read.fov,
    }
}
