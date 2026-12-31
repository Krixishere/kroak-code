//! Where keys and sign-ins are kept: a file sealed with a key of its own, and that key lies in the credential store of
//! the system (Keychain, Credential Manager). The file holds them because a credential of Windows is too small for a
//! sign-in. Nothing in here is ever handed to the page.

use std::{collections::BTreeMap, fs, io, path::PathBuf, sync::Mutex};

use base64::{Engine, engine::general_purpose::STANDARD};
use chacha20poly1305::{Key, KeyInit, XChaCha20Poly1305, XNonce, aead::Aead};
use serde::{Deserialize, Serialize};

const NONCE: usize = 24;

/// A key, the word that stands for it on the page, and the one server that may get it.
#[derive(Clone, Serialize, Deserialize)]
pub struct Secret {
    pub stand: String,
    pub host: String,
    pub value: String,
}

/// A registration with ChatGPT. After signing out the tokens are gone and the client stays, as OpenAI asks for.
#[derive(Clone, Default, Serialize, Deserialize)]
pub struct Account {
    pub client: String,
    pub subject: String,
    pub email: String,
    pub name: String,
    pub scopes: Vec<String>,
    pub id_token: Option<String>,
    pub access: Option<String>,
    pub refresh: Option<String>,
    /// When the access token ends, in seconds since 1970.
    pub until: u64,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Member {
    pub user: crate::account::User,
    pub token: String,
}

#[derive(Clone, Default, Serialize, Deserialize)]
pub struct Content {
    #[serde(default)]
    pub secrets: BTreeMap<String, Secret>,
    /// This computer, for ChatGPT: a random name that says nothing about it.
    #[serde(default)]
    pub host_id: Option<String>,
    #[serde(default)]
    pub accounts: Vec<Account>,
    /// The client of the account in use.
    #[serde(default)]
    pub active: Option<String>,
    /// The account at krixishere.org that keeps the conversations.
    #[serde(default)]
    pub member: Option<Member>,
}

impl Content {
    pub fn account(&self) -> Option<&Account> {
        self.accounts.iter().find(|a| Some(&a.client) == self.active.as_ref())
    }
    pub fn account_mut(&mut self) -> Option<&mut Account> {
        self.accounts.iter_mut().find(|a| Some(&a.client) == self.active.as_ref())
    }
}

pub struct Vault {
    dir: PathBuf,
    open: Mutex<Option<(Key, Content)>>,
}

impl Vault {
    pub fn new(dir: PathBuf) -> Self {
        Self { dir, open: Mutex::new(None) }
    }

    /// The system is asked for the key only once something is kept or looked for.
    fn with<T>(&self, f: impl FnOnce(&Key, &mut Content) -> Result<T, String>) -> Result<T, String> {
        let mut open = self.open.lock().map_err(|_| "The store of keys is broken. Start the app again.")?;
        if open.is_none() {
            *open = Some(self.load()?);
        }
        let (key, content) = open.as_mut().expect("just opened");
        f(key, content)
    }

    pub fn read<T>(&self, f: impl FnOnce(&Content) -> T) -> Result<T, String> {
        // Nothing kept yet: then there is no reason to touch the system's store.
        if !self.file().exists() && self.open.lock().is_ok_and(|o| o.is_none()) {
            return Ok(f(&Content::default()));
        }
        self.with(|_, c| Ok(f(c)))
    }

    /// Changes it and writes it down. If that fails, it is as it was.
    pub fn change<T>(&self, f: impl FnOnce(&mut Content) -> T) -> Result<T, String> {
        self.with(|key, content| {
            let mut next = content.clone();
            let out = f(&mut next);
            self.write(key, &next).map_err(|e| format!("Couldn’t save it on this computer: {e}"))?;
            *content = next;
            Ok(out)
        })
    }

    fn file(&self) -> PathBuf {
        self.dir.join("vault")
    }

    fn load(&self) -> Result<(Key, Content), String> {
        let sealed = match fs::read(self.file()) {
            Ok(b) => Some(b),
            Err(e) if e.kind() == io::ErrorKind::NotFound => None,
            Err(e) => return Err(format!("Couldn’t read the kept keys: {e}")),
        };
        match (own_key(&self.dir)?, sealed) {
            (Some(key), Some(sealed)) => match unseal(&key, &sealed) {
                Some(content) => return Ok((key, content)),
                // It belongs to another key. Set aside, not deleted.
                None => drop(fs::rename(self.file(), self.dir.join("vault.old"))),
            },
            (Some(key), None) => return Ok((key, Content::default())),
            (None, Some(_)) => drop(fs::rename(self.file(), self.dir.join("vault.old"))),
            (None, None) => {}
        }
        let key = Key::from(random::<32>());
        keep_own_key(&self.dir, &key)?;
        Ok((key, Content::default()))
    }

