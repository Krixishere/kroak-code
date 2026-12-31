import { chats, byDate, isBusy, loadChats, type Chat } from "@/lib/code/chats";
import { isPath } from "@/lib/code/shared";
import { makeState, shelf, uid } from "@/lib/code/store";
import { tr } from "@/lib/code/i18n";
import { copies, dropFile, fetchCopy, putCopy, type Copy } from "./drive";
import { native, type GoogleUser } from "./native";

/*
 * Conversations on every computer of one person, through their own Google Drive. What was the same on both sides last
 * time is written down (`known`), so it is clear afterwards which side changed. Nothing is deleted because something is
 * missing: only what the person deleted themselves leaves a note, and only that note deletes it elsewhere. Changed on two
 * computers at once, both stay.
 */
const KEY = "kroak:google";
/** Larger ones stay here. They are mostly pictures. */
const MOST = 25_000_000;
type Known = { file: string; /** What lies at Google. */ sum: string; /** What lies here. */ mine: string };
type Kept = { user: string; known: Record<string, Known>; gone: string[] };

const read = (): Kept => {
  try {
    const k = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Kept> | null;
    return { user: k?.user ?? "", known: k?.known ?? {}, gone: k?.gone ?? [] };
  } catch {
    return { user: "", known: {}, gone: [] };
  }
};
let kept = read();
const write = () => localStorage.setItem(KEY, JSON.stringify(kept));

export const google = makeState<{ ready: boolean; user: GoogleUser | null; busy: boolean; at: number; n: number; big: number; error: string }>({ ready: false, user: null, busy: false, at: 0, n: 0, big: 0, error: "" });

// ---------- what is here ----------

const full = (c: Chat) => c.messages.length > 0 || c.files.length > 0;
const sums = new WeakMap<Chat, string>();
async function sumOf(c: Chat): Promise<string> {
  const had = sums.get(c);
  if (had) return had;
  const sum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(c))))].map((b) => b.toString(16).padStart(2, "0")).join("");
  sums.set(c, sum);
  return sum;
}
/** A file of ours, but somebody else could have written into it. */
function unpack(id: string, text: string): Chat | null {
  try {
    const c = JSON.parse(text) as Chat;
    const files = (v: unknown) => Array.isArray(v) && v.every((f) => f && typeof f.path === "string" && isPath(f.path) && typeof f.text === "string");
    const whole = c && c.id === id && typeof c.title === "string" && typeof c.at === "number" && Array.isArray(c.messages) && c.messages.every((m) => m && typeof m.id === "string" && typeof m.content === "string" && (m.role === "user" || m.role === "assistant")) && files(c.files) && Array.isArray(c.versions) && c.versions.every((v) => v && files(v.files));
    return whole ? c : null;
  } catch {
    return null;
  }
}
const here = (id: string) => chats.get().list.find((c) => c.id === id);
/** Changes that come from Google aren't the person's. */
let ours = false;
async function place(c: Chat) {
  ours = true;
  chats.set((s) => ({ list: [c, ...s.list.filter((x) => x.id !== c.id)].sort(byDate) }));
  ours = false;
  await shelf.put("chats", c);
}
async function takeAway(id: string) {
  ours = true;
  chats.set((s) => ({ list: s.list.filter((x) => x.id !== id), open: s.open === id ? null : s.open }));
  ours = false;
  await shelf.drop("chats", id);
}

/** Notes what the person deletes, and brings changes over a moment later. */
let before: Chat[] = [];
function watch() {
  const { list, ready } = chats.get();
  if (!ready || list === before) return;
  const was = before;
  before = list;
  if (ours || !google.get().user) return;
  const ids = new Set(list.map((c) => c.id));
  const gone = new Set(kept.gone.filter((id) => !ids.has(id)));
  for (const c of was) if (!ids.has(c.id) && kept.known[c.id]) gone.add(c.id);
  if (gone.size !== kept.gone.length || kept.gone.some((id) => !gone.has(id))) {
    kept.gone = [...gone];
    write();
  }
  soon(6000);
}
let timer: ReturnType<typeof setTimeout> | undefined;
function soon(ms: number) {
  timer ??= setTimeout(() => {
    timer = undefined;
    void sync();
  }, ms);
}

// ---------- both sides ----------

