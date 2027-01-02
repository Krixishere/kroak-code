import { chats, byDate, isBusy, loadChats, type Chat } from "./chats";
import { Changed, Ended, pack, type copiesBy } from "./copies";
import { tr } from "./i18n";
import { isPath } from "./shared";
import { makeState, shelf, uid } from "./store";

/*
 * Conversations on every computer of one person, through their account on the site: for the Kroak Code app and for Kroak
 * Code on the site alike. The sum of what was the same on both sides last time is written down (`known`), so it is clear
 * afterwards which side changed. Nothing is deleted because something is missing: only what the person deleted themselves
 * leaves a note, and only that note deletes it elsewhere. Changed on two computers at once, both stay.
 */

/** What the site takes for one, packed. Larger ones stay here. They are mostly pictures. */
const MOST = 8_000_000;
type Kept = { user: string; known: Record<string, string>; gone: string[] };
const nothing = (user = ""): Kept => ({ user, known: {}, gone: [] });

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
    const whole = c && c.id === id && typeof c.title === "string" && typeof c.at === "number" && Array.isArray(c.messages) && c.messages.every((m) => m && typeof m.id === "string" && typeof m.content === "string" && (m.role === "user" || m.role === "assistant")) && files(c.files) && Array.isArray(c.versions) && c.versions.every((v) => v && files(v.files)) && (!c.brief || (typeof c.brief.upTo === "string" && typeof c.brief.text === "string"));
    return whole ? c : null;
  } catch {
    return null;
  }
}
const here = (id: string) => chats.get().list.find((c) => c.id === id);
/** Changes that come from the account aren't the person's. */
let ours = false;
async function place(c: Chat) {
  ours = true;
  chats.set((s) => ({ list: [c, ...s.list.filter((x) => x.id !== c.id)].sort(byDate) }));
  ours = false;
  // In a private window nothing can be stored. It is there until the page closes, and fetched again after that.
  await shelf.put("chats", c).catch(() => {});
}
async function takeAway(id: string) {
  ours = true;
  chats.set((s) => ({ list: s.list.filter((x) => x.id !== id), open: s.open === id ? null : s.open }));
  ours = false;
  await shelf.drop("chats", id).catch(() => {});
}

type Link = {
  /** Where this browser writes down what it knows, in localStorage. */
  key: () => string;
  there: ReturnType<typeof copiesBy>;
  /** Goes along with every round: the name and picture of the app. */
  also?: (me: number | undefined) => Promise<unknown>;
  /** The sign-in doesn't work any more. */
  ended?: () => Promise<unknown>;
};

