import { tr } from "@/lib/code/i18n";

/** What krixishere.dev keeps for the person who signed in: each conversation packed, under its ID. */
const API = "https://krixishere.dev/api/app/";

export type Copy = { /** The conversation. */ id: string; /** SHA-256 of it. */ sum: string; /** Deleted by the person, on some computer. */ gone: boolean };

/** This sign-in doesn't work any more. */
export class Ended extends Error {}
/** Another computer was faster: look again before writing. */
export class Changed extends Error {}

async function call(to: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(API + to, { ...init, headers: { Authorization: "Bearer vault:krixishere", ...init.headers }, signal: AbortSignal.timeout(120_000) });
  if (res.ok) return res;
  if (res.status === 401) throw new Ended(tr("Your sign-in has ended. Sign in again in Settings."));
  if (res.status === 409) throw new Changed();
  if (res.status === 507) throw new Error(tr("There is no room left in your account. Delete conversations you don’t need."));
  if (res.status === 429) throw new Error(tr("That was a lot at once. It goes on by itself."));
  throw new Error(tr("krixishere.dev didn’t answer ({0}). It is tried again.", res.status));
}

const through = async (bytes: BodyInit, by: CompressionStream | DecompressionStream) => new Response(new Response(bytes).body!.pipeThrough(by as ReadableWritablePair<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>));
export const pack = async (text: string) => new Uint8Array(await (await through(text, new CompressionStream("gzip"))).arrayBuffer());

/** `me`: the version of the name and picture there. */
export const copies = async () => (await (await call("chats")).json()) as { chats: Copy[]; me?: number };
/** Checked again here: it goes into the page. */
const PICTURE = /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;
export async function fetchMe(): Promise<{ name: string; picture: string; at: number }> {
  const m = (await (await call("me")).json()) as { name?: unknown; picture?: unknown; at?: unknown };
  return { name: typeof m.name === "string" ? m.name.slice(0, 60) : "", picture: typeof m.picture === "string" && PICTURE.test(m.picture) ? m.picture : "", at: Number(m.at) || 0 };
}
export const putMe = async (name: string, picture: string) => ((await (await call("me", { method: "PUT", body: JSON.stringify({ name, picture }), headers: { "Content-Type": "application/json" } })).json()) as { at: number }).at;
export const fetchCopy = async (id: string) => (await through(await (await call(`chats/${id}`)).arrayBuffer(), new DecompressionStream("gzip"))).text();
/** `was`: what lay there when this computer last looked. */
export const putCopy = (id: string, bytes: Uint8Array<ArrayBuffer>, sum: string, was = "") => call(`chats/${id}`, { method: "PUT", body: bytes, headers: { "x-sum": sum, "x-was": was } });
export const dropCopy = (id: string, was: string) => call(`chats/${id}`, { method: "DELETE", headers: { "x-was": was } });
/** Everything, and with it the sign-in on every computer. */
export const dropAll = () => call("account", { method: "DELETE" });
