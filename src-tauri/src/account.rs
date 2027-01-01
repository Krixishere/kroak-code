//! An account at krixishere.dev, so that conversations can be kept there and are the same on every computer. The site
//! only learns which Google, GitHub, Discord or Claude account it is; the browser does that part, on the site's own page.
//! It then sends a code to this computer, and only the app that asked can trade it in (PKCE).

use std::{sync::Mutex as Plain, time::Duration};

use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::State;
use tokio::{io::AsyncWriteExt, net::TcpListener, sync::oneshot};

use crate::{
    chatgpt::{at, callback, page, show, word},
    net::{Net, plain},
    vault::{Member, Vault},
};

/// Stands for the token on the page.
pub const STAND: &str = "vault:krixishere";
pub const API: &str = "krixishere.dev";
const ENDED: &str = "You aren’t signed in any more.";

/// The sign-in that waits for the browser.
#[derive(Default)]
pub struct Waiting(Plain<Option<oneshot::Sender<()>>>);

#[derive(Clone, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    pub name: String,
    /// With what: google, github, discord, claude.
    pub via: String,
}

pub fn token(vault: &Vault) -> Result<String, String> {
    vault.read(|c| c.member.as_ref().map(|m| m.token.clone()))?.ok_or(ENDED.into())
}

#[tauri::command]
pub fn account(vault: State<'_, Vault>) -> Result<Option<User>, String> {
    vault.read(|c| c.member.as_ref().map(|m| m.user.clone()))
}

#[tauri::command]
pub async fn account_in(vault: State<'_, Vault>, net: State<'_, Net>, waiting: State<'_, Waiting>, polish: bool) -> Result<User, String> {
    let (stop, stopped) = oneshot::channel();
    // A second try ends the first one.
    drop(waiting.0.lock().unwrap().replace(stop));
    tokio::select! {
        done = sign_in(&vault, &net.client, polish) => done,
        _ = stopped => Err("Sign-in was cancelled.".into()),
        _ = tokio::time::sleep(Duration::from_secs(600)) => Err("The sign-in took too long. Try again.".into()),
    }
}
#[tauri::command]
pub fn account_stop(waiting: State<'_, Waiting>) {
    drop(waiting.0.lock().unwrap().take());
}

async fn sign_in(vault: &Vault, client: &Client, polish: bool) -> Result<User, String> {
    let door = TcpListener::bind("127.0.0.1:0").await.map_err(|_| "Couldn’t open a door for the browser to come back through.")?;
    let port = door.local_addr().map_err(|e| e.to_string())?.port().to_string();
    let (state, verifier) = (word(), word());
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(&verifier));
    let mut url = at("https://krixishere.dev/code/app");
    url.query_pairs_mut().extend_pairs([("port", port.as_str()), ("state", &state), ("challenge", &challenge), ("lang", if polish { "pl" } else { "en" })]);
    show(url)?;

    let (mut line, answer) = callback(&door, &state).await?;
    let result = async {
        #[derive(Deserialize)]
        struct Got {
            token: String,
            user: User,
        }
        let code = answer.iter().find(|(n, _)| n == "code").map(|(_, v)| v.as_str()).ok_or("The sign-in wasn’t finished. Try again.")?;
        let ask = serde_json::json!({ "code": code, "verifier": verifier });
        let res = client.post(at("https://krixishere.dev/api/app/token")).json(&ask).timeout(Duration::from_secs(30)).send().await.map_err(|e| plain(&e))?;
        if !res.status().is_success() {
            return Err(if res.status() == 400 { "The sign-in took too long. Try again.".to_string() } else { format!("krixishere.dev didn’t answer ({}).", res.status().as_u16()) });
        }
        let got: Got = res.json().await.map_err(|_| "krixishere.dev answered in an unexpected way.")?;
        vault.change(|c| c.member = Some(Member { user: got.user.clone(), token: got.token }))?;
        Ok(got.user)
    }
    .await;
    let _ = line.write_all(page(result.as_ref().err().map(String::as_str)).as_bytes()).await;
    let _ = line.shutdown().await;
    result
}

/// This computer forgets the token. The site is told, but nobody has to wait for a site that doesn't answer.
#[tauri::command]
pub async fn account_out(vault: State<'_, Vault>, net: State<'_, Net>) -> Result<(), String> {
    if let Some(m) = vault.change(|c| c.member.take())? {
        let _ = net.client.post(at("https://krixishere.dev/api/app/out")).bearer_auth(m.token).timeout(Duration::from_secs(5)).send().await;
    }
    Ok(())
}
