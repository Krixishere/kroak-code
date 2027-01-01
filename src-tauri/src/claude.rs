//! A Claude account, through Anthropic's own Claude Code on this computer. The app starts that program as it is and talks
//! with it over its own lines of JSON. Signing in happens in Claude Code and the browser: this side never sees a password,
//! a token or a key, and never looks where Claude Code keeps them.
//!
//! Claude Code runs here without any tool of its own, without settings, skills or servers of its own, and in an empty
//! folder. All it can do is ask for the tools the page names, and those go the way they always go: through computer.rs,
//! which asks. The page can't write to Claude Code itself, because the same lines could start programs.

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    process::Stdio,
    sync::{Arc, Mutex},
    time::Duration,
};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::{AppHandle, Manager, State, ipc::Channel};
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader},
    process::{Child, ChildStdin, ChildStdout, Command},
    sync::{Notify, mpsc, oneshot},
};

use crate::shell::{self, Family};

/// The name under which Claude Code knows the tools of the app.
const SERVER: &str = "kroak";
/// As long as the longest answer on the computer may take (route.ts).
const LONGEST: Duration = Duration::from_secs(2 * 3600 + 300);
const GONE: &str = "Claude Code isn’t on this computer any more.";

type Given = (String, String, bool);
#[derive(Default)]
pub struct Claude {
    at: Mutex<Option<PathBuf>>,
    /// The sign-in that waits for the browser.
    signing: Mutex<Option<oneshot::Sender<()>>>,
    answers: Mutex<HashMap<u32, (Arc<Notify>, mpsc::UnboundedSender<Given>)>>,
}

#[derive(Serialize)]
pub struct Found {
    version: String,
    signed: bool,
    /// What Claude Code says about the account. Any of them may be empty.
    email: String,
    plan: String,
    how: String,
}

/// Where it may lie, the places of Anthropic's own installers first.
fn places() -> Vec<PathBuf> {
    let home = dirs::home_dir().unwrap_or_default();
    let mut all: Vec<PathBuf> = if cfg!(windows) {
        let near = std::env::var_os("APPDATA").map(PathBuf::from).unwrap_or_default();
        vec![home.join(r".local\bin\claude.exe"), near.join(r"npm\claude.cmd")]
    } else {
        vec![home.join(".local/bin/claude"), home.join(".claude/local/claude"), "/opt/homebrew/bin/claude".into(), "/usr/local/bin/claude".into()]
    };
    let names: &[&str] = if cfg!(windows) { &["claude.exe", "claude.cmd"] } else { &["claude"] };
    let path = std::env::var_os("PATH").unwrap_or_default();
    all.extend(std::env::split_paths(&path).flat_map(|d| names.iter().map(move |n| d.join(n))));
    // Only by its whole path: a file of that name in some work folder is not it.
    all.retain(|p| p.is_absolute());
    all
}
async fn find(claude: &Claude) -> Option<PathBuf> {
    #[cfg(debug_assertions)]
    if let Some(at) = std::env::var_os("KROAK_CLAUDE") {
        return Some(PathBuf::from(at)).filter(|p| p.is_file());
    }
    let known = claude.at.lock().unwrap().clone().filter(|p| p.is_file());
    let found = known.or_else(|| places().into_iter().find(|p| p.is_file()));
    #[cfg(not(windows))]
    let found = match found {
        // An app on a Mac is started without the paths of the terminal.
        None => shell::run("command -v claude", &dirs::home_dir()?, Duration::from_secs(8)).await.ok().and_then(|(said, _)| said.lines().last().map(PathBuf::from)).filter(|p| p.is_absolute() && p.is_file()),
        found => found,
    };
    claude.at.lock().unwrap().clone_from(&found);
    found
}

