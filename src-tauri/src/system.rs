use serde::Serialize;

/// The oldest macOS the app runs on. Its glass is made for 26 and later; 15 gets the glass of the site.
#[cfg(any(target_os = "macos", test))]
const OLDEST: isize = 15;

#[derive(Serialize)]
pub struct System {
    os: &'static str,
    version: &'static str,
    /// The commit it was built from, and its day. Empty where there was no git.
    commit: &'static str,
    built: &'static str,
    arch: &'static str,
    /// The version of the system, of the engine that draws the page, and of Tauri. Empty where nobody says.
    on: String,
    engine: String,
    tauri: &'static str,
}
#[tauri::command]
pub fn system() -> System {
    System {
        os: std::env::consts::OS,
        version: env!("CARGO_PKG_VERSION"),
        commit: env!("KROAK_COMMIT"),
        built: env!("KROAK_BUILT"),
        arch: std::env::consts::ARCH,
        on: release(),
        engine: tauri::webview_version().unwrap_or_default(),
        tauri: tauri::VERSION,
    }
}
#[cfg(target_os = "macos")]
fn release() -> String {
    let v = objc2_foundation::NSProcessInfo::processInfo().operatingSystemVersion();
    if v.patchVersion > 0 { format!("{}.{}.{}", v.majorVersion, v.minorVersion, v.patchVersion) } else { format!("{}.{}", v.majorVersion, v.minorVersion) }
}
/// Windows 11 still calls itself 10; from this build on it isn't.
#[cfg(windows)]
fn release() -> String {
    use windows_sys::{Wdk::System::SystemServices::RtlGetVersion, Win32::System::SystemInformation::OSVERSIONINFOW};
    let mut v = OSVERSIONINFOW { dwOSVersionInfoSize: size_of::<OSVERSIONINFOW>() as u32, ..Default::default() };
    if unsafe { RtlGetVersion(&mut v) } != 0 {
        return String::new();
    }
    format!("{} ({})", if v.dwBuildNumber >= 22000 { 11 } else { v.dwMajorVersion }, v.dwBuildNumber)
}
#[cfg(not(any(windows, target_os = "macos")))]
fn release() -> String {
    String::new()
}

#[cfg(any(target_os = "macos", test))]
fn too_old(major: isize, minor: isize, polish: bool) -> Option<(&'static str, String)> {
    (major < OLDEST).then(|| {
        if polish {
            ("Ten system nie jest obsługiwany", format!("Kroak Code nie wspiera Twojego systemu operacyjnego. Potrzebuje macOS {OLDEST} lub nowszego, a ten Mac ma macOS {major}.{minor}.\n\nZaktualizuj system w Ustawieniach systemowych: Ogólne, Uaktualnienia."))
        } else {
            ("This system isn’t supported", format!("Kroak Code doesn’t support your operating system. It needs macOS {OLDEST} or later, and this Mac has macOS {major}.{minor}.\n\nUpdate it in System Settings: General, Software Update."))
        }
    })
}

/// Looked at before anything else starts. On a Mac that is too old it says so.
#[cfg(target_os = "macos")]
pub fn supported() -> bool {
    use objc2_foundation::{NSLocale, NSProcessInfo};
    let v = NSProcessInfo::processInfo().operatingSystemVersion();
    let polish = NSLocale::preferredLanguages().firstObject().is_some_and(|l| l.to_string().starts_with("pl"));
    // To see the message on a Mac that is new enough.
    let major = std::env::var("KROAK_MACOS").ok().and_then(|v| v.parse().ok()).unwrap_or(v.majorVersion);
    let Some((title, text)) = too_old(major, v.minorVersion, polish) else { return true };
    rfd::MessageDialog::new().set_level(rfd::MessageLevel::Error).set_title(title).set_description(text).show();
    false
}
#[cfg(not(target_os = "macos"))]
pub fn supported() -> bool {
    true
}

/// What the window is filled with before the page is there: black, and on a Mac nothing, so that its glass shows.
#[cfg(target_os = "macos")]
pub const GROUND: tauri::window::Color = tauri::window::Color(0, 0, 0, 0);
#[cfg(not(target_os = "macos"))]
pub const GROUND: tauri::window::Color = tauri::window::Color(0, 0, 0, 255);

/// The glass of a Mac, in two places. The window is one pane of it: NSGlassEffectView under the page on macOS 26, the older
/// blur on 15. Both show what is behind the window, so the window may not be opaque and the page leaves the ground open
/// (app/glass.css). And the panes in the page may be made of the same material: that switch has no public name, so it is
/// thrown only where it exists; without it the page draws its own glass.
#[cfg(target_os = "macos")]
pub fn glass(window: &tauri::WebviewWindow) {
    use objc2::{msg_send, runtime::AnyObject, sel};
    if let Ok(w) = window.ns_window() {
        let w = w as *mut AnyObject;
        let _: () = unsafe { msg_send![w, setOpaque: false] };
    }
    pane(window.clone(), true);
    let _ = window.with_webview(|view| unsafe {
        let view = view.inner() as *mut AnyObject;
        let config: *mut AnyObject = msg_send![view, configuration];
        let prefs: *mut AnyObject = msg_send![config, preferences];
        for target in [prefs, view] {
            let knows: bool = msg_send![target, respondsToSelector: sel!(_setUseSystemAppearance:)];
            if knows {
                let _: () = msg_send![target, _setUseSystemAppearance: true];
            }
            if std::env::var("KROAK_LOG").is_ok() {
                eprintln!("glass: {knows}");
            }
        }
    });
}
#[cfg(not(target_os = "macos"))]
pub fn glass(_: &tauri::WebviewWindow) {}

/// The system makes two kinds of glass: a clear one, that of its Dock and Control Center, and a frosted one. Which of them
/// the window is follows the setting for glass in the page.
#[tauri::command]
pub fn pane(window: tauri::WebviewWindow, clear: bool) {
    #[cfg(target_os = "macos")]
    {
        use tauri::window::{Effect, EffectState, EffectsBuilder};
        let kind = if clear { Effect::LiquidGlassClear } else { Effect::LiquidGlassRegular };
        let _ = window.set_effects(EffectsBuilder::new().effects([kind, Effect::UnderWindowBackground]).state(EffectState::FollowsWindowActiveState).build());
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (window, clear);
}

/// For pictures of a build for development, where no driver can press the buttons (a Mac): runs $KROAK_DRIVE in the page
/// each time that file changes, and says what came of it.
#[cfg(debug_assertions)]
pub fn drive(window: &tauri::WebviewWindow) {
    let Ok(file) = std::env::var("KROAK_DRIVE") else { return };
    let window = window.clone();
    std::thread::spawn(move || {
        let mut last = String::new();
        loop {
            std::thread::sleep(std::time::Duration::from_millis(200));
            match std::fs::read_to_string(&file) {
                Ok(text) if text != last => {
                    let _ = window.eval_with_callback(text.clone(), |said| eprintln!("drive: {said}"));
                    last = text;
                }
                _ => {}
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_the_macs_it_runs_on() {
        for (major, ok) in [(12, false), (14, false), (15, true), (26, true), (27, true)] {
            assert_eq!(too_old(major, 0, false).is_none(), ok);
        }
        assert!(too_old(14, 6, true).unwrap().1.contains("macOS 14.6"));
    }
}
