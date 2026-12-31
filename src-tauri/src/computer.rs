//! What the AI may do on this computer: run commands, read, search and change files, open things. All of it is off until
//! somebody switches it on, and every step is judged here, not in the page: it goes ahead, waits for a yes, or is refused.

use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use serde::{Deserialize, Serialize};
use tauri::{State, WebviewWindow, ipc::Channel};
use tokio::sync::{Notify, oneshot};

use crate::shell;

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Debug, Default)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    #[default]
    Off,
    /// Looks around in its folder, and asks before everything else.
    Ask,
    /// Changes files in its folder too, and asks before the rest.
    Edit,
    /// Doesn't ask. Lasts until the app is closed.
    Free,
}

#[derive(Serialize, Deserialize, Default)]
struct Kept {
    #[serde(default)]
    mode: Mode,
    folder: Option<PathBuf>,
}

/// What a step does, as far as leave is concerned.
#[derive(Clone, Copy, PartialEq, Debug)]
enum Act {
    Run,
    Look,
    Change,
    Open,
}
#[derive(PartialEq, Debug)]
enum Verdict {
    Go,
    Ask,
    No,
}
fn judge(mode: Mode, act: Act, inside: bool, private: bool, allowed: bool) -> Verdict {
    match (mode, act) {
        (Mode::Off, _) => Verdict::No,
        // Where passwords and keys lie it asks each time, whatever was allowed before.
        _ if private => Verdict::Ask,
        (Mode::Free, _) => Verdict::Go,
        _ if allowed => Verdict::Go,
        (_, Act::Look) if inside => Verdict::Go,
        (Mode::Edit, Act::Change) if inside => Verdict::Go,
        _ => Verdict::Ask,
    }
}

pub struct Computer {
    file: PathBuf,
    data: PathBuf,
    kept: Mutex<Kept>,
    /// Allowed until the app is closed. Commands have no place of their own.
    allowed: Mutex<Vec<(Act, Option<PathBuf>)>>,
    waiting: Mutex<HashMap<u32, oneshot::Sender<Answer>>>,
    running: Mutex<HashMap<u32, Arc<Notify>>>,
    /// One question at a time: the answer to it may settle the next one.
    asking: tokio::sync::Mutex<()>,
}

impl Computer {
    pub fn new(data: PathBuf) -> Self {
        let file = data.join("computer.json");
        let mut kept: Kept = fs::read(&file).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        if kept.mode == Mode::Free {
            kept.mode = Mode::Ask;
        }
        Self { file, data, kept: Mutex::new(kept), allowed: Mutex::default(), waiting: Mutex::default(), running: Mutex::default(), asking: tokio::sync::Mutex::default() }
    }
    fn folder(&self) -> Result<PathBuf, String> {
        let own = self.kept.lock().unwrap().folder.clone();
        let folder = match own.filter(|f| f.is_dir()) {
            Some(f) => f,
            None => {
                let f = home()?.join("Kroak Code");
                fs::create_dir_all(&f).map_err(|e| format!("Couldn’t make the work folder: {e}"))?;
                f
            }
        };
        dunce::canonicalize(&folder).map_err(|e| format!("Couldn’t open the work folder: {e}"))
    }
    fn change(&self, f: impl FnOnce(&mut Kept)) -> Result<Now, String> {
        {
            let mut kept = self.kept.lock().unwrap();
            f(&mut kept);
            fs::create_dir_all(&self.data).and_then(|_| fs::write(&self.file, serde_json::to_vec(&*kept).unwrap_or_default())).map_err(|e| format!("Couldn’t save it: {e}"))?;
        }
        self.allowed.lock().unwrap().clear();
        self.now()
    }
    fn now(&self) -> Result<Now, String> {
        let mode = self.kept.lock().unwrap().mode;
        let allowed = self.allowed.lock().unwrap().iter().map(|(act, at)| Allowed { act: name(*act), at: at.as_ref().map(|p| p.display().to_string()) }).collect();
        // The folder is made only once it is needed.
        let folder = if mode == Mode::Off { self.kept.lock().unwrap().folder.clone().unwrap_or(home()?.join("Kroak Code")) } else { self.folder()? };
        Ok(Now { mode, folder: folder.display().to_string(), shell: shell::NAME, allowed })
    }
    fn is_allowed(&self, act: Act, at: Option<&Path>) -> bool {
        self.allowed.lock().unwrap().iter().any(|(a, root)| *a == act && root.as_ref().is_none_or(|r| at.is_some_and(|p| p.starts_with(r))))
    }
    /// The app's own things, and the places where others keep passwords and keys.
    fn is_private(&self, p: &Path) -> bool {
        p.starts_with(dunce::canonicalize(&self.data).as_deref().unwrap_or(&self.data)) || is_private(p)
    }
}

