use std::{fs, path::Path};

use percent_encoding::percent_decode_str;
use tauri::ipc::{InvokeBody, Request};
use url::Url;

/// In the browser of the system, never in the app.
#[tauri::command]
pub fn open_link(url: String) -> Result<(), String> {
    let url = Url::parse(&url).map_err(|_| "That isn’t an address.")?;
    if !matches!(url.scheme(), "https" | "http" | "mailto") {
        return Err("This link can’t be opened.".into());
    }
    open::that_detached(url.as_str()).map_err(|_| "Couldn’t open the browser.".into())
}

fn read<'a>(request: &'a Request<'_>) -> Result<(String, &'a [u8]), String> {
    let InvokeBody::Raw(bytes) = request.body() else { return Err("There is nothing to save.".into()) };
    let name = request.headers().get("name").and_then(|n| n.to_str().ok()).unwrap_or("file");
    Ok((clean(&percent_decode_str(name).decode_utf8_lossy()), bytes))
}
/// A name without a path in it, and one that Windows takes too.
fn clean(name: &str) -> String {
    let name: String = name.chars().map(|c| if c.is_control() || r#"/\:*?"<>|"#.contains(c) { '-' } else { c }).take(120).collect();
    let name = name.trim_matches(|c: char| c == '.' || c.is_whitespace());
    if name.is_empty() { "file".into() } else { name.into() }
}

#[tauri::command]
pub async fn save_file(request: Request<'_>) -> Result<bool, String> {
    let (name, bytes) = read(&request)?;
    let mut ask = rfd::AsyncFileDialog::new().set_file_name(&name);
    if let Some(d) = dirs::download_dir() {
        ask = ask.set_directory(d);
    }
    let Some(to) = ask.save_file().await else { return Ok(false) };
    fs::write(to.path(), bytes).map_err(|e| format!("Couldn’t save it: {e}"))?;
    Ok(true)
}

/// Into Pictures, in a folder of the app, without asking. It never writes over a file.
#[tauri::command]
pub async fn save_picture(request: Request<'_>) -> Result<String, String> {
    let (name, bytes) = read(&request)?;
    let dir = dirs::picture_dir().ok_or("There is no Pictures folder.")?.join("Kroak Code");
    fs::create_dir_all(&dir).and_then(|_| put(&dir, &name, bytes)).map_err(|e| format!("Couldn’t save it: {e}"))
}
fn put(dir: &Path, name: &str, bytes: &[u8]) -> std::io::Result<String> {
    let (stem, end) = name.rsplit_once('.').unwrap_or((name, "png"));
    for i in 1.. {
        let name = if i == 1 { format!("{stem}.{end}") } else { format!("{stem} {i}.{end}") };
        match fs::OpenOptions::new().write(true).create_new(true).open(dir.join(&name)) {
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
            Ok(mut f) => return std::io::Write::write_all(&mut f, bytes).map(|_| name),
        }
    }
    unreachable!()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_stay_in_their_folder() {
        assert_eq!(clean("../../etc/passwd"), "-..-etc-passwd");
        assert_eq!(clean(" . "), "file");
        assert_eq!(clean("a:b?.png"), "a-b-.png");
        assert_eq!(clean("żółw.png"), "żółw.png");
    }
}
