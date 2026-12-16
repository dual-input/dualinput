//! The clients crate, the platform's crate for the core's clients: the sim's pages, a
//! cockpit panel's bridge among them, and the desktop app. It speaks the client protocol over
//! the WebSockets the core's edge holds, and gives every other unit three ways to reach the
//! clients: slices of state it sends on a timer to the clients that show them, commands the
//! clients send it, and `unit` messages to a client by name. It also keeps the notifications,
//! the pilot's settings, and which panel modules each cockpit panel loads
//! (record/areas/core/02-clients-and-panel-bridge.md), and what the apps alone need of it
//! (record/areas/interface/01-apps.md).
//!
//! Register it before every unit that uses it, since each registers its slices, commands,
//! and settings into the clients crate's state.

mod apps;
mod edge;
mod hooks;
mod panels;
mod settings;
mod sockets;
mod state;

pub use edge::{SocketOut, SocketUp, Sockets};
pub use hooks::{ClientsUnit, SettingDef};
pub use messages::clients::{Landing, Level, Notification};

use std::collections::{BTreeMap, BTreeSet};
use std::time::Duration;

use kernel::{Cx, Handler, Job, JobId, Moment, Registry, Started, TimerId};
use messages::clients::{GUIDE_DONE, Hello, SETUP_DONE, SettingKind, ToClient};
use serde::Serialize;
use serde_json::{Value, json};

use crate::settings::Settings;

/// How often each side sends something, at least: the core sends every client `alive` this
/// often whatever else it sends, and each client does the same (decision 010;
/// record/areas/core/02-clients-and-panel-bridge.md, "The protocol").
const ALIVE: Duration = Duration::from_secs(2);

/// A socket the core hasn't heard from in this long, in µs, is closed, since a page's socket
/// stays open after the page is gone (record/areas/architecture/01-spine.md, "The sim's pages").
const QUIET: u64 = 8_000_000;

/// How long a one-time notification stays in the slice, in µs: past its card's 6s, `ONCE_MS` in
/// src/platform/banner/src/note.ts, so a page that reconnects within a moment still shows it, and
/// not much longer, so a page that opens later, as the banner's does at the next flight, doesn't
/// show old news (record/areas/interface/decisions.md, "The banner is a box of opaque cards at the
/// screen's top right"). The 2s tick checks, so it can stay up to 2s longer. When `ONCE_MS`
/// grows, this grows with it.
const ONCE_STAYS: u64 = 10_000_000;

/// How often the clients crate builds the slices some client shows, and sends each client
/// the ones that changed, while any client is connected. The timer bounds the work however
/// many inputs arrive, and needs no unit to mark what changed.
const ROUND: Duration = Duration::from_millis(50);

/// A message over this many bytes misses its budget, which the log says.
const MESSAGE_BUDGET: usize = 64 * 1024;

/// A client opened with its `hello`.
pub struct ClientJoined {
    pub socket: u64,
    pub component: String,
    /// The version its `hello` carries, which a feature that serves only a client of the core's
    /// release compares with `messages::VERSION`.
    pub version: String,
}

/// A client's socket closed, or the core closed it.
pub struct ClientLeft {
    pub socket: u64,
    pub component: String,
}

/// A cockpit panel's `hello` named the panel another socket held, so its new socket replaced
/// the old, which the core closed, as when a panel reloads.
pub struct PanelReplaced {
    pub old: u64,
    pub new: u64,
}

/// A setting changed by command.
pub struct SettingChanged {
    pub key: String,
}

impl Moment for ClientJoined {}
impl Moment for ClientLeft {}
impl Moment for PanelReplaced {}
impl Moment for SettingChanged {}

/// Who sent a `unit` message.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Sender {
    pub socket: u64,
    pub component: String,
}

/// An open cockpit panel, as its `hello` names it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CockpitPanel<'c> {
    pub socket: u64,
    /// The panel's name, as the sim gives it, such as `VCockpit66`.
    pub name: Option<&'c str>,
    /// Its instruments' keys, as the bridge's `hello` names them.
    pub instruments: &'c [String],
}

