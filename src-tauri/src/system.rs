use serde::Serialize;

/// The oldest macOS the app runs on. Its glass is made for 26 and later; 15 gets the glass of the site.
#[cfg(any(target_os = "macos", test))]
const OLDEST: isize = 15;

#[derive(Serialize)]
pub struct System {
    os: &'static str,
    version: &'static str,
}
#[tauri::command]
pub fn system() -> System {
    System { os: std::env::consts::OS, version: env!("CARGO_PKG_VERSION") }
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

/// Lets the page use the material of the system: Liquid Glass on macOS 26 (see app/glass.css). The switch has no public
/// name, so it is thrown only where it exists; without it the page draws its own glass.
#[cfg(target_os = "macos")]
pub fn glass(window: &tauri::WebviewWindow) {
    use objc2::{msg_send, runtime::AnyObject, sel};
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
