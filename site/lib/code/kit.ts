import { kvGetHot, kvPutJson } from "@/lib/kv";
import type { Tool } from "@/lib/kroak-tools";
import { tokensIn } from "@/lib/tally";
import { McpError, McpSession, type Door, type FoundTool } from "./mcp";
import { LIMIT, slug, type Kit, type McpServer, type Skill, type Step } from "./shared";
import { SKILLS } from "./skills";

// What Kroak Code can take along to a question: skills and the tools of MCP servers. The owner's own live in KV, in one
// value, read only when a question uses them. The keys of the servers are in there too and never leave the server.

export type SavedServer = Door & { id: string; name: string; tools: (FoundTool & { on: boolean })[] };
export type SavedKit = { skills: Skill[]; servers: SavedServer[] };
const KEY = "codekit";

export async function getSavedKit(): Promise<SavedKit> {
  const saved = await kvGetHot<Partial<SavedKit>>(KEY, { secret: true });
  return { skills: Array.isArray(saved?.skills) ? saved.skills : [], servers: Array.isArray(saved?.servers) ? saved.servers : [] };
}
export const saveKit = (kit: SavedKit) => kvPutJson(KEY, kit);

const weight = (t: FoundTool) => tokensIn(JSON.stringify(t.schema).length + t.about.length + t.name.length);

/** An address without what it may carry behind its question mark. */
const placeOf = (url: string) => {
  const u = new URL(url);
  return u.host + u.pathname.replace(/\/$/, "");
};
/** Without keys, and without what an address may carry behind its question mark. */
export function forPage(kit: SavedKit): Kit {
  const servers: McpServer[] = kit.servers.map((s) => {
    return {
      id: s.id,
      name: s.name,
      at: placeOf(s.url),
      key: Boolean(s.key),
      tools: s.tools.map(({ name, about, on, reads }) => ({ name, about, on, reads })),
      size: s.tools.reduce((n, t) => (t.on ? n + weight(t) : n), 0),
    };
  });
  return { skills: [...SKILLS, ...kit.skills], servers };
}

const list = (v: unknown, max: number) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length <= 40))].slice(0, max) : []);

/** What a question asked for, as far as it is there. Reads the storage only when it has to, and without `own` never. */
export async function pickKit(skillIds: unknown, serverIds: unknown, own = true): Promise<SavedKit> {
  const skills = list(skillIds, LIMIT.skills);
  const servers = list(serverIds, LIMIT.servers);
  const builtIn = SKILLS.filter((s) => skills.includes(s.id));
  if (!own) return { skills: builtIn, servers: [] };
  if (!servers.length && builtIn.length === skills.length) return { skills: builtIn, servers: [] };
  const saved = await getSavedKit();
  let room: number = LIMIT.skillsText;
  const all = [...builtIn, ...saved.skills.filter((s) => skills.includes(s.id))].filter((s) => (room -= s.text.length) >= 0);
  return { skills: all, servers: saved.servers.filter((s) => servers.includes(s.id)) };
}

/** What it is asked, short enough for one line. */
function brief(args: Record<string, unknown>): string {
  const words = Object.values(args)
    .map((v) => (typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : ""))
    .filter(Boolean)
    .join(", ")
    .replace(/\s+/g, " ");
  return words.length > 90 ? `${words.slice(0, 88)}…` : words;
}

export type KitTool = Tool & { step: (id: string, args: Record<string, unknown> | null) => Step };

/** The tools that are on, ready for a model. A server is spoken to only once one of its tools is used. */
export function kitTools(servers: SavedServer[], signal: AbortSignal): { tools: KitTool[]; close: () => Promise<unknown> } {
  const open = new Map<string, Promise<McpSession>>();
  const names = new Set<string>();
  const tools: KitTool[] = [];
  for (const s of servers) {
    const at = placeOf(s.url);
    for (const t of s.tools) {
      if (!t.on || tools.length >= LIMIT.toolsAtOnce) continue;
      const base = `${slug(s.name).replace(/-/g, "_") || "mcp"}_${t.name.replace(/[^\w-]/g, "_")}`.slice(0, 60);
      let name = base;
      for (let i = 2; names.has(name); i++) name = `${base}_${i}`;
      names.add(name);
      tools.push({
        name,
        description: `${t.about} (from ${s.name})`,
        input_schema: t.schema as Tool["input_schema"],
        label: () => s.name,
        step: (id, args) => ({ id, server: s.name, tool: t.name, say: brief(args ?? {}), is: "run", at, args: args && Object.keys(args).length ? JSON.stringify(args, null, 2).slice(0, LIMIT.stepArgs) : undefined }),
        run: async (args) => {
          let session = open.get(s.id);
          if (!session) open.set(s.id, (session = McpSession.open(s, signal)));
          try {
            const { text, failed } = await (await session).call(t.name, args);
            return { output: text, failed };
          } catch (e) {
            // The next call may try the door again.
            open.delete(s.id);
            if (e instanceof McpError) return { output: e.message, failed: true };
            throw e;
          }
        },
      });
    }
  }
  return { tools, close: () => Promise.all([...open.values()].map((s) => s.then((x) => x.close()).catch(() => {}))) };
}