/// An empty folder: Claude Code says where it was started, and there is nothing to find there.
fn room(app: &AppHandle) -> Result<PathBuf, String> {
    let at = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("claude");
    std::fs::create_dir_all(&at).map_err(|e| e.to_string())?;
    Ok(at)
}
fn command(at: &Path, room: &Path) -> Command {
    let mut c = Command::new(at);
    c.current_dir(room).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).kill_on_drop(true);
    #[cfg(windows)]
    c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    #[cfg(not(windows))]
    c.process_group(0);
    for (k, _) in std::env::vars_os().filter(|(k, _)| k.to_string_lossy().starts_with("KROAK_")) {
        c.env_remove(k);
    }
    c
}
fn start(mut c: Command) -> Result<(Child, Family), String> {
    let child = c.spawn().map_err(|e| format!("Claude Code couldn’t be started: {e}"))?;
    let family = Family::of(&child)?;
    Ok((child, family))
}
/// What it says to a short question, and nothing when it takes too long.
async fn says(at: &Path, room: &Path, args: &[&str]) -> Option<String> {
    let mut c = command(at, room);
    c.args(args).stdin(Stdio::null());
    let (mut child, _family) = start(c).ok()?;
    let mut text = String::new();
    let mut out = child.stdout.take()?.take(200_000);
    tokio::time::timeout(Duration::from_secs(20), out.read_to_string(&mut text)).await.ok()?.ok()?;
    Some(text)
}

fn word(v: &Value, key: &str) -> String {
    v[key].as_str().unwrap_or_default().chars().take(200).collect()
}
fn account(version: &str, status: &str) -> Found {
    let v: Value = serde_json::from_str(status).unwrap_or_default();
    let version = version.split_whitespace().next().unwrap_or_default().chars().take(40).collect();
    Found { version, signed: v["loggedIn"] == true, email: word(&v, "email"), plan: word(&v, "subscriptionType"), how: word(&v, "authMethod") }
}
async fn look(app: &AppHandle, claude: &Claude) -> Result<Option<Found>, String> {
    let Some(at) = find(claude).await else { return Ok(None) };
    let room = room(app)?;
    let (version, status) = tokio::join!(says(&at, &room, &["--version"]), says(&at, &room, &["auth", "status"]));
    Ok(Some(account(&version.ok_or("Claude Code didn’t answer. Open it once in a terminal, then look again.")?, &status.unwrap_or_default())))
}
/// Is it on this computer, and is somebody signed in there?
#[tauri::command]
pub async fn claude(app: AppHandle, claude: State<'_, Claude>) -> Result<Option<Found>, String> {
    look(&app, &claude).await
}

/// Starts the sign-in of Claude Code, which opens the browser by itself and takes what comes back from it.
#[tauri::command]
pub async fn claude_in(app: AppHandle, claude: State<'_, Claude>, console: bool) -> Result<Found, String> {
    let at = find(&claude).await.ok_or(GONE)?;
    let (stop, stopped) = oneshot::channel();
    // A second try ends the first one.
    drop(claude.signing.lock().unwrap().replace(stop));
    let mut c = command(&at, &room(&app)?);
    c.args(["auth", "login", if console { "--console" } else { "--claudeai" }]).stdout(Stdio::null());
    let (mut child, _family) = start(c)?;
    // Held open: it also reads from there, and would take an end for an answer.
    let _keys = child.stdin.take();
    let done = tokio::select! {
        end = child.wait() => end.is_ok_and(|s| s.success()),
        _ = stopped => return Err("Sign-in was cancelled.".into()),
        _ = tokio::time::sleep(Duration::from_secs(600)) => return Err("The sign-in took too long. Try again.".into()),
    };
    let now = look(&app, &claude).await?.ok_or(GONE)?;
    if done && now.signed { Ok(now) } else { Err("The sign-in wasn’t finished. Try again.".into()) }
}
#[tauri::command]
pub fn claude_in_stop(claude: State<'_, Claude>) {
    drop(claude.signing.lock().unwrap().take());
}

// ---------- talking with it ----------