export function together<User extends { id: string }>({ key, there, also, ended }: Link) {
  let kept = nothing();
  const read = (): Kept => {
    try {
      const k = JSON.parse(localStorage.getItem(key()) ?? "null") as Partial<Kept> | null;
      return { user: k?.user ?? "", known: k?.known ?? {}, gone: k?.gone ?? [] };
    } catch {
      return nothing();
    }
  };
  const write = () => {
    try {
      localStorage.setItem(key(), JSON.stringify(kept));
    } catch {
      /* then it compares everything anew next time */
    }
  };
  /** `awake`: it is known whether somebody is signed in. */
  const account = makeState<{ awake: boolean; user: User | null; busy: boolean; at: number; n: number; big: number; error: string }>({ awake: false, user: null, busy: false, at: 0, n: 0, big: 0, error: "" });

  /** Notes what the person deletes, and brings changes over a moment later. */
  let before: Chat[] = [];
  function watch() {
    const { list, ready } = chats.get();
    if (!ready || list === before) return;
    const was = before;
    before = list;
    if (ours || !account.get().user) return;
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
    const all = await there.list();
    // The name and picture stand on their own: without them the conversations still go across.
    const named = also?.(all.me).catch((e) => e);
    const theirs = new Map(all.chats.map((c) => [c.id, c]));
    const know = (id: string, sum: string | null) => {
      if (sum) kept.known[id] = sum;
      else delete kept.known[id];
      write();
    };
    const user = kept.user;
    const still = () => account.get().user?.id === user;

    for (const id of [...kept.gone]) {
      const c = theirs.get(id);
      // Changed elsewhere after it was deleted here: then it comes back.
      if (c && !c.gone && c.sum === kept.known[id]) {
        await there.drop(id, c.sum);
        theirs.set(id, { ...c, gone: true });
      }
      if (!still()) return;
      kept.gone = kept.gone.filter((x) => x !== id);
      know(id, null);
    }

    for (const c of theirs.values()) {
      if (!still()) return;
      const known = kept.known[c.id];
      const chat = here(c.id);
      if (chat && isBusy(c.id)) continue;
      const mine = chat && (await sumOf(chat));
      if (c.gone) {
        if (chat && known && mine === known && here(c.id) === chat) {
          await takeAway(c.id);
          know(c.id, null);
        }
        continue;
      }
      if (chat && known === c.sum) continue;
      if (mine === c.sum) {
        know(c.id, c.sum);
        continue;
      }
      const news = unpack(c.id, await there.read(c.id));
      if (!news || !still()) continue;
      // Something happened to it while it was fetched: next time.
      if (here(c.id) !== chat || isBusy(c.id) || kept.gone.includes(c.id)) continue;
      await Promise.all([chat && mine !== known && place({ ...chat, id: uid(), title: tr("{0} (from this computer)", chat.title || tr("New project")).slice(0, 80) }), place(news)]);
      know(c.id, c.sum);
    }

    let big = 0;
    let left = false;
    for (const chat of chats.get().list.filter(full)) {
      if (!still()) return;
      if (isBusy(chat.id)) {
        left = true;
        continue;
      }
      const sum = await sumOf(chat);
      const c = theirs.get(chat.id);
      const known = kept.known[chat.id];
      if (c && !c.gone && sum === known) continue;
      // Its other side is newer and couldn't be read: that one isn't written over.
      if (c && !c.gone && c.sum !== known) continue;
      const bytes = await pack(JSON.stringify(chat));
      if (bytes.length > MOST) {
        big++;
        continue;
      }
      await there.put(chat.id, bytes, sum, c?.sum);
      if (!still()) return;
      know(chat.id, sum);
    }
    // Its answer may end without changing anything more here.
    if (left) soon(15_000);
    const wrong = await named;
    if (wrong) throw wrong;
    account.set({ at: Date.now(), n: chats.get().list.filter((c) => kept.known[c.id]).length, big, error: "" });
  }

  let running: Promise<void> | null = null;
  let again = false;
  /** Brings both sides together. One at a time: asked again meanwhile, it goes once more. */
  function sync(): Promise<void> {
    if (!account.get().user) return Promise.resolve();
    if (running) {
      again = true;
      return running;
    }
    account.set({ busy: true });
    running = (async () => {
      try {
        await loadChats();
        let tries = 0;
        do {
          again = false;
          await round().catch((e) => {
            if (!(e instanceof Changed) || ++tries > 4) throw e;
            again = true;
          });
        } while (again && account.get().user);
      } catch (e) {
        if (e instanceof Ended) {
          account.set({ user: null });
          await ended?.().catch(() => {});
        }
        account.set({ error: e instanceof Error ? e.message : String(e) });
      } finally {
        running = null;
        account.set({ busy: false });
      }
    })();
    return running;
  }

  // ---------- the account ----------

  function begin(user: User) {
    kept = read();
    // Another account knows nothing of what was brought to the last one.
    if (kept.user !== user.id) {
      kept = nothing(user.id);
      write();
    }
    account.set({ user, error: "" });
    void sync();
  }
  const EVERY = 60_000;
  let up = false;
  /** Keeps both sides together from now on. */
  function start() {
    if (up) return;
    up = true;
    before = chats.get().list;
    chats.subscribe(watch);
    setInterval(() => document.hasFocus() && void sync(), EVERY);
    addEventListener("focus", () => Date.now() - account.get().at > 8_000 && void sync());
  }
  /** Takes everything off the site and ends the sign-in on all computers, so that none of them puts it back. */
  async function wipe() {
    const { user } = account.get();
    account.set({ user: null });
    await running?.catch(() => {});
    try {
      await there.dropAll();
    } catch (e) {
      account.set({ user });
      throw e;
    }
    kept = nothing();
    write();
    account.set({ at: 0, error: "" });
  }
  return { account, begin, start, sync, wipe };
}
