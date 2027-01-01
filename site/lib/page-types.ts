// The site's own subpages: what one is made of. Safe to import in the browser (pages.ts reads and writes them).

import { newBlock, picturesIn, proseOf, wordsIn, type Block, type BlockOf, type BlockType, type Side } from "./block-kinds";

export { newBlock, nameOf, SIDES } from "./block-kinds";
export type { Block, BlockOf, BlockType, Side } from "./block-kinds";

export type SubPage = {
  id: string;
  slug: string;
  title: string;
  description: string;
  published: boolean;
  /** In the list of pages beside the bar. */
  inMenu: boolean;
  titlePosition: Side;
  /** Of every block without a position of its own. "standard": headings at the edge, text on the second line. */
  textPosition: Side | "standard";
  blocks: Block[];
  createdAt: number;
  updatedAt: number;
};

/** A blog post: a page with a cover, tags and a date, at /blog/<slug>. */
export type Post = SubPage & {
  cover: string;
  tags: string[];
  /** The day it carries. 0 until it is first published. */
  publishedAt: number;
};
/** What the lists know about a post without reading it whole. */
export type PostInfo = Omit<Post, "blocks" | "inMenu" | "titlePosition" | "textPosition"> & { minutes: number; /** Every picture in it, for Assets. */ pictures: string[] };

export const POST_LIMIT = { posts: 200, tags: 6, tag: 24 };
/** What the block editor writes: a page of its own, a post of the blog, a chapter of the docs. */
export type PageKind = "page" | "post" | "doc";
const HOME: Record<PageKind, string> = { page: "/", post: "/blog/", doc: "/docs/" };
/** What each is called in a sentence. */
export const KIND_NAME: Record<PageKind, string> = { page: "page", post: "post", doc: "chapter" };
/** Where one is on the site. */
export const pathOf = (slug: string, kind: PageKind = "page") => HOME[kind] + slug;
/** "design, Discord" as tags: trimmed, each once. */
export const tagsOf = (text: string) => {
  const seen = new Set<string>();
  return text
    .split(",")
    .map((t) => t.trim().slice(0, POST_LIMIT.tag).trim())
    .filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()))
    .slice(0, POST_LIMIT.tags);
};

export const PAGE_LIMIT = { pages: 40, blocks: 60, title: 80, description: 200, slug: 48 };

/** Addresses the site needs for itself. */
const TAKEN = new Set(["admin", "api", "a", "blog", "code", "licenses", "login", "logout", "home", "index", "docs", "cdn-cgi", "static", "assets", "robots", "sitemap", "favicon", "global-not-found", "not-found"]);

/** "Żółta łódź!" as an address: zolta-lodz */
export const slugOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, PAGE_LIMIT.slug)
    .replace(/-+$/, "");
export const isSlug = (s: string) => s.length <= PAGE_LIMIT.slug && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s);

/** What is wrong with an address, or null. `others`: the addresses the others of its kind have. */
export function slugProblem(slug: string, others: string[], kind: PageKind = "page"): string | null {
  const it = KIND_NAME[kind];
  if (!slug) return `The ${it} needs an address.`;
  if (!isSlug(slug)) return "Only small letters, digits and single hyphens.";
  if (kind === "page" && TAKEN.has(slug)) return "The site uses this address itself. Pick another.";
  if (others.includes(slug)) return `Another ${it} has this address.`;
  return null;
}

const make = <T extends BlockType>(type: T, fill: Partial<BlockOf<T>>) => ({ ...newBlock(type, false), ...fill }) as Block;
/** What a new page can start from. */
export const STARTS: { id: string; label: string; note: string; blocks: () => Block[] }[] = [
  { id: "blank", label: "Blank", note: "Just the title", blocks: () => [] },
  {
    id: "article",
    label: "Article",
    note: "Text, a picture, a quote",
    blocks: () => [
      make("text", { text: "Start with the one thing a reader should take away.\n\nThen tell the rest of it. **Bold**, *italic*, [links](https://krixishere.dev) and lists work here." }),
      make("image", { wide: true }),
      make("heading", { text: "What happened next", size: "small" }),
      make("text", { text: "The second half of the story goes here." }),
      make("quote", { text: "A sentence worth repeating.", by: "Who said it" }),
    ],
  },
  {
    id: "chapter",
    label: "How to",
    note: "What it is, the steps, a tip",
    blocks: () => [
      make("text", { text: "One or two sentences: what this is for and who needs it." }),
      make("steps", { items: [{ title: "First", text: "What to press or open." }, { title: "Then", text: "What happens, and what to do with it." }, { title: "Done", text: "How one can tell that it worked." }] }),
      make("heading", { text: "Good to know", size: "big" }),
      make("note", { look: "tip", title: "A tip", text: "The thing everybody finds out too late." }),
    ],
  },
  {
    id: "offer",
    label: "Offer",
    note: "Cards and a way to reach you",
    blocks: () => [
      make("text", { text: "What you do and who it is for, in two sentences." }),
      make("cards", {
        white: true,
        items: [
          { title: "First thing", text: "What someone gets.", url: "" },
          { title: "Second thing", text: "What someone gets.", url: "" },
          { title: "Third thing", text: "What someone gets.", url: "" },
        ],
      }),
      make("heading", { text: "Want one?", size: "big" }),
      make("buttons", { items: [{ label: "Write to me", url: "/#links", solid: true }] }),
    ],
  },
  {
    id: "questions",
    label: "Questions",
    note: "Answers that fold out",
    blocks: () => [
      make("text", { text: "The things people ask most." }),
      make("questions", {
        items: [
          { q: "How long does it take?", a: "Say it in days, not in adjectives." },
          { q: "What does it cost?", a: "A number, or what it depends on." },
        ],
      }),
    ],
  },
];

/** The parts of a page by their headings, as links to them. */
export const headsOf = (p: Pick<SubPage, "blocks">) => p.blocks.flatMap((b) => (b.type === "heading" && b.text.trim() ? [{ id: `b-${b.id}`, text: b.text.trim(), small: b.size === "small" }] : []));
/** The pictures of a page that come from Assets or elsewhere. */
export const picturesOf = (p: SubPage) => p.blocks.flatMap(picturesIn);
/** Everything written on a page, for search. */
export const wordsOf = (p: Pick<SubPage, "blocks">) => p.blocks.map(wordsIn).join(" ");
/** How long it takes to read, at 220 words a minute. */
/** The most of one post a model reads, in letters: about twelve minutes of reading. */
const READ_MAX = 16_000;
/** A post as text for a model: what it says, part by part, cut where it gets too long. */
export function proseOfPost(p: Pick<Post, "description" | "blocks">, max = READ_MAX) {
  const all = [p.description, ...p.blocks.map(proseOf)].filter(Boolean).join("\n\n");
  return { text: all.slice(0, max), cut: all.length > max };
}
export const minutesOf = (p: Pick<SubPage, "blocks" | "description">) => Math.max(1, Math.round(`${p.description} ${wordsOf(p)}`.split(/\s+/).filter(Boolean).length / 220));