struct Talk {
    child: Child,
    _family: Family,
    to: Option<ChildStdin>,
    from: BufReader<ChildStdout>,
    /// The line that is still coming in. It stands here because hearing is broken off whenever there is something to say.
    line: Vec<u8>,
}
impl Talk {
    /// Without tools, settings and memory of its own. What it is told comes with the first line.
    fn open(at: &Path, room: &Path, more: &[&str], system: &str, tools: bool) -> Result<(Self, Value), String> {
        let mut c = command(at, room);
        c.args(["-p", "--output-format", "stream-json", "--input-format", "stream-json", "--verbose", "--include-partial-messages"]);
        c.args(["--tools", "", "--setting-sources", "", "--strict-mcp-config", "--no-session-persistence", "--disable-slash-commands", "--permission-prompts", "none"]);
        c.args(more);
        // A command may take its time and say a lot, and all of the few tools are named at once.
        c.env("MCP_TOOL_TIMEOUT", "7200000").env("MAX_MCP_OUTPUT_TOKENS", "120000").env("ENABLE_TOOL_SEARCH", "false");
        if tools {
            c.args(["--allowedTools", &format!("mcp__{SERVER}")]);
        }
        let (mut child, family) = start(c)?;
        let to = child.stdin.take();
        let from = BufReader::new(child.stdout.take().ok_or("Claude Code said nothing.")?);
        let servers: &[&str] = if tools { &[SERVER] } else { &[] };
        let hello = json!({ "type": "control_request", "request_id": "start", "request": { "subtype": "initialize", "hooks": null, "sdkMcpServers": servers, "systemPrompt": [system] } });
        Ok((Self { child, _family: family, to, from, line: vec![] }, hello))
    }
    async fn say(&mut self, v: &Value) -> Result<(), String> {
        let mut line = v.to_string();
        line.push('\n');
        let to = self.to.as_mut().ok_or("Claude Code has ended.")?;
        to.write_all(line.as_bytes()).await.map_err(|_| "Claude Code broke off.".to_string())
    }
    /// The next line. None: it has ended.
    async fn hear(&mut self) -> Option<Value> {
        loop {
            let more = self.from.read_until(b'\n', &mut self.line).await.ok()?;
            let v = serde_json::from_slice(&self.line).ok();
            if more > 0 {
                self.line.clear();
            }
            if more == 0 || v.is_some() {
                return v.filter(|_| more > 0);
            }
        }
    }
    async fn leave(mut self) {
        self.to = None;
        let _ = tokio::time::timeout(Duration::from_secs(3), self.child.wait()).await;
    }
}
/// Its answer to the first line, when this is it.
fn started(v: &Value) -> Option<Result<&Value, String>> {
    let r = &v["response"];
    (v["type"] == "control_response" && r["request_id"] == "start").then(|| if r["subtype"] == "success" { Ok(&r["response"]) } else { Err("This Claude Code is too old for the app. Update it, then try again.".into()) })
}

