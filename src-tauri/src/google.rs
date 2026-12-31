//! Sign in with Google, so that conversations can be kept in the person's own Google Drive. The app asks only for its
//! own hidden folder there (drive.appdata): it can't see any other file, and no server of ours is in between.
//! https://developers.google.com/identity/protocols/oauth2/native-app

use std::{sync::Mutex as Plain, time::Duration};

use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use jsonwebtoken::jwk::JwkSet;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::State;
use tokio::{
    io::AsyncWriteExt,
    net::TcpListener,
    sync::{Mutex, oneshot},
};

use crate::{
    chatgpt::{at, callback, check, now, page, show, word},
    net::{Net, plain},
    vault::{Account, Vault},
};

/// Stands for the access token on the page.
pub const STAND: &str = "vault:google";
pub const API: &str = "www.googleapis.com";
const FOLDER: &str = "https://www.googleapis.com/auth/drive.appdata";
const AGAIN: &str = "Your Google sign-in has ended. Sign in again in Settings.";
const ODD: &str = "Google answered in an unexpected way.";

/// What Google knows the app by. Put in when a release is built. Google calls the second one a secret, but an app on a
/// computer can't keep one, and it doesn't rely on it: every sign-in is tied to this app with PKCE.
fn app() -> Option<(&'static str, &'static str)> {
    if cfg!(debug_assertions) && std::env::var("KROAK_FAKE").is_ok() {
        return Some(("played-client", "played-word"));
    }
    match (option_env!("KROAK_GOOGLE_ID"), option_env!("KROAK_GOOGLE_SECRET")) {
        (Some(id), Some(word)) if !id.is_empty() && !word.is_empty() => Some((id, word)),
        _ => None,
    }
}

#[derive(Default)]
pub struct Gate {
    refresh: Mutex<()>,
    signing: Plain<Option<oneshot::Sender<()>>>,
}

#[derive(Serialize)]
pub struct User {
    id: String,
    name: String,
    email: String,
}
impl From<&Account> for User {
    fn from(a: &Account) -> Self {
        Self { id: a.subject.clone(), name: a.name.clone(), email: a.email.clone() }
    }
}
#[derive(Serialize)]
pub struct Google {
    /// This build can sign in at all.
    ready: bool,
    user: Option<User>,
}

#[derive(Deserialize)]
struct Tokens {
    access_token: String,
    refresh_token: Option<String>,
    id_token: Option<String>,
    expires_in: Option<u64>,
    #[serde(default)]
    scope: String,
}
enum No {
    Ended,
    Other(String),
}
async fn tokens(client: &Client, form: &[(&str, &str)]) -> Result<Tokens, No> {
    let res = client.post(at("https://oauth2.googleapis.com/token")).form(form).timeout(Duration::from_secs(30)).send().await.map_err(|e| No::Other(plain(&e)))?;
    let status = res.status();
    if status.is_success() {
        return res.json().await.map_err(|_| No::Other(ODD.into()));
    }
    let body: serde_json::Value = res.json().await.unwrap_or_default();
    match body["error"].as_str().unwrap_or_default() {
        "invalid_grant" => Err(No::Ended),
        code => Err(No::Other(format!("Google didn’t accept the sign-in ({}{}{code}).", status.as_u16(), if code.is_empty() { "" } else { ", " }))),
    }
}

impl Gate {
    /// An access token that still works for a while.
    pub async fn token(&self, vault: &Vault, client: &Client) -> Result<String, String> {
        let _one = self.refresh.lock().await;
        let account = vault.read(|c| c.google.clone())?.ok_or(AGAIN)?;
        let access = account.access.ok_or(AGAIN)?;
        if account.until > now() + 120 {
            return Ok(access);
        }
        let refresh = account.refresh.ok_or(AGAIN)?;
        let (id, secret) = app().ok_or(AGAIN)?;
        match tokens(client, &[("grant_type", "refresh_token"), ("client_id", id), ("client_secret", secret), ("refresh_token", &refresh)]).await {
            Ok(t) => {
                vault.change(|c| {
                    if let Some(a) = c.google.as_mut().filter(|a| a.subject == account.subject) {
                        a.access = Some(t.access_token.clone());
                        a.until = now() + t.expires_in.unwrap_or(3600);
                        a.refresh = t.refresh_token.or(a.refresh.take());
                    }
                })?;
                Ok(t.access_token)
            }
            Err(No::Ended) => {
                vault.change(|c| c.google = None)?;
                Err(AGAIN.into())
            }
            Err(No::Other(e)) => Err(e),
        }
    }
}

#[tauri::command]
pub fn google(vault: State<'_, Vault>) -> Result<Google, String> {
    Ok(Google { ready: app().is_some(), user: vault.read(|c| c.google.as_ref().map(User::from))? })
}

/// Google refused the access token before its time: the next request brings a new one, or finds that the sign-in ended.
#[tauri::command]
pub fn google_renew(vault: State<'_, Vault>) -> Result<(), String> {
    vault.change(|c| {
        if let Some(a) = &mut c.google {
            a.until = 0;
        }
    })
}

