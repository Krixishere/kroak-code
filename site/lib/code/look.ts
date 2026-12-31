// The test after an answer: the project runs once more, unseen, and is looked at from there. public/look.js does the
// looking inside the frame; this opens the frame, asks, and writes down what came back.
import { buildPreview, POLICY } from "./project";
import { buildRoom, runsAs } from "./room";
import type { Check, CodeFile, Film, Finding, Shot, TestId, View } from "./shared";
import { buildSite, pagesOf, shows, siteOf } from "./site";

let eyes: Promise<string> | undefined;
const script = () =>
  (eyes ??= fetch("/look.js").then((r) => {
    if (!r.ok) throw new Error("look.js");
    return r.text();
  })).catch((e) => {
    eyes = undefined;
    throw e;
  });

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const isShot = (v: unknown): v is string => typeof v === "string" && v.length < 2e6 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(v);

/** Talks to look.js in a frame. What comes back is as little to be trusted as the page it comes from. */
function talkTo(frame: () => Window | null | undefined, run: string, signal?: AbortSignal) {
  let n = 0;
  return (act: string, args: object = {}, ms = 12_000) =>
    new Promise<unknown>((resolve, reject) => {
      const id = ++n;
      const end = (f: () => void) => {
        clearTimeout(late);
        removeEventListener("message", hear);
        signal?.removeEventListener("abort", stop);
        f();
      };
      const hear = (e: MessageEvent) => {
        const d = e.data as { krixLook?: unknown; id?: unknown; v?: unknown; bad?: unknown } | null;
        if (e.source !== frame() || d?.krixLook !== run || d.id !== id) return;
        end(() => (d.bad ? reject(new Error(String(d.bad).slice(0, 300))) : resolve(d.v)));
      };
      const stop = () => end(() => reject(new DOMException("Stopped", "AbortError")));
      const late = setTimeout(() => end(() => reject(new Error("The page doesn’t answer"))), ms);
      addEventListener("message", hear);
      signal?.addEventListener("abort", stop);
      if (signal?.aborted) return stop();
      frame()?.postMessage({ ...args, krixLook: run, act, id }, "*");
    });
}

/** Whether there is something to test in these files. */
export const canTest = (files: CodeFile[]) => shows(files) || ["bot", "script"].includes(runsAs(files) ?? "");

/** A frame that runs, but that nobody sees: two pixels of it stand in the window, or the browser would put it to sleep. */
function open(page: string, w: number, h: number) {
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1";
  box.setAttribute("aria-hidden", "true");
  box.inert = true;
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts allow-forms");
  frame.referrerPolicy = "no-referrer";
  frame.tabIndex = -1;
  const size = (w: number, h: number) => (frame.style.cssText = `position:absolute;left:0;top:0;border:0;width:${w}px;height:${h}px`);
  size(w, h);
  frame.srcdoc = page;
  box.appendChild(frame);
  document.body.appendChild(box);
  return { frame, size, close: () => box.remove() };
}

/** The project in such a frame, with the eyes in it, once its page has loaded. null: there is no page. */
async function begin(files: CodeFile[], run: string, path: string, size: readonly [number, number], opened: (f: ReturnType<typeof open>) => void, signal: AbortSignal) {
  const site = siteOf(files);
  const [look, made] = await Promise.all([script(), site ? buildSite(files, site, run, path) : buildPreview(files, run)]);
  if (!made) return null;
  signal.throwIfAborted();
  const policy = `<meta http-equiv="Content-Security-Policy" content="${POLICY}">`;
  const f = open(made.replace(policy, () => `${policy}<script data-run="${run}">${look}</script>`), ...size);
  opened(f);
  await new Promise<void>((r) => {
    const t = setTimeout(r, 15_000);
    f.frame.onload = () => (clearTimeout(t), r());
  });
  return { f, ask: talkTo(() => f.frame.contentWindow, run, signal) };
}

const readFilm = (raw: unknown): Film | null => {
  const v = raw as Film | null;
  return v && Array.isArray(v.frames) && Array.isArray(v.at) && v.frames.length > 2 && v.frames.every(isShot) ? { frames: v.frames.slice(0, 16), at: v.at.slice(0, 16).map(Number), ms: Math.min(10_000, Number(v.ms) || 3000) } : null;
};

