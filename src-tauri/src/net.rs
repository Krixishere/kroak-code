//! The requests of the page, made from here: no server stands between this computer and the models, and a key is put
//! in only at the very end, for the one host it belongs to.

use std::{collections::HashMap, sync::Mutex, time::Duration};

use base64::{Engine, engine::general_purpose::STANDARD};
use futures_util::StreamExt;
use reqwest::{Client, Method, header::HeaderName};
use tauri::{
    State,
    ipc::{Channel, InvokeResponseBody},
};
use tokio::sync::oneshot;
use url::Url;

use crate::{chatgpt, google, vault::Vault};

pub struct Net {
    pub client: Client,
    running: Mutex<HashMap<u32, oneshot::Sender<()>>>,
}

impl Net {
    pub fn new() -> Self {
        // A redirect could carry a key to somebody else.
        let client = Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(20))
            .user_agent(concat!("KroakCode/", env!("CARGO_PKG_VERSION")))
            .build()
            .expect("a client can be made");
        Self { client, running: Mutex::default() }
    }
}

/// In a build for development all servers can be played by one on this computer: https://host/path becomes
/// $KROAK_FAKE/host/path.
pub fn place(url: &Url) -> Url {
    #[cfg(debug_assertions)]
    if let Ok(fake) = std::env::var("KROAK_FAKE") {
        let rest = &url[url::Position::BeforePath..];
        return Url::parse(&format!("{fake}/{}{rest}", url.host_str().unwrap_or_default())).expect("KROAK_FAKE is an address");
    }
    url.clone()
}

/// The header with its key in it. A word that stands for a key is worth something only at the host of that key.
async fn fill(vault: &Vault, net: &Net, gate: &chatgpt::Gate, drive: &google::Gate, host: &str, value: String) -> Result<String, String> {
    if value.contains(google::STAND) {
        if host != google::API {
            return Err("This key isn’t for that server.".into());
        }
        let token = drive.token(vault, &net.client).await?;
        return Ok(value.replace(google::STAND, &token));
    }
    if value.contains(chatgpt::STAND) {
        if host != chatgpt::API {
            return Err("This key isn’t for that server.".into());
        }
        let token = gate.token(vault, &net.client).await?;
        return Ok(value.replace(chatgpt::STAND, &token));
    }
    let found = vault.read(|c| c.secrets.values().find(|s| value.contains(&s.stand)).cloned())?;
    match found {
        Some(s) if s.host == host => Ok(value.replace(&s.stand, &s.value)),
        Some(_) => Err("This key isn’t for that server.".into()),
        None => Ok(value),
    }
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn http(vault: State<'_, Vault>, net: State<'_, Net>, gate: State<'_, chatgpt::Gate>, drive: State<'_, google::Gate>, id: u32, url: String, method: String, headers: Vec<(String, String)>, body: Option<String>, body64: Option<String>, on: Channel<InvokeResponseBody>) -> Result<(), String> {
    let url = Url::parse(&url).map_err(|_| "That isn’t an address.")?;
    let host = url.host_str().unwrap_or_default().to_string();
    if url.scheme() != "https" {
        return Err("Only https addresses can be reached.".into());
    }
    let mut request = net.client.request(Method::from_bytes(method.as_bytes()).map_err(|_| "Unknown method.")?, place(&url));
    for (name, value) in headers {
        let name = HeaderName::try_from(name).map_err(|_| "A header has no proper name.")?;
        if name == "host" || name == "content-length" {
            continue;
        }
        request = request.header(name, fill(&vault, &net, &gate, &drive, &host, value).await?);
    }
    if let Some(text) = body {
        request = request.body(text);
    } else if let Some(text) = body64 {
        request = request.body(STANDARD.decode(text).map_err(|_| "The body is broken.")?);
    }

    let (stop, mut stopped) = oneshot::channel();
    net.running.lock().unwrap().insert(id, stop);
    let say = |v: serde_json::Value| on.send(InvokeResponseBody::Json(v.to_string())).is_ok();
    let work = async {
        let answer = match request.send().await {
            Ok(a) => a,
            Err(e) => return say(serde_json::json!({ "error": plain(&e) })),
        };
        let headers: Vec<_> = answer.headers().iter().filter(|(n, _)| *n != "set-cookie").filter_map(|(n, v)| Some((n.as_str(), v.to_str().ok()?))).collect();
        say(serde_json::json!({ "head": { "status": answer.status().as_u16(), "headers": headers } }));
        let mut parts = answer.bytes_stream();
        while let Some(part) = parts.next().await {
            match part {
                Ok(b) if b.is_empty() => {}
                Ok(b) => {
                    if on.send(InvokeResponseBody::Raw(b.to_vec())).is_err() {
                        return false;
                    }
                }
                Err(e) => return say(serde_json::json!({ "error": plain(&e) })),
            }
        }
        say(serde_json::json!({ "end": true }))
    };
    tokio::select! {
        _ = work => {}
        _ = &mut stopped => {}
    }
    net.running.lock().unwrap().remove(&id);
    Ok(())
}

#[tauri::command]
pub fn http_stop(net: State<'_, Net>, id: u32) {
    if let Some(stop) = net.running.lock().unwrap().remove(&id) {
        let _ = stop.send(());
    }
}

/// What went wrong, without the address: it may hold more than anyone should read.
pub fn plain(e: &reqwest::Error) -> String {
    if e.is_timeout() {
        "The server took too long.".into()
    } else if e.is_connect() {
        "Couldn’t connect.".into()
    } else {
        "The connection broke off.".into()
    }
}

#[tauri::command]
pub fn secret_keep(vault: State<'_, Vault>, name: String, stand: String, host: String, value: String) -> Result<(), String> {
    let host = Url::parse(&host).ok().filter(|u| u.scheme() == "https").and_then(|u| u.host_str().map(String::from)).ok_or("That isn’t an address.")?;
    // Short words could turn up in a header by themselves, and one inside another would be taken for it.
    if stand.len() < 10 || stand.contains(chatgpt::STAND) || stand.contains(google::STAND) || value.is_empty() {
        return Err("This key can’t be kept.".into());
    }
    vault.change(|c| {
        let clash = c.secrets.iter().any(|(n, s)| *n != name && (s.stand.contains(&stand) || stand.contains(&s.stand)));
        if clash {
            return Err("This key can’t be kept.".to_string());
        }
        c.secrets.insert(name, crate::vault::Secret { stand, host, value });
        Ok(())
    })?
}

#[tauri::command]
pub fn secret_drop(vault: State<'_, Vault>, name: String) -> Result<(), String> {
    vault.change(|c| drop(c.secrets.remove(&name)))
}