/// Whom a `unit` message goes to.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum To {
    /// Every client of a component, such as `menu-script`.
    Component(String),
    /// Every cockpit panel that loaded a panel module, by the module's name.
    PanelModule(String),
    /// One client, by its socket, as a feature reaches only the panels that serve a display.
    Socket(u64),
}

/// The clients crate's state.
#[derive(Default)]
pub struct Clients {
    /// The port the WebSocket server listens on, once it's bound.
    port: Option<u16>,
    sockets: BTreeMap<u64, Client>,
    slices: Vec<state::Slice>,
    commands: BTreeMap<&'static str, Handler<CommandCall>>,
    unit_messages: BTreeMap<&'static str, Handler<UnitCall>>,
    panel_modules: Vec<panels::PanelModuleRule>,
    notifications: BTreeMap<String, Notification>,
    /// When each one-time notification up was raised, in µs.
    once_raised: BTreeMap<String, u64>,
    settings: Settings,
    profile: panels::Profile,
    /// The Windows username, for first-time setup, once its job has read it.
    username: Option<String>,
    round: Option<TimerId>,
    /// When the 2s tick is due, in µs on the PC's performance counter.
    next_tick: u64,
}

struct Client {
    hello: Option<Hello>,
    /// The stamp of the last message from it.
    heard: u64,
    watching: BTreeSet<String>,
    /// Each slice's value as last sent to it, as JSON text.
    sent: BTreeMap<String, String>,
    /// For a cockpit panel, what it was answered once the profile loaded.
    answered: panels::Answered,
}

impl Client {
    fn component(&self) -> &str {
        self.hello.as_ref().map_or("", |h| h.component.as_str())
    }
}

/// A command a client sent, which the clients crate hands the unit that registered it.
pub(crate) struct CommandCall {
    socket: u64,
    id: u32,
    args: Value,
}

/// A `unit` message a client sent.
pub(crate) struct UnitCall {
    from: Sender,
    body: Value,
}

impl Clients {
    /// The port the core's WebSocket server listens on, once it's bound, which the sim
    /// service announces.
    pub fn port(&self) -> Option<u16> {
        self.port
    }

    /// A setting's value: what the pilot set, or its default.
    pub fn setting(&self, key: &str) -> Option<&Value> {
        self.settings.value(key)
    }

    /// A setting's value read into `T`, or `None` when no unit registered `key`.
    pub fn setting_as<T: serde::de::DeserializeOwned>(&self, key: &str) -> Option<T> {
        self.setting(key)
            .and_then(|v| serde_json::from_value(v.clone()).ok())
    }

    /// How many clients have sent their `hello`.
    pub fn joined(&self) -> usize {
        self.sockets.values().filter(|c| c.hello.is_some()).count()
    }

    /// Each open cockpit panel, as its `hello` names it, by socket.
    pub fn cockpit_panels(&self) -> impl Iterator<Item = CockpitPanel<'_>> {
        self.sockets.iter().filter_map(|(&socket, client)| {
            let hello = client
                .hello
                .as_ref()
                .filter(|h| h.component == messages::clients::component::PANEL_BRIDGE)?;
            Some(CockpitPanel {
                socket,
                name: hello.panel.as_deref(),
                instruments: &hello.instruments,
            })
        })
    }

    /// The component `socket`'s client named in its `hello`, or nothing before it.
    pub(crate) fn component_of(&self, socket: u64) -> String {
        self.sockets
            .get(&socket)
            .map_or("", Client::component)
            .to_string()
    }
}

/// The clients crate's unit name, which its own `unit` messages to the EFB app carry.
const UNIT: &str = "clients";

/// Whether the EFB app and the banner change at once, with no transitions, which the pilot
/// turns on in the EFB app's Settings. `REDUCE_MOTION` in
/// src/platform/efb-shell/src/settings/setting.ts and in src/platform/banner/src/banner.tsx
/// name the same setting, so change all three together.
const REDUCE_MOTION: &str = "app.reduce-motion";