/** One picture of the project as these files make it, for a place in the middle of an answer. Without one it failed. */
export async function glimpse(files: CodeFile[], { at, how }: Pick<View, "at" | "how">, signal: AbortSignal): Promise<View> {
  let close = () => {};
  const failed: View = { at, how, is: "failed" };
  try {
    if (!shows(files)) return failed;
    const size = how === "phone" ? PHONE : COMPUTER;
    const page = await begin(files, `look-${crypto.randomUUID()}`, at || "/", size, (f) => ({ close } = f), signal);
    if (!page) return failed;
    const { ask } = page;
    await ask("ready", { most: 7000 }, 15_000);
    await ask("calm");
    if (how === "film") {
      const film = readFilm(await ask("film", { ms: 3000, scale: 0.45 }, 25_000));
      return film ? { at, how, is: "done", film } : failed;
    }
    if (how === "below") {
      await ask("scroll", { to: COMPUTER[1] * 0.9 });
      await ask("calm");
    }
    const scale = how === "phone" ? 0.9 : 0.8;
    const src = await ask("shot", { scale, quality: 0.8 });
    return isShot(src) ? { at, how, is: "done", shot: { src, of: at && at !== "/" && how === "computer" ? "pages" : how, w: Math.round(size[0] * scale), h: Math.round(size[1] * scale) } } : failed;
  } catch (e) {
    if (signal.aborted) throw e;
    return failed;
  } finally {
    close();
  }
}

/** What goes back to the model once the picture it waits for is there. */
export async function handOver(v: View | undefined): Promise<{ text: string; pictures: string[] }> {
  const src = v?.film ? await sheet(v.film) : v?.shot?.src;
  return src
    ? {
        text: `[The studio took the picture you asked for, of the project as it stands now: ${SHOWS[v!.film ? "film" : v!.how]}${v!.at && v!.at !== "/" ? `, at ${v!.at}` : ""}. The owner sees it at this place of your answer.]\nGo on with the same answer after the picture: use what you see in it, with no introduction and no repeats, and don't describe what the owner can see anyway.`,
        pictures: [src],
      }
    : { text: "[The studio couldn't take that picture: the project has no page there yet, or it didn't start.]\nGo on with the same answer without it, with no introduction and no repeats, and don't ask for the same picture again.", pictures: [] };
}

const COMPUTER = [1280, 800] as const;
const PHONE = [390, 844] as const;
const STARTS = "This comes up as it starts: {0}";