async function round() {
  const there = new Map((await copies()).copies.map((c) => [c.id, c]));
  const know = async (c: Copy, chat: Chat) => {
    kept.known[c.id] = { file: c.file, sum: c.sum, mine: await sumOf(chat) };
    write();
  };
  const user = kept.user;
  const still = () => google.get().user?.id === user;

  for (const id of [...kept.gone]) {
    const c = there.get(id);
    // Changed elsewhere after it was deleted here: then it comes back.
    if (c && !c.gone && c.sum === kept.known[id]?.sum) there.set(id, await putCopy(id, "{}", { file: c.file, gone: true }));
    if (!still()) return;
    kept.gone = kept.gone.filter((x) => x !== id);
    delete kept.known[id];
    write();
  }

  for (const c of there.values()) {
    if (!still()) return;
    const k = kept.known[c.id];
    const chat = here(c.id);
    if (chat && isBusy(c.id)) continue;
    const changed = chat && (await sumOf(chat)) !== k?.mine;
    if (c.gone) {
      if (chat && k && !changed && here(c.id) === chat) {
        await takeAway(c.id);
        delete kept.known[c.id];
        write();
      }
      continue;
    }
    if (chat && k?.sum === c.sum) continue;
    const news = unpack(c.id, await fetchCopy(c.file));
    if (!news || !still()) continue;
    const other = chat && changed && (await sumOf(chat)) !== (await sumOf(news));
    // Something happened to it while it was fetched: next time.
    if (here(c.id) !== chat || isBusy(c.id) || kept.gone.includes(c.id)) continue;
    await Promise.all([other && place({ ...chat, id: uid(), title: tr("{0} (from this computer)", chat.title || tr("New project")).slice(0, 80) }), place(news)]);
    await know(c, news);
  }

  let big = 0;
  for (const chat of chats.get().list.filter(full)) {
    if (!still()) return;
    if (isBusy(chat.id)) continue;
    const sum = await sumOf(chat);
    const c = there.get(chat.id);
    if (c && !c.gone && sum === kept.known[chat.id]?.mine) continue;
    // Its other side is newer and couldn't be read: that one isn't written over.
    if (c && !c.gone && c.sum !== kept.known[chat.id]?.sum) continue;
    const text = JSON.stringify(chat);
    if (text.length > MOST) {
      big++;
      continue;
    }
    const put = await putCopy(chat.id, text, { file: c?.file });
    if (!still()) return;
    kept.known[chat.id] = { file: put.file, sum: put.sum, mine: sum };
    write();
  }
  google.set({ at: Date.now(), n: chats.get().list.filter((c) => kept.known[c.id]).length, big, error: "" });
}

let running: Promise<void> | null = null;
let again = false;
/** Brings both sides together. One at a time: asked again meanwhile, it goes once more. */
export function sync(): Promise<void> {
  if (!google.get().user) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  google.set({ busy: true });
  running = (async () => {
    try {
      await loadChats();
      do {
        again = false;
        await round();
      } while (again && google.get().user);
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      google.set({ error });
      // The sign-in may have ended.
      const now = await native.google().catch(() => null);
      if (now && !now.user) google.set({ user: null });
    } finally {
      running = null;
      google.set({ busy: false });
    }
  })();
  return running;
}

// ---------- the account ----------

const EVERY = 180_000;
function begin(user: GoogleUser) {
  // Another account knows nothing of what was brought to the last one.
  if (kept.user !== user.id) {
    kept = { user: user.id, known: {}, gone: [] };
    write();
  }
  google.set({ user, error: "" });
  void sync();
}
export async function wakeGoogle() {
  chats.subscribe(watch);
  const { ready, user } = await native.google().catch(() => ({ ready: false, user: null }));
  google.set({ ready });
  if (user) begin(user);
  setInterval(() => document.hasFocus() && void sync(), EVERY);
  addEventListener("focus", () => Date.now() - google.get().at > 30_000 && void sync());
}
export const googleIn = async () => begin(await native.googleIn());
/** The conversations stay, here and at Google. */
export async function googleOut() {
  await native.googleOut(false);
  google.set({ user: null, error: "", at: 0 });
}
/** Takes every copy out of Google Drive and ends the sign-in on all computers, so that none of them puts one back. */
export async function googleWipe() {
  const { user } = google.get();
  google.set({ user: null });
  await running?.catch(() => {});
  try {
    for (const file of (await copies()).files) await dropFile(file);
  } catch (e) {
    google.set({ user });
    throw e;
  }
  kept = { user: "", known: {}, gone: [] };
  write();
  google.set({ at: 0, error: "" });
  await native.googleOut(true);
}
