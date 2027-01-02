import { tr } from "./i18n";

/** What the site keeps for somebody who signed in: each conversation packed, under its ID. The same for the app and the site. */
export type Copy = { /** The conversation. */ id: string; /** SHA-256 of it. */ sum: string; /** Deleted by the person, on some computer. */ gone: boolean };
/** Asks the site, and hands back only what went well. */
export type Call = (to: string, init?: RequestInit) => Promise<Response>;

/** This sign-in doesn't work any more. */
export class Ended extends Error {}
/** Another computer was faster: look again before writing. */
export class Changed extends Error {}

/** What went wrong, in words. */
export function orWrong(res: Response): Response {
  if (res.ok) return res;
  if (res.status === 401) throw new Ended(tr("Your sign-in has ended. Sign in again in Settings."));
  if (res.status === 409) throw new Changed();
  if (res.status === 507) throw new Error(tr("There is no room left in your account. Delete conversations you don’t need."));
  if (res.status === 429) throw new Error(tr("That was a lot at once. It goes on by itself."));
  throw new Error(tr("krixishere.dev didn’t answer ({0}). It is tried again.", res.status));
}

const through = async (bytes: BodyInit, by: CompressionStream | DecompressionStream) => new Response(new Response(bytes).body!.pipeThrough(by as ReadableWritablePair<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>));
export const pack = async (text: string) => new Uint8Array(await (await through(text, new CompressionStream("gzip"))).arrayBuffer());

export const copiesBy = (call: Call) => ({
  /** `me`: the version of the name and picture there. */
  list: async () => (await (await call("chats")).json()) as { chats: Copy[]; me?: number },
  read: async (id: string) => (await through(await (await call(`chats/${id}`)).arrayBuffer(), new DecompressionStream("gzip"))).text(),
  /** `was`: what lay there when this computer last looked. */
  put: (id: string, bytes: Uint8Array<ArrayBuffer>, sum: string, was = "") => call(`chats/${id}`, { method: "PUT", body: bytes, headers: { "x-sum": sum, "x-was": was } }),
  drop: (id: string, was: string) => call(`chats/${id}`, { method: "DELETE", headers: { "x-was": was } }),
  /** Everything, and with it the sign-in on every computer. */
  dropAll: () => call("account", { method: "DELETE" }),
});
