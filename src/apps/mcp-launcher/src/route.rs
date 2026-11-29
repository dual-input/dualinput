//! What the launcher does with each message, kept apart from the processes that carry them, so
//! it's tested without starting any. A message is one line of JSON-RPC, as MCP's stdio
//! transport has it, and the launcher reads only its ID and its method.

use serde_json::{Value, json};

/// Where a line goes.
#[derive(Debug, PartialEq)]
pub(crate) enum Step {
    ToServer(String),
    ToClient(String),
}

#[derive(Default)]
pub(crate) struct Router {
    /// A 2025-11-25 client's `initialize` and the `notifications/initialized` after it, which a
    /// server that takes over gets before anything else, since it opens no session without
    /// them. A 2026-07-28 client sends neither.
    opening: Vec<String>,
    /// Each request sent and not yet answered, with its ID, in the order it came.
    waiting: Vec<(Value, String)>,
    /// The ID of an `initialize` given again to a server that took over, whose answer the AI
    /// tool had from the server before.
    replayed: Option<Value>,
}

impl Router {
    /// A line from the AI tool, which goes to the server.
    pub(crate) fn client(&mut self, line: &str) -> Vec<Step> {
        if let Ok(message) = serde_json::from_str::<Value>(line) {
            let method = message.get("method").and_then(Value::as_str);
            if matches!(method, Some("initialize" | "notifications/initialized")) {
                if method == Some("initialize") {
                    self.opening.clear();
                }
                self.opening.push(line.to_string());
            }
            if let (Some(_), Some(id)) = (method, message.get("id")) {
                self.waiting.push((id.clone(), line.to_string()));
            }
        }
        vec![Step::ToServer(line.to_string())]
    }

    /// A line from the server, which goes to the AI tool, but for the answer to an
    /// `initialize` given again.
    pub(crate) fn server(&mut self, line: &str) -> Vec<Step> {
        if let Ok(message) = serde_json::from_str::<Value>(line)
            && message.get("method").is_none()
            && let Some(id) = message.get("id")
        {
            if self.replayed.as_ref() == Some(id) {
                self.replayed = None;
                return Vec::new();
            }
            self.waiting.retain(|(waiting, _)| waiting != id);
        }
        vec![Step::ToClient(line.to_string())]
    }

    /// A new server took the old one's place: it gets the AI tool's opening again, then each
    /// request the old one left unanswered, in order. An `initialize` the old server answered
    /// is answered again, and that answer goes nowhere.
    pub(crate) fn swapped(&mut self) -> Vec<Step> {
        let mut steps = Vec::new();
        for line in &self.opening {
            let waiting = self.waiting.iter().any(|(_, w)| w == line);
            if waiting {
                continue;
            }
            if let Ok(message) = serde_json::from_str::<Value>(line)
                && message.get("method").and_then(Value::as_str) == Some("initialize")
            {
                self.replayed = message.get("id").cloned();
            }
            steps.push(Step::ToServer(line.clone()));
        }
        steps.extend(
            self.waiting
                .iter()
                .map(|(_, line)| Step::ToServer(line.clone())),
        );
        steps
    }

    /// No server runs: each request waiting is answered with an error that says why, which the
    /// AI tells the author, but for a `subscriptions/listen`.
    pub(crate) fn failed(&mut self, why: &str) -> Vec<Step> {
        // A 2026-07-28 client's `subscriptions/listen` waits for as long as it listens, and
        // Claude Code listens again 1s after one is answered with an error, so answering it would
        // have the launcher try to start a server each second while none can start, as with no
        // network. It stays waiting instead, and `swapped` gives it to the next server that
        // starts (measured, record/areas/profiles/log.md, "2026-11-29: The list_changed patch's
        // review found the launcher would try to start a server each second while none can").
        let (held, answered): (Vec<_>, Vec<_>) = std::mem::take(&mut self.waiting)
            .into_iter()
            .partition(|(_, line)| listens(line));
        self.waiting = held;
        answered
            .into_iter()
            .map(|(id, _)| Step::ToClient(error(&id, why)))
            .collect()
    }
}

fn listens(line: &str) -> bool {
    serde_json::from_str::<Value>(line)
        .is_ok_and(|m| m.get("method").and_then(Value::as_str) == Some("subscriptions/listen"))
}

fn error(id: &Value, why: &str) -> String {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32603, "message": why } }).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    const INITIALIZE: &str = r#"{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2025-11-25"}}"#;
    const INITIALIZED: &str = r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#;

    fn call(id: u32) -> String {
        format!(
            r#"{{"jsonrpc":"2.0","id":{id},"method":"tools/call","params":{{"name":"status"}}}}"#
        )
    }

    fn answer(id: u32) -> String {
        format!(r#"{{"jsonrpc":"2.0","id":{id},"result":{{}}}}"#)
    }

    #[test]
    fn every_line_passes_through_and_a_request_waits_until_its_answer_comes() {
        let mut r = Router::default();
        assert_eq!(r.client(&call(1)), [Step::ToServer(call(1))]);
        assert_eq!(r.client(&call(2)), [Step::ToServer(call(2))]);
        assert_eq!(r.server(&answer(1)), [Step::ToClient(answer(1))]);
        assert_eq!(r.waiting.len(), 1, "the request answered no longer waits");
        assert_eq!(r.waiting[0].0, json!(2));
    }

    #[test]
    fn a_server_that_takes_over_gets_the_opening_again_then_the_unanswered_requests() {
        let mut r = Router::default();
        r.client(INITIALIZE);
        r.server(&answer(0));
        r.client(INITIALIZED);
        r.client(&call(1));
        r.server(&answer(1));
        r.client(&call(2));
        assert_eq!(
            r.swapped(),
            [
                Step::ToServer(INITIALIZE.into()),
                Step::ToServer(INITIALIZED.into()),
                Step::ToServer(call(2)),
            ]
        );
        assert_eq!(
            r.server(&answer(0)),
            [],
            "the AI tool had the initialize's answer from the server before"
        );
        assert_eq!(r.server(&answer(2)), [Step::ToClient(answer(2))]);
    }

    #[test]
    fn a_2026_07_28_client_sends_no_opening_so_a_server_that_takes_over_gets_only_the_requests() {
        let mut r = Router::default();
        r.client(&call(7));
        assert_eq!(r.swapped(), [Step::ToServer(call(7))]);
    }

    #[test]
    fn with_no_server_each_waiting_request_is_answered_with_why() {
        let mut r = Router::default();
        r.client(&call(1));
        r.client(INITIALIZED);
        let steps = r.failed("no network");
        assert_eq!(steps.len(), 1, "a notification has no answer");
        let Step::ToClient(line) = &steps[0] else {
            panic!("the error goes to the AI tool");
        };
        let message: Value = serde_json::from_str(line).expect("the error is JSON");
        assert_eq!(message["id"], 1);
        assert_eq!(message["error"]["message"], "no network");
        assert!(r.waiting.is_empty());
    }

    #[test]
    fn with_no_server_a_subscription_waits_for_the_next_server() {
        const LISTEN: &str = r#"{"jsonrpc":"2.0","id":"listen:0","method":"subscriptions/listen","params":{"notifications":{"toolsListChanged":true}}}"#;
        let mut r = Router::default();
        r.client(LISTEN);
        r.client(&call(1));
        let steps = r.failed("no network");
        assert_eq!(steps.len(), 1, "only the tool call is answered");
        assert_eq!(r.swapped(), [Step::ToServer(LISTEN.into())]);
    }
}