#[derive(Serialize)]
pub struct Model {
    id: String,
    /// The full name of what stands behind it now: claude-opus-5-6.
    model: String,
    name: String,
    about: String,
    efforts: Vec<String>,
}
/// A limit of the plan: how much of it is used, in percent, and when it starts anew, as a date.
#[derive(Serialize, Debug, PartialEq)]
pub struct Share {
    /// "hours" for the one of five hours, "week", or the name of a model that has a week of its own.
    of: String,
    used: f64,
    resets: String,
}
/// How much of the plan is used. Empty where there is no plan, or nothing is known of it. It asks no model anything.
#[tauri::command]
pub async fn claude_usage(app: AppHandle, claude: State<'_, Claude>) -> Result<Vec<Share>, String> {
    let at = find(&claude).await.ok_or(GONE)?;
    let (mut talk, hello) = Talk::open(&at, &room(&app)?, &[], "", false)?;
    talk.say(&hello).await?;
    let all = tokio::time::timeout(Duration::from_secs(30), async {
        while let Some(v) = talk.hear().await {
            if let Some(r) = started(&v) {
                r?;
                talk.say(&json!({ "type": "control_request", "request_id": "usage", "request": { "subtype": "get_usage", "skip_behaviors": true } })).await?;
            } else if v["type"] == "control_response" && v["response"]["request_id"] == "usage" {
                return Ok(shares(&v["response"]["response"]["rate_limits"]));
            }
        }
        Err("Claude Code ended before it said anything.".to_string())
    })
    .await
    .map_err(|_| "Claude Code didn’t answer. Open it once in a terminal, then look again.".to_string())??;
    talk.leave().await;
    Ok(all)
}
fn shares(limits: &Value) -> Vec<Share> {
    let share = |of: String, v: &Value| v["utilization"].as_f64().map(|used| Share { of, used: used.clamp(0.0, 100.0), resets: word(v, "resets_at") });
    let own = limits["model_scoped"].as_array().into_iter().flatten().filter_map(|m| share(word(m, "display_name"), m));
    [("hours", "five_hour"), ("week", "seven_day")].into_iter().filter_map(|(of, key)| share(of.into(), &limits[key])).chain(own).collect()
}

/// What the account can use, as Claude Code lists it. That asks no model anything.
#[tauri::command]
pub async fn claude_models(app: AppHandle, claude: State<'_, Claude>) -> Result<Vec<Model>, String> {
    let at = find(&claude).await.ok_or(GONE)?;
    let (mut talk, hello) = Talk::open(&at, &room(&app)?, &[], "", false)?;
    talk.say(&hello).await?;
    let list = tokio::time::timeout(Duration::from_secs(30), async {
        while let Some(v) = talk.hear().await {
            if let Some(r) = started(&v) {
                return r.map(|r| models(&r["models"]));
            }
        }
        Err("Claude Code ended before it said anything.".into())
    })
    .await
    .map_err(|_| "Claude Code didn’t answer. Open it once in a terminal, then look again.".to_string())??;
    talk.leave().await;
    Ok(list)
}
fn is_model(id: &str) -> bool {
    !id.is_empty() && id.len() <= 80 && !id.starts_with('-') && id.chars().all(|c| c.is_ascii_alphanumeric() || "._:/[]-".contains(c))
}
fn models(list: &Value) -> Vec<Model> {
    let text = |v: &Value| v.as_array().into_iter().flatten().filter_map(Value::as_str).map(String::from).collect();
    let all = list.as_array().into_iter().flatten();
    all.map(|m| Model { id: word(m, "value"), model: word(m, "resolvedModel"), name: word(m, "displayName"), about: word(m, "description"), efforts: text(&m["supportedEffortLevels"]) }).filter(|m| is_model(&m.id)).collect()
}

#[derive(Deserialize)]
pub struct Tool {
    name: String,
    description: String,
    input_schema: Value,
}
#[derive(Deserialize)]
pub struct Picture {
    media: String,
    data: String,
}
#[derive(Deserialize)]
pub struct Ask {
    model: String,
    effort: Option<String>,
    system: String,
    text: String,
    pictures: Vec<Picture>,
    tools: Vec<Tool>,
}
/// What the page hears of an answer.
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "lowercase", tag = "is")]
pub enum News {
    /// A request to the model begins.
    Message { id: String },
    Text { text: String },
    Thought { text: String },
    /// Something else is being written: a tool with its name, or thoughts that aren't shown.
    Busy { tool: String },
    /// It wants a tool. All of a round have come when its `Turn` does.
    Call { id: String, name: String, args: String },
    Turn { stop: String, usage: Value },
    /// How much of the plan is used. `resets` in seconds since 1970.
    Limit { status: String, resets: Option<f64> },
    /// `room`: how many tokens the model that answered takes at once.
    End { failed: bool, kind: String, status: Option<u64>, said: String, stop: String, room: Option<u64> },
}