    fn write(&self, key: &Key, content: &Content) -> io::Result<()> {
        let nonce = random::<NONCE>();
        let plain = serde_json::to_vec(content)?;
        let sealed = XChaCha20Poly1305::new(key).encrypt(&XNonce::from(nonce), plain.as_slice()).map_err(|_| io::Error::other("it couldn’t be sealed"))?;
        fs::create_dir_all(&self.dir)?;
        // Written beside it and put in its place in one go: a crash leaves the old one whole.
        let fresh = self.dir.join("vault.new");
        write_private(&fresh, &[&nonce[..], &sealed].concat())?;
        fs::rename(fresh, self.file())
    }
}

fn unseal(key: &Key, sealed: &[u8]) -> Option<Content> {
    let (nonce, text) = sealed.split_at_checked(NONCE)?;
    let plain = XChaCha20Poly1305::new(key).decrypt(&XNonce::from(<[u8; NONCE]>::try_from(nonce).ok()?), text).ok()?;
    serde_json::from_slice(&plain).ok()
}

pub fn random<const N: usize>() -> [u8; N] {
    let mut b = [0; N];
    getrandom::fill(&mut b).expect("the system gives random numbers");
    b
}

fn write_private(path: &PathBuf, bytes: &[u8]) -> io::Result<()> {
    use io::Write;
    let mut o = fs::OpenOptions::new();
    o.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut o, 0o600);
    let mut f = o.open(path)?;
    f.write_all(bytes)?;
    f.sync_all()
}

fn key_from(text: &str) -> Option<Key> {
    let bytes: [u8; 32] = STANDARD.decode(text.trim()).ok()?.try_into().ok()?;
    Some(Key::from(bytes))
}

#[cfg(any(windows, target_os = "macos"))]
mod own {
    use super::*;
    fn entry() -> Result<keyring::Entry, String> {
        keyring::Entry::new("Kroak Code", "vault").map_err(|e| format!("The system’s store for passwords didn’t open: {e}"))
    }
    pub fn own_key(_: &std::path::Path) -> Result<Option<Key>, String> {
        match entry()?.get_password() {
            Ok(text) => Ok(key_from(&text)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(format!("The system’s store for passwords didn’t open: {e}")),
        }
    }
    pub fn keep_own_key(_: &std::path::Path, key: &Key) -> Result<(), String> {
        entry()?.set_password(&STANDARD.encode(key)).map_err(|e| format!("The system didn’t let me keep a password: {e}"))
    }
}

/// Linux is only for working on the app: there the key is a file that nobody else may read.
#[cfg(not(any(windows, target_os = "macos")))]
mod own {
    use super::*;
    pub fn own_key(dir: &std::path::Path) -> Result<Option<Key>, String> {
        Ok(fs::read_to_string(dir.join("vault.key")).ok().and_then(|t| key_from(&t)))
    }
    pub fn keep_own_key(dir: &std::path::Path, key: &Key) -> Result<(), String> {
        fs::create_dir_all(dir).and_then(|_| write_private(&dir.join("vault.key"), STANDARD.encode(key).as_bytes())).map_err(|e| e.to_string())
    }
}
use own::{keep_own_key, own_key};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_and_seals() {
        let dir = std::env::temp_dir().join(format!("kroak-vault-{}", u64::from_ne_bytes(random())));
        let secret = Secret { stand: "vault:x".into(), host: "example.com".into(), value: "very-secret".into() };
        Vault::new(dir.clone()).change(|c| c.secrets.insert("x".into(), secret)).unwrap();
        let bytes = fs::read(dir.join("vault")).unwrap();
        assert!(!bytes.windows(11).any(|w| w == b"very-secret"));
        assert_eq!(Vault::new(dir.clone()).read(|c| c.secrets["x"].value.clone()).unwrap(), "very-secret");
        // Changed by somebody else: it isn't believed, and it isn't thrown away.
        let mut broken = bytes;
        *broken.last_mut().unwrap() ^= 1;
        fs::write(dir.join("vault"), broken).unwrap();
        assert!(Vault::new(dir.clone()).read(|c| c.secrets.is_empty()).unwrap());
        assert!(dir.join("vault.old").exists());
        fs::remove_dir_all(dir).unwrap();
    }
}
