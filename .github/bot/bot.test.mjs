import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { wrong } from "../../scripts/models.mjs";
import { added, comment, look, MARK } from "./look.mjs";

const patch = (...lines) => `@@ -1,2 +10,${lines.length + 1} @@\n old\n${lines.map((l) => `+${l}`).join("\n")}`;
const file = (filename, ...lines) => ({ filename, status: "modified", changes: lines.length, patch: patch(...lines) });
const good = JSON.parse(fs.readFileSync(new URL("../../models/mistral.json", import.meta.url), "utf8"));
const see = (files, text = null) => look([files].flat(), async () => text);

test("numbers the lines that are new", () => {
  assert.deepEqual(added("@@ -1,3 +1,3 @@\n a\n-b\n+c\n d\n@@ -9 +20,2 @@\n+e\n+f"), [{ n: 2, text: "c" }, { n: 20, text: "e" }, { n: 21, text: "f" }]);
});
test("a small change of the app passes quietly", async () => {
  const s = await see(file("app/lib/later.tsx", "const a = 1;"));
  assert.deepEqual([s.stop, s.care, s.labels], [[], [], ["app"]]);
  assert.match(comment(s, { sha: "a".repeat(40), tests: "passed" }), /Nothing stands in the way/);
});
test("a key is stopped, and never repeated", async () => {
  const keys = [["sk-ant", "api03", "x".repeat(60)].join("-"), `ghp_${"a1".repeat(18)}`, `-----BEGIN ${"PRIVATE"} KEY-----`, `gsk_${"b".repeat(44)}`];
  for (const k of keys) {
    const s = await see(file("README.md", `key: ${k}`));
    assert.equal(s.stop.length, 1, k.slice(0, 8));
    assert.ok(!comment(s, { sha: "a".repeat(40), tests: "" }).includes(k));
  }
  assert.equal((await see(file("tests/ui.mjs", '"sk-real-oneprovider-key"'))).stop.length, 0);
});
test("hidden letters, programs and archives are stopped", async () => {
  assert.equal((await see(file("app/a.ts", "let admin\u202e = 1"))).stop.length, 1);
  assert.equal((await see({ filename: "app/x.wasm", status: "added", changes: 0 })).stop.length, 1);
});
test("places that matter are pointed at", async () => {
  for (const [f, label] of [["src-tauri/src/vault.rs", "rust"], [".github/workflows/check.yml", "github"], ["scripts/sync.mjs", "build"], ["app/lib/net.ts", "app"], ["package.json", "dependencies"], ["src-tauri/Cargo.toml", "dependencies"], ["strange", undefined]]) {
    const s = await see(file(f, "x"));
    assert.ok(s.areas[0].care && s.labels.includes("look closely") && (!label || s.labels.includes(label)), f);
  }
  assert.ok((await see({ filename: "app/a.ts", previous_filename: "src-tauri/src/vault.rs", status: "renamed", changes: 0 })).labels.includes("rust"));
});
test("names new addresses, dependencies and risky lines", async () => {
  const care = (await see([file("app/a.ts", 'fetch("https://evil.example.net/x")', "eval(x)"), file("package.json", '    "left-pad": "^1.0.0",'), file("src-tauri/Cargo.toml", 'thing = { git = "https://x.dev/y" }'), file("package-lock.json", '      "resolved": "https://other.example.net/a.tgz",')])).care.join("\n");
  for (const w of ["evil.example.net", "runs text as code", "left-pad ^1.0.0", "thing ", "other.example.net"]) assert.ok(care.includes(w), w);
  assert.match((await see({ filename: "tests/ui.mjs", status: "removed", changes: 9 })).care[0], /taken out/);
  assert.match((await see({ filename: "app/a.ts", status: "modified", changes: 9000 })).care[0], /by hand/);
});
test("names of files can't write into the comment", async () => {
  const s = await see(file("app/`@everyone` <img src=x>\n# hi.ts", "x"));
  const c = comment(s, { sha: "a".repeat(40), tests: "" });
  assert.ok(!c.includes("`@everyone`") && !c.includes("\n# hi"));
});
test("a service of models/ is checked", async () => {
  const f = { filename: "models/mistral.json", status: "added", changes: 1, patch: patch("x") };
  const s = await see(f, JSON.stringify(good));
  assert.deepEqual(s.stop, []);
  assert.match(s.models[0], /api\.mistral\.ai/);
  assert.equal((await see(f, "{")).stop.length, 1);
  assert.equal((await see({ ...f, filename: "models/a.js" })).stop.length, 1);
});
test("what a service may not be", () => {
  assert.deepEqual(wrong("mistral", good), []);
  for (const api of ["http://api.mistral.ai/v1", "https://api.mistral.ai/v1/", "https://10.0.0.1/v1", "https://localhost/v1", "https://a@api.mistral.ai/v1", "https://api.mistral.ai:8443/v1", "https://api.openai.com/v1", "https://xn--mstral-5va.ai/v1", "https://mıstral.ai/v1", "https://a.ai/v1?x=1", 1]) assert.ok(wrong("mistral", { ...good, api }).length, String(api));
  for (const change of [{ name: "<b>" }, { more: 1 }, { models: [] }, { models: [...good.models, good.models[0]] }, { models: [{ ...good.models[0], usd: { in: -1, out: 1 } }] }, { check: "https://x" }, { about: "a\u202eb" }]) assert.ok(wrong("mistral", { ...good, ...change }).length, JSON.stringify(change).slice(0, 60));
  assert.ok(wrong("Big Name", good).length);
});

test("the whole way, against a played GitHub", async () => {
  const sha = "c".repeat(40);
  const said = [];
  const server = http.createServer(async (q, res) => {
    let body = "";
    for await (const c of q) body += c;
    const url = new URL(q.url, "http://x");
    const p = url.pathname.replace("/repos/a/b", "");
    if (q.method !== "GET") said.push([q.method, p, body && JSON.parse(body)]);
    const pull = { number: 7, state: "open", html_url: "https://github.com/a/b/pull/7", head: { sha }, labels: [{ name: "look closely" }], author_association: "NONE", user: { type: "User" } };
    const out = { "/pulls": [{ ...pull, number: 6, head: { sha: "d".repeat(40) } }, pull], "/pulls/7/files": [file("models/mistral.json", "x")], "/contents/models/mistral.json": good, "/issues/7/comments": [{ id: 1, user: { login: "somebody" }, body: MARK }, { id: 2, user: { login: "github-actions[bot]" }, body: `${MARK} old` }] }[p] ?? {};
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(out));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const event = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bot-")), "event.json");
  fs.writeFileSync(event, JSON.stringify({ workflow_run: { head_sha: sha, status: "completed", conclusion: "success", html_url: "https://github.com/a/b/actions/runs/1" } }));
  const run = () => new Promise((r) => execFile(process.execPath, [path.join(import.meta.dirname, "run.mjs")], { env: { ...process.env, PR: "", DRY: "", GITHUB_TOKEN: "t", GITHUB_REPOSITORY: "a/b", GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, GITHUB_EVENT_PATH: event } }, (e, out, err) => r(`${out}${err}`)));
  assert.match(await run(), /Pull request 7: success/);
  assert.deepEqual(said.map(([m, p]) => `${m} ${p}`), [`POST /statuses/${sha}`, "PATCH /issues/comments/2", "POST /issues/7/labels", "DELETE /issues/7/labels/look%20closely"]);
  assert.equal(said[0][2].context, "Kroak bot");
  assert.equal(said[0][2].state, "success");
  assert.match(said[1][2].body, /\[passed\]/);
  server.close();
});
