//! Sign in with ChatGPT, the way OpenAI describes it for open-source apps: the app registers itself for the person who
//! signs in, in their own browser, and may then use their plan for the Responses API.
//! https://developers.openai.com/siwc/token-sharing-open-source

use std::{
    sync::Mutex as Plain,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode, decode_header, jwk::JwkSet};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::State;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
    sync::{Mutex, oneshot},
};
use url::Url;

use crate::{
    net::{Net, place, plain},
    vault::{Account, Vault, random},
};

/// Stands for the access token on the page.
pub const STAND: &str = "vault:chatgpt";
pub const API: &str = "api.openai.com";
const ISSUER: &str = "https://auth.openai.com";
const RESOURCE: &str = "https://api.openai.com/v1";
const PLAN: &str = "chatgpt.tokens.use.direct";
const SCOPE: &str = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
const NEW: &str = "dynamic_agent_client";
const AGAIN: &str = "Your ChatGPT sign-in has ended. Sign in again in Settings.";

/// One at a time: a refresh token works once, and there is one browser to sign in with.
#[derive(Default)]
pub struct Gate {
    refresh: Mutex<()>,
    signing: Plain<Option<oneshot::Sender<()>>>,
}

#[derive(Serialize)]
pub struct User {
    name: String,
    email: String,
    plan: bool,
}
impl From<&Account> for User {
    fn from(a: &Account) -> Self {
        Self { name: a.name.clone(), email: a.email.clone(), plan: a.scopes.iter().any(|s| s == PLAN) }
    }
}

#[derive(Deserialize)]
struct Discovery {
    issuer: String,
    jwks_uri: String,
    revocation_endpoint: Option<String>,
}
#[derive(Deserialize)]
struct Tokens {
    access_token: String,
    refresh_token: Option<String>,
    id_token: Option<String>,
    expires_in: Option<u64>,
    scope: Option<String>,
}
#[derive(Deserialize)]
pub struct Claims {
    pub sub: String,
    nonce: Option<String>,
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub name: String,
}

pub fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs())
}
pub fn word() -> String {
    URL_SAFE_NO_PAD.encode(random::<32>())
}
pub fn at(url: &str) -> Url {
    place(&Url::parse(url).expect("a fixed address"))
}
/// Discovery names other addresses. They have to be OpenAI's own.
fn theirs(url: &str) -> Result<Url, String> {
    let u = Url::parse(url).map_err(|_| "ChatGPT answered in an unexpected way.")?;
    let ok = u.scheme() == "https" && u.host_str().is_some_and(|h| h == "openai.com" || h.ends_with(".openai.com"));
    if ok { Ok(place(&u)) } else { Err("ChatGPT answered in an unexpected way.".into()) }
}

async fn discovery(client: &Client) -> Result<Discovery, String> {
    let res = client.get(at("https://auth.openai.com/.well-known/openid-configuration")).timeout(Duration::from_secs(20)).send().await.map_err(|e| plain(&e))?;
    let d: Discovery = res.json().await.map_err(|_| "ChatGPT answered in an unexpected way.")?;
    if d.issuer.trim_end_matches('/') != ISSUER {
        return Err("ChatGPT answered in an unexpected way.".into());
    }
    Ok(d)
}

enum No {
    /// This token will never work again.
    Ended,
    Other(String),
}
async fn tokens(client: &Client, form: &[(&str, &str)]) -> Result<Tokens, No> {
    let res = client.post(at("https://auth.openai.com/api/accounts/oauth/token")).form(form).timeout(Duration::from_secs(30)).send().await.map_err(|e| No::Other(plain(&e)))?;
    let status = res.status();
    if status.is_success() {
        return res.json().await.map_err(|_| No::Other("ChatGPT answered in an unexpected way.".into()));
    }
    let body: serde_json::Value = res.json().await.unwrap_or_default();
    let code = body["error"].as_str().or(body["error"]["code"].as_str()).or(body["code"].as_str()).unwrap_or_default();
    const ENDED: [&str; 6] = ["invalid_grant", "invalid_refresh_token", "token_expired", "refresh_token_expired", "refresh_token_invalidated", "refresh_token_reused"];
    if ENDED.contains(&code) {
        return Err(No::Ended);
    }
    Err(No::Other(format!("ChatGPT didn’t accept the sign-in ({}{}{code}).", status.as_u16(), if code.is_empty() { "" } else { ", " })))
}

