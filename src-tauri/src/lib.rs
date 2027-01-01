mod account;
mod chatgpt;
mod claude;
mod computer;
mod controls;
mod files;
mod menu;
mod net;
mod shell;
mod system;
mod updates;
mod vault;

use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

pub fn run() {
    if !system::supported() {
        return;
    }
    // Its deprecation is about key exchange that quantum computers can't break; the other choice needs a C compiler and cmake.
    #[allow(deprecated)]
    let _ = rustls::crypto::ring::default_provider().install_default();
    let context = tauri::generate_context!();
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.menu(|app| menu::make(app, false)).on_menu_event(menu::on);
    builder
        // Two at once would write over each other's conversations: a second start brings the first window forward.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(net::Net::new())
        .manage(chatgpt::Gate::default())
        .manage(account::Waiting::default())
        .manage(claude::Claude::default())
        .manage(updates::Ready::default())
        .setup(|app| {
            app.manage(vault::Vault::new(app.path().app_local_data_dir()?));
            app.manage(computer::Computer::new(app.path().app_local_data_dir()?));
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("Kroak Code")
                .inner_size(1280.0, 820.0)
                .min_inner_size(420.0, 520.0)
                .theme(Some(tauri::Theme::Dark))
                .background_color(system::GROUND)
                // The page takes files itself, dropped ones too.
                .disable_drag_drop_handler()
                // It never leaves the app: links open in the browser. A project runs in a frame, on an address without a server.
                .on_navigation(|url| url.scheme() == "tauri" || matches!(url.scheme(), "about" | "blob" | "data") || url.host_str() == Some("tauri.localhost") || (cfg!(debug_assertions) && url.host_str() == Some("localhost")))
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny);
            #[cfg(target_os = "macos")]
            let window = window.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true).traffic_light_position(tauri::LogicalPosition::new(20.0, 32.0)).initialization_script("document.documentElement.dataset.mac = ''");
            let window = window.build()?;
            system::glass(&window);
            #[cfg(debug_assertions)]
            system::drive(&window);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            net::http,
            net::http_stop,
            net::secret_keep,
            net::secret_drop,
            chatgpt::chatgpt,
            chatgpt::chatgpt_sign_in,
            chatgpt::chatgpt_stop,
            chatgpt::chatgpt_sign_out,
            claude::claude,
            claude::claude_in,
            claude::claude_in_stop,
            claude::claude_models,
            claude::claude_usage,
            claude::claude_ask,
            claude::claude_result,
            claude::claude_stop,
            account::account,
            account::account_in,
            account::account_stop,
            account::account_out,
            files::open_link,
            files::save_file,
            files::save_picture,
            updates::update_get,
            updates::update_use,
            system::system,
            controls::controls,
            controls::choose,
            #[cfg(debug_assertions)]
            controls::controls_about,
            menu::menu,
            computer::computer_do,
            computer::computer_answer,
            computer::computer_stop,
            computer::computer_now,
            computer::computer_mode,
            computer::computer_folder,
            computer::computer_forget,
        ])
        .build(context)
        .expect("the app starts")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                updates::at_exit(app);
            }
        });
}
