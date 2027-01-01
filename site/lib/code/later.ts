import { toast } from "@/lib/toast";
import { chats, isBusy, retry, sendTo } from "./chats";
import { locale, tr } from "./i18n";
import type { Doc, Shot } from "./shared";
import { makeState, prefs, shelf, uid } from "./store";

/*
 * Questions that wait: for the answer before them, or for a time. They are kept beside the conversations and not in them,
 * so a conversation that is copied to another computer doesn't ask twice.
 */
export type Later = {
  id: string;
  chat: string;
  text: string;
  use?: string[];
  shots?: Shot[];
  docs?: Doc[];
  /** When it goes. Left out: as soon as the answer before it is done. */
  at?: number;
  /** The last question once more, instead of a new one. */
  again?: boolean;
  /** The model that was picked when it was written. */
  model: string;
  made: number;
};

export const later = makeState<{ list: Later[] }>({ list: [] });
export const waitingIn = (list: Later[], chat: string) => list.filter((x) => x.chat === chat).sort((a, b) => (a.at ?? 0) - (b.at ?? 0) || a.made - b.made);

/** What the site answers with when nobody picked a model. Known once the page has drawn. */
let fallback = "";
let timer: ReturnType<typeof setInterval> | undefined;

/** After a stop or a mistake the next one would build on sand: it waits until somebody says so. */
export const holds = (chat: string) => {
  const last = chats.get().list.find((c) => c.id === chat)?.messages.at(-1);
  return !last || last.role !== "assistant" || Boolean(last.error || last.stopped);
};

/** Sends what is due. */
export function tick() {
  const { list } = later.get();
  clearInterval(timer);
  timer = list.length ? setInterval(tick, 5000) : undefined;
  if (!fallback || !chats.get().ready) return;
  const now = Date.now();
  for (const chat of new Set(list.map((x) => x.chat))) {
    if (isBusy(chat) || !chats.get().list.some((c) => c.id === chat)) continue;
    const mine = waitingIn(list, chat);
    const next = mine.find((x) => x.at && x.at <= now) ?? (holds(chat) ? undefined : mine.find((x) => !x.at));
    if (next) void sendNow(next);
  }
}

const sending = new Set<string>();
export async function sendNow(x: Later) {
  if (isBusy(x.chat) || sending.has(x.id)) return;
  sending.add(x.id);
  // Another window may have sent it: whoever takes it off the shelf does.
  const had = await shelf.take("later", x.id).catch(() => true);
  sending.delete(x.id);
  // The answer before it may have begun meanwhile.
  if (had && isBusy(x.chat)) return void shelf.put("later", x).catch(() => {});
  later.set((s) => ({ list: s.list.filter((o) => o.id !== x.id) }));
  if (!had) return;
  if (x.again) retry(x.chat, fallback, x.model);
  else sendTo(x.chat, x, fallback, x.model);
}

export function wait(x: Omit<Later, "id" | "made" | "model"> & { model?: string }) {
  const one: Later = { ...x, model: x.model ?? (prefs.get().model || fallback), id: uid(), made: Date.now() };
  // One second try is enough.
  later.set((s) => ({ list: [...s.list.filter((o) => !(x.again && o.again && o.chat === x.chat)), one] }));
  shelf.put("later", one).catch(() => toast.error(tr("This browser won’t store it, so it is only sent while this page is open.")));
  tick();
  return one;
}
export function dropLater(id: string) {
  later.set((s) => ({ list: s.list.filter((x) => x.id !== id) }));
  void shelf.drop("later", id).catch(() => {});
  tick();
}

let loading = false;
/** Called once the conversations are there. */
export async function wakeLater(siteModel: string) {
  fallback = siteModel;
  if (loading) return tick();
  loading = true;
  const kept = await shelf.all<Later>("later").catch(() => []);
  const there = new Set(chats.get().list.map((c) => c.id));
  for (const x of kept) if (!there.has(x.chat)) void shelf.drop("later", x.id).catch(() => {});
  later.set((s) => ({ list: [...kept.filter((x) => there.has(x.chat) && !s.list.some((o) => o.id === x.id)), ...s.list] }));
  tick();
}

/** "15:30", with the day when it isn't today. */
export function atTime(at: number): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString(locale(), { timeStyle: "short" });
  const day = (n: number) => new Date(Date.now() + n * 86400e3).toDateString() === d.toDateString();
  return day(0) ? time : day(1) ? tr("tomorrow, {0}", time) : d.toLocaleString(locale(), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
/** Times one often means. */
export function soonTimes(): { label: string; at: number }[] {
  const on = (days: number, hour: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.setHours(hour, 0, 0, 0);
  };
  const now = Date.now();
  return [
    { label: "In an hour", at: now + 3600e3 },
    ...(on(0, 22) - now > 90 * 60e3 ? [{ label: "Tonight", at: on(0, 22) }] : []),
    { label: "Tomorrow morning", at: on(1, 8) },
  ];
}
