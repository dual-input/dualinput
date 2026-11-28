//! The MCP server's own `serve`, the profile extension's language server, run as a child and
//! spoken to over the Language Server Protocol as the extension speaks to it, so every tool
//! reads what `serve` computes for an author (record/areas/profiles/08-the-mcp-server.md, "How
//! it reaches the core").

use std::collections::BTreeMap;
use std::io::{BufReader, Write};
use std::path::Path;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicI32, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use lsp_server::{Message, Notification, Request, RequestId, Response};
use serde_json::{Value, json};
use tokio::sync::oneshot;

/// The line written on standard error, followed by the core's release, as the server ends
/// because the core is of another release. `WANTS` in src/apps/mcp-launcher/src/main.rs is the
/// same line, so change both together.
pub(crate) const WANTS: &str = "dualinput-mcp-server wants release ";

/// What `serve` has said, as it last said it.
#[derive(Default)]
pub(crate) struct State {
    /// The Dual Input panel's view, `dualInput/panel`.
    pub(crate) view: Option<Value>,
    /// Each file's boxes, `dualInput/values`, by its URI, with when they came.
    pub(crate) values: BTreeMap<String, (Instant, Value)>,
    /// The Sync log's rows, `dualInput/syncLog`, by their IDs.
    pub(crate) rows: BTreeMap<u64, Value>,
    /// Each build's result, `dualInput/build`, newest last.
    pub(crate) builds: Vec<Value>,
    /// Each file's errors, `textDocument/publishDiagnostics`, by its URI.
    pub(crate) diagnostics: BTreeMap<String, Value>,
    /// Where the answer to each request still waiting goes, by its ID, as it comes, so a tool's
    /// time is `serve`'s and no more.
    waiting: BTreeMap<i32, oneshot::Sender<Result<Value, String>>>,
}

pub(crate) struct Serve {
    input: Arc<Mutex<ChildStdin>>,
    child: Arc<Mutex<Child>>,
    next: AtomicI32,
    pub(crate) state: Arc<Mutex<State>>,
}

/// How long a request to `serve` waits for its answer, which a build of the 58P's profile gives
/// in seconds.
const ANSWER_WITHIN: Duration = Duration::from_secs(60);

impl Serve {
    /// Starts `builder serve` and opens LSP with it. `data` is the core's data folder, which holds
    /// `mcp\`, and whose `port.json` `serve` reads the core's port from.
    pub(crate) fn start(builder: &Path, data: &Path) -> Result<Serve, String> {
        let mut child = Command::new(builder)
            .arg("serve")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit())
            .spawn()
            .map_err(|e| {
                format!(
                    "Dual Input's profile server didn't start from {}: {e}",
                    builder.display()
                )
            })?;
        let (Some(input), Some(output)) = (child.stdin.take(), child.stdout.take()) else {
            return Err("Dual Input's profile server gave no pipes".into());
        };
        let serve = Serve {
            input: Arc::new(Mutex::new(input)),
            child: Arc::new(Mutex::new(child)),
            next: AtomicI32::new(0),
            state: Arc::new(Mutex::new(State::default())),
        };
        let (input, child, state) = (
            serve.input.clone(),
            serve.child.clone(),
            serve.state.clone(),
        );
        let data = data.to_path_buf();
        std::thread::spawn(move || {
            let mut reader = BufReader::new(output);
            while let Ok(Some(message)) = Message::read(&mut reader) {
                heard(message, &input, &state, &child, &data);
            }
            // `serve` ended, so no tool can answer; the launcher starts the server again at the
            // AI tool's next request.
            eprintln!("Dual Input's profile server stopped");
            std::process::exit(1);
        });
        Ok(serve)
    }

    /// Opens LSP: the client takes no completion, hovers, or signature help, so `serve` loads
    /// one TypeScript runtime rather than two, and it takes workspace folders that come later.
    pub(crate) async fn initialize(&self) -> Result<(), String> {
        let params = json!({
            "processId": std::process::id(),
            "rootUri": null,
            "capabilities": { "workspace": { "configuration": true, "workspaceFolders": true } },
            "workspaceFolders": [],
            "clientInfo": { "name": "dualinput-mcp-server", "version": env!("CARGO_PKG_VERSION") },
        });
        self.request("initialize", params).await?;
        self.notify("initialized", json!({}));
        Ok(())
    }

    pub(crate) fn notify(&self, method: &str, params: Value) {
        send(&self.input, Notification::new(method.into(), params).into());
    }

    /// A request to `serve`, answered with its result or its error.
    pub(crate) async fn request(&self, method: &str, params: Value) -> Result<Value, String> {
        let id = self.next.fetch_add(1, Ordering::Relaxed) + 1;
        let (answer, answered) = oneshot::channel();
        self.lock().waiting.insert(id, answer);
        send(
            &self.input,
            Request::new(RequestId::from(id), method.into(), params).into(),
        );
        match tokio::time::timeout(ANSWER_WITHIN, answered).await {
            Ok(Ok(answer)) => answer,
            _ => {
                self.lock().waiting.remove(&id);
                Err(format!(
                    "Dual Input's profile server didn't answer {method}"
                ))
            }
        }
    }

    /// One of `serve`'s commands, through `workspace/executeCommand`.
    pub(crate) async fn command(&self, command: &str, arguments: Value) -> Result<Value, String> {
        self.request(
            "workspace/executeCommand",
            json!({ "command": command, "arguments": arguments }),
        )
        .await
    }

    pub(crate) fn lock(&self) -> std::sync::MutexGuard<'_, State> {
        self.state
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// Waits up to `within` for `found` to find something in what `serve` has said.
    pub(crate) async fn until<T>(
        &self,
        within: Duration,
        found: impl Fn(&State) -> Option<T>,
    ) -> Option<T> {
        let until = Instant::now() + within;
        loop {
            if let Some(t) = found(&self.lock()) {
                return Some(t);
            }
            if Instant::now() >= until {
                return None;
            }
            tokio::time::sleep(Duration::from_millis(25)).await;
        }
    }
}

