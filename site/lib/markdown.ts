/*
 * Markdown, read into a tree. What GitHub knows (tables, ticked lists, footnotes, alerts, bare links), the usual extras
 * (==marks==, formulas, :emoji:, definition lists) and the handful of HTML tags people write in it. Only the tags in
 * TAGS become anything, and what draws the tree makes elements, never HTML: nothing in a text can run.
 */
import { without } from "./without";

export type Inline =
  | { t: "text"; v: string }
  | { t: "code"; v: string }
  | { t: "math"; v: string; big?: boolean }
  | { t: Mark; of: Inline[] }
  | { t: "link"; href: string; title?: string; of: Inline[] }
  | { t: "image"; src: string; alt: string; title?: string; width?: number }
  | { t: "note"; id: string }
  | { t: "br" };
export type Mark = "strong" | "em" | "del" | "mark" | "sub" | "sup" | "kbd" | "u" | "small";
export type Side = "left" | "center" | "right" | undefined;
export type Kind = "note" | "tip" | "important" | "warning" | "caution";
export type Block =
  | { t: "p"; of: Inline[] }
  | { t: "h"; level: number; of: Inline[]; id: string }
  | { t: "quote"; of: Block[]; kind?: Kind }
  | { t: "list"; start?: number; loose: boolean; items: { tick?: boolean; of: Block[] }[] }
  | { t: "table"; head: Inline[][]; rows: Inline[][][]; sides: Side[] }
  | { t: "code"; text: string; lang: string; name?: string }
  | { t: "math"; v: string }
  | { t: "more"; head: Inline[]; of: Block[]; open: boolean }
  | { t: "terms"; items: { head: Inline[]; of: Inline[][] }[] }
  | { t: "rule" };
export type Doc = { blocks: Block[]; /** Footnotes, in the order they are first asked for. */ notes: { id: string; of: Block[] }[] };

type Ref = { href: string; title?: string };
/** `doc`: a file such as a README. A line break in it is only a space, and the tags it is laid out with are taken away. */
type Ctx = { doc: boolean; refs: Map<string, Ref>; notes: Map<string, string[]>; asked: string[]; ids: Map<string, number> };

const TAGS: Record<string, Mark> = { b: "strong", strong: "strong", i: "em", em: "em", cite: "em", s: "del", del: "del", strike: "del", u: "u", ins: "u", mark: "mark", sub: "sub", sup: "sup", kbd: "kbd", small: "small" };
const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", copy: "©", reg: "®", trade: "™", hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", bull: "•", middot: "·", times: "×", divide: "÷", plusmn: "±", deg: "°", micro: "µ", para: "¶", sect: "§", euro: "€", pound: "£", yen: "¥", cent: "¢", larr: "←", uarr: "↑", rarr: "→", darr: "↓", harr: "↔", rArr: "⇒", lArr: "⇐", hArr: "⇔", infin: "∞", ne: "≠", le: "≤", ge: "≥", asymp: "≈", sum: "∑", radic: "√", pi: "π", alpha: "α", beta: "β", gamma: "γ", delta: "δ", lambda: "λ", mu: "μ", sigma: "σ", omega: "ω", check: "✓", hearts: "♥", star: "☆", frac12: "½", frac14: "¼", frac34: "¾", sup2: "²", sup3: "³", ensp: "\u2002", emsp: "\u2003", thinsp: "\u2009", shy: "\u00ad", zwj: "\u200d" };
const EMOJI: Record<string, string> = Object.fromEntries(
  "smile 😄 smiley 😃 grin 😁 joy 😂 rofl 🤣 wink 😉 blush 😊 heart_eyes 😍 sunglasses 😎 thinking 🤔 neutral_face 😐 sob 😭 cry 😢 angry 😠 rage 😡 scream 😱 sleeping 😴 skull 💀 ghost 👻 robot 🤖 alien 👽 clown_face 🤡 poop 💩 wave 👋 +1 👍 thumbsup 👍 -1 👎 thumbsdown 👎 ok_hand 👌 clap 👏 pray 🙏 muscle 💪 raised_hands 🙌 point_right 👉 point_left 👈 point_up ☝️ point_down 👇 eyes 👀 brain 🧠 heart ❤️ broken_heart 💔 sparkles ✨ star ⭐ star2 🌟 zap ⚡ fire 🔥 boom 💥 tada 🎉 confetti_ball 🎊 rocket 🚀 rainbow 🌈 sunny ☀️ cloud ☁️ snowflake ❄️ moon 🌔 earth_americas 🌎 frog 🐸 cat 🐱 dog 🐶 bug 🐛 snake 🐍 crab 🦀 whale 🐳 penguin 🐧 unicorn 🦄 coffee ☕ pizza 🍕 beer 🍺 cake 🍰 apple 🍎 white_check_mark ✅ heavy_check_mark ✔️ check ✔️ x ❌ warning ⚠️ no_entry ⛔ no_entry_sign 🚫 question ❓ exclamation ❗ bangbang ‼️ 100 💯 information_source ℹ️ bulb 💡 lock 🔒 unlock 🔓 key 🔑 hammer 🔨 wrench 🔧 hammer_and_wrench 🛠️ gear ⚙️ package 📦 memo 📝 pencil ✏️ pencil2 ✏️ book 📖 books 📚 bookmark 🔖 clipboard 📋 calendar 📅 file_folder 📁 open_file_folder 📂 page_facing_up 📄 chart_with_upwards_trend 📈 bar_chart 📊 mag 🔍 link 🔗 pushpin 📌 paperclip 📎 email 📧 bell 🔔 speech_balloon 💬 phone 📞 computer 💻 iphone 📱 keyboard ⌨️ floppy_disk 💾 camera 📷 art 🎨 musical_note 🎵 video_game 🎮 game_die 🎲 dart 🎯 trophy 🏆 1st_place_medal 🥇 gift 🎁 moneybag 💰 credit_card 💳 hourglass ⌛ alarm_clock ⏰ construction 🚧 recycle ♻️ arrow_right ➡️ arrow_left ⬅️ arrow_up ⬆️ arrow_down ⬇️ new 🆕 free 🆓 red_circle 🔴 green_circle 🟢 yellow_circle 🟡 blue_circle 🔵 white_circle ⚪ black_circle ⚫ poland 🇵🇱 us 🇺🇸 gb 🇬🇧"
    .split(" ")
    .reduce<[string, string][]>((all, w, i, list) => (i % 2 ? all : [...all, [w, list[i + 1]]]), []),
);