fn home() -> Result<PathBuf, String> {
    dirs::home_dir().ok_or("There is no home folder.".into())
}
const fn name(act: Act) -> &'static str {
    match act {
        Act::Run => "run",
        Act::Look => "look",
        Act::Change => "change",
        Act::Open => "open",
    }
}

fn is_private(p: &Path) -> bool {
    const PARTS: &[&str] = &[
        ".ssh", ".gnupg", ".aws", ".azure", ".kube", ".docker", ".netrc", "_netrc", ".npmrc", ".pypirc", ".git-credentials", ".password-store", "gcloud", "keychains", "keyrings", "credentials", "cookies", "login data",
        "logins.json", "key4.db", "user data", "firefox", "1password", "bitwarden", "keepass", ".bash_history", ".zsh_history", "consolehost_history.txt",
    ];
    let parts: Vec<String> = p.components().map(|c| c.as_os_str().to_string_lossy().to_lowercase()).collect();
    // GitHub's own program, and where Windows keeps what programs trust to it.
    if parts.windows(2).any(|w| matches!((w[0].as_str(), w[1].as_str()), (".config", "gh") | ("microsoft", "protect" | "vault" | "crypto"))) {
        return true;
    }
    parts.iter().any(|c| {
        PARTS.contains(&c.as_str()) || (c.starts_with(".env") && !c.contains("example")) || [".pem", ".key", ".p12", ".pfx", ".kdbx", ".keychain-db"].iter().any(|e| c.ends_with(e)) || c.starts_with("id_rsa") || c.starts_with("id_ed25519")
    })
}

/// A path as the model writes it becomes the place it really is: without "..", and behind every link.
fn settle(folder: &Path, said: &str) -> Result<PathBuf, String> {
    let said = said.trim();
    if said.contains('\0') || hidden(said) {
        return Err("This path holds characters that can’t be seen.".into());
    }
    // Windows would sign in to that other computer.
    if cfg!(windows) && (said.starts_with(r"\\") || said.starts_with("//")) {
        return Err("Only files of this computer can be used.".into());
    }
    let long = match said.strip_prefix('~') {
        Some(rest) if rest.is_empty() || rest.starts_with(['/', '\\']) => home()?.join(rest.trim_start_matches(['/', '\\'])),
        _ => folder.join(said),
    };
    let mut plain = PathBuf::new();
    for c in long.components() {
        match c {
            std::path::Component::CurDir => {}
            std::path::Component::ParentDir => {
                plain.pop();
            }
            c => plain.push(c),
        }
    }
    // The part that exists is followed to where it leads; the rest is still to be made.
    let mut rest = Vec::new();
    let mut there = plain.as_path();
    loop {
        if let Ok(real) = dunce::canonicalize(there) {
            return Ok(rest.iter().rev().fold(real, |p, n| p.join(n)));
        }
        // A link that leads nowhere: writing to it would make a file somewhere else.
        if fs::symlink_metadata(there).is_ok() {
            return Err("This link leads nowhere.".into());
        }
        let (Some(up), Some(name)) = (there.parent(), there.file_name()) else { return Err("There is no such place.".into()) };
        rest.push(name.to_owned());
        there = up;
    }
}
/// Characters that make a text look like another one: the person has to see what they agree to.
pub fn hidden(s: &str) -> bool {
    s.chars().any(|c| (c.is_control() && c != '\n' && c != '\t') || matches!(c, '\u{ad}' | '\u{200b}'..='\u{200f}' | '\u{2028}'..='\u{202e}' | '\u{2060}'..='\u{206f}' | '\u{feff}' | '\u{e0000}'..='\u{e007f}'))
}

#[derive(Serialize)]
pub struct Allowed {
    act: &'static str,
    at: Option<String>,
}
#[derive(Serialize)]
pub struct Now {
    mode: Mode,
    folder: String,
    shell: &'static str,
    allowed: Vec<Allowed>,
}
#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Answer {
    Once,
    /// Until the app is closed.
    On,
    No,
}

