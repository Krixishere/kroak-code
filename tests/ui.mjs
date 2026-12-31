// Goes through the app the way a person would, against played servers: node tests/ui.mjs [folder for pictures]
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { play, seen, start } from "./app.mjs";

const shots = process.argv[2];
if (shots) fs.mkdirSync(shots, { recursive: true });
// Of what stands in the folders now, not of an earlier build.
const root = path.resolve(import.meta.dirname, "..");
const built = fs.statSync(path.join(root, "src-tauri/target/debug/kroak-code")).mtimeMs;
for (const folder of ["app", "site", "public", "src-tauri/src"])
  for (const f of fs.readdirSync(path.join(root, folder), { recursive: true, withFileTypes: true }))
    if (f.isFile() && fs.statSync(path.join(f.parentPath, f.name)).mtimeMs > built) {
      console.error(`${path.join(folder, f.name)} is newer than the app. Build it first: npx tauri build --debug --no-bundle`);
      process.exit(1);
    }

let app = await start();
const picture = (name) => (shots ? app.picture(path.join(shots, `${name}.png`)) : undefined);
const last = (p, host = "api.openai.com") => seen.filter((r) => r.host === host && r.path === p).at(-1);
let failed = false;
const step = async (name, f) => {
  if (failed) return;
  try {
    await f();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed = true;
    console.log(`FAIL ${name}\n${e.stack}`);
    await Promise.resolve(picture("failed")).catch(() => {});
  }
};
/** How high it stands, in px. */
const height = (css) => app.run((c) => document.querySelector(c).getBoundingClientRect().height, css);
const settings = async (page) => {
  if (!(await app.run(() => Boolean(document.querySelector("dialog.cd-prefs[open] #cd-prefs-title"))))) await app.press("Settings, Ctrl comma");
  await app.press(page, "dialog");
};
const ask = async (words) => {
  // A closing window still holds the page.
  await app.until(() => !document.querySelector("dialog[open]"));
  await app.run(() => [...document.querySelectorAll("textarea")].find((t) => t.closest(":has(> * .cd-send, > .cd-send)"))?.setAttribute("id", "box"));
  await app.type("#box", words);
  await app.press("Send");
};