#[tauri::command]
pub async fn google_sign_in(vault: State<'_, Vault>, net: State<'_, Net>, gate: State<'_, Gate>) -> Result<User, String> {
    let (stop, stopped) = oneshot::channel();
    // A second try ends the first one.
    drop(gate.signing.lock().unwrap().replace(stop));
    tokio::select! {
        done = sign_in(&vault, &net.client, &gate) => done,
        _ = stopped => Err("Sign-in was cancelled.".into()),
        _ = tokio::time::sleep(Duration::from_secs(600)) => Err("The sign-in took too long. Try again.".into()),
    }
}
#[tauri::command]
pub fn google_stop(gate: State<'_, Gate>) {
    drop(gate.signing.lock().unwrap().take());
}

async fn sign_in(vault: &Vault, client: &Client, gate: &Gate) -> Result<User, String> {
    let (id, secret) = app().ok_or("This build can’t sign in with Google.")?;
    let door = TcpListener::bind("127.0.0.1:0").await.map_err(|_| "Couldn’t open a door for the browser to come back through.")?;
    let back = format!("http://127.0.0.1:{}/auth/callback", door.local_addr().map_err(|e| e.to_string())?.port());
    let (state, nonce, verifier) = (word(), word(), word());
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(&verifier));
    let scope = format!("openid email profile {FOLDER}");
    let mut url = at("https://accounts.google.com/o/oauth2/v2/auth");
    url.query_pairs_mut().extend_pairs([("client_id", id), ("redirect_uri", &back), ("response_type", "code"), ("scope", &scope), ("state", &state), ("nonce", &nonce), ("code_challenge_method", "S256"), ("code_challenge", &challenge), ("prompt", "select_account")]);
    show(url)?;

    let (mut line, answer) = callback(&door, &state).await?;
    let result = async {
        let got = |k: &str| answer.iter().find(|(n, _)| n == k).map(|(_, v)| v.as_str());
        match got("error") {
            Some("access_denied") => return Err("Google wasn’t allowed. You can sign in again whenever you like.".to_string()),
            Some(_) => return Err("Google didn’t finish the sign-in. Try again.".into()),
            None => {}
        }
        let code = got("code").ok_or("Google didn’t finish the sign-in. Try again.")?;
        let form = [("grant_type", "authorization_code"), ("client_id", id), ("client_secret", secret), ("code", code), ("code_verifier", &verifier), ("redirect_uri", &back)];
        let t = tokens(client, &form).await.map_err(|e| match e {
            No::Ended => "The sign-in took too long. Try again.".to_string(),
            No::Other(e) => e,
        })?;
        // The box for it on Google's page can be left empty.
        if !t.scope.split_whitespace().any(|s| s == FOLDER) {
            return Err("Kroak Code may not use its folder in your Google Drive. Sign in again and tick the box for it.".into());
        }
        const BAD: &str = "The sign-in couldn’t be verified. Try again.";
        let keys: JwkSet = client.get(at("https://www.googleapis.com/oauth2/v3/certs")).timeout(Duration::from_secs(20)).send().await.map_err(|e| plain(&e))?.json().await.map_err(|_| BAD)?;
        let who = check(&keys, t.id_token.as_deref().ok_or(BAD)?, id, &nonce, &["https://accounts.google.com", "accounts.google.com"]).map_err(|_| BAD)?;
        let refresh = t.refresh_token.ok_or(ODD)?;
        let account = Account { client: id.into(), subject: who.sub, email: who.email, name: who.name, access: Some(t.access_token), refresh: Some(refresh), until: now() + t.expires_in.unwrap_or(3600), ..Default::default() };
        let user = User::from(&account);
        let _one = gate.refresh.lock().await;
        vault.change(|c| c.google = Some(account))?;
        Ok(user)
    }
    .await;
    let _ = line.write_all(page(result.as_ref().err().map(String::as_str)).as_bytes()).await;
    let _ = line.shutdown().await;
    result
}

/// Signs out of this computer. Google ends the sign-in of every computer at once, so it is told only with `everywhere`.
#[tauri::command]
pub async fn google_sign_out(vault: State<'_, Vault>, net: State<'_, Net>, gate: State<'_, Gate>, everywhere: bool) -> Result<(), String> {
    let _one = gate.refresh.lock().await;
    let account = vault.change(|c| c.google.take())?;
    if let Some(refresh) = account.and_then(|a| a.refresh).filter(|_| everywhere) {
        let res = net.client.post(at("https://oauth2.googleapis.com/revoke")).form(&[("token", &refresh)]).timeout(Duration::from_secs(10)).send().await.map_err(|e| plain(&e))?;
        if !res.status().is_success() {
            return Err("Google didn’t confirm it. You can take the access away in your Google account, under third-party apps.".into());
        }
    }
    Ok(())
}
