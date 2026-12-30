"use server";

import { getSessionUser } from "@/lib/auth";
import { forPage, getSavedKit, saveKit, type SavedKit, type SavedServer } from "@/lib/code/kit";
import { isHeader, McpError, McpSession, readAddress, type Door, type FoundTool } from "@/lib/code/mcp";
import { LIMIT, slug, type Kit, type Skill } from "@/lib/code/shared";
import { SKILLS } from "@/lib/code/skills";
import { addLog } from "@/lib/logs";
import { requestInfo } from "@/lib/request-info";
import { requireStepUp, StepUpRequired } from "@/lib/stepup";

/** The skills and MCP servers of Kroak Code. Every change gives back the whole kit, the way the page may see it. */
type Result = { ok: boolean; error?: string; passkey?: boolean; kit?: Kit; /** What was added or changed. */ id?: string };

const fail = (e: unknown): Result =>
  e instanceof StepUpRequired ? { ok: false, passkey: true, error: e.message } : { ok: false, error: e instanceof Error ? e.message : "Something went wrong." };

/** Signed in, and for servers confirmed once more: a server gets to read what is asked. */
async function change(strict: boolean, edit: (kit: SavedKit) => Promise<{ id: string; said: string }>): Promise<Result> {
  try {
    const user = await getSessionUser();
    if (!user) throw new Error("Your session expired. Sign in again.");
    if (strict) await requireStepUp();
    const kit = await getSavedKit();
    const { id, said } = await edit(kit);
    await saveKit(kit);
    if (said) await addLog("code_kit", { actor: user.name, provider: user.provider, info: await requestInfo(), detail: said });
    return { ok: true, id, kit: forPage(kit) };
  } catch (e) {
    return fail(e);
  }
}
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const freeId = (name: string, taken: string[]) => {
  const base = slug(name) || "skill";
  let id = base;
  for (let i = 2; taken.includes(id); i++) id = `${base}-${i}`;
  return id;
};

export async function saveSkillAction(input: { id?: string; name: string; about: string; text: string }): Promise<Result> {
  return change(false, async (kit) => {
    const name = str(input?.name, LIMIT.skillName);
    const text = str(input?.text, LIMIT.skillText);
    if (!name) throw new Error("Give the skill a name.");
    if (text.length < 10) throw new Error("Write what the skill says.");
    const next: Omit<Skill, "id"> = { name, about: str(input.about, LIMIT.skillAbout), text, own: true };
    const at = kit.skills.findIndex((s) => s.id === input.id);
    if (at >= 0) {
      kit.skills[at] = { ...next, id: kit.skills[at].id };
      return { id: kit.skills[at].id, said: `Skill ${name}, changed` };
    }
    if (kit.skills.length >= LIMIT.skills) throw new Error(`There is room for ${LIMIT.skills} skills of your own. Delete one first.`);
    const id = freeId(name, [...SKILLS, ...kit.skills].map((s) => s.id));
    kit.skills.push({ ...next, id });
    return { id, said: `Skill ${name}, added` };
  });
}

export async function dropSkillAction(id: string): Promise<Result> {
  return change(false, async (kit) => {
    const gone = kit.skills.find((s) => s.id === id);
    kit.skills = kit.skills.filter((s) => s.id !== id);
    return { id, said: gone ? `Skill ${gone.name}, deleted` : "" };
  });
}

async function look(door: Door): Promise<FoundTool[]> {
  const session = await McpSession.open(door, AbortSignal.timeout(25_000));
  const tools = await session.tools(LIMIT.tools);
  await session.close();
  if (!tools.length) throw new McpError("The server answers, but it has no tools.");
  return tools;
}
/** On from the start: what the server says only reads. The rest could change things without asking anyone. */
const withChoice = (tools: FoundTool[], all: boolean, before?: SavedServer): SavedServer["tools"] => tools.map((t) => ({ ...t, on: before?.tools.find((b) => b.name === t.name)?.on ?? (all || t.reads) }));

export async function addServerAction(input: { name: string; url: string; key?: string; header?: string; reads?: boolean }): Promise<Result> {
  return change(true, async (kit) => {
    const name = str(input?.name, 40);
    if (!name) throw new Error("Give the server a name.");
    const at = readAddress(String(input.url ?? ""));
    if ("error" in at) throw new Error(at.error);
    const key = str(input.key, 4000);
    if (/[^\x20-\x7e]/.test(key)) throw new Error("That doesn’t look like a key.");
    const header = str(input.header, 40);
    if (header && !isHeader(header)) throw new Error("The key can’t go in a header of this name.");
    if (kit.servers.length >= LIMIT.servers) throw new Error(`There is room for ${LIMIT.servers} servers. Take one out first.`);
    if (kit.servers.some((s) => s.url === at.url)) throw new Error("This server is in the list already.");
    const door: Door = { url: at.url, ...(key && { key }), ...(header && header.toLowerCase() !== "authorization" && { header }) };
    const tools = withChoice(await look(door), input.reads === true);
    const id = crypto.randomUUID();
    kit.servers.push({ ...door, id, name, tools });
    return { id, said: `MCP server ${name} (${new URL(at.url).host}), added` };
  });
}

/** Asks it again what it can do; with a new key, if there is one. */
export async function lookAgainAction(id: string, key?: string): Promise<Result> {
  return change(true, async (kit) => {
    const s = kit.servers.find((x) => x.id === id);
    if (!s) throw new Error("This server isn’t in the list any more.");
    const fresh = str(key, 4000);
    if (/[^\x20-\x7e]/.test(fresh)) throw new Error("That doesn’t look like a key.");
    if (fresh) s.key = fresh;
    s.tools = withChoice(await look(s), false, s);
    return { id, said: fresh ? `MCP server ${s.name}, new key` : "" };
  });
}

export async function setToolsAction(id: string, on: string[]): Promise<Result> {
  return change(true, async (kit) => {
    const s = kit.servers.find((x) => x.id === id);
    if (!s || !Array.isArray(on)) throw new Error("This server isn’t in the list any more.");
    s.tools = s.tools.map((t) => ({ ...t, on: on.includes(t.name) }));
    return { id, said: `MCP server ${s.name}, ${s.tools.filter((t) => t.on).length} of ${s.tools.length} tools on` };
  });
}

export async function dropServerAction(id: string): Promise<Result> {
  return change(false, async (kit) => {
    const gone = kit.servers.find((s) => s.id === id);
    kit.servers = kit.servers.filter((s) => s.id !== id);
    return { id, said: gone ? `MCP server ${gone.name}, taken out` : "" };
  });
}