/// Follows what Claude Code says and makes news of it.
#[derive(Default)]
struct Ear {
    /// Messages that came in pieces: their whole doesn't count once more.
    flowing: Vec<String>,
    usage: serde_json::Map<String, Value>,
    /// Tools named since the last turn, for a message that came in one piece.
    open: bool,
    whole: bool,
    /// What kind of trouble it was, as the program names it: rate_limit, authentication_failed.
    kind: String,
}
impl Ear {
    fn news(&mut self, v: &Value) -> Vec<News> {
        match v["type"].as_str() {
            // Of its own helpers there are none here; a word of theirs would have a parent.
            Some("stream_event") if v["parent_tool_use_id"].is_null() => self.piece(&v["event"]),
            Some("assistant") => self.whole(v),
            Some("rate_limit_event") => {
                let i = &v["rate_limit_info"];
                vec![News::Limit { status: word(i, "status"), resets: i["resetsAt"].as_f64() }]
            }
            // It tries again by itself.
            Some("system") if v["subtype"] == "api_retry" => vec![News::Busy { tool: String::new() }],
            Some("result") => vec![News::End { failed: v["is_error"] == true || v["subtype"] != "success", kind: if self.kind.is_empty() { word(v, "subtype") } else { self.kind.clone() }, status: v["api_error_status"].as_u64(), said: v["result"].as_str().unwrap_or_default().chars().take(400).collect(), stop: word(v, "stop_reason"), room: room_of(&v["modelUsage"]) }],
            _ => vec![],
        }
    }
    fn count(&mut self, usage: &Value) {
        for (k, v) in usage.as_object().into_iter().flatten().filter(|(_, v)| !v.is_null()) {
            self.usage.insert(k.clone(), v.clone());
        }
    }
    fn turn(&mut self, stop: String) -> News {
        self.open = false;
        News::Turn { stop, usage: Value::Object(std::mem::take(&mut self.usage)) }
    }
    fn piece(&mut self, e: &Value) -> Vec<News> {
        let text = |v: &Value| v.as_str().unwrap_or_default().to_string();
        match e["type"].as_str() {
            Some("message_start") => {
                let m = &e["message"];
                self.count(&m["usage"]);
                self.whole = false;
                self.flowing.push(word(m, "id"));
                vec![News::Message { id: word(m, "id") }]
            }
            Some("content_block_start") => match e["content_block"]["type"].as_str() {
                Some("tool_use") => vec![News::Busy { tool: bare(&word(&e["content_block"], "name")).into() }],
                Some("thinking") => vec![News::Busy { tool: String::new() }],
                _ => vec![],
            },
            Some("content_block_delta") => match e["delta"]["type"].as_str() {
                Some("text_delta") => vec![News::Text { text: text(&e["delta"]["text"]) }],
                Some("thinking_delta") => vec![News::Thought { text: text(&e["delta"]["thinking"]) }],
                _ => vec![],
            },
            Some("message_delta") => {
                self.count(&e["usage"]);
                vec![self.turn(word(&e["delta"], "stop_reason"))]
            }
            _ => vec![],
        }
    }
    fn whole(&mut self, v: &Value) -> Vec<News> {
        if !v["parent_tool_use_id"].is_null() {
            return vec![];
        }
        // An answer of the program itself, in place of the model's: the result says the same.
        if let Some(kind) = v["error"].as_str() {
            self.kind = kind.chars().take(60).collect();
            return vec![];
        }
        let m = &v["message"];
        let flowed = self.flowing.contains(&word(m, "id"));
        self.whole = !flowed;
        let mut all = vec![];
        for b in m["content"].as_array().into_iter().flatten() {
            match b["type"].as_str() {
                Some("text") if !flowed => all.push(News::Text { text: b["text"].as_str().unwrap_or_default().into() }),
                Some("tool_use") => {
                    self.open = true;
                    all.push(News::Call { id: word(b, "id"), name: bare(&word(b, "name")).into(), args: b["input"].to_string() });
                }
                _ => {}
            }
        }
        all
    }
}
/// Small helpers may have had a word too: the model that read the most is the one that answered.
fn room_of(models: &Value) -> Option<u64> {
    let read = |m: &Value| ["inputTokens", "cacheReadInputTokens", "cacheCreationInputTokens"].iter().filter_map(|k| m[k].as_u64()).sum::<u64>();
    models.as_object()?.values().max_by_key(|m| read(m))?["contextWindow"].as_u64().filter(|n| *n > 0)
}
/// mcp__kroak__computer_run is computer_run to the app.
fn bare(name: &str) -> &str {
    name.strip_prefix("mcp__").and_then(|n| n.strip_prefix(SERVER)).and_then(|n| n.strip_prefix("__")).unwrap_or(name)
}

