//! Runs one command of the system's own shell: PowerShell on Windows, the login shell on a Mac. It has no window and no
//! keyboard, a time limit, and nothing it started is left behind.

use std::{
    collections::VecDeque,
    path::Path,
    process::Stdio,
    sync::{Arc, Mutex},
    time::Duration,
};

use tokio::{
    io::{AsyncRead, AsyncReadExt},
    process::{Child, Command},
};

pub const NAME: &str = if cfg!(windows) { "PowerShell" } else if cfg!(target_os = "macos") { "zsh" } else { "bash" };

#[cfg(windows)]
fn command(text: &str) -> Command {
    use base64::{Engine, engine::general_purpose::STANDARD};
    // By its whole path: a file of that name in the work folder must not take its place.
    let root = std::env::var_os("SystemRoot").unwrap_or("C:\\Windows".into());
    let mut c = Command::new(Path::new(&root).join(r"System32\WindowsPowerShell\v1.0\powershell.exe"));
    let whole = format!("$ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=$OutputEncoding=[Text.UTF8Encoding]::new($false)\n{text}\n$ok = $?; if ($ok) {{ exit 0 }}; if ($LASTEXITCODE) {{ exit $LASTEXITCODE }}; exit 1");
    let wide: Vec<u8> = whole.encode_utf16().flat_map(u16::to_le_bytes).collect();
    c.args(["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "RemoteSigned", "-OutputFormat", "Text", "-EncodedCommand", &STANDARD.encode(wide)]);
    c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    c
}
#[cfg(not(windows))]
fn command(text: &str) -> Command {
    let mut c = Command::new(if cfg!(target_os = "macos") { "/bin/zsh" } else { "/bin/bash" });
    // As a login shell it knows where Homebrew and the like have put their programs.
    c.args(["-lc", text]).process_group(0);
    c
}

/// Everything the command has started. Letting go of it ends all of that.
pub struct Family {
    #[cfg(windows)]
    job: windows_sys::Win32::Foundation::HANDLE,
    #[cfg(not(windows))]
    group: i32,
}
#[cfg(windows)]
unsafe impl Send for Family {}
#[cfg(windows)]
impl Family {
    pub fn of(child: &Child) -> Result<Self, String> {
        use windows_sys::Win32::System::JobObjects::*;
        unsafe {
            let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            let family = Self { job };
            let mut limits: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            let set = SetInformationJobObject(job, JobObjectExtendedLimitInformation, (&raw const limits).cast(), size_of_val(&limits) as u32);
            let own = child.raw_handle().ok_or("It ended at once.")?;
            if job.is_null() || set == 0 || AssignProcessToJobObject(job, own.cast()) == 0 {
                return Err("The command couldn’t be watched, so it was stopped.".into());
            }
            Ok(family)
        }
    }
}
#[cfg(windows)]
impl Drop for Family {
    fn drop(&mut self) {
        unsafe { windows_sys::Win32::Foundation::CloseHandle(self.job) };
    }
}
#[cfg(not(windows))]
impl Family {
    pub fn of(child: &Child) -> Result<Self, String> {
        Ok(Self { group: child.id().ok_or("It ended at once.")? as i32 })
    }
}
#[cfg(not(windows))]
impl Drop for Family {
    fn drop(&mut self) {
        unsafe { libc::kill(-self.group, libc::SIGKILL) };
    }
}

/// The beginning and the end of what a command says: that is where the news is, and it keeps memory and the question small.
#[derive(Default)]
struct Said {
    head: Vec<u8>,
    tail: VecDeque<u8>,
    lost: usize,
}
const HEAD: usize = 5000;
const TAIL: usize = 15_000;
impl Said {
    fn add(&mut self, bytes: &[u8]) {
        let (a, b) = bytes.split_at(bytes.len().min(HEAD - self.head.len()));
        self.head.extend(a);
        self.tail.extend(b);
        let over = self.tail.len().saturating_sub(TAIL);
        self.tail.drain(..over);
        self.lost += over;
    }
    fn text(&mut self) -> String {
        let (head, tail) = (plain(&self.head), plain(self.tail.make_contiguous()));
        if self.lost > 0 { format!("{head}\n… {} bytes left out …\n{tail}", self.lost) } else { plain(&[&self.head[..], self.tail.make_contiguous()].concat()) }
    }
}
/// Without colours, and with only the last state of a line that was drawn over and over.
fn plain(bytes: &[u8]) -> String {
    let text = String::from_utf8_lossy(bytes);
    let mut out = String::with_capacity(text.len());
    let mut all = text.chars().peekable();
    while let Some(c) = all.next() {
        match c {
            '\u{1b}' => match all.next() {
                Some('[') => while all.next().is_some_and(|c| !('@'..='~').contains(&c)) {},
                Some(']') => while all.next().is_some_and(|c| c != '\u{7}' && c != '\u{1b}') {},
                _ => {}
            },
            '\r' if all.peek() == Some(&'\n') => {}
            '\r' => out.truncate(out.rfind('\n').map_or(0, |i| i + 1)),
            '\n' | '\t' => out.push(c),
            c if c.is_control() => {}
            c => out.push(c),
        }
    }
    out
}

async fn listen(from: Option<impl AsyncRead + Unpin>, said: Arc<Mutex<Said>>) {
    let Some(mut from) = from else { return };
    let mut part = vec![0; 16_384];
    while let Ok(n @ 1..) = from.read(&mut part).await {
        said.lock().unwrap().add(&part[..n]);
    }
}

/// What it said, and whether it went wrong.
pub async fn run(text: &str, at: &Path, limit: Duration) -> Result<(String, bool), String> {
    let mut c = command(text);
    c.current_dir(at).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).kill_on_drop(true);
    // Nobody is there to press a key or to type a password.
    c.env("NO_COLOR", "1").env("PAGER", "cat").env("GIT_TERMINAL_PROMPT", "0");
    for (k, _) in std::env::vars_os().filter(|(k, _)| k.to_string_lossy().starts_with("KROAK_")) {
        c.env_remove(k);
    }
    let mut child = c.spawn().map_err(|e| format!("{NAME} couldn’t be started: {e}"))?;
    let _family = Family::of(&child)?;
    let said = Arc::new(Mutex::new(Said::default()));
    let heard = futures_util::future::join(listen(child.stdout.take(), said.clone()), listen(child.stderr.take(), said.clone()));
    tokio::pin!(heard);
    let mut whole = false;
    let end = tokio::time::timeout(limit, async {
        loop {
            tokio::select! {
                end = child.wait() => break end,
                _ = &mut heard, if !whole => whole = true,
            }
        }
    })
    .await;
    // What it left running keeps the line open; that isn't waited for.
    if !whole {
        let _ = tokio::time::timeout(Duration::from_millis(400), &mut heard).await;
    }
    let text = said.lock().unwrap().text();
    let text = text.trim_end();
    Ok(match end {
        Err(_) => (format!("{text}\n(stopped: it still ran after {} seconds)", limit.as_secs()), true),
        Ok(Err(e)) => return Err(format!("It broke off: {e}")),
        Ok(Ok(s)) if s.success() => (if text.is_empty() { "(done, it said nothing)".into() } else { text.into() }, false),
        Ok(Ok(s)) => (format!("{text}\n(ended with {})", s.code().map_or("a signal".into(), |c| format!("code {c}"))), true),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_what_matters() {
        assert_eq!(plain(b"\x1b[31mred\x1b[0m\r\n10%\r50%\r100%\n"), "red\n100%\n");
        let mut s = Said::default();
        s.add(b"first\n");
        for _ in 0..5000 {
            s.add(b"0123456789\n");
        }
        s.add(b"last");
        let t = s.text();
        assert!(t.starts_with("first") && t.ends_with("last") && t.contains("left out") && t.len() < HEAD + TAIL + 100);
    }
}