/// Registers the clients crate.
pub fn register(r: &mut Registry) {
    let mut me = r.unit::<Clients>(UNIT);
    me.on::<Started>(Clients::started)
        .start_file(settings::FILE, Clients::settings_file)
        .setting(SETUP_DONE, off_at_first("First-time setup is done"))
        .setting(GUIDE_DONE, off_at_first("The first visit's guide is done"))
        .setting(REDUCE_MOTION, off_at_first("Reduce motion"));
    me.source::<Sockets>(Clients::socket);
}

/// A setting that's on or off, and starts off.
fn off_at_first(label: &'static str) -> SettingDef {
    SettingDef {
        label,
        kind: SettingKind::Bool,
        default: json!(false),
        part_only: false,
        development: false,
    }
}

/// Puts out a `unit` message, once: a client that connects later never gets it.
pub fn send<B: Serialize>(cx: &Cx, to: To, unit: &str, body: &B) {
    match serde_json::to_value(body) {
        Ok(body) => cx.call(Clients::send_unit, (to, unit.to_string(), body)),
        Err(error) => tracing::error!(unit, %error, "a unit message didn't encode as JSON"),
    }
}

/// Raises a notification, or changes the one already raised under `id`, which is the running
/// unit's own: the notification's full ID is the unit's name, `.`, and `id`.
pub fn notify(cx: &Cx, id: &str, notification: Notification) {
    cx.call(
        Clients::raise_notification,
        Notification {
            id: notification_id(id),
            ..notification
        },
    );
}

/// Clears the running unit's notification `id`, if it's raised.
pub fn clear_notification(cx: &Cx, id: &str) {
    cx.call(Clients::clear, notification_id(id));
}

fn notification_id(id: &str) -> String {
    format!("{}.{id}", kernel::running_unit().unwrap_or("core"))
}

/// The profile loader loaded a profile on the pilot's aircraft, so the clients crate answers
/// each cockpit panel with the panel modules its instruments get, once every unit has handled
/// `ProfileLoaded`, which the loader raises just before it calls this.
pub fn profile_loaded(cx: &Cx) {
    cx.call(Clients::loaded, ());
}

/// The profile unloaded, so the clients crate answers each cockpit panel running a module
/// again, once every unit has handled `ProfileUnloaded`: a module whose rule still picks the
/// panel's instruments carries on, and the rest stop.
pub fn profile_unloaded(cx: &Cx) {
    cx.call(Clients::unloaded, ());
}

/// One of the calling unit's panel modules' rules changed, so the clients crate answers each
/// cockpit panel running a module again: `load` for the modules it gains and `stop` for those
/// it loses. A panel told `none` has closed its socket, and the sim service's `recall_panels`
/// brings it back.
pub fn panel_rules_changed(cx: &Cx) {
    cx.call(Clients::answer_again, ());
}

/// Says `bye` to every client, which the session crate asks for as the core quits, so the
/// apps tell a quit from a crash.
pub fn bye(cx: &Cx) {
    cx.call(Clients::bye_all, ());
}

impl Clients {
    fn started(me: &mut Clients, _: &Started, cx: &mut Cx) {
        me.schedule_tick(cx);
        // A job's result goes in the recording, and only setup reads the username, so a core
        // that has finished setup never reads it, and its recordings never hold it.
        if me.setting_as::<bool>(SETUP_DONE) != Some(true) {
            cx.job(Job::username(), Clients::username_read);
        }
    }

    fn username_read(me: &mut Clients, _: JobId, result: Result<Vec<u8>, String>, _: &mut Cx) {
        me.username = result
            .ok()
            .and_then(|bytes| String::from_utf8(bytes).ok())
            .filter(|name| !name.is_empty());
    }

