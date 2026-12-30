import { native } from "./native";

// What the site keeps in its storage, kept on this computer. Keys of MCP servers are taken out first: the Rust side has
// them, and only a stand-in stays with the rest.

type Server = { id?: string; url: string; key?: string };
const at = (key: string) => `kroak:${key}`;
const read = (key: string) => localStorage.getItem(at(key));

export const kv = async () => ({ put: async (key: string, text: string) => localStorage.setItem(at(key), text) });
export const keepCopy = async (..._: unknown[]) => {};
export async function kvGetHot<T>(key: string, _options?: object): Promise<T | null> {
  try {
    return JSON.parse(read(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

const STAND = /^vault[: ]mcp-/;
const nameOf = (stand: string) => stand.slice(6);
async function putAway(value: { servers?: Server[] }): Promise<object> {
  const before = (await kvGetHot<{ servers?: Server[] }>("codekit"))?.servers ?? [];
  const servers = await Promise.all(
    (value.servers ?? []).map(async (s) => {
      if (!s.key || STAND.test(s.key)) return s;
      const name = `mcp-${crypto.randomUUID()}`;
      // One that says itself how it is to be sent keeps a space in it, which the client goes by.
      const key = `vault${/\s/.test(s.key) ? " " : ":"}${name}`;
      await native.keep(name, key, s.url, s.key);
      return { ...s, key };
    }),
  );
  const still = new Set(servers.map((s) => s.key));
  for (const s of before) if (s.key && STAND.test(s.key) && !still.has(s.key)) await native.drop(nameOf(s.key)).catch(() => {});
  return { ...value, servers };
}

export async function kvPutJson(key: string, value: object) {
  localStorage.setItem(at(key), JSON.stringify(key === "codekit" ? await putAway(value) : value));
}