export async function test(files: CodeFile[], tell: (c: Check) => void, signal: AbortSignal): Promise<Check> {
  const from = Date.now();
  const site = siteOf(files);
  const page = shows(files);
  const pages = page && site ? pagesOf(files, site.kind).filter((p) => p !== "/").slice(0, 3) : [];
  const order: TestId[] = page ? ["run", "fit", "colour", "press", ...(pages.length ? (["pages"] as const) : [])] : ["run"];
  let c: Check = { rows: order.map((id) => ({ id, is: "wait" })), found: [], shots: [] };
  const set = (next: Partial<Check>) => tell((c = { ...c, ...next }));
  const mark = (id: TestId, is: Check["rows"][number]["is"], n?: number) => set({ rows: c.rows.map((r) => (r.id === id ? { ...r, is, ...(n !== undefined && { n }) } : r)) });
  const find = (...f: Finding[]) => set({ found: [...c.found, ...f].slice(0, 16) });
  const verdict = (id: TestId, n?: number) => mark(id, c.found.some((f) => f.of === id) ? "bad" : "good", n);

  mark("run", "run");
  const run = `look-${crypto.randomUUID()}`;
  /** What the page complained about, each thing once. */
  const errors = new Set<string>();
  let frame: HTMLIFrameElement | undefined;
  const hear = (e: MessageEvent) => {
    const d = e.data as { krixPreview?: unknown; level?: unknown; text?: unknown } | null;
    if (e.source === frame?.contentWindow && d?.krixPreview === run && d.level === "error" && typeof d.text === "string" && errors.size < 40) errors.add(d.text.slice(0, 400));
  };
  addEventListener("message", hear);
  let known = 0;
  /** The errors since the last time, as findings of one line of the test. */
  const complaints = (of: TestId, say: string, ...more: string[]) => {
    const fresh = [...errors].slice(known);
    known = errors.size;
    find(...fresh.slice(0, 4).map((e) => ({ of, say, with: [e, ...more] })));
  };
  let close = () => {};
  try {
    if (!page) {
      const room = await buildRoom(files, run);
      if (room) {
        find(...room.bad.slice(0, 4).map((b) => ({ of: "run" as const, say: STARTS, with: [b] })));
        const f = open(room.page, 800, 600);
        ({ close } = f);
        frame = f.frame;
        for (let i = 0; i < 25 && !signal.aborted; i++) await wait(100);
        complaints("run", STARTS);
      }
      verdict("run");
      set({ ms: Date.now() - from });
      return c;
    }

    const made = await begin(files, run, "/", COMPUTER, (f) => ({ close, frame } = f), signal);
    if (!made) throw new Error("nothing to show");
    const { f, ask } = made;
    const shoot = async (of: Shot["of"], size: readonly [number, number], scale: number) => {
      const src = await ask("shot", { scale, quality: 0.78 }).catch(no);
      if (isShot(src)) set({ shots: [...c.shots, { src, of, w: Math.round(size[0] * scale), h: Math.round(size[1] * scale) }] });
      return src;
    };
    /** A picture that didn't work out is no reason to stop, unless somebody said so. */
    const no = (e: unknown) => {
      if (signal.aborted) throw e;
      return null;
    };
    const measure = async (phone: boolean) => {
      const found = await ask("measure", { phone }).catch(no);
      if (!Array.isArray(found)) return;
      for (const x of found.slice(0, 8) as Partial<Finding>[])
        if (x && order.includes(x.of!) && typeof x.say === "string" && Array.isArray(x.with)) find({ of: x.of!, say: x.say.slice(0, 200), with: x.with.slice(0, 3).map((v) => String(v).slice(0, 160)) });
    };

    const there = await ask("ready", { most: 7000 }, 15_000).catch((e: unknown) => (no(e), false));
    await ask("calm").catch(no);
    complaints("run", STARTS);
    if (!there) find({ of: "run", say: "Nothing shows on the page", with: [] });
    verdict("run");
    const first = await shoot("computer", COMPUTER, 0.8);

    mark("fit", "run");
    await measure(false);
    if (first) {
      await wait(400);
      const second = await ask("shot", { scale: 0.8, quality: 0.78 }).catch(no);
      // It moves by itself.
      if (isShot(second) && second !== first) {
        const film = readFilm(await ask("film", { ms: 3000, scale: 0.45 }, 25_000).catch(no));
        if (film) set({ film });
      }
      const down = (await ask("scroll", { to: COMPUTER[1] * 0.9 }).catch(no)) as { y?: number } | null;
      if (Number(down?.y) > 200) {
        await ask("calm").catch(no);
        await shoot("below", COMPUTER, 0.6);
      }
    }
    f.size(...PHONE);
    await ask("scroll", { to: 0 }).catch(no);
    await ask("calm").catch(no);
    await measure(true);
    await shoot("phone", PHONE, 0.9);
    // Side by side with the wide one, they are the two that say most.
    const at = c.shots.findIndex((s) => s.of === "phone");
    if (at > 1) set({ shots: [c.shots[0], c.shots[at], ...c.shots.slice(1, at)] });
    complaints("fit", "On a phone this comes up: {0}");
    verdict("fit");
    f.size(...COMPUTER);
    mark("colour", "run");
    await wait(150);
    verdict("colour");

    mark("press", "run");
    const pressed = Number(await ask("press", { most: 12 }).catch(no)) || 0;
    await wait(250);
    complaints("press", "Pressing the buttons brings this: {0}");
    verdict("press", pressed);

    if (pages.length) {
      mark("pages", "run");
      for (const to of pages) {
        f.frame.contentWindow?.postMessage({ krixPreview: run, go: to }, "*");
        await wait(250);
        const full = await ask("ready", { most: 4000 }).catch(no);
        await ask("calm").catch(no);
        complaints("pages", "On {1} this comes up: {0}", to);
        if (!full) find({ of: "pages", say: "Nothing shows on {0}", with: [to] });
        if (to === pages[0]) await shoot("pages", COMPUTER, 0.6);
      }
      verdict("pages", pages.length);
    }
  } catch (e) {
    if (signal.aborted) throw e;
    find({ of: "run", say: "It didn’t start: {0}", with: [(e instanceof Error ? e.message : String(e)).slice(0, 200)] });
    set({ rows: c.rows.map((r) => (r.id === "run" ? { ...r, is: "bad" } : r)) });
  } finally {
    removeEventListener("message", hear);
    close();
  }
  set({ rows: c.rows.filter((r) => r.is === "good" || r.is === "bad"), ms: Date.now() - from });
  return c;
}

// ---------- telling the model ----------

const load = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = src;
  });

/** Four moments of a film on one sheet, in reading order: a model sees pictures, not films. */
async function sheet(film: Film): Promise<string | null> {
  try {
    const pick = [0, 1, 2, 3].map((i) => film.frames[Math.round((i * (film.frames.length - 1)) / 3)]);
    const all = await Promise.all(pick.map(load));
    const [w, h] = [all[0].naturalWidth, all[0].naturalHeight];
    const canvas = Object.assign(document.createElement("canvas"), { width: w * 2 + 8, height: h * 2 + 8 });
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#f0f";
    g.fillRect(0, 0, canvas.width, canvas.height);
    all.forEach((im, i) => g.drawImage(im, (i % 2) * (w + 8), (i >> 1) * (h + 8)));
    return canvas.toDataURL("image/jpeg", 0.72);
  } catch {
    return null;
  }
}