/// The ID token says who signed in. It is believed only if OpenAI signed it, for this app and this attempt.
async fn who(client: &Client, d: &Discovery, token: &str, app: &str, nonce: &str) -> Result<Claims, String> {
    const BAD: &str = "The sign-in couldn’t be verified. Try again.";
    let keys: JwkSet = client.get(theirs(&d.jwks_uri)?).timeout(Duration::from_secs(20)).send().await.map_err(|e| plain(&e))?.json().await.map_err(|_| BAD)?;
    check(&keys, token, app, nonce, &[ISSUER]).map_err(|_| BAD.to_string())
}
pub fn check(keys: &JwkSet, token: &str, app: &str, nonce: &str, issuers: &[&str]) -> Result<Claims, String> {
    let head = decode_header(token).map_err(|e| e.to_string())?;
    if !matches!(head.alg, Algorithm::RS256 | Algorithm::ES256 | Algorithm::PS256) {
        return Err("another algorithm".into());
    }
    let key = match &head.kid {
        Some(kid) => keys.find(kid),
        None if keys.keys.len() == 1 => keys.keys.first(),
        None => None,
    };
    let key = DecodingKey::from_jwk(key.ok_or("no such key")?).map_err(|e| e.to_string())?;
    let mut rules = Validation::new(head.alg);
    rules.set_issuer(issuers);
    rules.set_audience(&[app]);
    rules.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);
    let claims = decode::<Claims>(token, &key, &rules).map_err(|e| e.to_string())?.claims;
    if claims.nonce.as_deref() != Some(nonce) {
        return Err("another nonce".into());
    }
    Ok(claims)
}

impl Gate {
    /// An access token that still works for a while.
    pub async fn token(&self, vault: &Vault, client: &Client) -> Result<String, String> {
        let _one = self.refresh.lock().await;
        let account = vault.read(|c| c.account().cloned())?.ok_or(AGAIN)?;
        let access = account.access.ok_or(AGAIN)?;
        if account.until > now() + 300 {
            return Ok(access);
        }
        let refresh = account.refresh.ok_or(AGAIN)?;
        let form = [("grant_type", "refresh_token"), ("client_id", &account.client), ("refresh_token", &refresh), ("resource", RESOURCE)];
        match tokens(client, &form).await {
            Ok(t) => {
                let access = t.access_token.clone();
                vault.change(|c| {
                    if let Some(a) = c.accounts.iter_mut().find(|a| a.client == account.client) {
                        take(a, t);
                    }
                })?;
                Ok(access)
            }
            Err(No::Ended) => {
                vault.change(|c| {
                    if let Some(a) = c.accounts.iter_mut().find(|a| a.client == account.client) {
                        (a.access, a.refresh) = (None, None);
                    }
                })?;
                Err(AGAIN.into())
            }
            // The old one may still be good for a few minutes: a hiccup of the network shouldn't end an answer.
            Err(No::Other(_)) if account.until > now() + 20 => Ok(access),
            Err(No::Other(e)) => Err(e),
        }
    }
}
fn take(a: &mut Account, t: Tokens) {
    a.access = Some(t.access_token);
    a.until = now() + t.expires_in.unwrap_or(3600);
    a.refresh = t.refresh_token.or(a.refresh.take());
    a.id_token = t.id_token.or(a.id_token.take());
    if let Some(s) = t.scope {
        a.scopes = s.split_whitespace().map(String::from).collect();
    }
}

#[tauri::command]
pub fn chatgpt(vault: State<'_, Vault>) -> Result<Option<User>, String> {
    vault.read(|c| c.account().filter(|a| a.access.is_some()).map(User::from))
}

/// `another`: not the account of last time. `consent`: ask again whether the plan may be used.
#[tauri::command]
pub async fn chatgpt_sign_in(vault: State<'_, Vault>, net: State<'_, Net>, gate: State<'_, Gate>, another: bool, consent: bool) -> Result<User, String> {
    let (stop, stopped) = oneshot::channel();
    // A second try ends the first one.
    drop(gate.signing.lock().unwrap().replace(stop));
    tokio::select! {
        done = sign_in(&vault, &net.client, &gate, another, consent) => done,
        _ = stopped => Err("Sign-in was cancelled.".into()),
        _ = tokio::time::sleep(Duration::from_secs(600)) => Err("The sign-in took too long. Try again.".into()),
    }
}
#[tauri::command]
pub fn chatgpt_stop(gate: State<'_, Gate>) {
    drop(gate.signing.lock().unwrap().take());
}

