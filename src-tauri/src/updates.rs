//! New versions come from the releases on GitHub. Each is signed; one with another signature, or none, is refused.

use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Fetched, and waiting for the app to be started again.
#[derive(Default)]
pub struct Ready(Mutex<Option<(Update, Vec<u8>)>>);

#[derive(Serialize)]
pub struct News {
    version: String,
    notes: String,
}
impl From<&Update> for News {
    fn from(u: &Update) -> Self {
        Self { version: u.version.clone(), notes: u.body.clone().unwrap_or_default() }
    }
}

#[tauri::command]
pub async fn update_get(app: AppHandle, ready: State<'_, Ready>) -> Result<Option<News>, String> {
    let found = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?;
    let Some(update) = found else { return Ok(None) };
    let news = News::from(&update);
    if ready.0.lock().unwrap().as_ref().is_some_and(|(u, _)| u.version == update.version) {
        return Ok(Some(news));
    }
    let (mut got, mut told) = (0u64, 0u64);
    let bytes = update
        .download(
            |part, all| {
                got += part as u64;
                let share = all.filter(|a| *a > 0).map_or(0, |a| got * 100 / a);
                if share > told {
                    told = share;
                    let _ = app.emit("update", share);
                }
            },
            || {},
        )
        .await
        .map_err(|e| e.to_string())?;
    *ready.0.lock().unwrap() = Some((update, bytes));
    Ok(Some(news))
}

/// On a Mac a fetched version also goes in quietly when the app is closed. On Windows an installer would come up then,
/// so there it waits for the button.
#[cfg(target_os = "macos")]
pub fn at_exit(app: &AppHandle) {
    use tauri::Manager;
    if let Some((update, bytes)) = app.state::<Ready>().0.lock().unwrap().take() {
        let _ = update.install(bytes);
    }
}
#[cfg(not(target_os = "macos"))]
pub fn at_exit(_: &AppHandle) {}

#[tauri::command]
pub fn update_use(app: AppHandle, ready: State<'_, Ready>) -> Result<(), String> {
    let held = ready.0.lock().unwrap().take();
    let (update, bytes) = held.ok_or("There is no new version here.")?;
    // On Windows the installer takes over from here and the app ends.
    if let Err(e) = update.install(&bytes) {
        *ready.0.lock().unwrap() = Some((update, bytes));
        return Err(e.to_string());
    }
    app.restart()
}
