# Kroak Code

Build pages, apps and bots by talking to an AI. A small desktop app for Windows and macOS, written in Rust with [Tauri](https://tauri.app): the window is the browser engine the system already has, so the app doesn't bring one along.

- Sign in with ChatGPT or Claude and use the plan you have, or bring a key of your own: Claude, OneProvider, TomDaCat AI, and Cloudflare for pictures. More services come from [files that anybody can add](models/README.md).
- A project runs next to the conversation, closed off from the app and from your keys.
- Conversations and projects stay on your computer. Sign in, and they are also kept on [krixishere.dev](https://krixishere.dev/code) under your account, for your other computers. Questions go straight to the service you picked, with no server in between.
- New versions are fetched by themselves. Only ones signed with the key of this project are taken.
- On macOS 26 the window and its controls are made of the system's own Liquid Glass. On macOS 15 the window has the older blur.
- The AI looks at what it builds: it takes a picture whenever it wants one, and tests a page when something could be broken.
- Questions can wait: for the answer before them, for a time you pick, or until a used-up plan goes on. Or another model takes over where the first one stopped.
- If you allow it, the AI works on your computer: it runs commands (PowerShell on Windows, zsh on a Mac) and reads and changes files.
- English and Polish.

## Install

Take the newest file from [Releases](https://github.com/Krixishere/kroak-code/releases/latest).

| System | File | Needs |
| --- | --- | --- |
| Windows | `Kroak-Code-windows.exe` | Windows 10 or 11, 64-bit |
| macOS | `Kroak-Code-macos.dmg` | macOS 15 or later, Apple or Intel |

The app isn't signed with a certificate paid for at Microsoft or Apple, so the first start brings a warning. On Windows choose **More info**, then **Run anyway**. On a Mac open it once, then go to **System Settings, Privacy & Security** and choose **Open Anyway**.

## Is it safe?

We put no malware in it and know of none, and you don't have to take our word for it: the code is open, GitHub builds the files and signs where they come from, and two virus scanners go through them before a release and every week after. [SAFETY.md](SAFETY.md) says how to check each of these yourself, and what they don't prove.

## Where the keys are

Keys and the ChatGPT sign-in are encrypted on disk, and the key to that lies in the Credential Manager of Windows or the Keychain of macOS. The page in the window never holds them: it has stand-ins, and the Rust side puts the real key in only for the server it belongs to.

A Claude account works another way. Claude answers through [Claude Code](https://code.claude.com/docs/en/setup), Anthropic's own program, which you install yourself. You sign in there, and the app starts it unchanged, without any of its own tools, for each question. The app never sees your password or token and doesn't look where Claude Code keeps them ([claude.rs](src-tauri/src/claude.rs)). Anthropic's [rules](https://code.claude.com/docs/en/legal-and-compliance) decide how a plan may be used this way, and they can change. A key from the Claude Console is always the other choice.

## What the AI may do on your computer

Nothing, until you switch it on under **Settings, Computer** or beside the message box. Then you pick one of three:

| | Work folder | Commands, and everything outside of it |
| --- | --- | --- |
| Asks first | looks around, asks before a change | asks |
| Changes files | looks around and changes files | asks |
| Works on its own | doesn't ask | doesn't ask |

"Works on its own" ends when the app is closed. The file tools ask before they touch places where passwords and keys usually lie, whatever is set. A command can do whatever you can do, though, and no list of forbidden words changes that, so read it before you allow it. A command has no window, no keyboard and a time limit, and what it started ends with it.

The Rust side decides all of this (`src-tauri/src/computer.rs`), not the page.

## Build it

Node 22 or later and [what Tauri needs](https://tauri.app/start/prerequisites/).

```bash
npm ci
npm run tauri dev
npm run tauri build
```

| Folder | What is in it |
| --- | --- |
| `src-tauri/` | The app: window, keys, sign-in, requests, updates |
| `app/` | What the desktop has of its own |
| `site/`, `public/` | Kroak Code as it is on the site. Made by `npm run sync -- <folder of the site>`. A change here has to be made on the site too, or the next sync takes it away |
| `models/` | Services and models anybody can add, one file each |
| `src-tauri/installer/` | The pictures of the installers, drawn by `node scripts/art.mjs` |
| `scripts/patches.mjs` | The few places where the app differs from the site |
| `tests/` | Goes through the built app on Linux, against played servers: `npm test` |
| `.github/workflows/look.yml` | Pictures of the app on macOS, started by hand |

## Take part

Fix a mistake, add a model, correct a text: [CONTRIBUTING.md](CONTRIBUTING.md) says how. A bot reads every pull request, and nothing is taken in without the owner's approval. A security hole goes [here](SECURITY.md), where only the owner reads it. What leaves your computer stands in [PRIVACY.md](PRIVACY.md).

## Code signing policy

The installer for Windows isn't signed yet, and Windows warns you about that. How signing is going to work, who approves it and what is signed: [CODE_SIGNING.md](CODE_SIGNING.md).

## Release

Raise `version` in `package.json` and push to `main`. GitHub builds both systems, starts them, and publishes the release. It needs the repository secret `TAURI_SIGNING_PRIVATE_KEY`, the other half of the public key in `src-tauri/tauri.conf.json`. Without that key no installed app will ever take an update again, so keep a copy.

The account lives on krixishere.dev: `/code/app` signs somebody in, in the browser, and `/api/app` keeps the packed conversations, the name and the picture. `tests/fake.mjs` plays both, so none of it needs a real account.

## Licence

[MIT](LICENSE). Parts by others keep their own: the wave in `site/components/code/wave-field.ts` comes from [React Bits](https://reactbits.dev) (MIT with the Commons Clause), the libraries for projects are listed in `public/kit/licences.txt`, and the typefaces Mona Sans and Geist Mono are under the SIL Open Font License.

ChatGPT, Claude and the other names belong to their owners, who have nothing to do with this app.
