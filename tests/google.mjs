// Conversations kept in Google Drive, on two computers, against a played Google: node tests/google.mjs [folder for pictures]
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { play, seen, start } from "./app.mjs";

const shots = process.argv[2];
if (shots) fs.mkdirSync(shots, { recursive: true });
let app = await start();
const { home } = app;
const picture = (name) => (shots ? app.picture(path.join(shots, `${name}.png`)) : undefined);
const last = (p, host) => seen.filter((r) => r.host === host && r.path === p).at(-1);
let failed = false;
const step = async (name, f) => {
  if (failed) return;
  try {
    await f();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed = true;
    console.log(`FAIL ${name}\n${e.stack}`);
    await Promise.resolve(picture("failed-google")).catch(() => {});
  }
};
const settings = async (page) => {
  if (!(await app.run(() => Boolean(document.querySelector("dialog.cd-prefs[open] #cd-prefs-title"))))) await app.press("Settings, Ctrl comma");
  await app.press(page, "dialog");
};
/** Lays a conversation into the store of the app, as if it had been held there. */
const put = async (chat) => {
  await app.run(async (chat) => {
    window.old = true;
    const db = await new Promise((r) => {
      const open = indexedDB.open("krix-code", 1);
      // The app may not have made it yet.
      open.onupgradeneeded = () => ["chats", "flows", "pictures"].forEach((s) => open.result.createObjectStore(s, { keyPath: "id" }));
      open.onsuccess = () => r(open.result);
    });
    await new Promise((r) => (db.transaction("chats", "readwrite").objectStore("chats").put(chat).onsuccess = r));
    setTimeout(() => location.reload(), 50);
  }, chat);
  await app.until(() => !window.old && document.querySelector(".cd-left"));
};

await step("a computer with a conversation on it", async () => {
  await app.sees("Nothing is connected yet");
  const at = Date.now();
  await put({ id: "c1", title: "A page that says hello", at, messages: [{ id: "m1", role: "user", content: "Zażółć gęślą jaźń" }], files: [{ path: "index.html", text: "<h1>Hello</h1>" }], versions: [] });
  await app.sees("A page that says hello");
});
const copies = () => [...play.drive.values()];
const inDrive = async (ok) => {
  for (let i = 0; i < 100 && !ok(copies()); i++) await app.wait(100);
  assert.ok(ok(copies()), JSON.stringify(copies()).slice(0, 400));
};
await step("without its folder, Google is of no use", async () => {
  play.noFolder = true;
  await settings("Accounts");
  await app.press("Continue with Google", "dialog");
  await app.sees("tick the box for it");
  play.noFolder = false;
});
await step("keeps the conversations with Google", async () => {
  await app.press("Continue with Google", "dialog");
  await app.sees("someone@gmail.com");
  await inDrive((all) => all.length > 0);
  await app.until(() => /\d+ conversations?,/.test(document.querySelector("[data-google=in]")?.innerText));
  assert.ok(copies().some((f) => f.text.includes("A page that says hello")));
  const q = last("/o/oauth2/v2/auth", "accounts.google.com").query;
  assert.equal(q.code_challenge_method, "S256");
  assert.equal(q.scope, "openid email profile https://www.googleapis.com/auth/drive.appdata");
  await app.run(() => document.querySelector("[data-google=in]").scrollIntoView({ block: "center" }));
  await app.wait(500);
  await picture("google");
  const said = await app.run(async () => fetch("https://oauth2.googleapis.com/revoke", { headers: { authorization: "Bearer vault:google" } }).then(() => "sent", (e) => e.message));
  assert.match(said, /isn’t for that server/);
});
await step("sends only what changed", async () => {
  const sent = () => seen.filter((r) => r.host === "www.googleapis.com" && r.method !== "GET").length;
  const before = sent();
  await app.press("Sync now", "dialog");
  await app.wait(1500);
  assert.equal(sent(), before);
});
await step("the sign-in lies nowhere in the open", async () => {
  assert.ok(!(await app.run(() => JSON.stringify({ ...localStorage }))).includes(play.googleRefresh));
  for (const f of fs.readdirSync(home, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())) {
    const text = fs.readFileSync(path.join(f.parentPath, f.name), "latin1");
    for (const s of [play.google, play.googleRefresh]) assert.ok(!text.includes(s), `${f.name} holds it`);
  }
});
if (!failed) await app.end();
// Another computer of the same person, with another version of the same conversation on it.
const second = fs.mkdtempSync(path.join(os.tmpdir(), "kroak-"));
if (!failed) app = await start({ home: second });
await step("another computer gets them, and loses nothing of its own", async () => {
  await app.sees("Nothing is connected yet");
  const one = JSON.parse(copies().find((f) => f.text.includes("A page that says hello")).text);
  await put({ ...one, title: "My other version" });
  await app.sees("My other version");
  await settings("Accounts");
  await app.press("Continue with Google", "dialog");
  await app.sees("My other version (from this computer)");
  await app.until((t) => document.querySelector(".cd-left").innerText.includes(t), one.title);
  await inDrive((all) => all.some((f) => f.text.includes("from this computer")));
});
await step("a change made elsewhere arrives", async () => {
  const f = copies().find((f) => f.text.includes("from this computer"));
  f.text = f.text.replace("My other version (from this computer)", "Renamed elsewhere");
  await app.press("Sync now", "dialog");
  await app.until(() => document.querySelector(".cd-left").innerText.includes("Renamed elsewhere"));
});
await step("what is deleted here is deleted at Google", async () => {
  await settings("Storage");
  await app.sees("What you delete here is deleted in your Google Drive");
  await app.hold("Delete everything here");
  await inDrive((all) => all.every((f) => f.about.gone === "1" && f.text === "{}"));
});
if (!failed) {
  await app.end();
  // As if it had been refused before its time.
  for (const t of play.googleOk) if (t.startsWith("ya-")) play.googleOk.delete(t);
  app = await start({ home });
}
await step("it is gone from the first computer too, with a new token", async () => {
  await app.until(() => document.querySelector(".cd-left") && document.readyState === "complete");
  await settings("Accounts");
  await app.until(() => /^0 conversations,/m.test(document.querySelector("[data-google=in]")?.innerText));
  assert.ok(!(await app.run(() => document.querySelector(".cd-left").innerText)).includes("A page that says hello"));
});
await step("takes the copies back and ends every sign-in", async () => {
  await app.hold("Delete");
  await app.until(() => document.querySelector("[data-google=out]"));
  await inDrive((all) => all.length === 0 && play.googleOk.size === 0);
});
if (!failed) {
  await app.end();
  app = await start({ home: second });
}
await step("the other computer sees that its sign-in has ended", async () => {
  await settings("Accounts");
  await app.sees("Your Google sign-in has ended");
  assert.ok(await app.run(() => Boolean(document.querySelector("[data-google=out]"))));
});
if (!failed) await app.end();
for (const dir of [home, second])
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* the desktop portal may still hold its folder */
  }
process.exit(failed ? 1 : 0);