await step("nothing is connected at first", async () => {
  await app.sees("Nothing is connected yet");
  assert.equal(seen.length, 0, "a fresh app asks nobody anything");
});
await step("a denied sign-in says so", async () => {
  play.denies = true;
  await app.press("Continue with ChatGPT");
  await app.press("Continue with ChatGPT", "dialog");
  await app.sees("ChatGPT wasn’t allowed");
  play.denies = false;
});
await step("signs in with ChatGPT", async () => {
  await app.press("Continue with ChatGPT", "dialog");
  await app.sees("You’re using your ChatGPT plan");
  await app.wait(700);
  await picture("welcome");
  assert.ok((await height(".ap-welcome")) < 320);
  await app.press("Got it");
  await app.sees("someone@example.com");
  await app.sees("GPT-6.1, GPT-6.1 mini");
  const q = last("/api/accounts/authorize", "auth.openai.com").query;
  assert.equal(q.code_challenge_method, "S256");
  assert.match(q.ext_agent_host_id, /^urn:uuid:[0-9a-f-]{36}$/);
  assert.match(q.redirect_uri, /^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/);
  await app.wait(500);
  await picture("accounts");
});
await step("no token is on the page", async () => {
  const all = await app.run(() => JSON.stringify({ ...localStorage }) + document.documentElement.outerHTML);
  assert.ok(play.access && !all.includes(play.access) && !all.includes(play.refresh));
});
await step("builds a page with the plan", async () => {
  await app.press("Close", "dialog");
  await app.sees("Using ChatGPT plan");
  await ask("Make a small page that says hello");
  await app.sees("It is done.");
  const r = last("/v1/responses");
  const body = JSON.parse(r.body);
  assert.equal(r.headers.authorization, `Bearer ${play.access}`);
  assert.equal(body.model, "gpt-6.1");
  assert.equal(body.store, false);
  assert.ok(body.instructions.length > 500 && !body.input.some((i) => i.role === "system"));
  await app.wait(5000);
  await picture("project");
  const [mic, send] = await app.run(() => [".cd-mic", ".cd-send"].map((c) => document.querySelector(`.cd-box ${c}`).getBoundingClientRect()).map((b) => b.top + b.height / 2));
  assert.ok(Math.abs(mic - send) < 3, "the buttons of the box stand in one line");
});
await step("the project can't reach the app", async () => {
  // The frame has an origin of its own: the page can't look in, and the look of the project has to say it.
  const frame = await app.until(() => {
    const f = document.querySelector("iframe");
    return f && { sandbox: f.getAttribute("sandbox"), closed: f.contentDocument === null, doc: f.srcdoc.length };
  });
  assert.ok(frame.closed && !/allow-same-origin/.test(frame.sandbox ?? ""), JSON.stringify(frame));
  const inside = await app.inFrame(async () => ({
    bridge: "__TAURI_INTERNALS__" in window || "__TAURI__" in window,
    says: document.body.innerText,
    origin: window.origin,
    reads: await fetch("tauri://localhost/index.html").then((r) => r.ok, () => false),
    asks: await fetch("ipc://localhost/chatgpt", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then((r) => r.ok, () => false),
  }));
  assert.equal(inside.origin, "null");
  assert.ok(!inside.bridge && !inside.reads && !inside.asks, JSON.stringify(inside));
});
await step("an old token is renewed", async () => {
  play.short = true;
  const before = play.refresh;
  await settings("Accounts");
  await app.press("Sign in again", "dialog");
  await app.until(() => document.body.innerText.includes("Signed in"));
  await app.wait(400);
  assert.notEqual(play.refresh, before);
  await app.wait(1200);
  const old = play.access;
  play.short = false;
  await app.press("Close", "dialog");
  await ask("Again, please");
  await app.until((n) => document.body.innerText.split("It is done.").length > n, 2);
  assert.notEqual(play.access, old);
  assert.equal(last("/v1/responses").headers.authorization, `Bearer ${play.access}`);
});
await step("a used-up plan offers its settings", async () => {
  play.limit = true;
  await ask("One more");
  await app.sees("The usage of your ChatGPT plan is used up");
  assert.ok(await app.run(() => [...document.querySelectorAll("a.btn")].some((a) => a.innerText === "Manage usage" && a.href === "https://chatgpt.com/settings/usage")));
  await picture("limit");
  play.limit = false;
});
await step("takes a key of OneProvider, and refuses a wrong one", async () => {
  await settings("Accounts");
  const row = ".ap-key:nth-of-type(2)";
  await app.press("Connect", row);
  await app.type(`${row} input`, "sk-wrong-oneprovider-key");
  await app.press("Connect", `${row} form`);
  await app.until((r) => Boolean(document.querySelector(`${r} .cd-error`)), row);
  await app.run((r) => document.querySelector(`${r} input`).select(), row);
  await app.type(`${row} input`, "sk-real-oneprovider-key");
  await app.wait(2700);
  await app.press("Connect", `${row} form`);
  await app.sees("sk-r…-key");
  assert.ok((await height(".ap-toast")) < 90);
  const all = await app.run(() => JSON.stringify({ ...localStorage }));
  assert.ok(!all.includes("sk-real"));
  await app.wait(400);
  await picture("keys");
});
await step("a key goes to its own host only", async () => {
  const said = await app.run(async () => fetch("https://example.com/", { headers: { "x-api-key": "sk-vault-oneprovider" } }).then(() => "sent", (e) => e.message));
  assert.match(said, /isn’t for that server/);
  const plan = await app.run(async () => fetch("https://api.oneprovider.dev/v1/models", { headers: { authorization: "Bearer vault:chatgpt" } }).then(() => "sent", (e) => e.message));
  assert.match(plan, /isn’t for that server/);
  assert.ok(!seen.some((r) => r.host === "example.com"));
});
await step("speaks Polish", async () => {
  await settings("Answers");
  await app.press("Polski", "dialog .cd-set:first-of-type");
  await app.sees("Ustawienia");
  await settings("Konta");
  await app.sees("Własne klucze");
  await app.wait(500);
  await picture("polish");
  await app.press("Aplikacja", "dialog");
  await app.wait(700);
  await picture("app-page");
});
await step("says what a beta means", async () => {
  await app.press("Zamknij", "dialog[open]");
  await app.until(() => !document.querySelector("dialog[open]"));
  await app.press("Beta", ".cd-left");
  await app.sees("Kroak Code jest w wersji beta");
  await app.sees("Eksportuj rozmowy");
  await app.wait(500);
  await picture("beta");
  await app.press("Zamknij", ".cd-menu:popover-open");
  await app.until(() => !document.querySelector(".cd-menu:popover-open"));
});
const { home } = app;
await app.end();
await step("nothing readable is left on the disk", async () => {
  const files = fs.readdirSync(home, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  for (const f of files) {
    const text = fs.readFileSync(path.join(f.parentPath, f.name), "latin1");
    for (const s of [play.access, play.refresh, "sk-real-oneprovider-key"]) assert.ok(!text.includes(s), `${f.name} holds a key`);
  }
});
if (!failed) app = await start({ home });
await step("a restart keeps the conversation and the sign-in", async () => {
  await app.sees("Make a small page that says hello");
  await app.sees("Używa planu ChatGPT");
});
await step("signs out, and ChatGPT hears of it", async () => {
  await app.press("Ustawienia, Ctrl przecinek");
  await app.press("Konta", "dialog");
  // It wants to be held.
  await app.until(() => {
    const b = [...document.querySelectorAll("dialog button")].find((b) => b.innerText.includes("Wyloguj"));
    b?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, isPrimary: true }));
    return Boolean(b);
  });
  await app.until(() => [...document.querySelectorAll("dialog button")].some((b) => b.innerText.includes("Kontynuuj z ChatGPT") || b.innerText.includes("Continue with ChatGPT")));
  assert.ok(last("/revoke", "auth.openai.com")?.body.includes(play.refresh));
});
if (!failed) await app.end();
try {
  fs.rmSync(home, { recursive: true, force: true });
} catch {
  /* the desktop portal may still hold its folder */
}
process.exit(failed ? 1 : 0);