#[derive(Deserialize)]
pub struct FileOf {
    path: String,
    text: String,
}
#[derive(Deserialize)]
#[serde(tag = "do", rename_all = "lowercase")]
pub enum Call {
    Run { command: String, folder: Option<String>, seconds: Option<u64> },
    List { path: Option<String> },
    Read { path: String, from: Option<usize>, lines: Option<usize> },
    Find { folder: Option<String>, name: Option<String>, text: Option<String> },
    Write { path: String, text: String },
    Edit { path: String, find: String, replace: String },
    Open { what: String },
    /// The files of the project, into a folder of their own.
    Put { folder: String, files: Vec<FileOf> },
}

/// What the person is shown before they say yes.
#[derive(Serialize, Clone)]
pub struct Question {
    act: &'static str,
    what: String,
    folder: Option<String>,
    /// What stands there now, and what would.
    before: Option<String>,
    after: Option<String>,
    private: bool,
    /// What "until the app is closed" would cover. None: it has to be asked each time.
    covers: Option<String>,
}
#[derive(Serialize)]
pub struct Done {
    output: String,
    failed: bool,
}
const REFUSED: &str = "The owner said no to this. Don’t try to reach the same thing another way: go on without it, or ask what they would like instead.";

/// Takes its call off the lists, however it ends.
struct Entry<'a>(&'a Computer, u32);
impl Drop for Entry<'_> {
    fn drop(&mut self) {
        self.0.waiting.lock().unwrap().remove(&self.1);
        self.0.running.lock().unwrap().remove(&self.1);
    }
}

#[tauri::command]
pub async fn computer_do(window: WebviewWindow, computer: State<'_, Computer>, id: u32, call: Call, on: Channel<Question>) -> Result<Done, String> {
    let computer = computer.inner();
    let stop = Arc::new(Notify::new());
    computer.running.lock().unwrap().insert(id, stop.clone());
    let _entry = Entry(computer, id);
    let asked = |q: Question| {
        let (yes, answer) = oneshot::channel();
        computer.waiting.lock().unwrap().insert(id, yes);
        if !window.is_focused().unwrap_or(true) {
            let _ = window.request_user_attention(Some(tauri::UserAttentionType::Informational));
        }
        let sent = on.send(q).is_ok();
        async move { if sent { answer.await.unwrap_or(Answer::No) } else { Answer::No } }
    };
    tokio::select! {
        done = work(computer, call, asked) => done,
        _ = stop.notified() => Err("Stopped.".into()),
    }
}
#[tauri::command]
pub fn computer_answer(computer: State<'_, Computer>, id: u32, answer: Answer) {
    if let Some(yes) = computer.waiting.lock().unwrap().remove(&id) {
        let _ = yes.send(answer);
    }
}
#[tauri::command]
pub fn computer_stop(computer: State<'_, Computer>, id: u32) {
    if let Some(stop) = computer.running.lock().unwrap().get(&id) {
        stop.notify_one();
    }
}
#[tauri::command]
pub fn computer_now(computer: State<'_, Computer>) -> Result<Now, String> {
    computer.now()
}
#[tauri::command]
pub fn computer_mode(computer: State<'_, Computer>, mode: Mode) -> Result<Now, String> {
    if mode == Mode::Off {
        // Off means now.
        computer.running.lock().unwrap().values().for_each(|s| s.notify_one());
    }
    computer.change(|k| k.mode = mode)
}
/// Takes back what was allowed until the app is closed.
#[tauri::command]
pub fn computer_forget(computer: State<'_, Computer>) -> Result<Now, String> {
    computer.allowed.lock().unwrap().clear();
    computer.now()
}
/// The folder comes from the window of the system, so that the page can't name one.
#[tauri::command]
pub async fn computer_folder(computer: State<'_, Computer>) -> Result<Now, String> {
    let mut ask = rfd::AsyncFileDialog::new();
    if let Ok(f) = computer.folder() {
        ask = ask.set_directory(f);
    }
    let Some(chosen) = ask.pick_folder().await else { return computer.now() };
    let chosen = dunce::canonicalize(chosen.path()).map_err(|e| format!("Couldn’t open this folder: {e}"))?;
    if too_wide(&chosen) {
        return Err("That would be everything you have. Pick a folder in it.".into());
    }
    computer.change(|k| k.folder = Some(chosen))
}
fn too_wide(p: &Path) -> bool {
    p.parent().is_none() || home().ok().and_then(|h| dunce::canonicalize(h).ok()).is_some_and(|h| h.starts_with(p))
}