    /// Every 2s: `alive` to every client, and a close for each socket quiet for 8s.
    fn tick(me: &mut Clients, _: TimerId, cx: &mut Cx) {
        let now = cx.now();
        // A tick that fires 2s late means the core itself stopped, suspended or starved,
        // and heard nothing in that time while the pages went on sending; their messages
        // wait in the sockets and may come in after this tick. So each client's 8s count
        // starts again, and a page that kept its socket through the core's stop keeps it.
        let late = now.saturating_sub(me.next_tick);
        if me.next_tick != 0 && late > ALIVE.as_micros() as u64 {
            tracing::info!(
                late_ms = late / 1_000,
                "the core stopped for a while, so each client's 8s of quiet counts from now"
            );
            for client in me.sockets.values_mut() {
                client.heard = now;
            }
        }
        let quiet: Vec<u64> = me
            .sockets
            .iter()
            .filter(|(_, c)| now.saturating_sub(c.heard) >= QUIET)
            .map(|(&socket, _)| socket)
            .collect();
        for socket in quiet {
            tracing::info!(
                socket,
                component = me.sockets.get(&socket).map_or("", Client::component),
                "a client sent nothing for 8s, so the core closed its socket"
            );
            me.close(socket, 1000, cx);
        }
        let open: Vec<u64> = me.sockets.keys().copied().collect();
        for socket in open {
            me.to(socket, &ToClient::Alive, cx);
        }
        let over: Vec<String> = me
            .once_raised
            .iter()
            .filter(|(_, raised)| now.saturating_sub(**raised) >= ONCE_STAYS)
            .map(|(id, _)| id.clone())
            .collect();
        for id in over {
            me.once_raised.remove(&id);
            me.notifications.remove(&id);
        }
        me.schedule_tick(cx);
    }

    fn schedule_tick(&mut self, cx: &Cx) {
        self.next_tick = cx.now() + ALIVE.as_micros() as u64;
        cx.timer(ALIVE, Clients::tick);
    }

    /// Sends one message to a socket.
    fn to(&self, socket: u64, message: &ToClient, cx: &Cx) {
        match serde_json::to_string(message) {
            Ok(text) => self.send_text(socket, text, cx),
            Err(error) => tracing::error!(%error, "a message to a client didn't encode as JSON"),
        }
    }

    fn send_text(&self, socket: u64, text: String, cx: &Cx) {
        if text.len() > MESSAGE_BUDGET {
            tracing::warn!(
                socket,
                bytes = text.len(),
                "a message to a client is over its 64 KiB budget"
            );
        }
        cx.out(SocketOut::Send { socket, text });
    }

    /// Closes a socket from the core's side, and forgets it at once, so the close the edge
    /// hands up later finds nothing.
    fn close(&mut self, socket: u64, code: u16, cx: &mut Cx) {
        cx.out(SocketOut::Close { socket, code });
        self.forget(socket, cx);
    }

    fn forget(&mut self, socket: u64, cx: &mut Cx) {
        let Some(client) = self.sockets.remove(&socket) else {
            return;
        };
        if let Some(hello) = client.hello {
            cx.raise(ClientLeft {
                socket,
                component: hello.component,
            });
        }
        if self.sockets.is_empty()
            && let Some(round) = self.round.take()
        {
            cx.cancel_timer(round);
        }
    }

    fn send_unit(me: &mut Clients, (to, unit, body): (To, String, Value), cx: &mut Cx) {
        let message = ToClient::Unit {
            unit: unit.clone(),
            body,
        };
        let Ok(text) = serde_json::to_string(&message) else {
            return;
        };
        for (&socket, client) in &me.sockets {
            let to_it = match &to {
                To::Component(component) => client.component() == component,
                To::PanelModule(module) => client.answered.loaded(module),
                To::Socket(to) => socket == *to,
            };
            if to_it {
                me.send_text(socket, text.clone(), cx);
            }
        }
    }

    fn raise_notification(me: &mut Clients, notification: Notification, cx: &mut Cx) {
        if me.notifications.get(&notification.id) != Some(&notification) {
            tracing::info!(id = notification.id, level = ?notification.level, text = notification.text, "a notification was raised");
            if notification.once {
                me.once_raised.insert(notification.id.clone(), cx.now());
            } else {
                me.once_raised.remove(&notification.id);
            }
            me.notifications
                .insert(notification.id.clone(), notification);
        }
    }

    fn clear(me: &mut Clients, id: String, _: &mut Cx) {
        me.once_raised.remove(&id);
        if me.notifications.remove(&id).is_some() {
            tracing::info!(id, "a notification was cleared");
        }
    }

    fn bye_all(me: &mut Clients, _: (), cx: &mut Cx) {
        for &socket in me.sockets.keys() {
            me.to(socket, &ToClient::Bye, cx);
        }
    }
}
