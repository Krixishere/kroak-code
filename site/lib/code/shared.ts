// Kroak Code: what the page and its endpoints agree on. Types and limits only, safe on both sides.

import type { Effort } from "../ai-models";
import type { Cost, Tally } from "../tally";

export type { Effort };

export type CodeFile = { path: string; text: string };

/** What an answer is for. Each has its own instructions on the server (code/prompts.ts). */
export type Kind = "code" | "agent" | "svg" | "prompt" | "team";
/** What an agent of a team hands on. */
export type Makes = "text" | "code" | "svg";

export type CodeRequest = {
  kind: Kind;
  model: string;
  think: boolean;
  effort: Effort;
  messages: { role: "user" | "assistant"; content: string }[];
  /** The project as it is now. */
  files?: CodeFile[];
  /** What the project's folder is called, once it has one. */
  folder?: string;
  /** Standing instructions from the settings, or the role of an agent. */
  own?: string;
  makes?: Makes;
  /** The skills and the MCP servers this answer may use, by id. */
  skills?: string[];
  servers?: string[];
  /** Pictures of the running page, or those the owner attached, as data addresses. They go along with the last message. */
  pictures?: string[];
  /** The words of the documents that were attached in this conversation, the newest first. */
  attached?: Attached[];
  /** Not asked by the owner: the studio has tested the last answer and wants it looked at. */
  look?: boolean;
  /** Whether an answer is tested: where the model asks for it, after every one that changes files, or only where the owner asks. */
  tests?: Tests;
};
export type Tests = "auto" | "always" | "off";
/** A file that goes along with a question, as words: a PDF, a Word file, a table, code. */
export type Attached = { name: string; text: string; /** Of a PDF or a presentation; of a table its sheets. */ parts?: number; /** Only the beginning fits. */ cut?: boolean };
export type Doc = Attached & { /** In bytes, as it lay on the computer. */ size: number; /** `text` is the file itself, so a project can use it. */ whole?: boolean };

// ---------- the test after an answer ----------

/** The lines of a test: it starts, it fits, it can be read, it can be used, its other pages open. */
export type TestId = "run" | "fit" | "colour" | "press" | "pages";
/** Something the test found. `say` has gaps like {0}, which `with` fills. */
export type Finding = { of: TestId; say: string; with: string[] };
export type Shot = { src: string; w: number; h: number; /** What it shows, for the model and for whoever looks. */ of: "computer" | "phone" | "below" | "pages" | "film" | "yours"; /** What the owner attached it as. */ path?: string; /** The picture itself, for a project to use. Without it, it lies in the project already. */ file?: string };
export type Film = { frames: string[]; /** When each was taken, in ms. */ at: number[]; ms: number };
/** A picture the model took in the middle of its answer. It has no `shot` and no `film` while it is taken, and none when that failed. */
export type View = { /** The page it shows, "" for the first. */ at: string; how: "computer" | "phone" | "below" | "film"; is: "run" | "done" | "failed"; shot?: Shot; film?: Film };
export type Check = {
  rows: { id: TestId; is: "wait" | "run" | "good" | "bad"; /** Buttons pressed, pages opened. */ n?: number }[];
  found: Finding[];
  shots: Shot[];
  film?: Film;
  ms?: number;
  /** What became of showing it to the model. `blind`: this one can't see pictures. */
  look?: "run" | "good" | "fixed" | "blind";
};

/** One question to an MCP server in the middle of an answer. */
export type Step = { id: string; server: string; tool: string; /** What it was asked, in short. */ say: string; is: "run" | "done" | "failed"; /** Where the server is, what it was sent and what it sent back, for whoever opens the line. */ at?: string; args?: string; got?: string; /** The answer was longer than what is kept here. */ long?: number; ms?: number; /** How much of the answer was there when it began: it is shown in that place. */ from?: number; /** What kind of work it is, where it isn't just a question to a server. */ does?: "run" | "list" | "read" | "find" | "write" | "edit" | "open" | "save"; /** Lines that came and went. */ plus?: number; minus?: number };

/** One request to the model: an answer that looks things up takes several. The ids are what tomdacat (or Claude) knows it by. */
export type Asked = Tally & { id?: string; request?: string; model: string; at: number; ms: number; /** How it ended, in the API's own word. */ end?: string };

export type CodeEvent =
  /** `read`: about how many tokens went in. */
  | { t: "meta"; model: string; read: number; cost?: Cost }
  | { t: "reasoning"; v: string }
  | { t: "text"; v: string }
  | { t: "tool"; step: Step }
  /** What the request being answered is called, as soon as that is known. */
  | { t: "id"; id: string }
  /** A request is over. */
  | { t: "asked"; v: Asked }
  /** It only thought, and is asked once more for the answer itself. */
  | { t: "again" }
  /** Nothing yet, still there: keeps the connection open while a model thinks in silence. */
  | { t: "wait" }
  /** `cut`: it ran out of room and can go on. */
  | { t: "done"; cut: boolean; tokens: number; tally: Tally }
  /** `details`: for support, when an answer was paid for and never came. */
  /** `resets`: when it is worth another try, known for a used-up plan. */
  | { t: "error"; message: string; details?: string; resets?: number; tally?: Tally };