const PUNCT = /[!-/:-@[-`{-~]/;
const PUNCT_ALL = /[\p{P}\p{S}]/u;
const WORD = /[\p{L}\p{N}]/u;
const key = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** &amp; and its like, and \* where a mark was only meant as a letter. */
const plainOf = (s: string) =>
  s.replace(/\\([!-/:-@[-`{-~])|&(#x[0-9a-f]{1,6}|#\d{1,7}|\w{2,8});/gi, (all, esc: string | undefined, ent: string | undefined) => {
    if (esc) return esc;
    if (!ent?.startsWith("#")) return Object.hasOwn(ENTITY, ent!) ? ENTITY[ent!] : all;
    const n = /^#x/i.test(ent) ? parseInt(ent.slice(2), 16) : Number(ent.slice(1));
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "\ufffd";
  });

const attr = (tag: string, name: string) => plainOf(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(tag)?.slice(1).find((x) => x !== undefined) ?? "");

/* ---------- inside a line ---------- */

const TAG = /<(\/?)([a-z][a-z0-9-]*)((?:\s+[\w:@.-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/iy;
const AUTO = /<((?:https?|mailto|tel):[^\s<>]+|[\w.!#$%&'*+/=?^`{|}~-]+@[\w-]+(?:\.[\w-]+)+)>/iy;
const BARE = /(?:https?:\/\/|www\.)[^\s<]*[^\s<.,!?:;'"*_~)\]|]/iy;
const MAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/iy;
/** Where a link goes and what it is called: (<address> "title") */
const TARGET = /\(\s*(?:<([^<>\n]*)>|((?:\\.|[^\s()\\]|\((?:\\.|[^\s()\\])*\))*))(?:\s+(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|\(((?:\\.|[^()\\])*)\)))?\s*\)/y;

const at = (re: RegExp, s: string, i: number) => {
  re.lastIndex = i;
  return re.exec(s);
};

/** A run of * _ ~ or = that may open or close something. */
type Run = { t: "run"; ch: string; n: number; full: number; open: boolean; close: boolean };
type Item = Inline | Run;

function flat(items: Item[]): Inline[] {
  const out: Inline[] = [];
  for (const x of items) {
    const it: Inline = x.t === "run" ? { t: "text", v: x.ch.repeat(x.n) } : x;
    const last = out[out.length - 1];
    if (it.t === "text" && last?.t === "text") out[out.length - 1] = { t: "text", v: last.v + it.v };
    else if (it.t !== "text" || it.v) out.push(it);
  }
  return out;
}

/** Finds for every closing run the one that opened it. */
function pair(items: Item[]): Inline[] {
  /** How far back it was looked in vain, for each kind of closing run. */
  const seen = new Map<string, Item>();
  for (let c = 0; c < items.length; c++) {
    const close = items[c];
    if (close.t !== "run" || !close.close) continue;
    const sort = `${close.ch}${close.full % 3}${close.open}${close.ch === "~" || close.ch === "=" ? close.n : ""}`;
    const end = seen.get(sort);
    let o = c - 1;
    for (; o >= 0; o--) {
      const open = items[o];
      if (open === end) o = 0;
      if (open.t !== "run" || open.ch !== close.ch || !open.open || !open.n) continue;
      if (close.ch === "~" || close.ch === "=") {
        if (open.n === close.n) break;
      } else if (!((open.close || close.open) && (open.full + close.full) % 3 === 0 && (open.full % 3 || close.full % 3))) break;
    }
    if (o < 0) {
      if (c) seen.set(sort, items[c - 1]);
      continue;
    }
    const open = items[o] as Run;
    const n = close.ch === "~" || close.ch === "=" ? close.n : open.n >= 2 && close.n >= 2 ? 2 : 1;
    const made: Inline = { t: close.ch === "~" ? "del" : close.ch === "=" ? "mark" : n === 2 ? "strong" : "em", of: flat(items.slice(o + 1, c)) };
    open.n -= n;
    close.n -= n;
    items.splice(o + 1, c - o - 1, made);
    c = o + 2;
    if (!open.n) {
      items.splice(o, 1);
      c--;
    }
    if (!close.n) items.splice(c, 1);
    c--;
  }
  return flat(items);
}

/** Links can't hold links: only the words of an inner one stay. */
const unlinked = (of: Inline[]): Inline[] => of.flatMap((x) => (x.t === "link" ? unlinked(x.of) : "of" in x ? [{ ...x, of: unlinked(x.of) }] : [x]));

function inline(src: string, ctx: Ctx, deep = 0): Inline[] {
  const out: Item[] = [];
  /** Brackets that wait for their other half: where they stand in `out`. */
  const wait: { at: number; image: boolean; from: number }[] = [];
  /** Closing marks that aren't there: it isn't looked for them again and again. */
  const none: Record<string, number> = {};
  let buf = "";
  const put = (x?: Item) => {
    if (buf) out.push({ t: "text", v: buf });
    buf = "";
    if (x) out.push(x);
  };
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const before = src[i - 1] ?? " ";
    if (c === "\\") {
      const next = src[i + 1] ?? "";
      const tex = none[next] || (next !== "(" && next !== "[") ? -1 : src.indexOf(next === "(" ? "\\)" : "\\]", i + 2);
      if (tex < 0) none[next] = 1;
      if (tex > i + 2 && src.slice(i + 2, tex).trim()) {
        put({ t: "math", v: src.slice(i + 2, tex).trim(), big: next === "[" });
        i = tex + 2;
      } else if (next === "\n") {
        put({ t: "br" });
        i += 2;
      } else {
        buf += PUNCT.test(next) ? next : c;
        i += PUNCT.test(next) ? 2 : 1;
      }
      continue;
    }
    if (c === "`") {
      const run = /^`+/.exec(src.slice(i))![0];
      let end = i + run.length;
      while ((end = src.indexOf(run, end)) >= 0 && (src[end - 1] === "`" || src[end + run.length] === "`")) for (end += run.length; src[end] === "`"; ) end++;
      if (end < 0) {
        buf += run;
        i += run.length;
        continue;
      }
      const v = src.slice(i + run.length, end).replace(/\n/g, " ");
      put({ t: "code", v: /^ .* $/.test(v) && v.trim() ? v.slice(1, -1) : v });
      i = end + run.length;
      continue;
    }
    if (c === "$" && src[i + 1] !== undefined) {
      const two = src[i + 1] === "$";
      const m = two ? /^\$\$([^$]+)\$\$/.exec(src.slice(i)) : before !== "$" && !WORD.test(before) ? /^\$(?![\s$])((?:\\.|[^$\\\n])*?[^\s\\$]|(?:\\.|[^$\\\n])*\\.)\$(?![\d$])/.exec(src.slice(i)) : null;
      if (m) {
        put({ t: "math", v: m[1].trim(), big: two });
        i += m[0].length;
        continue;
      }
    }
    if (c === "<") {
      const auto = at(AUTO, src, i);
      if (auto) {
        put({ t: "link", href: /^[a-z]+:/i.test(auto[1]) ? auto[1] : `mailto:${auto[1]}`, of: [{ t: "text", v: auto[1].replace(/^(mailto|tel):/i, "") }] });
        i += auto[0].length;
        continue;
      }
      if (src.startsWith("<!--", i)) {
        const end = src.indexOf("-->", i);
        i = end < 0 ? src.length : end + 3;
        continue;
      }
      const tag = at(TAG, src, i);
      const name = tag?.[2].toLowerCase() ?? "";
      if (tag && !tag[1]) {
        const past = i + tag[0].length;
        if (name === "br") {
          put({ t: "br" });
          i = past + (src[past] === "\n" ? 1 : 0);
          continue;
        }
        if (name === "img" && attr(tag[0], "src")) {
          put({ t: "image", src: attr(tag[0], "src"), alt: attr(tag[0], "alt"), title: attr(tag[0], "title") || undefined, width: parseInt(attr(tag[0], "width")) || undefined });
          i = past;
          continue;
        }
        const known = Object.hasOwn(TAGS, name) || name === "code" || (name === "a" && attr(tag[0], "href"));
        if (known && deep < 12 && !(none[name] > 20)) {
          // The end of this one, past those of the same name inside.
          const same = new RegExp(`<(/?)${name}\\b[^>]*>`, "gi");
          same.lastIndex = past;
          let open = 1;
          let m: RegExpExecArray | null = null;
          while (open && (m = same.exec(src))) open += m[1] ? -1 : 1;
          if (m) {
            const inner = src.slice(past, m.index);
            put(
              name === "code"
                ? { t: "code", v: plainOf(without(inner, /<[^>]*>/g)) }
                : name === "a"
                  ? { t: "link", href: attr(tag[0], "href"), title: attr(tag[0], "title") || undefined, of: unlinked(inline(inner, ctx, deep + 1)) }
                  : { t: TAGS[name], of: inline(inner, ctx, deep + 1) },
            );
            i = m.index + m[0].length;
            continue;
          }
          none[name] = (none[name] ?? 0) + 1;
        }
      }
      if (tag && ctx.doc) {
        i += tag[0].length;
        continue;
      }
    }
    if (c === "&") {
      const m = /^&(#x[0-9a-f]{1,6}|#\d{1,7}|\w{2,8});/i.exec(src.slice(i, i + 12));
      if (m) {
        buf += plainOf(m[0]);
        i += m[0].length;
        continue;
      }
    }
    if (c === "[" || (c === "!" && src[i + 1] === "[")) {
      const note = c === "[" && /^\[\^([^\]\s]+)\]/.exec(src.slice(i, i + 80));
      if (note && ctx.notes.has(key(note[1]))) {
        const id = key(note[1]);
        if (!ctx.asked.includes(id)) ctx.asked.push(id);
        put({ t: "note", id });
        i += note[0].length;
        continue;
      }
      put();
      const image = c === "!";
      wait.push({ at: out.length, image, from: i + (image ? 2 : 1) });
      out.push({ t: "text", v: image ? "![" : "[" });
      i += image ? 2 : 1;
      continue;
    }
    if (c === "]" && wait.length) {
      const open = wait.pop()!;
      const label = src.slice(open.from, i);
      let to: Ref | undefined;
      let past = i + 1;
      const m = src[past] === "(" ? at(TARGET, src, past) : null;
      if (m) {
        to = { href: plainOf(m[1] ?? m[2] ?? ""), title: plainOf(m[3] ?? m[4] ?? m[5] ?? "") || undefined };
        past += m[0].length;
      } else {
        const ref = /^\[([^\][]*)\]/.exec(src.slice(past, past + 200));
        to = ctx.refs.get(key(ref?.[1] || label));
        if (to && ref) past += ref[0].length;
      }
      if (to) {
        put();
        const of = pair(out.splice(open.at).slice(1));
        out.push(open.image ? { t: "image", src: to.href, alt: wordsOf(of), title: to.title } : { t: "link", ...to, of: unlinked(of) });
        i = past;
        continue;
      }
    }
    if (c === "*" || c === "_" || ((c === "~" || c === "=") && src[i + 1] === c) || (c === "~" && src[i + 1] !== c && before !== c)) {
      let n = 1;
      while (src[i + n] === c) n++;
      const after = src[i + n] ?? " ";
      const [sb, sa] = [/\s/.test(before), /\s/.test(after)];
      const [pb, pa] = [PUNCT_ALL.test(before), PUNCT_ALL.test(after)];
      const left = !sa && (!pa || sb || pb);
      const right = !sb && (!pb || sa || pa);
      if (((c === "~" || c === "=") && n > 2) || (!left && !right)) buf += src.slice(i, i + n);
      else if (c === "=") put({ t: "run", ch: c, n, full: n, open: left && !WORD.test(before), close: right && !WORD.test(after) });
      else put({ t: "run", ch: c, n, full: n, open: left && (c !== "_" || !right || pb), close: right && (c !== "_" || !left || pa) });
      i += n;
      continue;
    }
    if (c === ":") {
      const m = /^:([+-]?\w{1,30}):/.exec(src.slice(i, i + 33));
      if (m && !WORD.test(before) && Object.hasOwn(EMOJI, m[1])) {
        buf += EMOJI[m[1]];
        i += m[0].length;
        continue;
      }
    }
    if (c === "\n") {
      const two = / {2,}$/.test(buf);
      buf = buf.replace(/ +$/, "");
      if (!ctx.doc || two) put({ t: "br" });
      else buf += " ";
      i++;
      while (src[i] === " ") i++;
      continue;
    }
    if (WORD.test(c) && !WORD.test(before)) {
      const web = (c === "h" || c === "w" || c === "H" || c === "W") && at(BARE, src, i);
      const mail = !web && before !== "/" && at(MAIL, src, i);
      if (web || mail) {
        let v = (web || (mail as RegExpExecArray))[0];
        // A bracket that opened inside the address belongs to it: /wiki/Frog_(animal)
        if (web && src[i + v.length] === ")" && (v.match(/\(/g)?.length ?? 0) > (v.match(/\)/g)?.length ?? 0)) v += ")";
        put({ t: "link", href: mail ? `mailto:${v}` : /^www/i.test(v) ? `https://${v}` : v, of: [{ t: "text", v: v.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "") }] });
        i += v.length;
        continue;
      }
      // The rest of the word is only letters.
      const word = /^[\p{L}\p{N}]+/u.exec(src.slice(i, i + 60));
      buf += word?.[0] ?? c;
      i += word?.[0].length ?? 1;
      continue;
    }
    buf += c;
    i++;
  }
  put();
  return pair(out);
}

/* ---------- lines ---------- */

const FENCE = /^( {0,3})(`{3,}|~{3,})\s*([^`\n]*)$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const HEAD = /^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/;
const ITEM = /^(\s*)([-*+•]|\d{1,9}[.)])(\s+|$)/;
const DELIM = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const ALERT = /^\s*\[!(note|tip|important|warning|caution)\]\s*$/i;
const FOLD = /^\s*<details\b([^>]*)>/i;

const indentOf = (l: string) => /^ */.exec(l)![0].length;
const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||(?<!\\)\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, "|"));
const isTable = (l: string[], i: number) => l[i].includes("|") && DELIM.test(l[i + 1] ?? "") && (l[i + 1].includes("|") || cells(l[i]).length === 1);