/// Judges a step, and asks where that is called for.
async fn leave<F: Future<Output = Answer>>(computer: &Computer, act: Act, at: Option<&Path>, asked: &impl Fn(Question) -> F, question: impl FnOnce() -> Question) -> Result<bool, String> {
    let folder = computer.folder()?;
    let inside = at.is_some_and(|p| p.starts_with(&folder));
    let private = at.is_some_and(|p| computer.is_private(p));
    let verdict = || judge(computer.kept.lock().unwrap().mode, act, inside, private, computer.is_allowed(act, at));
    if verdict() == Verdict::Go {
        return Ok(true);
    }
    let _turn = computer.asking.lock().await;
    match verdict() {
        Verdict::Go => return Ok(true),
        Verdict::No => return Err("The owner hasn’t given access to this computer.".into()),
        Verdict::Ask => {}
    }
    let covers = match (act, at) {
        _ if private => None,
        (Act::Run, _) => Some(None),
        (Act::Open, _) | (_, None) => None,
        (_, Some(_)) if inside => Some(Some(folder)),
        (_, Some(p)) => Some(if p.is_dir() { Some(p.to_owned()) } else { p.parent().map(Path::to_owned) }).filter(|r| r.as_deref().is_some_and(|r| !too_wide(r))),
    };
    let answer = asked(Question { private, covers: covers.as_ref().map(|c| c.as_ref().map_or(String::new(), |p| p.display().to_string())), ..question() }).await;
    // It may have been switched off while the question stood there.
    if computer.kept.lock().unwrap().mode == Mode::Off {
        return Ok(false);
    }
    if let (Answer::On, Some(root)) = (&answer, covers) {
        computer.allowed.lock().unwrap().push((act, root));
    }
    Ok(answer != Answer::No)
}
fn question(act: Act, what: String) -> Question {
    Question { act: name(act), what, folder: None, before: None, after: None, private: false, covers: None }
}
/// Enough to judge a change by; nobody reads a whole file in a question.
fn some(s: &str) -> String {
    const MOST: usize = 6000;
    if s.chars().count() <= MOST { s.into() } else { s.chars().take(MOST).chain("\n…".chars()).collect() }
}

