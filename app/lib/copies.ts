import { copiesBy, orWrong, type Call } from "@/lib/code/copies";

/** What krixishere.dev keeps for the person who signed in. The app's side of src-tauri/src/vault.rs: the token never comes here. */
const API = "https://krixishere.dev/api/app/";

const call: Call = async (to, init = {}) => orWrong(await fetch(API + to, { ...init, headers: { Authorization: "Bearer vault:krixishere", ...init.headers }, signal: AbortSignal.timeout(120_000) }));
export const copies = copiesBy(call);

/** Checked again here: it goes into the page. */
const PICTURE = /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;
export async function fetchMe(): Promise<{ name: string; picture: string; at: number }> {
  const m = (await (await call("me")).json()) as { name?: unknown; picture?: unknown; at?: unknown };
  return { name: typeof m.name === "string" ? m.name.slice(0, 60) : "", picture: typeof m.picture === "string" && PICTURE.test(m.picture) ? m.picture : "", at: Number(m.at) || 0 };
}
export const putMe = async (name: string, picture: string) => ((await (await call("me", { method: "PUT", body: JSON.stringify({ name, picture }), headers: { "Content-Type": "application/json" } })).json()) as { at: number }).at;