export const LIMIT = {
  messages: 40,
  message: 80_000,
  files: 60,
  filesText: 240_000,
  own: 4000,
  /** What the settings add to them. */
  picked: 500,
  /** What one goes at the microphone may hold. */
  said: 12_000,
  body: 3_200_000,
  pictures: 5,
  /** Documents of one question, and what all of a conversation may hold, in characters: about 60 full pages. */
  docs: 10,
  attached: 30,
  attachedText: 200_000,
  /** The largest file that is opened, in bytes. */
  fileSize: 40_000_000,
  /** Pictures a model may take in one answer, and how many of them it is shown: each of those is a request more. */
  views: 8,
  viewsSeen: 4,
  /** All pictures of one question together, in characters. */
  picturesText: 900_000,
  /** One conversation kept on the site. */
  saved: 1_500_000,
  savedCount: 60,
  prompt: 1800,
  skills: 40,
  skillName: 40,
  skillAbout: 200,
  skillText: 12_000,
  /** All the skills that go along with one question. */
  skillsText: 36_000,
  servers: 12,
  tools: 80,
  /** Tools one question can take with it: each is described to the model every time. */
  toolsAtOnce: 48,
  /** Of what a tool was asked and answered, kept with the conversation. */
  stepArgs: 4000,
  stepGot: 6000,
} as const;

// ---------- skills and MCP servers ----------

/** A page of instructions that goes along with a question. The id is also what is typed after a slash. */
export type Skill = { id: string; name: string; about: string; text: string; own: boolean };
export type McpTool = { name: string; about: string; on: boolean; /** The server says it only reads. */ reads: boolean };
/** A server as the page knows it: whether there is a key, never the key. `size`: tokens its tools add to a question. */
export type McpServer = { id: string; name: string; at: string; key: boolean; tools: McpTool[]; size: number };
export type Kit = { skills: Skill[]; servers: McpServer[] };

export const slug = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/gi, "l")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32)
    .replace(/-+$/, "");

/** A SKILL.md as others share it: a header with name and description between two lines of ---, then the text. */
export function readSkillFile(file: string, fallback = ""): { name: string; about: string; text: string } {
  const all = file.replace(/^\ufeff/, "").replace(/\r/g, "");
  const head = /^---\n([\s\S]*?)\n---\s*(?:\n|$)/.exec(all);
  const field = (name: string) => {
    const m = new RegExp(`^${name}:[ \\t]*(.*(?:\\n[ \\t]+.*)*)`, "im").exec(head?.[1] ?? "");
    return (m?.[1] ?? "")
      .replace(/^[>|][+-]?\s*/, "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^(["'])(.*)\1$/, "$2");
  };
  const text = (head ? all.slice(head[0].length) : all).trim();
  const title = /^#\s+(.+)$/m.exec(text)?.[1] ?? "";
  return {
    name: (field("name") || title || fallback).slice(0, LIMIT.skillName),
    about: field("description").slice(0, LIMIT.skillAbout),
    text: text.slice(0, LIMIT.skillText),
  };
}

/** A path inside the project: letters, digits, dots, dashes, folders. Nothing that climbs out. */
export const isPath = (p: string) => /^[\w@()[\]+$~. -]+(\/[\w@()[\]+$~. -]+)*$/.test(p) && p.length <= 120 && !p.split("/").some((s) => s === ".." || s === "." || !s.trim());

// ---------- pictures ----------

export type Ratio = "1:1" | "4:3" | "3:2" | "16:9" | "3:4" | "2:3" | "9:16";
export const RATIOS: { id: Ratio; w: number; h: number }[] = [
  { id: "1:1", w: 1024, h: 1024 },
  { id: "4:3", w: 1152, h: 864 },
  { id: "3:2", w: 1216, h: 832 },
  { id: "16:9", w: 1344, h: 768 },
  { id: "3:4", w: 864, h: 1152 },
  { id: "2:3", w: 832, h: 1216 },
  { id: "9:16", w: 768, h: 1344 },
];

export type PictureModel = {
  id: string;
  label: string;
  maker: string;
  note: string;
  /** Which of the settings it listens to. */
  size: boolean;
  seed: boolean;
  negative: boolean;
  guidance?: { min: number; max: number; start: number };
  steps?: { min: number; max: number; start: number };
};

/** Pictures come from Workers AI, on the site's own Cloudflare account. */
export const PICTURE_MODELS: PictureModel[] = [
  { id: "@cf/black-forest-labs/flux-1-schnell", label: "FLUX.1 schnell", maker: "Black Forest Labs", note: "The quickest and the cheapest. Square pictures.", size: false, seed: false, negative: false, steps: { min: 2, max: 8, start: 4 } },
  { id: "@cf/black-forest-labs/flux-2-klein-4b", label: "FLUX.2 klein", maker: "Black Forest Labs", note: "Newer, follows long descriptions closely.", size: true, seed: false, negative: false },
  { id: "@cf/leonardo/lucid-origin", label: "Lucid Origin", maker: "Leonardo", note: "Graphic design, and words inside the picture.", size: true, seed: true, negative: false, guidance: { min: 1, max: 10, start: 4.5 }, steps: { min: 8, max: 40, start: 20 } },
  { id: "@cf/leonardo/phoenix-1.0", label: "Phoenix 1.0", maker: "Leonardo", note: "Keeps to the description, clean lettering.", size: true, seed: true, negative: true, guidance: { min: 2, max: 10, start: 3 }, steps: { min: 8, max: 40, start: 25 } },
  { id: "@cf/bytedance/stable-diffusion-xl-lightning", label: "SDXL Lightning", maker: "ByteDance", note: "Fast, with a list of what to leave out.", size: true, seed: true, negative: true, guidance: { min: 1, max: 12, start: 7.5 }, steps: { min: 4, max: 20, start: 8 } },
];

export type PictureRequest = { model: string; prompt: string; negative?: string; ratio: Ratio; seed?: number; steps?: number; guidance?: number };

/** A conversation kept on the site, as the list shows it. */
export type SavedEntry = { id: string; title: string; at: number };
export const isId = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9-]{6,40}$/i.test(id);
