// Starts the built app in a window of its own and drives it. Linux only: it needs WebKitWebDriver (webkit2gtk-driver)
// and a display (xvfb-run). Build first: npx tauri build --debug --no-bundle
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { serve, seen, play } from "./fake.mjs";

export { seen, play };
/** Two of them can run side by side with other ports. */
const PORT = Number(process.env.KROAK_PORT ?? 4445);
const FAKE = PORT + 554;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function start({ home = fs.mkdtempSync(path.join(os.tmpdir(), "kroak-")), env = {}, binary = path.resolve(import.meta.dirname, "../src-tauri/target/debug/kroak-code"), size = [1280, 820], server = true } = {}) {
  const fake = server ? await serve(FAKE) : null;
  const driver = spawn("WebKitWebDriver", [`--port=${PORT}`], {
    env: { ...process.env, HOME: home, XDG_DATA_HOME: path.join(home, "data"), XDG_CACHE_HOME: path.join(home, "cache"), XDG_CONFIG_HOME: path.join(home, "config"), TAURI_AUTOMATION: "true", TAURI_WEBVIEW_AUTOMATION: "true", KROAK_FAKE: `http://127.0.0.1:${FAKE}`, LANG: "en_US.UTF-8", ...env },
    stdio: ["ignore", "inherit", "inherit"],
  });
  await wait(600);
  const ask = async (method, to, body) => {
    const r = await fetch(`http://127.0.0.1:${PORT}${to}`, { method, body: body && JSON.stringify(body) });
    const { value } = await r.json();
    if (!r.ok) throw new Error(`${value.error}: ${value.message}`);
    return value;
  };
  const { sessionId } = await ask("POST", "/session", { capabilities: { alwaysMatch: { "webkitgtk:browserOptions": { binary, args: [] } } } });
  const at = `/session/${sessionId}`;
  const run = (f, ...args) => ask("POST", `${at}/execute/sync`, { script: `return (${typeof f === "string" ? f : f.toString()}).apply(null, arguments)`, args });
  const until = async (f, ...args) => {
    for (let i = 0; i < 100; i++) {
      const v = await run(f, ...args).catch(() => null);
      if (v) return v;
      await wait(100);
    }
    throw new Error(`It never came: ${String(f).slice(0, 200)} ${args}`);
  };
  const app = {
    home,
    run,
    until,
    wait,
    /** Presses what carries these words. */
    press: async (words, inside = "body") =>
      until(
        (words, inside) => {
          const all = [...document.querySelectorAll(`${inside} :is(button, a, [role=option], [role=tab])`)].filter((e) => e.checkVisibility() && !e.disabled);
          const e = all.find((e) => e.getAttribute("aria-label") === words || e.innerText.trim() === words) ?? all.find((e) => e.innerText.includes(words));
          e?.click();
          return Boolean(e);
        },
        words,
        inside,
      ),
    /** Some buttons want to be held. */
    hold: (words) =>
      until((words) => {
        const b = [...document.querySelectorAll("dialog button")].find((b) => b.innerText.includes(words));
        b?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, isPrimary: true }));
        return Boolean(b);
      }, words),
    sees: (words) => until((w) => document.body.innerText.includes(w), words),
    type: async (css, text) => {
      const e = await ask("POST", `${at}/element`, { using: "css selector", value: css });
      await ask("POST", `${at}/element/${Object.values(e)[0]}/value`, { text });
    },
    /** Runs inside the first frame, which the page itself can't look into. */
    inFrame: async (f) => {
      await ask("POST", `${at}/frame`, { id: 0 });
      try {
        return await run(f);
      } finally {
        await ask("POST", `${at}/frame`, { id: null });
      }
    },
    picture: async (to) => fs.writeFileSync(to, Buffer.from(await ask("GET", `${at}/screenshot`), "base64")),
    size: (width, height) => ask("POST", `${at}/window/rect`, { x: 0, y: 0, width, height }),
    end: async () => {
      // Only one can run at a time: the next start would only call this one, as long as it is still closing.
      const own = fs.readFileSync(`/proc/${driver.pid}/task/${driver.pid}/children`, "utf8").trim().split(/\s+/).filter(Boolean).map(Number);
      await ask("DELETE", at).catch(() => {});
      driver.kill();
      await wait(600);
      const runs = (pid) => fs.existsSync(`/proc/${pid}`) && !/^State:\s+Z/m.test(fs.readFileSync(`/proc/${pid}/status`, "utf8"));
      for (let i = 0; i < 20 && own.some(runs); i++) await wait(100);
      // On a busy computer the driver sometimes ends the page and leaves its window standing.
      for (const pid of own.filter(runs)) process.kill(pid);
      for (let i = 0; i < 50 && own.some(runs); i++) await wait(100);
      fake?.close();
      fake?.closeAllConnections();
    },
  };
  await app.size(...size);
  return app;
}