async fn sign_in(vault: &Vault, client: &Client, gate: &Gate, another: bool, consent: bool) -> Result<User, String> {
    let host_id = match vault.read(|c| c.host_id.clone())? {
        Some(id) => id,
        None => {
            let id = format!("urn:uuid:{}", uuid());
            vault.change(|c| c.host_id.get_or_insert(id).clone())?
        }
    };
    let before = if another { None } else { vault.read(|c| c.account().cloned())? };
    let door = TcpListener::bind("127.0.0.1:0").await.map_err(|_| "Couldn’t open a door for the browser to come back through.")?;
    let back = format!("http://127.0.0.1:{}/auth/callback", door.local_addr().map_err(|e| e.to_string())?.port());
    let (state, nonce, verifier) = (word(), word(), word());
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(&verifier));

    let mut url = at("https://auth.openai.com/api/accounts/authorize");
    {
        let mut q = url.query_pairs_mut();
        q.append_pair("client_id", before.as_ref().map_or(NEW, |a| &a.client));
        match &before {
            None => drop(q.append_pair("agent_name_hint", "Kroak Code")),
            Some(a) => {
                if let Some(t) = &a.id_token {
                    q.append_pair("id_token_hint", t);
                }
                if !a.email.is_empty() {
                    q.append_pair("login_hint", &a.email);
                }
            }
        }
        if consent {
            q.append_pair("prompt", "consent");
        }
        for (k, v) in [("ext_agent_host_id", host_id.as_str()), ("response_type", "code"), ("redirect_uri", &back), ("scope", SCOPE), ("resource", RESOURCE), ("state", &state), ("nonce", &nonce), ("code_challenge_method", "S256"), ("code_challenge", &challenge)] {
            q.append_pair(k, v);
        }
    }
    show(url)?;

    let (mut line, answer) = callback(&door, &state).await?;
    let result = async {
        let got = |k: &str| answer.iter().find(|(n, _)| n == k).map(|(_, v)| v.as_str());
        match got("error") {
            Some("access_denied") => return Err("ChatGPT wasn’t allowed. You can sign in again whenever you like.".to_string()),
            Some(e) => return Err(format!("ChatGPT didn’t finish the sign-in ({}).", e.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '_').take(60).collect::<String>())),
            None => {}
        }
        let app = match (&before, got("client_id")) {
            (Some(a), Some(id)) if id != a.client => return Err("ChatGPT answered for another registration. Try again.".into()),
            (Some(a), _) => a.client.clone(),
            (None, Some(id)) if id != NEW && !id.is_empty() => id.to_string(),
            _ => return Err("ChatGPT didn’t finish the registration. Try again.".into()),
        };
        let code = got("code").ok_or("ChatGPT didn’t finish the sign-in. Try again.")?;
        let form = [("grant_type", "authorization_code"), ("client_id", &app), ("code", code), ("code_verifier", &verifier), ("redirect_uri", &back), ("resource", RESOURCE)];
        let t = tokens(client, &form).await.map_err(|e| match e {
            No::Ended => "The sign-in took too long. Try again.".to_string(),
            No::Other(e) => e,
        })?;
        let id = t.id_token.clone().ok_or("The sign-in couldn’t be verified. Try again.")?;
        let claims = who(client, &discovery(client).await?, &id, &app, &nonce).await?;
        if before.as_ref().is_some_and(|a| a.subject != claims.sub) {
            return Err("That is another ChatGPT account. Choose “Use another account” for it.".into());
        }
        let mut a = Account { client: app, subject: claims.sub, email: claims.email, name: claims.name, scopes: SCOPE.split(' ').map(String::from).collect(), ..Default::default() };
        take(&mut a, t);
        let user = User::from(&a);
        // Not while a refresh of the old tokens is on its way.
        let _one = gate.refresh.lock().await;
        vault.change(|c| {
            c.active = Some(a.client.clone());
            c.accounts.retain(|x| x.client != a.client);
            c.accounts.push(a);
        })?;
        Ok(user)
    }
    .await;
    let _ = line.write_all(page(result.as_ref().err().map(String::as_str)).as_bytes()).await;
    let _ = line.shutdown().await;
    result
}

/// Waits for the browser to come back with the answer to this attempt. Anything else that knocks is sent away.
pub async fn callback(door: &TcpListener, state: &str) -> Result<(TcpStream, Vec<(String, String)>), String> {
    loop {
        let (mut line, _) = door.accept().await.map_err(|e| e.to_string())?;
        let mut text = Vec::new();
        let mut part = [0; 4096];
        let read = async {
            while !text.windows(4).any(|w| w == b"\r\n\r\n") && text.len() < 64_000 {
                match line.read(&mut part).await {
                    Ok(n) if n > 0 => text.extend_from_slice(&part[..n]),
                    _ => break,
                }
            }
        };
        let _ = tokio::time::timeout(Duration::from_secs(5), read).await;
        if let Some(answer) = answer_in(&String::from_utf8_lossy(&text), state) {
            return Ok((line, answer));
        }
        let _ = line.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").await;
    }
}
fn answer_in(request: &str, state: &str) -> Option<Vec<(String, String)>> {
    let path = request.strip_prefix("GET ")?.split(' ').next()?;
    let url = Url::parse("http://127.0.0.1").ok()?.join(path).ok()?;
    let answer: Vec<_> = url.query_pairs().into_owned().collect();
    (url.path() == "/auth/callback" && answer.iter().any(|(k, v)| k == "state" && v == state)).then_some(answer)
}
pub fn page(wrong: Option<&str>) -> String {
    let (title, text) = match wrong {
        None => ("You’re signed in", "Go back to Kroak Code. This tab can be closed."),
        Some(e) => ("That didn’t work", e),
    };
    let html = format!(
        "<!doctype html><meta charset=utf-8><meta name=color-scheme content=dark><title>Kroak Code</title><style>html{{height:100%;background:#000;color:#fff;font:16px/1.5 system-ui}}body{{min-height:100%;display:grid;place-content:center;text-align:center;margin:0}}h1{{font-size:28px;letter-spacing:-.02em;margin:0 0 8px}}p{{margin:0;opacity:.7}}</style><h1>{title}</h1><p>{text}</p>"
    );
    format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'\r\nConnection: close\r\n\r\n{html}", html.len())
}

