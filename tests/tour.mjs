// A walk through the app for pictures, where no driver can press the buttons (scripts/look.sh):
//   node tests/tour.mjs serve    plays the servers
//   node tests/tour.mjs build    prints what the page is to run for that part
import { serve } from "./fake.mjs";

const tools = `
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f) => { for (let i = 0; i < 80; i++) { const v = f(); if (v) return v; await wait(100); } throw new Error("It never came: " + f); };
const press = (words, inside = "body") => until(() => {
  const all = [...document.querySelectorAll(inside + " :is(button, a)")].filter((e) => e.checkVisibility() && !e.disabled);
  const e = all.find((e) => e.getAttribute("aria-label")?.startsWith(words) || e.innerText.trim() === words) ?? all.find((e) => e.innerText.includes(words));
  e?.click();
  return e;
});`;
const parts = {
  start: `document.querySelector(".cd-main") && JSON.stringify({
    webgl: Boolean(document.createElement("canvas").getContext("webgl2")),
    vibrancy: CSS.supports("-apple-visual-effect", "-apple-system-glass-material"),
    root: document.documentElement.outerHTML.slice(0, 120),
    ground: getComputedStyle(document.documentElement).backgroundColor,
    sheet: getComputedStyle(document.querySelector(".cd-main")).backgroundColor,
    less: matchMedia("(prefers-reduced-transparency: reduce)").matches,
    agent: navigator.userAgent,
  })`,
  build: `(async () => {${tools}
    await press("Skip for now"); await until(() => !document.querySelector("dialog[open]"));
    await press("Continue with ChatGPT"); await press("Continue with ChatGPT", "dialog"); await press("Got it"); await press("Close", "dialog");
    await until(() => !document.querySelector("dialog[open]"));
    const box = document.querySelector(".cd-box textarea");
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(box, "Make a small page that says hello");
    box.dispatchEvent(new Event("input", { bubbles: true }));
    await wait(200);
    await press("Send");
  })().catch((e) => document.title = String(e)); 1`,
  settings: `(async () => {${tools} await press("Settings"); })(); document.title`,
  // Where the first of each kind lies in the open window, for scripts/press.swift, and which of the system's lie there
  where: `(() => {
    const inv = window.__TAURI_INTERNALS__.invoke;
    inv("controls_about").then((t) => (document.title = t));
    return JSON.stringify(Object.fromEntries(Object.entries({ row: ".kp-seg", slider: ".ak-slider", switch: ".ak-sw", list: ".kp-select" }).map(([k, q]) => {
      const e = [...document.querySelectorAll("dialog[open] " + q)].find((e) => { const r = e.getBoundingClientRect(); return r.width && r.top > 60 && r.bottom < innerHeight - 60; });
      const r = e?.getBoundingClientRect();
      return [k, r && { x: Math.round(r.left), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), system: "system" in e.dataset }];
    })));
  })()`,
  said: `JSON.stringify({ title: document.title, slider: document.querySelector("dialog[open] .ak-slider input")?.value, switch: document.querySelector("dialog[open] .ak-sw")?.closest("button").ariaChecked, row: document.querySelector("dialog[open] .kp-seg [data-on=true]")?.innerText })`,
  // The mouse over a button: its help tag
  tip: `document.querySelector("dialog[open]")?.close(); (() => {
    const key = [...document.querySelectorAll(".cd-left .cd-key")].find((e) => e.ariaExpanded !== "true");
    setTimeout(() => key.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" })), 1500);
  })(); 1`,
  models: `(async () => {${tools} document.querySelectorAll("dialog[open]").forEach((d) => d.close()); document.querySelector(".cd-left > header > .cd-key").click(); await wait(800); await press("Models", ".cd-left"); })(); 1`,
  chat: `(async () => {${tools} document.querySelectorAll("dialog[open]").forEach((d) => d.close()); await press("Settings"); await press("Chat", "dialog"); })(); 1`,
  account: `(async () => {${tools} await press("Settings"); await press("Accounts", "dialog"); await press("Sign in", "dialog [data-account=out]"); })(); 1`,
  new: `(async () => {${tools} document.querySelectorAll("dialog[open]").forEach((d) => d.close()); localStorage.setItem("kroak:version", "0.0.1"); location.reload(); })(); 1`,
  page: `(async () => {${tools} document.querySelectorAll("dialog[open]").forEach((d) => d.close()); await press("Make a small page", ".cd-lists"); })(); 1`,
  frozen: `localStorage.setItem("krix-settings", '{"ice":1}'); location.reload(); 1`,
  liquid: `localStorage.setItem("krix-settings", '{"ice":0}'); location.reload(); 1`,
  folded: `(async () => {${tools} document.querySelector(".cd-left > header > .cd-key").click(); })(); 1`,
};
const what = process.argv[2];
if (what === "serve") await serve();
else console.log(`/* ${what} ${process.argv[3] ?? ""} */ ${parts[what]}`);