fn send(input: &Mutex<ChildStdin>, message: Message) {
    let mut input = input
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let _ = message.write(&mut *input).and_then(|()| input.flush());
}

/// A message from `serve`: a request of its own is answered as the extension would answer it,
/// with nothing applied and nothing shown, since an AI edits files itself, and the rest is kept.
fn heard(
    message: Message,
    input: &Mutex<ChildStdin>,
    state: &Mutex<State>,
    child: &Mutex<Child>,
    data: &Path,
) {
    let mut state = state
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    match message {
        Message::Response(r) => {
            if let Ok(id) = r.id.to_string().trim_matches('"').parse::<i32>()
                && let Some(answer) = state.waiting.remove(&id)
            {
                let _ = answer.send(r.response_result.map_err(|e| e.message));
            }
        }
        Message::Request(r) => {
            let result = match r.method.as_str() {
                // `serve` reads the core's data folder and its local folder from its settings,
                // which for this server are the one that holds its `mcp\` and the local folder in
                // it, since `serve` takes `%APPDATA%`'s local folder whatever the data folder.
                "workspace/configuration" => {
                    let items = r
                        .params
                        .get("items")
                        .and_then(Value::as_array)
                        .map_or(1, Vec::len);
                    let local = data.join("profiles").join("local");
                    let settings = json!({ "dataFolder": data.to_string_lossy(), "localFolder": local.to_string_lossy() });
                    Value::Array(vec![settings; items])
                }
                "workspace/applyEdit" => json!({ "applied": false }),
                "window/showDocument" => json!({ "success": false }),
                _ => Value::Null,
            };
            send(input, Response::new_ok(r.id, result).into());
        }
        Message::Notification(n) => match n.method.as_str() {
            "dualInput/panel" => {
                if let Some(release) = other_release(&n.params) {
                    // The core is of another release, which `authoring` serves no client of,
                    // so the launcher starts that release's server in this one's place.
                    eprintln!("{WANTS}{release}");
                    let _ = child.lock().map(|mut c| c.kill());
                    std::process::exit(3);
                }
                state.view = Some(n.params);
            }
            "dualInput/values" => {
                if let Some(uri) = n.params.get("uri").and_then(Value::as_str) {
                    let boxes = n.params.get("boxes").cloned().unwrap_or(Value::Null);
                    state
                        .values
                        .insert(uri.to_string(), (Instant::now(), boxes));
                }
            }
            "dualInput/syncLog" => {
                let first = n.params.get("first").and_then(Value::as_u64).unwrap_or(0);
                state.rows.retain(|&id, _| id >= first);
                for row in n
                    .params
                    .get("rows")
                    .and_then(Value::as_array)
                    .into_iter()
                    .flatten()
                {
                    if let Some(id) = row.get("id").and_then(Value::as_u64) {
                        state.rows.insert(id, row.clone());
                    }
                }
            }
            "dualInput/build" => state.builds.push(n.params),
            "textDocument/publishDiagnostics" => {
                if let Some(uri) = n.params.get("uri").and_then(Value::as_str) {
                    let diagnostics = n.params.get("diagnostics").cloned().unwrap_or(Value::Null);
                    state.diagnostics.insert(uri.to_string(), diagnostics);
                }
            }
            _ => {}
        },
    }
}

/// The core's release, when the panel's view says it isn't this server's.
fn other_release(view: &Value) -> Option<String> {
    let status = view.get("status")?;
    (status.get("kind")?.as_str()? == "other-release")
        .then(|| status.get("dualInput")?.as_str().map(str::to_string))
        .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_view_of_another_release_names_the_cores() {
        let view = json!({ "status": { "kind": "other-release", "extension": "0.2.0", "dualInput": "0.3.0", "update": "extension" } });
        assert_eq!(other_release(&view).as_deref(), Some("0.3.0"));
        assert_eq!(
            other_release(&json!({ "status": { "kind": "no-session" } })),
            None
        );
    }
}