/** Could this line end a paragraph above it? */
const starts = (l: string[], i: number, ctx: Ctx) => {
  const line = l[i];
  const item = ITEM.exec(line);
  return FENCE.test(line) || HEAD.test(line) || RULE.test(line) || /^ {0,3}>/.test(line) || /^\s*(\$\$|\\\[)/.test(line) || FOLD.test(line) || Boolean(item && item[3] && line.length > item[0].length && (!ctx.doc || !/\d/.test(item[2]) || parseInt(item[2]) === 1)) || isTable(l, i);
};

function blocks(l: string[], ctx: Ctx, deep = 0): Block[] {
  const out: Block[] = [];
  const text = (s: string) => inline(s, ctx);
  let i = 0;
  if (deep > 16) return l.join("").trim() ? [{ t: "p", of: [{ t: "text", v: l.join("\n") }] }] : [];
  while (i < l.length) {
    const line = l[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (/^ {4}/.test(line)) {
      const body: string[] = [];
      while (i < l.length && (/^ {4}/.test(l[i]) || !l[i].trim())) body.push(l[i++].slice(4));
      out.push({ t: "code", text: body.join("\n").trimEnd(), lang: "" });
      continue;
    }
    const fence = FENCE.exec(line);
    if (fence) {
      const end = new RegExp(`^ {0,3}${fence[2][0] === "~" ? "~" : "`"}{${fence[2].length},}\\s*$`);
      const cut = new RegExp(`^ {0,${fence[1].length}}`);
      const body: string[] = [];
      i++;
      while (i < l.length && !end.test(l[i])) body.push(l[i++].replace(cut, ""));
      i++;
      const lang = /^\{?\.?([\w+#.-]*)/.exec(fence[3])![1].toLowerCase();
      const name = /(?:title|file(?:name)?)\s*=\s*["']?([^"'\s}]+)/i.exec(fence[3])?.[1] ?? /^[\w+#-]+:([\w./@-]+\.\w+)/.exec(fence[3])?.[1];
      if (lang === "math" || lang === "latex") out.push({ t: "math", v: body.join("\n") });
      else out.push({ t: "code", text: body.join("\n"), lang, name });
      continue;
    }
    const sum = /^\s*(\$\$|\\\[)/.exec(line);
    if (sum) {
      const close = sum[1] === "$$" ? "$$" : "\\]";
      const from = i;
      let body = line.slice(sum[0].length);
      while (!body.includes(close) && i + 1 < l.length && l[i + 1].trim()) body += `\n${l[++i]}`;
      const end = body.indexOf(close);
      // Words after it mean that it stands in a sentence.
      if (end < 0 || !body.slice(end + 2).trim()) {
        i++;
        if ((end < 0 ? body : body.slice(0, end)).trim()) out.push({ t: "math", v: (end < 0 ? body : body.slice(0, end)).trim() });
        continue;
      }
      i = from;
    }
    const h = HEAD.exec(line);
    if (h) {
      out.push(heading(h[1].length, h[2] ?? "", ctx));
      i++;
      continue;
    }
    if (RULE.test(line)) {
      out.push({ t: "rule" });
      i++;
      continue;
    }
    if (/^ {0,3}>/.test(line)) {
      const q: string[] = [];
      while (i < l.length && (/^ {0,3}>/.test(l[i]) || (ctx.doc && l[i].trim() && q[q.length - 1].trim() && !starts(l, i, ctx)))) q.push(l[i++].replace(/^ {0,3}> ?/, ""));
      const kind = ALERT.exec(q[0])?.[1].toLowerCase() as Kind | undefined;
      out.push({ t: "quote", kind, of: blocks(kind ? q.slice(1) : q, ctx, deep + 1) });
      continue;
    }
    const fold = FOLD.exec(line);
    if (fold) {
      const body = [line.slice(fold[0].length)];
      let open = 1;
      const count = (s: string) => (s.match(/<details\b/gi)?.length ?? 0) - (s.match(/<\/details\s*>/gi)?.length ?? 0);
      open += count(body[0]);
      i++;
      while (i < l.length && open > 0) {
        open += count(l[i]);
        body.push(l[i++]);
      }
      let inner = body.join("\n");
      if (open <= 0) inner = inner.replace(/<\/details\s*>(?![\s\S]*<\/details\s*>)[\s\S]*$/i, "");
      const head = /<summary\b[^>]*>([\s\S]*?)(?:<\/summary\s*>|$)/i.exec(inner);
      out.push({ t: "more", open: /\bopen\b/i.test(fold[1]), head: text((head?.[1] ?? "").replace(/<\/?h\d[^>]*>/gi, "").trim()), of: blocks((head ? inner.replace(head[0], "") : inner).split("\n"), ctx, deep + 1) });
      continue;
    }
    if (isTable(l, i)) {
      const head = cells(line);
      const sides = cells(l[i + 1]).map((c): Side => (/^:.*:$/.test(c) ? "center" : c.endsWith(":") ? "right" : c.startsWith(":") ? "left" : undefined));
      const rows: string[][] = [];
      i += 2;
      while (i < l.length && l[i].trim() && l[i].includes("|") && !/^ {0,3}(>|`{3}|#{1,6}\s)/.test(l[i])) rows.push(cells(l[i++]));
      out.push({ t: "table", head: head.map(text), rows: rows.map((r) => head.map((_, n) => text(r[n] ?? ""))), sides });
      continue;
    }
    const item = ITEM.exec(line);
    if (item && (item[3] || line.trim().length === item[2].length)) {
      const list: Extract<Block, { t: "list" }> = { t: "list", start: /\d/.test(item[2]) ? parseInt(item[2]) : undefined, loose: false, items: [] };
      while (i < l.length) {
        const m = ITEM.exec(l[i]);
        if (!m || /\d/.test(m[2]) !== /\d/.test(item[2]) || RULE.test(l[i]) || m[1].length > 3) break;
        const base = m[1].length;
        const pad = m[3].length > 4 || !m[3].length ? 1 : m[3].length;
        const inner = base + m[2].length + pad;
        const body = [l[i++].slice(inner)];
        while (i < l.length) {
          const next = l[i];
          if (!next.trim()) {
            // Empty lines belong to it only when more of it follows.
            let to = i;
            while (to < l.length && !l[to].trim()) to++;
            if (to >= l.length || indentOf(l[to]) < Math.min(inner, base + 2)) break;
            while (i < to) body.push(l[i++].trim());
            continue;
          }
          const far = indentOf(next);
          // Two spaces are enough for a list inside a list, whatever the outer mark is.
          if (far >= inner || (far >= base + 2 && ITEM.test(next))) body.push(next.slice(Math.min(far, inner)));
          else if (body[body.length - 1].trim() && !starts(l, i, ctx) && !ITEM.test(next) && (ctx.doc || far > base)) body.push(next.trim());
          else break;
          i++;
        }
        const tick = /^\[([ xX])\](?:\s+|$)/.exec(body[0]);
        if (tick) body[0] = body[0].slice(tick[0].length);
        const of = blocks(body, ctx, deep + 1);
        if (body.some((b, n) => !b.trim() && n > 0 && n < body.length - 1) && of.filter((b) => b.t === "p").length > 1) list.loose = true;
        list.items.push({ tick: tick ? tick[1] !== " " : undefined, of });
        let to = i;
        while (to < l.length && !l[to].trim()) to++;
        const then = to < l.length ? ITEM.exec(l[to]) : null;
        if (to > i && then && then[1].length <= 3 && /\d/.test(then[2]) === /\d/.test(item[2]) && !RULE.test(l[to])) {
          list.loose = true;
          i = to;
        }
      }
      out.push(list);
      continue;
    }
    // The first line is taken whatever it is, so nothing can hold the loop.
    const p = [line.trimStart()];
    i++;
    let level = 0;
    while (i < l.length && l[i].trim()) {
      const under = /^ {0,3}(=+|-+)\s*$/.exec(l[i]);
      if (under) {
        level = under[1][0] === "=" ? 1 : 2;
        i++;
        break;
      }
      if (starts(l, i, ctx) || (p.length === 1 && /^ {0,3}:\s+\S/.test(l[i]))) break;
      p.push(l[i++].trimStart());
    }
    if (level) {
      out.push(heading(level, p.join(" "), ctx));
      continue;
    }
    if (p.length === 1 && /^ {0,3}:\s+\S/.test(l[i] ?? "")) {
      const of: Inline[][] = [];
      while (i < l.length && /^ {0,3}:\s+\S/.test(l[i])) of.push(text(l[i++].replace(/^ {0,3}:\s+/, "")));
      const last = out[out.length - 1];
      const one = { head: text(p[0]), of };
      if (last?.t === "terms") last.items.push(one);
      else out.push({ t: "terms", items: [one] });
      continue;
    }
    const of = text(p.join("\n").trimEnd());
    if (of.length === 1 && of[0].t === "math" && of[0].big) out.push({ t: "math", v: of[0].v });
    else if (of.length) out.push({ t: "p", of });
  }
  return out;
}

/** The name a heading can be linked by: "What it does" is #what-it-does. */
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s/g, "-");

function heading(level: number, src: string, ctx: Ctx): Block {
  const own = /\s*\{#([\w-]+)\}\s*$/.exec(src);
  const of = inline(own ? src.slice(0, own.index) : src, ctx);
  const id = own?.[1] ?? (slug(wordsOf(of)) || "section");
  const n = ctx.ids.get(id) ?? 0;
  ctx.ids.set(id, n + 1);
  return { t: "h", level, of, id: n ? `${id}-${n}` : id };
}

/** What a README is laid out with in HTML: its tables, lists and headings become Markdown, the boxes around them go. */
const fromHtml = (s: string) =>
  without(s, /<!--[\s\S]*?-->/g)
    .replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (_a, body: string) => {
      const rows = [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<\/tr>|<tr\b|$)/gi)].map((r) => [...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)(?=<\/t[dh]>|<t[dh]\b|$)/gi)].map((c) => c[1].replace(/\s+/g, " ").replace(/\\?\|/g, "\\|").trim())).filter((r) => r.length);
      return rows.length ? `\n\n| ${rows[0].join(" | ")} |\n|${rows[0].map(() => "---|").join("")}\n${rows.slice(1).map((r) => `| ${r.join(" | ")} |\n`).join("")}\n` : "";
    })
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_a, n: string, t: string) => `\n\n${"#".repeat(Number(n))} ${t.replace(/\s+/g, " ").trim()}\n\n`)
    .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_a, t: string) => `\n\n${t.trim().replace(/^\s*/gm, "> ")}\n\n`)
    .replace(/<li\b[^>]*>\s*([\s\S]*?)\s*<\/li>/gi, (_a, t: string) => `\n- ${t.replace(/\s*\n\s*/g, " ")}`)
    .replace(/<hr\b[^>]*>/gi, "\n\n---\n\n")
    .replace(/[ \t]*<\/?(p|div|center|section|article|header|footer|main|ul|ol|dl)\b[^>]*>[ \t]*/gi, "\n\n")
    .replace(/<\/?(span|picture|source|font|video|nav|figure|figcaption)\b[^>]*>/gi, "");

/** Marks that code keeps: fences and what stands between backticks. */
const CODE = /(^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\2[`~]*[ \t]*$|(?![\s\S]))|`[^`\n]+`)/gm;

export function readMarkdown(src: string, doc = false): Doc {
  let all = src.replace(/\r\n?/g, "\n").replace(/^\t+| +\t/gm, (s) => s.replace(/\t/g, "    "));
  if (doc) {
    // Facts about the file stand above it, between two rules.
    all = all.replace(/^---\n([\s\S]*?)\n---(?=\n|$)/, (_a, y: string) => `\`\`\`yaml\n${y}\n\`\`\``);
    let from = 0;
    let made = "";
    for (const m of all.matchAll(CODE)) {
      made += fromHtml(all.slice(from, m.index)) + m[0];
      from = m.index + m[0].length;
    }
    all = made + fromHtml(all.slice(from));
  }
  const ctx: Ctx = { doc, refs: new Map(), notes: new Map(), asked: [], ids: new Map() };
  // Addresses and footnotes can be named before they are written, so they are looked for first.
  const lines: string[] = [];
  const from = all.split("\n");
  let fence = "";
  for (let i = 0; i < from.length; i++) {
    const line = from[i];
    const f = FENCE.exec(line);
    if (fence ? f && f[2].startsWith(fence) && !f[3].trim() : f) fence = fence ? "" : f![2];
    if (!fence && line.startsWith("[")) {
      const note = /^\[\^([^\]\s]+)\]:\s*(.*)$/.exec(line);
      if (note) {
        const body = [note[2]];
        while (i + 1 < from.length && (/^( {2,})\S/.test(from[i + 1]) || (!from[i + 1].trim() && /^ {2,}\S/.test(from[i + 2] ?? "")))) body.push(from[++i].replace(/^ {2,4}/, ""));
        ctx.notes.set(key(note[1]), body);
        continue;
      }
      const ref = /^\[([^\]]+)\]:\s*(?:<([^>]*)>|(\S+))(?:\s+(?:"(.*)"|'(.*)'|\((.*)\)))?\s*$/.exec(line);
      if (ref) {
        if (!ctx.refs.has(key(ref[1]))) ctx.refs.set(key(ref[1]), { href: plainOf(ref[2] ?? ref[3]), title: plainOf(ref[4] ?? ref[5] ?? ref[6] ?? "") || undefined });
        continue;
      }
    }
    lines.push(line);
  }
  const read = blocks(lines, ctx);
  // A footnote can ask for another one, so the list grows while it is read.
  const notes: Doc["notes"] = [];
  for (let n = 0; n < ctx.asked.length; n++) notes.push({ id: ctx.asked[n], of: blocks(ctx.notes.get(ctx.asked[n])!, ctx) });
  return { blocks: read, notes };
}

/* ---------- only the words ---------- */

export const wordsOf = (of: Inline[], links = false): string =>
  of
    .map((x): string => {
      if (x.t === "text" || x.t === "code" || x.t === "math") return x.v;
      if (x.t === "br") return "\n";
      if (x.t === "image") return x.alt;
      if (x.t === "note") return "";
      const words = wordsOf(x.of, links);
      return x.t === "link" && links && /^https?:/i.test(x.href) && !x.href.includes(words) ? `${words} (${x.href})` : words;
    })
    .join("");

/** For the voice, for copying and for sharing: the same text without a single mark. */
export function plainText(src: string): string {
  const say = (of: Block[], pad = ""): string =>
    of
      .map((b): string => {
        const w = (x: Inline[]) => wordsOf(x, true);
        switch (b.t) {
          case "p":
          case "h":
            return w(b.of);
          case "quote":
            return say(b.of, pad);
          case "list":
            return b.items.map((it, n) => `${b.start === undefined ? "•" : `${b.start + n}.`} ${it.tick === undefined ? "" : it.tick ? "✓ " : "☐ "}${say(it.of).replace(/\n+/g, "\n  ")}`).join("\n");
          case "table":
            return [b.head, ...b.rows].map((r) => r.map(w).join(" | ")).join("\n");
          case "code":
            return b.text;
          case "math":
            return b.v;
          case "more":
            return `${w(b.head)}\n${say(b.of)}`;
          case "terms":
            return b.items.map((x) => `${w(x.head)}: ${x.of.map(w).join("; ")}`).join("\n");
          default:
            return "";
        }
      })
      .filter(Boolean)
      .join("\n\n");
  const { blocks: b, notes } = readMarkdown(src);
  return [say(b), ...notes.map((n) => say(n.of))].filter(Boolean).join("\n\n").trim();
}

/**
 * A text that is still being written, up to where it can be drawn: marks get their other half, and a line that may
 * turn into something else with its next letters waits for them. Without this, asterisks and pipes would blink.
 */
export function sofar(s: string): string {
  // Inside code everything is as it is.
  let fence = "";
  for (const line of s.split("\n")) {
    const f = FENCE.exec(line);
    if (f && (fence ? f[2].startsWith(fence) && !f[3].trim() : true)) fence = fence ? "" : f[2];
  }
  if (fence) return s;
  const from = s.lastIndexOf("\n") + 1;
  let line = s.slice(from);
  const above = s.slice(0, from).trimEnd().split("\n").pop() ?? "";
  // "|--" under what may be the first row of a table
  if (/^\s*\|[\s:|-]*$/.test(line) && above.includes("|") && !DELIM.test(above)) return sofar(s.slice(0, from));
  // "-", "``", "1." and half a table's first row
  if (/^\s*(?:[-*_+=~`#>|:]+|\d+[.)]?|\[[ xX]?)\s*$/.test(line) || (/^\s*\|/.test(line) && !/^\s*\|/.test(above))) return s.slice(0, from).trimEnd();
  // The first row alone, before the line under it is there
  if (!line.trim() && /^\s*\|/.test(above)) {
    const two = s.slice(0, from).trimEnd().split("\n");
    if (!/^\s*\|/.test(two[two.length - 2] ?? "")) return two.slice(0, -1).join("\n").trimEnd();
  }
  line = line.replace(/!?\[([^\]\n]*)\]\([^)\s]*$/, "$1").replace(/!?\[([^\]\n]*)$/, "$1").replace(/<\/?[a-z]*$/i, "");
  if ((line.match(/`/g)?.length ?? 0) % 2) line += "`";
  const words = line.replace(/`[^`]*`/g, "");
  if (/(?:^|[\s(])\$\$?[^$\s][^$]*$/.test(words) && /[\\^_{=]/.test(words.slice(words.lastIndexOf("$")))) line = line.slice(0, line.lastIndexOf("$")).replace(/\$$/, "");
  for (const mark of ["**", "~~", "=="])
    if ((words.split(mark).length - 1) % 2) line = line.trimEnd().endsWith(mark) ? line.trimEnd().slice(0, -mark.length) : `${line.trimEnd()}${mark}`;
  return s.slice(0, from) + line;
}
