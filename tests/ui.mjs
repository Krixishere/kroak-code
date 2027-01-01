// Goes through the app the way a person would, against played servers: node tests/ui.mjs [folder for pictures]
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { play, seen, start } from "./app.mjs";

const shots = process.argv[2];
if (shots) fs.mkdirSync(shots, { recursive: true });
// Of what stands in the folders now, not of an earlier build.
const root = path.resolve(import.meta.dirname, "..");
const built = fs.statSync(path.join(root, "src-tauri/target/debug/kroak-code")).mtimeMs;
for (const folder of ["app", "models", "site", "public", "src-tauri/src"])
  for (const f of fs.readdirSync(path.join(root, folder), { recursive: true, withFileTypes: true }))
    if (f.isFile() && fs.statSync(path.join(f.parentPath, f.name)).mtimeMs > built) {
      console.error(`${path.join(folder, f.name)} is newer than the app. Build it first: npx tauri build --debug --no-bundle`);
      process.exit(1);
    }

const home = fs.mkdtempSync(path.join(os.tmpdir(), "kroak-"));
/** Where the played Claude Code lies, once it is "installed". */
const claude = path.join(home, "claude");
let app = await start({ home, env: { KROAK_CLAUDE: claude } });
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
  await app.press("Skip for now");
  await app.until(() => !document.querySelector("dialog[open]"));
  assert.equal(seen.length, 0, "nor does a skipped sign-in");
});
await step("the sign never stands behind words", async () => {
  const stands = () =>
    app.run(() => {
      const [w, h] = [document.querySelector(".cd-waves"), document.querySelector(".cd-start").firstElementChild].map((e) => e?.getBoundingClientRect());
      return w ? { sign: document.querySelector(".cd-waves").dataset.sign === "true", room: (h.top - w.top) / w.height } : null;
    });
  for (const tall of [820, 760, 700, 900, 1000]) {
    await app.size(1280, tall);
    await app.until(() => document.querySelector(".cd-waves")?.dataset.ready === "true");
    await new Promise((r) => setTimeout(r, 1800));
    const now = await stands();
    await picture(`start-${tall}`);
    assert(!now.sign || now.room > 0.21, `at ${tall}: ${JSON.stringify(now)}`);
    if (tall === 1000) assert(now.sign, "there is room at 1000");
  }
  await app.size(1280, 820);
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
await step("photos and files go along with a question", async () => {
  // A photo, a PDF of one line (so its page is looked at too), without its table of contents, a Polish text of old Windows and something that can't be read.
  const line = "BT /F1 18 Tf 72 700 Td (The offer costs 4200) Tj ET";
  const pdf = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>/Contents 4 0 R>>endobj\n4 0 obj<</Length ${line.length}>>stream\n${line}\nendstream endobj\ntrailer<</Root 1 0 R>>\n%%EOF`;
  await app.run(
    async (pdf) => {
      const c = document.createElement("canvas");
      [c.width, c.height] = [600, 400];
      c.getContext("2d").fillRect(0, 0, 600, 400);
      const photo = await fetch(c.toDataURL("image/png")).then((r) => r.blob()).catch(() => null);
      const png = photo ?? new Blob([Uint8Array.from(atob(c.toDataURL("image/png").split(",")[1]), (x) => x.charCodeAt(0))]);
      const d = new DataTransfer();
      d.items.add(new File([png], "roll.png", { type: "image/png" }));
      d.items.add(new File([pdf], "offer.pdf", { type: "application/pdf" }));
      d.items.add(new File([new Uint8Array([0xbf, 0xf3, 0xb3, 0x74, 0x79])], "colour.txt", { type: "text/plain" }));
      d.items.add(new File([new Uint8Array(300).map((_, i) => i)], "odd.bin"));
      const box = document.querySelector('.cd-box input[type="file"]');
      box.files = d.files;
      box.dispatchEvent(new Event("change", { bubbles: true }));
    },
    pdf,
  );
  await app.sees("odd.bin can’t be read");
  await app.until(() => document.querySelectorAll(".cd-pinned li").length === 4 && !document.querySelector('.cd-pinned [aria-busy="true"]'));
  await app.wait(400);
  await picture("attached");
  await app.press("Send");
  await app.until((n) => document.body.innerText.split("It is done.").length > n, 3);
  const body = JSON.parse(last("/v1/responses").body);
  assert.match(body.instructions, /<attached name="offer\.pdf"[^>]*>\n(\[page 1\]\n)?The offer costs 4200/);
  assert.match(body.instructions, /<attached name="colour\.txt"[^>]*>\nżółty\n/);
  assert.match(JSON.stringify(body.input.at(-1)), /"type":"input_image","image_url":"data:image\/jpeg;base64,/);
  await picture("attached-sent");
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
await step("takes a key of a service from models/, and answers with it", async () => {
  const row = "section:last-of-type .ap-key:nth-of-type(1)";
  await app.press("Connect", row);
  await app.type(`${row} input`, "wrong-mistral-key");
  await app.press("Connect", `${row} form`);
  await app.sees("Mistral doesn’t accept this key.");
  await app.run((r) => document.querySelector(`${r} input`).select(), row);
  await app.type(`${row} input`, "real-mistral-key");
  await app.wait(2700);
  await app.press("Connect", `${row} form`);
  await app.sees("real…-key");
  await app.run((r) => document.querySelector(r).scrollIntoView({ block: "center" }), row);
  await app.wait(400);
  await picture("community");
  await app.press("Close", "dialog");
  await app.press("Models", ".cd-left");
  await app.sees("Codestral · Mistral");
  const names = await app.run(() => [...document.querySelectorAll(".cd-model b")].map((b) => b.innerText));
  assert.ok(names.includes("Mistral Small · Mistral") && !names.includes("Mistral Large · Mistral"), "only what the service has");
  await app.run(() => [...document.querySelectorAll("button.cd-model")].find((b) => b.innerText.includes("Codestral")).click());
  await app.press("Make a small page", ".cd-lists");
  const before = await app.run(() => document.body.innerText.split("It is done.").length);
  await ask("With Codestral, please");
  await app.until((n) => document.body.innerText.split("It is done.").length > n, before);
  const r = last("/v1/chat/completions", "api.mistral.ai");
  assert.equal(r.headers.authorization, "Bearer real-mistral-key");
  assert.equal(JSON.parse(r.body).model, "codestral-latest");
  play.limit = true;
  await ask("Too much");
  await app.sees("That was a lot at once for Mistral");
  play.limit = false;
  const all = await app.run(() => JSON.stringify({ ...localStorage }));
  assert.ok(!all.includes("real-mistral"));
  await app.press("Models", ".cd-left");
  await app.until(() => document.querySelector("button.cd-model"));
  await app.run(() => [...document.querySelectorAll("button.cd-model")].find((b) => b.querySelector("b").innerText === "GPT-6.1").click());
  await app.press("Make a small page", ".cd-lists");
  await settings("Accounts");
});
await step("a Claude of OneProvider answers", async () => {
  await app.press("Close", "dialog");
  await app.press("Models", ".cd-left");
  await app.until(() => document.querySelector("button.cd-model"));
  await app.run(() => [...document.querySelectorAll("button.cd-model")].find((b) => /Haiku 5\.5.*OneProvider/.test(b.innerText)).click());
  await app.press("Make a small page", ".cd-lists");
  await ask("Think it over");
  await app.sees("Thought over for long.");
  const r = last("/v1/messages", "api.oneprovider.dev");
  assert.equal(r.headers.authorization, "Bearer sk-real-oneprovider-key");
  assert.equal(JSON.parse(r.body).model, "claude-haiku-5-5");
  await app.press("Models", ".cd-left");
  await app.until(() => document.querySelector("button.cd-model"));
  await app.run(() => [...document.querySelectorAll("button.cd-model")].find((b) => b.querySelector("b").innerText === "GPT-6.1").click());
  await app.press("Make a small page", ".cd-lists");
  await settings("Accounts");
});
await step("a key goes to its own host only", async () => {
  const said = await app.run(async () => fetch("https://example.com/", { headers: { "x-api-key": "sk-vault-oneprovider" } }).then(() => "sent", (e) => e.message));
  assert.match(said, /isn’t for that server/);
  const plan = await app.run(async () => fetch("https://api.oneprovider.dev/v1/models", { headers: { authorization: "Bearer vault:chatgpt" } }).then(() => "sent", (e) => e.message));
  assert.match(plan, /isn’t for that server/);
  assert.ok(!seen.some((r) => r.host === "example.com"));
});
const work = path.join(app.home, "Kroak Code");
/** What the model was told its last tools gave. */
const came = () => JSON.parse(last("/v1/responses").body).input.filter((i) => i.type === "function_call_output").map((i) => i.output);
const access = async (words) => {
  await settings("Computer");
  await app.wait(500);
  await app.press(words, "dialog.cd-prefs[open] .ap-modes");
};
/** An answer is on its way as long as it can be stopped. */
const rest = () => app.until(() => !document.querySelector(".cd-send[data-stop]") && !document.querySelector(".cd-check[aria-busy=true]"));
await step("the computer is closed until it is opened", async () => {
  await app.press("Close", "dialog");
  await rest();
  play.calls = [[["computer_run", { command: "touch no.txt" }]]];
  await ask("Make a file");
  await app.until(() => document.body.innerText.includes("It is done."));
  await rest();
  assert.deepEqual(came(), [], "a tool that wasn't offered isn't run");
  assert.ok(!seen.some((r) => r.path === "/v1/responses" && /computer_/.test(JSON.stringify(JSON.parse(r.body).tools ?? []))));
  assert.ok(!fs.existsSync(work));
  play.calls = [];
});
await step("asks before a command, and takes a no", async () => {
  await access("Asks first");
  await app.wait(300);
  await picture("computer");
  await app.press("Close", "dialog");
  play.calls = [[["computer_run", { command: "echo hello > made.txt && cat made.txt" }], ["computer_list", {}]]];
  await ask("Make a file");
  await app.sees("Run this command?");
  await app.wait(700);
  await picture("question");
  assert.ok(await app.run(() => document.activeElement?.id === "ap-ask-title"), "no button has the focus");
  await app.press("Don’t allow", "dialog.ap-ask");
  await app.until(() => !document.querySelector("dialog.ap-ask[open]"));
  await rest();
  assert.match(came()[0], /said no/);
  assert.match(came()[1], /Kroak Code/);
  assert.ok(!fs.existsSync(path.join(work, "made.txt")));
});
await step("runs a command after a yes", async () => {
  play.calls = [[["computer_run", { command: "echo hello > made.txt && cat made.txt" }]], [["computer_write", { path: "note.md", text: "# Note\n" }]]];
  await ask("Make a file");
  await app.sees("Run this command?");
  await app.wait(600);
  await app.press("Allow once", "dialog.ap-ask");
  await app.sees("Change this?");
  await app.wait(700);
  await picture("question-file");
  await app.press("Allow in this folder until I close the app", "dialog.ap-ask");
  await app.until(() => !document.querySelector("dialog.ap-ask[open]"));
  await rest();
  assert.equal(came()[0], "hello");
  // One line for all it did, which opens to each of them.
  const line = (press) =>
    app.run((press) => {
      const b = [...document.querySelectorAll(".cd-it")].at(-1).querySelector(".cd-work button[aria-expanded]");
      if (press) b.click();
      return b.innerText;
    }, press);
  assert.match(await line(true), /^Wrote a file, ran a command/);
  await app.until(() => /echo hello/.test(document.querySelector(".cd-work-all")?.innerText ?? ""));
  await app.wait(600);
  assert.equal(fs.readFileSync(path.join(work, "note.md"), "utf8"), "# Note\n");
  await picture("steps");
  await settings("Computer");
  await app.sees("Allowed until you close the app");
  await app.press("Close", "dialog");
});
await step("several commands are asked for in their order, each by itself", async () => {
  play.calls = [Array.from({ length: 6 }, (_, i) => ["computer_run", { command: `echo ${i} >> order.txt; cat order.txt | tr -d "\\n"` }])];
  await ask("Count");
  for (let i = 0; i < 6; i++) {
    await app.until((i) => document.querySelector("dialog.ap-ask[open] .ap-what")?.innerText.startsWith(`echo ${i} `), i);
    await app.wait(500);
    await app.press("Allow once", "dialog.ap-ask");
  }
  await rest();
  assert.deepEqual(came(), ["0", "01", "012", "0123", "01234", "012345"]);
});
await step("Stop takes the question away", async () => {
  play.calls = [[["computer_run", { command: "touch late.txt" }]]];
  await ask("Make a file");
  await app.sees("Run this command?");
  await app.run(() => document.querySelector(".cd-send[data-stop]").click());
  await app.until(() => !document.querySelector("dialog.ap-ask[open]"));
  await rest();
  assert.ok(!fs.existsSync(path.join(work, "late.txt")));
});
await step("works on its own only after one more look", async () => {
  await access("Works on its own");
  await app.sees("Let it work without asking?");
  await app.wait(700);
  await picture("sure");
  await app.press("Let it work", "dialog.ap-ask");
  await app.until(() => document.querySelector(".ap-modes [aria-checked=true]")?.innerText.includes("Works on its own"));
  await app.press("Close", "dialog");
  play.calls = [[["computer_put_project", {}]], [["computer_run", { command: "ls */index.html" }]]];
  await ask("Lay it on the disk");
  await rest();
  await app.sees("Ran a command, laid the project on the disk");
  assert.match(came()[1], /index\.html/);
});
const heard = () => fs.readFileSync(path.join(home, "claude-heard.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const plays = (o) => fs.writeFileSync(path.join(home, "claude-play.json"), JSON.stringify({ text: play.page.replace("It is done.", "Claude is done."), ...o }));
await step("signs in with Claude, through Claude Code", async () => {
  await settings("Accounts");
  await app.sees("Claude Code isn’t on this computer yet");
  fs.copyFileSync(path.join(import.meta.dirname, "claude.mjs"), `${claude}.mjs`);
  fs.writeFileSync(claude, `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(`${claude}.mjs`)} "$@"\n`, { mode: 0o755 });
  await app.press("Look again", ".ap-claude");
  await app.press("Sign in to Claude", ".ap-claude");
  await app.sees("Claude Code has opened your browser");
  await app.sees("Using your Claude account");
  await app.sees("Claude Sonnet 5.6, Claude Opus 5.6, Claude Fable 5.2");
  await app.sees("This week");
  assert.deepEqual(heard()[0], { login: "--claudeai" });
  await app.run(() => document.querySelector(".ap-claude").scrollIntoView({ block: "center" }));
  await app.wait(500);
  await picture("claude");
  await app.press("Close", "dialog");
});
await step("Claude answers, and uses the computer as the app allows it", async () => {
  await app.press("Models", ".cd-left");
  await app.until(() => document.querySelector("button.cd-model"));
  await app.run(() => [...document.querySelectorAll("button.cd-model")].find((b) => b.querySelector("b").innerText === "Claude Opus 5.6" && /Claude account/.test(b.innerText)).click());
  await app.press("Make a small page", ".cd-lists");
  await app.sees("5 hours: 34%");
  plays({ calls: [["computer_run", { command: "echo from claude > claude.txt && cat claude.txt" }], ["computer_list", {}]] });
  await ask("Now you, Claude");
  await app.sees("Claude is done.");
  await rest();
  const all = heard();
  const { args, kroak, folder } = all.findLast((x) => x.args);
  assert.equal(args[args.indexOf("--model") + 1], "opus");
  assert.equal(args[args.indexOf("--tools") + 1], "", "it has no tool of its own");
  assert.equal(args[args.indexOf("--setting-sources") + 1], "");
  assert.deepEqual([kroak, folder], [[], []]);
  const asked = all.findLast((x) => x.asked).asked[0].text;
  assert.match(asked, /<message from="user">\n[^]*The newest message, which you answer now:\n\nNow you, Claude/);
  assert.ok(all.findLast((x) => x.system).system[0].length > 500);
  const { got } = all.findLast((x) => x.got);
  assert.equal(got[0], "from claude");
  assert.match(got[1], /claude\.txt/);
  await app.wait(600);
  await picture("claude-answer");
});
await step("shows how full the context is, and what is left of the plan", async () => {
  // 1000 read and 40 written, of 8000.
  await app.until(() => /13%/.test(document.querySelector(".cd-room")?.getAttribute("aria-label") ?? ""));
  await app.sees("5 hours: 34%");
  await app.sees("week: 12%");
  await app.run(() => document.querySelector(".cd-room").click());
  await app.sees("1K of 8K tokens");
  await app.sees("Fable this week");
  await app.wait(400);
  await picture("room");
  await app.run(() => document.querySelector(".cd-menu:popover-open").hidePopover());
});
await step("a model the plan doesn’t cover isn’t asked", async () => {
  const pick = async (name) => {
    await app.press("Models", ".cd-left");
    await app.until(() => document.querySelector("button.cd-model"));
    await app.run((name) => [...document.querySelectorAll("button.cd-model")].find((b) => b.querySelector("b").innerText === name).click(), name);
    await app.press("Make a small page", ".cd-lists");
  };
  const account = (now) => fs.writeFileSync(path.join(home, "claude-account.json"), JSON.stringify(now));
  const asked = heard().filter((x) => x.asked).length;
  account({ plan: "pro" });
  await settings("Accounts");
  await app.press("Use another account", ".ap-claude");
  await app.sees("Not in this plan: Claude Fable 5.2");
  await app.run(() => document.querySelector(".ap-claude").scrollIntoView({ block: "center" }));
  await app.wait(400);
  await picture("claude-pro");
  await app.sees("What you write to an AI isn’t private");
  await app.run(() => [...document.querySelectorAll(".ap-trust")].at(1).scrollIntoView({ block: "center" }));
  await app.wait(300);
  await picture("private");
  await app.press("Close", "dialog");
  await pick("Claude Fable 5.2");
  await app.sees("Your Claude Pro plan doesn’t cover Claude Fable 5.2.");
  await app.sees("or get Max or Ultra");
  await app.type("#box", "Hello, Fable");
  assert.equal(await app.run(() => [...document.querySelectorAll(".cd-send")].every((b) => b.disabled)), true);
  await app.wait(400);
  await picture("fable");
  // Max has it, but Fable’s own week is used up: it would go on from paid credits.
  account({ used: [34, 50, 100] });
  await app.press("Check again", ".ap-stop");
  await app.sees("What your Claude Max plan has for Claude Fable 5.2 this week is used up.");
  await app.sees("It goes on at");
  account({});
  await app.press("Check again", ".ap-stop");
  await app.until(() => !document.querySelector(".ap-stop"));
  assert.equal(heard().filter((x) => x.asked).length, asked, "nothing was asked of it");
  await app.run(() => {
    const box = document.querySelector("#box");
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(box, "");
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await pick("Claude Opus 5.6");
});
await step("a used-up Claude plan says when it goes on", async () => {
  plays({ limit: Date.now() / 1000 + 3600 });
  await ask("One more, Claude");
  await app.sees("The usage of your Claude plan is used up for now. It goes on at");
  assert.ok(await app.run(() => [...document.querySelectorAll("a.btn")].some((a) => a.href === "https://claude.ai/settings/usage")));
  await rest();
});
await step("asks again when the plan goes on, or goes on with another model", async () => {
  await app.press("Ask again at", ".cd-it");
  await app.sees("The last question once more");
  await app.sees("Planned for");
  await app.wait(300);
  await picture("limit");
  await app.press("Don’t send it", ".cd-waiting");
  await app.until(() => !document.querySelector(".cd-waiting"));
  await app.press("Go on with another model", ".cd-it");
  await app.until(() => document.querySelector(".cd-menu:popover-open"));
  await app.run(() => [...document.querySelectorAll(".cd-menu:popover-open [role=menuitem]")].find((b) => b.innerText.startsWith("GPT-6.1\n") || /^GPT-6.1 /.test(b.innerText)).click());
  await rest();
  await app.until(() => /^GPT-6.1/.test([...document.querySelectorAll(".cd-it > footer > span")].at(-1)?.innerText.trim() ?? ""));
  await app.press("Models", ".cd-left");
  await app.until(() => document.querySelector("button.cd-model"));
  await app.run(() => [...document.querySelectorAll("button.cd-model")].find((b) => b.querySelector("b").innerText === "Claude Opus 5.6" && /Claude account/.test(b.innerText)).click());
  await app.press("Make a small page", ".cd-lists");
});
await step("a question written meanwhile goes after the answer", async () => {
  const many = () => app.run(() => document.querySelectorAll(".cd-you").length);
  plays({ slow: 2500 });
  await ask("First, Claude");
  await app.type("#box", "Second, Claude");
  await app.press("Send it after this answer");
  await app.sees("Goes after this answer");
  await picture("queue");
  const n = await many();
  plays({});
  await app.until((n) => document.querySelectorAll(".cd-you").length === n && !document.querySelector(".cd-waiting"), n + 1);
  await rest();
  assert.match(heard().findLast((x) => x.asked).asked[0].text, /Second, Claude$/);
});
await step("a question waits for its time, and for a word after a stop", async () => {
  await app.type("#box", "Much later");
  await app.press("Add to the question");
  await app.press("Send later", ".cd-menu:popover-open");
  await app.sees("Tomorrow morning");
  await app.wait(300);
  await picture("later");
  await app.press("Tomorrow morning", ".cd-menu:popover-open");
  await app.sees("Planned for tomorrow");
  await app.press("Don’t send it", ".cd-waiting");
  plays({ hang: true });
  await ask("Wait, Claude");
  await app.type("#box", "And then this");
  await app.press("Send it after this answer");
  await app.run(() => document.querySelector(".cd-send[data-stop]").click());
  await app.sees("Waits for you");
  plays({});
  await app.press("Send it now", ".cd-waiting");
  await app.until(() => !document.querySelector(".cd-waiting"));
  await rest();
  assert.match(heard().findLast((x) => x.asked).asked[0].text, /And then this$/);
});
await step("a copy goes on by itself", async () => {
  const title = await app.run(() => document.querySelector(".cd-title button").innerText);
  const n = await app.run(() => document.querySelectorAll(".cd-you").length);
  await app.run(() => document.querySelector('.cd-it [aria-label="Go on from here in a copy"]').click());
  await app.sees(`${title} (copy)`);
  assert.ok((await app.run(() => document.querySelectorAll(".cd-you").length)) < n);
  await app.press(`More for ${title} (copy)`, ".cd-lists");
  await app.press("Delete", ".cd-menu:popover-open");
  await app.run((t) => [...document.querySelectorAll(".cd-row > button:first-child")].find((b) => b.innerText.trim() === t).click(), title);
});
await step("Stop ends Claude Code", async () => {
  plays({ hang: true });
  await ask("Once more, Claude");
  const runs = () => fs.readdirSync("/proc").some((p) => /^\d+$/.test(p) && fs.existsSync(`/proc/${p}/cmdline`) && fs.readFileSync(`/proc/${p}/cmdline`, "utf8").includes(`${claude}.mjs`));
  for (let i = 0; i < 50 && !runs(); i++) await app.wait(100);
  assert.ok(runs());
  await app.run(() => document.querySelector(".cd-send[data-stop]").click());
  await rest();
  for (let i = 0; i < 20 && runs(); i++) await app.wait(100);
  assert.ok(!runs());
});
await step("stops using the Claude account, which stays signed in", async () => {
  await settings("Accounts");
  await app.run(() => [...document.querySelectorAll(".ap-claude button")].find((b) => b.innerText.includes("Stop using it")).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, isPrimary: true })));
  await app.sees("Use someone@example.com");
  assert.ok(fs.existsSync(path.join(home, "claude-signed.json")));
  await app.press("Close", "dialog");
  await app.press("Models", ".cd-left");
  await app.until(() => document.querySelector("button.cd-model"));
  await app.run(() => [...document.querySelectorAll("button.cd-model")].find((b) => b.querySelector("b").innerText === "GPT-6.1").click());
  await app.press("Make a small page", ".cd-lists");
});
await step("every tab opens", async () => {
  await app.until(() => !document.querySelector("dialog[open]"));
  for (const name of ["Agents", "Images", "Effects", "Skills and servers", "Models"]) {
    await app.press(name, ".cd-left");
    await app.until((n) => document.querySelector(".cd-left nav [aria-current=page]")?.innerText.trim() === n && [...document.querySelector(".cd-main").children].at(-1).innerText.trim().length > 40, name);
  }
});
await step("the models say what they can", async () => {
  await app.press("Models", ".cd-left");
  await app.until(() => document.querySelector("button.cd-model"));
  const facts = await app.run(() => Object.fromEntries([...document.querySelectorAll("button.cd-model")].map((b) => [b.querySelector("b").innerText, b.innerText])));
  assert.match(facts["GPT-6.1"], /272K\s+tokens in/, "what the plan's own list says");
  assert.match(facts["GPT-6.1"], /ChatGPT plan/);
  assert.match(facts["Codestral · Mistral"], /256K\s+tokens in/);
  assert.match(facts["Codestral · Mistral"], /Mistral/);
  assert.ok(!/tokens in/.test(facts["GPT-6.1 mini"]), "nothing is made up");
  await app.sees("providers");
  await app.wait(400);
  await picture("models");
  await app.press("Make a small page", ".cd-lists");
});
await step("tells about itself", async () => {
  await settings("App");
  await app.run(() => [...document.querySelectorAll("dialog .cd-set")].find((e) => e.innerText.includes("About Kroak Code")).querySelector("button").click());
  await app.until(() => /Version\s+[\d.]+ beta[^]*Build\s+[0-9a-f]{7}[^]*Engine\s+WebKitGTK [\d.]+[^]*Safety\s+How to check[^]*Made by\s+krix/.test(document.querySelector(".ap-about[open]")?.innerText));
  await app.wait(700);
  await picture("about");
  await app.press("Close", ".ap-about");
  await app.until(() => !document.querySelector(".ap-about[open]"));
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
await app.end();
await step("nothing readable is left on the disk", async () => {
  const files = fs.readdirSync(home, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  for (const f of files) {
    const text = fs.readFileSync(path.join(f.parentPath, f.name), "latin1");
    for (const s of [play.access, play.refresh, "sk-real-oneprovider-key", "real-mistral-key"]) assert.ok(!text.includes(s), `${f.name} holds a key`);
  }
});
if (!failed) app = await start({ home });
await step("a restart keeps the conversation and the sign-in", async () => {
  await app.sees("Make a small page that says hello");
  await app.sees("Używa planu ChatGPT");
});
await step("after a restart it asks again", async () => {
  await app.press("Ustawienia, Ctrl przecinek");
  await app.press("Komputer", "dialog");
  await app.until(() => document.querySelector(".ap-modes [aria-checked=true]")?.innerText.includes("Najpierw pyta"));
  await app.wait(400);
  await picture("computer-pl");
  await app.press("Zamknij", "dialog");
});
await step("signs out, and ChatGPT hears of it", async () => {
  await app.press("Ustawienia, Ctrl przecinek");
  await app.press("Konta", "dialog");
  await app.hold("Wyloguj");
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