/** The same sheet as a picture that can go along with a question. */
export async function filmShot(film: Film): Promise<Shot | null> {
  const src = await sheet(film);
  if (!src) return null;
  const { naturalWidth: w, naturalHeight: h } = await load(src);
  return { src, w, h, of: "film" };
}

const SHOWS: Record<Shot["of"], string> = {
  computer: "the page on a computer, 1280 by 800",
  phone: "the same page on a phone, 390 by 844",
  below: "the computer again, scrolled down by one screen",
  pages: "another page of the project",
  film: "four moments of three seconds, left to right, then the next row; the pink lines only keep them apart",
  yours: "a picture of the owner",
};
const NAMES: Record<TestId, string> = { run: "starting", fit: "size", colour: "colours", press: "buttons and links", pages: "other pages" };
export const fill = (say: string, with_: string[]) => say.replace(/\{(\d)\}/g, (all, i) => with_[+i] ?? all);

/** The message that shows the model its own work. */
export async function report(c: Check, room: { count: number; text: number }): Promise<{ text: string; pictures: string[] }> {
  const film = c.film && (await sheet(c.film));
  const all = [...c.shots, ...(film ? [{ src: film, of: "film" as const }] : [])];
  // The film before what stands further down: that it moves can't be seen anywhere else.
  if (film && all.length > room.count) all.splice(room.count - 1, 0, all.pop()!);
  let left = room.text;
  const go = all.slice(0, room.count).filter((s) => (left -= s.src.length) >= 0);
  return {
    pictures: go.map((s) => s.src),
    text: [
      "[The studio ran the project after your last answer. This is its report; the owner didn’t write it.]",
      c.found.length ? `What it found:\n${c.found.map((f) => `- ${NAMES[f.of]}: ${fill(f.say, f.with)}`).join("\n")}` : "Measured, nothing is wrong: it starts, it fits, the contrast is enough, the buttons bring no errors.",
      ...(go.length ? [`The pictures:\n${go.map((s, i) => `${i + 1}. ${SHOWS[s.of]}`).join("\n")}`] : []),
    ].join("\n\n"),
  };
}

// ---------- by hand ----------

/** look.js in the preview somebody has open: the page as it stands there, with what they did in it. */
export async function eyesFor(frame: HTMLIFrameElement, run: string) {
  frame.contentWindow?.postMessage({ krixPreview: run, eyes: await script() }, "*");
  return talkTo(() => frame.contentWindow, run);
}
export async function takeShot(ask: Awaited<ReturnType<typeof eyesFor>>, frame: HTMLIFrameElement): Promise<Shot> {
  const [w, h] = [frame.clientWidth, frame.clientHeight];
  // Sharp on a small screen, and no larger than one can use on a big one.
  const scale = Math.min(2, 1600 / w);
  const src = await ask("shot", { scale, quality: 0.9 });
  if (!isShot(src)) throw new Error("no picture");
  return { src, w: Math.round(w * scale), h: Math.round(h * scale), of: w < 600 ? "phone" : "computer" };
}
export async function takeFilm(ask: Awaited<ReturnType<typeof eyesFor>>, frame: HTMLIFrameElement, ms: number): Promise<Film> {
  const v = (await ask("film", { ms, scale: Math.min(1, 900 / frame.clientWidth), most: 60 }, ms + 15_000)) as Film;
  if (!Array.isArray(v?.frames) || !v.frames.length || !v.frames.every(isShot)) throw new Error("no film");
  return v;
}

/** A film as a file: it is played once onto a canvas, and that is recorded. */
export async function filmFile(film: Film): Promise<{ file: Blob; name: string }> {
  const frames = await Promise.all(film.frames.map(load));
  const type = ["video/mp4", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
  // Video wants even sizes.
  const canvas = Object.assign(document.createElement("canvas"), { width: frames[0].naturalWidth & ~1, height: frames[0].naturalHeight & ~1 });
  const g = canvas.getContext("2d")!;
  g.drawImage(frames[0], 0, 0);
  const rec = new MediaRecorder(canvas.captureStream(30), { ...(type && { mimeType: type }), videoBitsPerSecond: 6e6 });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => void parts.push(e.data);
  const done = new Promise((r) => (rec.onstop = r));
  rec.start();
  const from = performance.now();
  while (performance.now() - from < film.ms) {
    const t = performance.now() - from;
    g.drawImage(frames[Math.max(0, film.at.findLastIndex((a) => a <= t))], 0, 0);
    await new Promise((r) => requestAnimationFrame(r));
  }
  rec.stop();
  await done;
  return { file: new Blob(parts, { type: rec.mimeType || type }), name: /mp4/.test(rec.mimeType) ? "mp4" : "webm" };
}