async fn work<F: Future<Output = Answer>>(computer: &Computer, call: Call, asked: impl Fn(Question) -> F) -> Result<Done, String> {
    let folder = computer.folder()?;
    let no = || Ok(Done { output: REFUSED.into(), failed: true });
    let fine = |output: String| Ok(Done { output, failed: false });
    match call {
        Call::Run { command, folder: place, seconds } => {
            let command = command.replace("\r\n", "\n").trim().to_owned();
            if command.is_empty() || command.len() > 8000 {
                return Err("A command has 1 to 8000 characters. Write a longer one into a script first.".into());
            }
            if hidden(&command) {
                return Err("This command holds characters that can’t be seen. Send it without them.".into());
            }
            let at = settle(&folder, place.as_deref().unwrap_or("."))?;
            if !at.is_dir() {
                return Err(format!("There is no folder {}.", at.display()));
            }
            let q = || Question { folder: Some(at.display().to_string()), ..question(Act::Run, command.clone()) };
            if !leave(computer, Act::Run, None, &asked, q).await? {
                return no();
            }
            let (output, failed) = shell::run(&command, &at, Duration::from_secs(seconds.unwrap_or(120).clamp(1, 900))).await?;
            Ok(Done { output, failed })
        }
        Call::List { path } => {
            let at = settle(&folder, path.as_deref().unwrap_or("."))?;
            if !leave(computer, Act::Look, Some(&at), &asked, || question(Act::Look, at.display().to_string())).await? {
                return no();
            }
            fine(aside(move || list(&at)).await?)
        }
        Call::Read { path, from, lines } => {
            let at = settle(&folder, &path)?;
            if !leave(computer, Act::Look, Some(&at), &asked, || question(Act::Look, at.display().to_string())).await? {
                return no();
            }
            fine(aside(move || read(&at, from.unwrap_or(1).max(1), lines.unwrap_or(2000).max(1))).await?)
        }
        Call::Find { folder: place, name, text } => {
            let (name, text) = (name.unwrap_or_default().to_lowercase(), text.unwrap_or_default().to_lowercase());
            if name.is_empty() && text.is_empty() {
                return Err("Say what to look for: name, text or both.".into());
            }
            let at = settle(&folder, place.as_deref().unwrap_or("."))?;
            if !leave(computer, Act::Look, Some(&at), &asked, || question(Act::Look, at.display().to_string())).await? {
                return no();
            }
            fine(aside(move || find(&at, &name, &text)).await?)
        }
        Call::Write { path, text } => {
            let at = settle(&folder, &path)?;
            if at.is_dir() {
                return Err("That is a folder.".into());
            }
            let q = || Question { before: at.exists().then(|| text_of(&at).map_or("(no text file)".into(), |s| some(&s))), after: Some(some(&text)), ..question(Act::Change, at.display().to_string()) };
            if !leave(computer, Act::Change, Some(&at), &asked, q).await? {
                return no();
            }
            put(&at, &text)?;
            fine(format!("Written: {}, {} lines.", at.display(), text.lines().count()))
        }
        Call::Edit { path, find, replace } => {
            let at = settle(&folder, &path)?;
            // What it finds there is told to the model, so a private file is asked for first.
            let look = || question(Act::Look, at.display().to_string());
            if !leave(computer, Act::Look, Some(&at), &asked, look).await? {
                return no();
            }
            let new = edited(&text_of(&at)?, &find, &replace)?;
            let q = || Question { before: Some(some(&find)), after: Some(some(&replace)), ..question(Act::Change, at.display().to_string()) };
            if !leave(computer, Act::Change, Some(&at), &asked, q).await? {
                return no();
            }
            put(&at, &new)?;
            fine(format!("Changed: {}.", at.display()))
        }
        Call::Open { what } => {
            let link = url::Url::parse(what.trim()).ok().filter(|u| matches!(u.scheme(), "https" | "http"));
            let at = if link.is_some() { None } else { Some(settle(&folder, &what)?) };
            let shown = link.as_ref().map_or_else(|| at.as_ref().unwrap().display().to_string(), |u| u.to_string());
            if at.as_ref().is_some_and(|p| !p.exists()) {
                return Err(format!("There is nothing at {shown}."));
            }
            if !leave(computer, Act::Open, at.as_deref(), &asked, || question(Act::Open, shown.clone())).await? {
                return no();
            }
            open::that_detached(&shown).map_err(|e| format!("Couldn’t open it: {e}"))?;
            fine(format!("Opened: {shown}"))
        }
        Call::Put { folder: place, files } => {
            let to = settle(&folder, &place)?;
            let mut all = Vec::new();
            for f in files {
                let at = settle(&to, &f.path)?;
                if !at.starts_with(&to) || at == to {
                    return Err(format!("{} would lie outside the folder.", f.path));
                }
                all.push((at, f.text));
            }
            let (mut new, mut other) = (0, Vec::new());
            all.retain(|(at, text)| match fs::read(at) {
                Ok(now) if now == text.as_bytes() => false,
                Ok(_) => {
                    other.push(at.strip_prefix(&to).unwrap_or(at).display().to_string());
                    true
                }
                Err(_) => {
                    new += 1;
                    true
                }
            });
            if all.is_empty() {
                return fine(format!("The project lies in {} already, nothing to change.", to.display()));
            }
            let names = all.iter().map(|(p, _)| p.strip_prefix(&to).unwrap_or(p).display().to_string()).map(|n| if other.contains(&n) { format!("{n} (written over)") } else { n }).collect::<Vec<_>>().join("\n");
            let q = || Question { after: Some(names), ..question(Act::Change, to.display().to_string()) };
            if !leave(computer, Act::Change, Some(&to), &asked, q).await? {
                return no();
            }
            for (at, text) in &all {
                put(at, text)?;
            }
            fine(format!("The project lies in {}: {new} new files, {} written over.", to.display(), other.len()))
        }
    }
}
/// Disks can be slow; the rest of the app doesn't wait for them.
async fn aside(f: impl FnOnce() -> Result<String, String> + Send + 'static) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|_| "It didn’t work.")?
}

// ---------- files ----------

const MOST_BYTES: u64 = 20_000_000;
const MOST_TEXT: usize = 40_000;