/// What it asks the app for, and how that is answered.
struct Server<'a> {
    tools: &'a [Tool],
    /// Tools it waits for, and results that were here before it asked.
    waiting: HashMap<String, (Value, Value)>,
    given: HashMap<String, (String, bool)>,
}
fn reply(request: &Value, id: &Value, result: Value) -> Value {
    let message = if id.is_null() { json!({ "jsonrpc": "2.0", "result": {}, "id": 0 }) } else { json!({ "jsonrpc": "2.0", "id": id, "result": result }) };
    json!({ "type": "control_response", "response": { "subtype": "success", "request_id": request, "response": { "mcp_response": message } } })
}
fn result((text, failed): (String, bool)) -> Value {
    json!({ "content": [{ "type": "text", "text": text }], "isError": failed })
}
impl Server<'_> {
    /// None: the answer comes later.
    fn asked(&mut self, v: &Value) -> Option<Value> {
        let (request, r) = (&v["request_id"], &v["request"]);
        let m = &r["message"];
        if r["subtype"] != "mcp_message" || r["server_name"] != SERVER {
            return Some(json!({ "type": "control_response", "response": { "subtype": "error", "request_id": request, "error": "The app doesn’t offer this." } }));
        }
        let answer = match m["method"].as_str() {
            Some("initialize") => json!({ "protocolVersion": m["params"]["protocolVersion"], "capabilities": { "tools": {} }, "serverInfo": { "name": SERVER, "version": env!("CARGO_PKG_VERSION") } }),
            Some("tools/list") => json!({ "tools": self.tools.iter().map(|t| json!({ "name": t.name, "description": t.description, "inputSchema": t.input_schema })).collect::<Vec<_>>() }),
            Some("tools/call") => {
                let Some(call) = m["params"]["_meta"]["claudecode/toolUseId"].as_str() else {
                    return Some(reply(request, &m["id"], result(("This Claude Code is too old to use tools here. Tell the person to update it.".into(), true))));
                };
                match self.given.remove(call) {
                    Some(r) => result(r),
                    None => {
                        self.waiting.insert(call.into(), (request.clone(), m["id"].clone()));
                        return None;
                    }
                }
            }
            _ => json!({}),
        };
        Some(reply(request, &m["id"], answer))
    }
    fn gives(&mut self, (call, output, failed): Given) -> Option<Value> {
        match self.waiting.remove(&call) {
            Some((request, id)) => Some(reply(&request, &id, result((output, failed)))),
            None => {
                self.given.insert(call, (output, failed));
                None
            }
        }
    }
}

const EFFORTS: [&str; 5] = ["low", "medium", "high", "xhigh", "max"];
const MEDIA: [&str; 4] = ["image/png", "image/jpeg", "image/webp", "image/gif"];

