# Kroak Code

Build pages, apps and bots by talking to an AI. A small desktop app for Windows and macOS, written in Rust with [Tauri](https://tauri.app): the window is the browser engine the system already has, so the app doesn't bring one along.

- Sign in with ChatGPT and use the plan you have, or bring a key of your own: Claude, OneProvider, TomDaCat AI, and Cloudflare for pictures.
- A project runs next to the conversation, closed off from the app and from your keys.
- Conversations and projects stay on your computer. Questions go straight to the service you picked, with no server in between.
- New versions are fetched by themselves. Only ones signed with the key of this project are taken.
- On macOS 26 the controls are made of the system's own Liquid Glass.
- English and Polish.

## Install

Take the newest file from [Releases](https://github.com/Krixishere/kroak-code/releases/latest).

| System | File | Needs |
| --- | --- | --- |
| Windows | `Kroak-Code-…-windows.exe` | Windows 10 or 11, 64-bit |
| macOS | `Kroak-Code-…-macos.dmg` | macOS 15 or later, Apple or Intel |

The app isn't signed with a certificate paid for at Microsoft or Apple, so the first start brings a warning. On Windows choose **More info**, then **Run anyway**. On a Mac open it once, then go to **System Settings, Privacy & Security** and choose **Open Anyway**.

## Where the keys are

Keys and the ChatGPT sign-in are encrypted on disk, and the key to that lies in the Credential Manager of Windows or the Keychain of macOS. The page in the window never holds them: it has stand-ins, and the Rust side puts the real key in only for the server it belongs to.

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
| `site/`, `public/` | Kroak Code as it is on the site. Made by `npm run sync -- <folder of the site>`, so don't edit it here |
| `scripts/patches.mjs` | The few places where the app differs from the site |
| `tests/` | Goes through the built app on Linux, against played servers: `npm test` |

## Release

Raise `version` in `package.json` and push to `main`. GitHub builds both systems, starts them, and publishes the release. It needs the repository secret `TAURI_SIGNING_PRIVATE_KEY`, the other half of the public key in `src-tauri/tauri.conf.json`. Without that key no installed app will ever take an update again, so keep a copy.

## Licence

[MIT](LICENSE). Parts by others keep their own: the wave in `site/components/code/wave-field.ts` comes from [React Bits](https://reactbits.dev) (MIT with the Commons Clause), the libraries for projects are listed in `public/kit/licences.txt`, and the typefaces Mona Sans and Geist Mono are under the SIL Open Font License.

ChatGPT, Claude and the other names belong to their owners, who have nothing to do with this app.