fn put(at: &Path, text: &str) -> Result<(), String> {
    if let Some(up) = at.parent() {
        fs::create_dir_all(up).map_err(|e| format!("Couldn’t make the folder: {e}"))?;
    }
    fs::write(at, text).map_err(|e| format!("Couldn’t write it: {e}"))
}
fn text_of(at: &Path) -> Result<String, String> {
    let about = fs::metadata(at).map_err(|e| format!("Couldn’t open {}: {e}", at.display()))?;
    if about.is_dir() {
        return Err("That is a folder: list it.".into());
    }
    if !about.is_file() || about.len() > MOST_BYTES {
        return Err("This file is too large to read, or no plain file.".into());
    }
    let bytes = fs::read(at).map_err(|e| format!("Couldn’t read it: {e}"))?;
    if bytes[..bytes.len().min(8000)].contains(&0) {
        return Err(format!("This isn’t a text file. It has {} bytes.", bytes.len()));
    }
    String::from_utf8(bytes).map_err(|_| "This file isn’t written in UTF-8.".into())
}
fn edited(text: &str, find: &str, replace: &str) -> Result<String, String> {
    // The model writes line ends the short way, a file from Windows has the long one.
    let long = text.contains("\r\n") && !find.contains("\r\n");
    let [find, replace] = [find, replace].map(|s| if long { s.replace('\n', "\r\n") } else { s.to_owned() });
    match if find.is_empty() { 0 } else { text.matches(&find).count() } {
        1 => Ok(text.replacen(&find, &replace, 1)),
        0 => Err("The text to replace isn’t in the file. Read it again and copy the lines exactly.".into()),
        n => Err(format!("The text to replace stands there {n} times. Take more lines around it.")),
    }
}
fn read(at: &Path, from: usize, lines: usize) -> Result<String, String> {
    let text = text_of(at)?;
    let all = text.lines().count();
    let mut out = String::new();
    let mut last = from - 1;
    for l in text.lines().skip(from - 1).take(lines) {
        if out.len() + l.len() > MOST_TEXT {
            if last < from {
                out.extend(l.chars().take(MOST_TEXT / 4));
                out.push_str("… (this line goes on)\n");
                last += 1;
            }
            break;
        }
        out.push_str(l);
        out.push('\n');
        last += 1;
    }
    Ok(if from == 1 && last >= all { out } else { format!("(lines {from} to {last} of {all})\n{out}") })
}
fn list(at: &Path) -> Result<String, String> {
    let mut all: Vec<(bool, String, u64)> = fs::read_dir(at)
        .map_err(|e| format!("Couldn’t open {}: {e}", at.display()))?
        .flatten()
        .map(|e| {
            let about = e.metadata().ok();
            (!about.as_ref().is_some_and(|m| m.is_dir()), e.file_name().to_string_lossy().into_owned(), about.map_or(0, |m| m.len()))
        })
        .collect();
    all.sort();
    let mut out = format!("{}\n", at.display());
    for (file, name, size) in all.iter().take(400) {
        out += &if *file { format!("{name}  {size} B\n") } else { format!("{name}/\n") };
    }
    if all.len() > 400 {
        out += &format!("… and {} more\n", all.len() - 400);
    }
    Ok(if all.is_empty() { out + "(empty)" } else { out })
}
/// Folders full of what others made: a search in them finds everything but what was meant.
const SKIP: &[&str] = &["node_modules", ".git", "target", "dist", "build", ".next", ".cache", "__pycache__", ".venv", "venv", "library", "appdata", "$recycle.bin"];
fn find(at: &Path, name: &str, text: &str) -> Result<String, String> {
    let until = Instant::now() + Duration::from_secs(12);
    let (mut todo, mut out, mut seen, mut whole) = (vec![at.to_owned()], Vec::new(), 0, true);
    'all: while let Some(dir) = todo.pop() {
        for e in fs::read_dir(&dir).into_iter().flatten().flatten() {
            seen += 1;
            if out.len() >= 150 || seen > 200_000 || Instant::now() > until {
                whole = false;
                break 'all;
            }
            let (Ok(kind), path) = (e.file_type(), e.path()) else { continue };
            let own = e.file_name().to_string_lossy().to_lowercase();
            let short = path.strip_prefix(at).unwrap_or(&path).display();
            let fits = like(&own, name);
            if kind.is_dir() {
                if !SKIP.contains(&own.as_str()) {
                    if fits && text.is_empty() {
                        out.push(format!("{short}/"));
                    }
                    todo.push(path);
                }
            } else if kind.is_file() && fits {
                if text.is_empty() {
                    out.push(short.to_string());
                } else if !is_private(&path) && e.metadata().is_ok_and(|m| m.len() < 1_000_000) {
                    let Ok(body) = text_of(&path) else { continue };
                    for (n, l) in body.lines().enumerate().filter(|(_, l)| l.to_lowercase().contains(text)).take(20) {
                        out.push(format!("{short}:{}: {}", n + 1, l.trim().chars().take(200).collect::<String>()));
                    }
                }
            }
        }
    }
    if out.is_empty() {
        return Ok(if whole { "Nothing found.".into() } else { "Nothing found so far, and there is more than one search can go through. Take a smaller folder.".into() });
    }
    out.sort();
    if !whole {
        out.push("… and there may be more. Take a smaller folder or more exact words.".into());
    }
    Ok(out.join("\n"))
}
/// A part of the name, or a pattern with *.
fn like(name: &str, wanted: &str) -> bool {
    if !wanted.contains('*') {
        return name.contains(wanted);
    }
    let parts: Vec<&str> = wanted.split('*').collect();
    let (first, last) = (parts[0], parts[parts.len() - 1]);
    if !name.starts_with(first) || name.len() < first.len() + last.len() || !name.ends_with(last) {
        return false;
    }
    let mut rest = &name[first.len()..name.len() - last.len()];
    parts[1..parts.len() - 1].iter().all(|p| match rest.find(p) {
        Some(i) => {
            rest = &rest[i + p.len()..];
            true
        }
        None => false,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn place(name: &str) -> PathBuf {
        let p = std::env::temp_dir().join(format!("kroak-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&p);
        fs::create_dir_all(p.join("work")).unwrap();
        dunce::canonicalize(p).unwrap()
    }
    fn computer(at: &Path, mode: Mode) -> Computer {
        fs::create_dir_all(at.join("data")).unwrap();
        let c = Computer::new(at.join("data"));
        *c.kept.lock().unwrap() = Kept { mode, folder: Some(at.join("work")) };
        c
    }
    /// Does it, answers every question the same way, and tells what was asked.
    fn go(c: &Computer, answer: &'static str, call: serde_json::Value) -> (Result<Done, String>, Vec<Question>) {
        let asked = Mutex::new(Vec::new());
        let done = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap().block_on(work(c, serde_json::from_value(call).unwrap(), |q| {
            asked.lock().unwrap().push(q);
            async move { serde_json::from_str(&format!("{answer:?}")).unwrap() }
        }));
        (done, asked.into_inner().unwrap())
    }
    use serde_json::json;

    #[test]
    fn judges() {
        use Act::*;
        use Verdict::*;
        for act in [Run, Look, Change, Open] {
            assert_eq!(judge(Mode::Off, act, true, false, true), No);
            assert_eq!(judge(Mode::Free, act, false, false, false), Go);
            assert_eq!(judge(Mode::Free, act, true, true, true), Ask, "private places are asked for each time");
            assert_eq!(judge(Mode::Ask, act, false, false, false), Ask);
        }
        assert_eq!(judge(Mode::Ask, Look, true, false, false), Go);
        assert_eq!(judge(Mode::Ask, Change, true, false, false), Ask);
        assert_eq!(judge(Mode::Edit, Change, true, false, false), Go);
        assert_eq!(judge(Mode::Edit, Change, false, false, false), Ask);
        assert_eq!(judge(Mode::Edit, Run, true, false, false), Ask);
    }
    #[test]
    fn paths_go_where_they_lead() {
        let at = place("paths");
        let work = at.join("work");
        assert_eq!(settle(&work, "a/b.txt").unwrap(), work.join("a").join("b.txt"));
        assert_eq!(settle(&work, "../x").unwrap(), at.join("x"));
        assert_eq!(settle(&work, "a/../../x").unwrap(), at.join("x"));
        assert!(settle(&work, "a\u{202e}b").is_err());
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&at, work.join("out")).unwrap();
            assert_eq!(settle(&work, "out/new.txt").unwrap(), at.join("new.txt"), "a link doesn't hide the way out");
            std::os::unix::fs::symlink(at.join("nothing"), work.join("dead")).unwrap();
            assert!(settle(&work, "dead").is_err());
        }
        #[cfg(windows)]
        assert!(settle(&work, r"\\server\share\x").is_err());
        assert!(too_wide(&home().unwrap()) && too_wide(Path::new("/")) && !too_wide(&work));
        fs::remove_dir_all(at).unwrap();
    }
    #[test]
    fn knows_private_places() {
        for p in ["/home/a/.ssh/id_rsa", "/x/.env", "/x/.env.local", "/x/server.pem", "/Users/a/Library/Keychains/login.keychain-db"] {
            assert!(is_private(Path::new(p)), "{p}");
        }
        for p in ["/x/.env.example", "/x/src/keys.ts", "/x/environment.md"] {
            assert!(!is_private(Path::new(p)), "{p}");
        }
    }
    #[test]
    fn asks_and_keeps_to_the_answer() {
        let at = place("asks");
        let c = computer(&at, Mode::Ask);
        let write = json!({ "do": "write", "path": "a.txt", "text": "one\n" });
        let (done, asked) = go(&c, "no", write.clone());
        assert!(done.unwrap().failed && asked.len() == 1 && !at.join("work/a.txt").exists());
        assert!(go(&c, "once", write.clone()).0.is_ok() && at.join("work/a.txt").exists());
        assert_eq!(go(&c, "on", write.clone()).1.len(), 1, "a yes for once counts once");
        assert_eq!(go(&c, "no", write.clone()).1.len(), 0, "allowed until the app is closed");
        let (done, asked) = go(&c, "no", json!({ "do": "write", "path": "../b.txt", "text": "x" }));
        assert!(done.unwrap().failed && asked.len() == 1, "only for that folder");
        c.change(|k| k.mode = Mode::Edit).unwrap();
        assert_eq!(go(&c, "no", write).1.len(), 0);
        let (_, asked) = go(&c, "no", json!({ "do": "write", "path": ".env", "text": "x" }));
        assert!(asked[0].private && asked[0].covers.is_none());
        // Its own settings: with them it could allow itself everything.
        c.change(|k| k.mode = Mode::Free).unwrap();
        assert!(go(&c, "no", json!({ "do": "write", "path": "../data/computer.json", "text": "{}" })).1[0].private);
        assert_eq!(Computer::new(at.join("data")).kept.lock().unwrap().mode, Mode::Ask, "without questions only until the app is closed");
        c.change(|k| k.mode = Mode::Off).unwrap();
        assert!(go(&c, "on", json!({ "do": "list" })).0.is_err());
        fs::remove_dir_all(at).unwrap();
    }
    #[test]
    fn reads_finds_and_changes() {
        let at = place("files");
        let c = computer(&at, Mode::Edit);
        let say = |call| go(&c, "no", call).0.map(|d| d.output);
        fs::write(at.join("work/a.txt"), "one\r\ntwo\r\nthree\r\n").unwrap();
        fs::write(at.join("work/.env"), "SECRET=three").unwrap();
        say(json!({ "do": "edit", "path": "a.txt", "find": "one\ntwo", "replace": "1\n2" })).unwrap();
        assert_eq!(fs::read_to_string(at.join("work/a.txt")).unwrap(), "1\r\n2\r\nthree\r\n");
        assert!(say(json!({ "do": "edit", "path": "a.txt", "find": "four", "replace": "" })).is_err());
        assert_eq!(say(json!({ "do": "read", "path": "a.txt", "from": 2, "lines": 1 })).unwrap(), "(lines 2 to 2 of 3)\n2\n");
        assert_eq!(say(json!({ "do": "find", "text": "THREE" })).unwrap(), "a.txt:3: three", "what is private stays out of a search");
        assert!(say(json!({ "do": "find", "name": "*.txt" })).unwrap() == "a.txt" && like("abc.tsx", "a*c.*x") && !like("ab", "ab*b"));
        assert!(say(json!({ "do": "put", "folder": "p", "files": [{ "path": "src/x.js", "text": "1" }] })).unwrap().contains("1 new"));
        assert!(say(json!({ "do": "put", "folder": "p", "files": [{ "path": "../../x.js", "text": "1" }] })).is_err());
        fs::remove_dir_all(at).unwrap();
    }
    #[test]
    fn runs_commands() {
        let at = place("runs");
        let c = computer(&at, Mode::Free);
        let run = |command: &str, seconds: u64| go(&c, "no", json!({ "do": "run", "command": command, "seconds": seconds })).0.unwrap();
        let hello = run("echo 'zażółć gęślą'", 60);
        assert!(!hello.failed && hello.output.contains("zażółć gęślą"), "{}", hello.output);
        assert!(run("exit 3", 60).failed);
        let from = Instant::now();
        let slow = run(if cfg!(windows) { "Start-Process ping -ArgumentList '-n 60 127.0.0.1' -NoNewWindow; Start-Sleep 60" } else { "sleep 60 & sleep 60" }, 6);
        assert!(slow.failed && slow.output.contains("6 seconds") && from.elapsed() < Duration::from_secs(20), "{}", slow.output);
        assert!(go(&c, "no", json!({ "do": "run", "command": "echo a\u{200b}" })).0.is_err());
        fs::remove_dir_all(at).unwrap();
    }
}