async fn answer(at: &Path, room: &Path, ask: Ask, mut given: mpsc::UnboundedReceiver<Given>, on: &Channel<News>) -> Result<(), String> {
    if !is_model(&ask.model) || ask.effort.as_deref().is_some_and(|e| !EFFORTS.contains(&e)) || ask.pictures.iter().any(|p| !MEDIA.contains(&p.media.as_str())) {
        return Err("That model isn’t available right now. Pick another one.".into());
    }
    let mut more = vec!["--model", &ask.model, "--thinking-display", "summarized"];
    if let Some(e) = &ask.effort {
        more.extend(["--effort", e]);
    }
    let (mut talk, hello) = Talk::open(at, room, &more, &ask.system, !ask.tools.is_empty())?;
    talk.say(&hello).await?;
    let mut ear = Ear::default();
    let mut server = Server { tools: &ask.tools, waiting: HashMap::new(), given: HashMap::new() };
    let mut begun = false;
    loop {
        let v = tokio::select! {
            v = talk.hear() => v,
            Some(g) = given.recv() => {
                if let Some(line) = server.gives(g) {
                    talk.say(&line).await?;
                }
                continue;
            }
        };
        let Some(v) = v else {
            return Err(if begun { "Claude Code broke off." } else { "Claude Code ended before it said anything." }.into());
        };
        if let Some(r) = started(&v) {
            r?;
            begun = true;
            let pictures = ask.pictures.iter().map(|p| json!({ "type": "image", "source": { "type": "base64", "media_type": p.media, "data": p.data } }));
            let content: Vec<Value> = std::iter::once(json!({ "type": "text", "text": ask.text })).chain(pictures).collect();
            talk.say(&json!({ "type": "user", "message": { "role": "user", "content": content }, "parent_tool_use_id": null, "session_id": "" })).await?;
            continue;
        }
        if v["type"] == "control_request" {
            let calls = v["request"]["message"]["method"] == "tools/call";
            // The one that came whole has no end of its own.
            if calls && ear.whole && ear.open {
                on.send(ear.turn("tool_use".into())).map_err(|e| e.to_string())?;
            }
            if let Some(line) = server.asked(&v) {
                talk.say(&line).await?;
            }
            continue;
        }
        for n in ear.news(&v) {
            let over = matches!(n, News::End { .. });
            // Nobody listens any more: the page was loaded anew.
            on.send(n).map_err(|e| e.to_string())?;
            if over {
                talk.leave().await;
                return Ok(());
            }
        }
    }
}

