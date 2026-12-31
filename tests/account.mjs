// Conversations kept in an account at krixishere.org, on two computers, against a played site: node tests/account.mjs [folder for pictures]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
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
    await Promise.resolve(picture("failed-account")).catch(() => {});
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
const sums = (t) => createHash("sha256").update(t).digest("hex");
const unpacked = (c) => gunzipSync(c.bytes).toString();
const copies = () => [...play.copies.values()];
const held = () => copies().filter((c) => c.bytes).map(unpacked);
const kept = async (ok) => {
  for (let i = 0; i < 100 && !ok(held()); i++) await app.wait(100);
  assert.ok(ok(held()), JSON.stringify(held()).slice(0, 400));
};
await step("greets once, and a sign-in that is broken off says so", async () => {
  await app.until(() => document.querySelector(".ap-hello[open]"));
  await app.wait(600);
  await picture("hello");
  play.denies = true;
  await app.press("Sign in", ".ap-hello");
  await app.sees("The sign-in wasn’t finished");
  play.denies = false;
});
await step("keeps the conversations in the account", async () => {
  await app.press("Sign in", ".ap-hello");
  await app.until(() => !document.querySelector("dialog[open]") && document.querySelector(".ap-who")?.innerText.includes("Someone Else"));
  await kept((all) => all.length > 0);
  assert.ok(held().some((t) => t.includes("A page that says hello") && t.includes("Zażółć")));
  for (const [id, c] of play.copies) assert.equal(c.sum, sums(unpacked(c)), id);
  await settings("Accounts");
  await app.until(() => /\d+ conversations?,/.test(document.querySelector("[data-account=in]")?.innerText));
  const q = last("/code/app", "krixishere.org").query;
  assert.deepEqual(Object.keys(q).toSorted(), ["challenge", "lang", "port", "state"]);
  await app.wait(500);
  await picture("account");
  // The site answers nobody who comes from a page (src/server/app-api.ts there).
  for (const r of seen.filter((r) => r.path.startsWith("/api/app/"))) assert.ok(!("origin" in r.headers) && !("sec-fetch-site" in r.headers), JSON.stringify(r.headers));
  const said = await app.run(async () => fetch("https://api.openai.com/v1/models", { headers: { authorization: "Bearer vault:krixishere" } }).then(() => "sent", (e) => e.message));
  assert.match(said, /isn’t for that server/);
});
await step("sends only what changed", async () => {
  const sent = () => seen.filter((r) => r.host === "krixishere.org" && r.path.includes("/chats/")).length;
  const before = sent();
  await app.press("Sync now", "dialog");
  await app.wait(1500);
  assert.equal(sent(), before);
});
const face = () => document.querySelector(".ap-who img")?.src ?? "";
await step("a name and a picture go to the account", async () => {
  await app.run(() => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    const name = document.querySelector(".ap-me .field");
    name.focus();
    set.call(name, "  Frog   of the Pond ");
    name.dispatchEvent(new Event("input", { bubbles: true }));
    name.blur();
  });
  await app.until(() => document.querySelector(".ap-who").innerText.includes("Frog of the Pond"));
  await app.run(async () => {
    const c = document.createElement("canvas");
    [c.width, c.height] = [600, 900];
    const g = c.getContext("2d");
    const sky = g.createLinearGradient(0, 0, 600, 900);
    sky.addColorStop(0, "#9be15d");
    sky.addColorStop(1, "#00745a");
    g.fillStyle = sky;
    g.fillRect(0, 0, 600, 900);
    g.fillStyle = "#fff";
    for (const x of [200, 400]) g.beginPath(), g.arc(x, 330, 80, 0, 7), g.fill();
    g.fillStyle = "#000";
    for (const x of [210, 410]) g.beginPath(), g.arc(x, 330, 34, 0, 7), g.fill();
    const files = new DataTransfer();
    files.items.add(new File([await new Promise((r) => c.toBlob(r))], "me.png", { type: "image/png" }));
    const input = document.querySelector(".ap-me input[type=file]");
    input.files = files.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await app.until(face);
  for (let i = 0; i < 100 && !(play.me?.picture && play.me.name === "Frog of the Pond"); i++) await app.wait(100);
  assert.equal(play.me.name, "Frog of the Pond");
  assert.match(play.me.picture, /^data:image\/(webp|jpeg);base64,/);
  assert.ok(play.me.picture.length < 60_000, `${play.me.picture.length}`);
  await app.wait(400);
  await picture("account-me");
});
await step("the sign-in lies nowhere in the open", async () => {
  const [token] = play.members;
  assert.ok(!(await app.run(() => JSON.stringify({ ...localStorage }) + document.documentElement.outerHTML)).includes(token));
  for (const f of fs.readdirSync(home, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())) assert.ok(!fs.readFileSync(path.join(f.parentPath, f.name), "latin1").includes(token), `${f.name} holds it`);
});
await step("tells what is new in a version, once after it came", async () => {
  await app.run(() => {
    window.old = true;
    localStorage.setItem("kroak:version", "0.0.1");
    setTimeout(() => location.reload(), 50);
  });
  await app.until(() => !window.old && document.querySelector(".ap-new[open] li"));
  await app.wait(600);
  await picture("whats-new");
  await app.press("Got it", ".ap-new");
  await app.until(() => !document.querySelector("dialog[open]"));
  assert.notEqual(await app.run(() => localStorage.getItem("kroak:version")), "0.0.1");
});
if (!failed) await app.end();
// Another computer of the same person, with another version of the same conversation on it.
const second = fs.mkdtempSync(path.join(os.tmpdir(), "kroak-"));
if (!failed) app = await start({ home: second });
await step("another computer gets them, and loses nothing of its own", async () => {
  await app.press("Skip for now");
  await app.sees("Nothing is connected yet");
  const one = JSON.parse(held().find((t) => t.includes("A page that says hello")));
  await put({ ...one, title: "My other version" });
  await app.sees("My other version");
  assert.ok(!(await app.run(() => Boolean(document.querySelector("dialog[open]")))), "it doesn't greet twice");
  await app.press("Sign in", ".cd-left");
  await app.press("Sign in", "dialog [data-account=out]");
  await app.sees("My other version (from this computer)");
  await app.until((t) => document.querySelector(".cd-left").innerText.includes(t), one.title);
  await kept((all) => all.some((t) => t.includes("from this computer")));
});
await step("name and picture are there too, and follow what is changed elsewhere", async () => {
  await app.until((src) => document.querySelector(".ap-who img")?.src === src && document.querySelector(".ap-who").innerText.includes("Frog of the Pond"), play.me.picture);
  play.me = { name: "Renamed at home", picture: "", at: play.me.at + 5 };
  await app.press("Sync now", "dialog");
  await app.until(() => !document.querySelector(".ap-who img") && document.querySelector(".ap-who").innerText.includes("Renamed at home"));
  // What isn't a picture is not put into the page.
  play.me = { name: "Renamed at home", picture: "https://elsewhere.example/a.png", at: play.me.at + 5 };
  await app.press("Sync now", "dialog");
  await app.wait(600);
  assert.equal(await app.run(face), "");
});
await step("a change made elsewhere arrives", async () => {
  const [id, c] = [...play.copies].find(([, c]) => c.bytes && unpacked(c).includes("from this computer"));
  const text = unpacked(c).replace("My other version (from this computer)", "Renamed elsewhere");
  play.copies.set(id, { sum: sums(text), bytes: gzipSync(text) });
  await app.press("Sync now", "dialog");
  await app.until(() => document.querySelector(".cd-left").innerText.includes("Renamed elsewhere"));
});
await step("what is deleted here is deleted in the account", async () => {
  await settings("Storage");
  await app.sees("What you delete here is deleted from your account");
  await app.hold("Delete everything here");
  await kept((all) => all.length === 0);
  assert.ok(copies().length > 0, "a note stays, so that other computers hear of it");
});
if (!failed) {
  await app.end();
  app = await start({ home });
}
await step("it is gone from the first computer too", async () => {
  await app.until(() => document.querySelector(".cd-left") && document.readyState === "complete");
  await settings("Accounts");
  await app.until(() => /^0 conversations,/m.test(document.querySelector("[data-account=in]")?.innerText));
  assert.ok(!(await app.run(() => document.querySelector(".cd-left").innerText)).includes("A page that says hello"));
});
await step("takes the copies back and ends every sign-in", async () => {
  await app.hold("Delete");
  await app.until(() => document.querySelector("[data-account=out]"));
  assert.ok(!play.copies.size && !play.members.size);
});
if (!failed) {
  await app.end();
  app = await start({ home: second });
}
await step("the other computer sees that its sign-in has ended", async () => {
  await settings("Accounts");
  await app.sees("Your sign-in has ended");
  assert.ok(await app.run(() => Boolean(document.querySelector("[data-account=out]"))));
});
if (!failed) await app.end();
for (const dir of [home, second])
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* the desktop portal may still hold its folder */
  }
process.exit(failed ? 1 : 0);
