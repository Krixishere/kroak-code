//! The bar at the top of a Mac. What the page can do is asked of the page (app/lib/menu.ts), addresses open in the browser.
//! Windows and Linux have none: there the window About and the settings hold the same.
#![cfg_attr(not(target_os = "macos"), allow(dead_code))]
use tauri::{
    AppHandle, Emitter, Manager, Wry,
    menu::{Menu, MenuEvent, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder},
};

const REPO: &str = "https://github.com/Krixishere/kroak-code";

/// The address behind an item of the menu Help.
fn address(id: &str) -> Option<String> {
    Some(match id {
        "help" => format!("{REPO}#readme"),
        "new-in" => format!("{REPO}/releases/tag/v{}", env!("CARGO_PKG_VERSION")),
        "problem" => format!("{REPO}/issues/new/choose"),
        "site" => "https://krixishere.org".into(),
        "repo" => REPO.into(),
        "profile" => "https://github.com/Krixishere".into(),
        "privacy" => format!("{REPO}/blob/main/PRIVACY.md"),
        "license" => format!("{REPO}/blob/main/LICENSE"),
        _ => return None,
    })
}

pub fn make(app: &AppHandle, polish: bool) -> tauri::Result<Menu<Wry>> {
    let t = |en: &'static str, pl: &'static str| if polish { pl } else { en };
    let item = |id: &str, text: &str, keys: &str| {
        let i = MenuItemBuilder::with_id(id, text);
        if keys.is_empty() { i } else { i.accelerator(keys) }.build(app)
    };
    let kroak = SubmenuBuilder::new(app, "Kroak Code")
        .item(&item("about", t("About Kroak Code", "O programie Kroak Code"), "")?)
        .item(&item("updates", t("Check for Updates…", "Szukaj uaktualnień…"), "")?)
        .separator()
        .item(&item("settings", t("Settings…", "Ustawienia…"), "Cmd+,")?)
        .separator()
        .item(&PredefinedMenuItem::services(app, Some(t("Services", "Usługi")))?)
        .separator()
        .item(&PredefinedMenuItem::hide(app, Some(t("Hide Kroak Code", "Ukryj Kroak Code")))?)
        .item(&PredefinedMenuItem::hide_others(app, Some(t("Hide Others", "Ukryj pozostałe")))?)
        .item(&PredefinedMenuItem::show_all(app, Some(t("Show All", "Pokaż wszystkie")))?)
        .separator()
        .item(&PredefinedMenuItem::quit(app, Some(t("Quit Kroak Code", "Zakończ Kroak Code")))?)
        .build()?;
    let file = SubmenuBuilder::new(app, t("File", "Plik"))
        .item(&item("new", t("New Project", "Nowy projekt"), "Cmd+N")?)
        .separator()
        .item(&PredefinedMenuItem::close_window(app, Some(t("Close Window", "Zamknij okno")))?)
        .build()?;
    let edit = SubmenuBuilder::new(app, t("Edit", "Edycja"))
        .item(&PredefinedMenuItem::undo(app, Some(t("Undo", "Cofnij")))?)
        .item(&PredefinedMenuItem::redo(app, Some(t("Redo", "Ponów")))?)
        .separator()
        .item(&PredefinedMenuItem::cut(app, Some(t("Cut", "Wytnij")))?)
        .item(&PredefinedMenuItem::copy(app, Some(t("Copy", "Kopiuj")))?)
        .item(&PredefinedMenuItem::paste(app, Some(t("Paste", "Wklej")))?)
        .item(&PredefinedMenuItem::select_all(app, Some(t("Select All", "Zaznacz wszystko")))?)
        .build()?;
    let mut view = SubmenuBuilder::new(app, t("View", "Widok"));
    // In the order of the sidebar
    for (i, (id, text)) in [
        ("tab:code", t("Code", "Kod")),
        ("tab:agents", t("Agents", "Agenci")),
        ("tab:images", t("Images", "Obrazy")),
        ("tab:effects", t("Effects", "Efekty")),
        ("tab:kit", t("Skills and Servers", "Umiejętności i serwery")),
        ("tab:models", t("Models", "Modele")),
    ]
    .iter()
    .enumerate()
    {
        view = view.item(&item(id, text, &format!("Cmd+{}", i + 1))?);
    }
    let view = view
        .separator()
        .item(&item("side", t("Show or Hide Sidebar", "Pokaż lub ukryj pasek boczny"), "Cmd+B")?)
        .item(&item("project", t("Show or Hide Project", "Pokaż lub ukryj projekt"), "Cmd+J")?)
        .separator()
        .item(&PredefinedMenuItem::fullscreen(app, Some(t("Enter Full Screen", "Pełny ekran")))?)
        .build()?;
    let window = SubmenuBuilder::new(app, t("Window", "Okno"))
        .item(&PredefinedMenuItem::minimize(app, Some(t("Minimize", "Minimalizuj")))?)
        .item(&PredefinedMenuItem::maximize(app, Some(t("Zoom", "Powiększ")))?)
        .separator()
        .item(&PredefinedMenuItem::bring_all_to_front(app, Some(t("Bring All to Front", "Umieść wszystko na wierzchu")))?)
        .build()?;
    let help = SubmenuBuilder::new(app, t("Help", "Pomoc"))
        .item(&item("help", t("Kroak Code Help", "Pomoc Kroak Code"), "")?)
        .item(&item("new-in", t("What’s New", "Co nowego"), "")?)
        .item(&item("problem", t("Report a Problem…", "Zgłoś problem…"), "")?)
        .separator()
        .item(&item("site", "krixishere.org", "")?)
        .item(&item("repo", t("Kroak Code on GitHub", "Kroak Code na GitHubie"), "")?)
        .item(&item("profile", t("krix on GitHub", "krix na GitHubie"), "")?)
        .separator()
        .item(&item("privacy", t("Privacy", "Prywatność"), "")?)
        .item(&item("license", t("License", "Licencja"), "")?)
        .build()?;
    // Once they are up, the system adds its own to these two: the open windows, and a field to search the menus.
    #[cfg(target_os = "macos")]
    {
        window.set_as_windows_menu_for_nsapp()?;
        help.set_as_help_menu_for_nsapp()?;
    }
    Menu::with_items(app, &[&kroak, &file, &edit, &view, &window, &help])
}

pub fn on(app: &AppHandle, event: MenuEvent) {
    let id = event.id().as_ref();
    if let Some(url) = address(id) {
        let _ = open::that_detached(url);
        return;
    }
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
    let _ = app.emit("menu", id);
}

/// In the language of the page.
#[tauri::command]
pub fn menu(app: AppHandle, polish: bool) -> Result<(), String> {
    if cfg!(target_os = "macos") {
        make(&app, polish).and_then(|m| app.set_menu(m)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    #[test]
    fn only_help_leads_out() {
        for id in ["help", "new-in", "problem", "site", "repo", "profile", "privacy", "license"] {
            assert!(super::address(id).is_some_and(|a| a.starts_with("https://")), "{id}");
        }
        for id in ["about", "updates", "settings", "new", "side", "project", "tab:code"] {
            assert!(super::address(id).is_none(), "{id}");
        }
    }
}