/// One whole answer, with all the tools it takes on the way.
#[tauri::command]
pub async fn claude_ask(app: AppHandle, claude: State<'_, Claude>, id: u32, ask: Ask, on: Channel<News>) -> Result<(), String> {
    let at = find(&claude).await.ok_or(GONE)?;
    let room = room(&app)?;
    let stop = Arc::new(Notify::new());
    let (give, given) = mpsc::unbounded_channel();
    claude.answers.lock().unwrap().insert(id, (stop.clone(), give));
    let end = tokio::select! {
        end = answer(&at, &room, ask, given, &on) => end,
        _ = stop.notified() => Err("Stopped.".into()),
        _ = tokio::time::sleep(LONGEST) => Err("Time is up for one answer. Ask for it in smaller parts.".into()),
    };
    claude.answers.lock().unwrap().remove(&id);
    end
}
#[tauri::command]
pub fn claude_result(claude: State<'_, Claude>, id: u32, call: String, output: String, failed: bool) {
    if let Some((_, give)) = claude.answers.lock().unwrap().get(&id) {
        let _ = give.send((call, output, failed));
    }
}
#[tauri::command]
pub fn claude_stop(claude: State<'_, Claude>, id: u32) {
    if let Some((stop, _)) = claude.answers.lock().unwrap().get(&id) {
        stop.notify_one();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn piece(e: Value) -> Value {
        json!({ "type": "stream_event", "event": e, "parent_tool_use_id": null })
    }
    #[test]
    fn reads_an_answer() {
        let mut ear = Ear::default();
        let mut all = vec![];
        for v in [
            piece(json!({ "type": "message_start", "message": { "id": "m1", "usage": { "input_tokens": 5, "output_tokens": 1 } } })),
            piece(json!({ "type": "content_block_delta", "delta": { "type": "thinking_delta", "thinking": "Hm" } })),
            piece(json!({ "type": "content_block_delta", "delta": { "type": "text_delta", "text": "I look" } })),
            json!({ "type": "assistant", "message": { "id": "m1", "content": [{ "type": "text", "text": "I look" }] } }),
            json!({ "type": "assistant", "message": { "id": "m1", "content": [{ "type": "tool_use", "id": "t1", "name": "mcp__kroak__computer_list", "input": {} }] } }),
            piece(json!({ "type": "message_delta", "delta": { "stop_reason": "tool_use" }, "usage": { "output_tokens": 9 } })),
            json!({ "type": "assistant", "error": "rate_limit", "message": { "id": "x", "content": [{ "type": "text", "text": "You’ve hit your limit" }] } }),
            json!({ "type": "result", "subtype": "success", "is_error": true, "api_error_status": 429, "result": "You’ve hit your limit" }),
        ] {
            all.extend(ear.news(&v));
        }
        assert_eq!(
            all,
            [
                News::Message { id: "m1".into() },
                News::Thought { text: "Hm".into() },
                News::Text { text: "I look".into() },
                News::Call { id: "t1".into(), name: "computer_list".into(), args: "{}".into() },
                News::Turn { stop: "tool_use".into(), usage: json!({ "input_tokens": 5, "output_tokens": 9 }) },
                News::End { failed: true, kind: "rate_limit".into(), status: Some(429), said: "You’ve hit your limit".into(), stop: String::new(), room: None },
            ]
        );
    }
    #[test]
    fn gives_results_whoever_is_first() {
        let call = |n: u32| json!({ "request_id": format!("r{n}"), "request": { "subtype": "mcp_message", "server_name": "kroak", "message": { "method": "tools/call", "id": n, "params": { "name": "x", "_meta": { "claudecode/toolUseId": format!("t{n}") } } } } });
        let mut s = Server { tools: &[], waiting: HashMap::new(), given: HashMap::new() };
        assert!(s.asked(&call(1)).is_none());
        assert!(s.gives(("t2".into(), "two".into(), false)).is_none());
        let text = |v: Option<Value>| v.unwrap()["response"]["response"]["mcp_response"]["result"]["content"][0]["text"].clone();
        assert_eq!(text(s.gives(("t1".into(), "one".into(), false))), "one");
        assert_eq!(text(s.asked(&call(2))), "two");
        // Other servers and other wishes are none of ours.
        assert_eq!(s.asked(&json!({ "request_id": "r9", "request": { "subtype": "can_use_tool" } })).unwrap()["response"]["subtype"], "error");
    }
    #[test]
    fn reads_the_limits_of_a_plan() {
        let window = |used: f64| json!({ "utilization": used, "resets_at": "2027-01-02T10:00:00Z" });
        let share = |of: &str, used: f64| Share { of: of.into(), used, resets: "2027-01-02T10:00:00Z".into() };
        let all = json!({ "five_hour": window(34.0), "seven_day": window(104.0), "seven_day_opus": null, "model_scoped": [{ "display_name": "Fable", "utilization": 50, "resets_at": "2027-01-02T10:00:00Z" }, { "display_name": "New", "utilization": null }] });
        assert_eq!(shares(&all), [share("hours", 34.0), share("week", 100.0), share("Fable", 50.0)]);
        assert_eq!(shares(&Value::Null), []);
        let used = json!({ "claude-haiku-5-5": { "inputTokens": 90, "contextWindow": 200000 }, "claude-opus-5-6": { "inputTokens": 2, "cacheReadInputTokens": 900, "contextWindow": 1000000 } });
        assert_eq!((room_of(&used), room_of(&json!({})), room_of(&Value::Null)), (Some(1_000_000), None, None));
    }
    #[test]
    fn takes_only_names_of_models() {
        assert!(is_model("opus") && is_model("claude-opus-5-6[1m]"));
        assert!(!is_model("--dangerously-skip-permissions") && !is_model("a b") && !is_model("a\"b") && !is_model(""));
    }
}