pub fn show(url: Url) -> Result<(), String> {
    #[cfg(debug_assertions)]
    if std::env::var("KROAK_FAKE").is_ok() {
        // The played ChatGPT needs no browser: it sends straight back.
        tauri::async_runtime::spawn(async move { reqwest::get(url).await });
        return Ok(());
    }
    open::that_detached(url.as_str()).map_err(|_| "Couldn’t open the browser.".into())
}

/// Gives back whether ChatGPT confirmed it. The app forgets the tokens in any case.
#[tauri::command]
pub async fn chatgpt_sign_out(vault: State<'_, Vault>, net: State<'_, Net>, gate: State<'_, Gate>) -> Result<bool, String> {
    let _one = gate.refresh.lock().await;
    let Some(account) = vault.read(|c| c.account().cloned())? else { return Ok(true) };
    let mut confirmed = account.refresh.is_none();
    if let Some(refresh) = &account.refresh {
        for wait in [0, 1, 3] {
            tokio::time::sleep(Duration::from_secs(wait)).await;
            let gone = async {
                let to = theirs(&discovery(&net.client).await?.revocation_endpoint.ok_or("none")?)?;
                let form = [("token", refresh.as_str()), ("token_type_hint", "refresh_token"), ("client_id", &account.client)];
                let res = net.client.post(to).form(&form).timeout(Duration::from_secs(10)).send().await.map_err(|e| plain(&e))?;
                Ok::<_, String>(res.status())
            };
            match gone.await {
                Ok(s) if s.is_success() => {
                    confirmed = true;
                    break;
                }
                Ok(s) if !s.is_server_error() => break,
                _ => {}
            }
        }
    }
    vault.change(|c| {
        if let Some(a) = c.account_mut() {
            (a.access, a.refresh, a.id_token) = (None, None, None);
        }
    })?;
    Ok(confirmed)
}

fn uuid() -> String {
    let mut b = random::<16>();
    b[6] = b[6] & 0x0f | 0x40;
    b[8] = b[8] & 0x3f | 0x80;
    let h: String = b.iter().map(|x| format!("{x:02x}")).collect();
    format!("{}-{}-{}-{}-{}", &h[..8], &h[8..12], &h[12..16], &h[16..20], &h[20..])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_only_its_own_answer() {
        let ask = |p: &str| answer_in(&format!("GET {p} HTTP/1.1\r\nHost: x\r\n\r\n"), "right");
        assert!(ask("/auth/callback?code=1&state=right").is_some());
        assert!(ask("/auth/callback?code=1&state=wrong").is_none());
        assert!(ask("/other?code=1&state=right").is_none());
        assert!(answer_in("POST /auth/callback?state=right HTTP/1.1\r\n\r\n", "right").is_none());
    }

    #[test]
    fn makes_a_version_4_uuid() {
        let id = uuid();
        assert_eq!((id.len(), &id[14..15]), (36, "4"));
        assert!("89ab".contains(&id[19..20]));
    }

    #[test]
    fn stays_with_openai() {
        assert!(theirs("https://auth.openai.com/x").is_ok());
        for bad in ["https://openai.com.evil.example/x", "http://auth.openai.com/x", "https://evilopenai.com/x"] {
            assert!(theirs(bad).is_err());
        }
    }

    #[test]
    fn refuses_unsigned_tokens() {
        let part = |v: &str| URL_SAFE_NO_PAD.encode(v);
        let nonce = word();
        let token = format!("{}.{}.", part(r#"{"alg":"none"}"#), part(&format!(r#"{{"sub":"me","iss":"https://auth.openai.com","aud":"app","exp":9999999999,"nonce":"{nonce}"}}"#)));
        assert!(check(&JwkSet { keys: vec![] }, &token, "app", &nonce, &[ISSUER]).is_err());
    }
}
