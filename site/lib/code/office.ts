// The words of a document, for a model to read: Word, Excel, PowerPoint, OpenDocument and RTF. All but the last are
// zip files with XML in them, which the browser unpacks itself. Nothing is drawn and nothing in them is run.

/** What one file inside may grow to, and all that are read of one document: a small zip can hold a whole disk of nothing. */
const MOST = 40_000_000;

export type Words = { text: string; /** Slides or sheets. */ parts?: number };

// ---------- the zip ----------

/** The files of a zip by their names, each unpacked when it is asked for. */
export function unzip(bytes: Uint8Array<ArrayBuffer>): { names: string[]; read: (name: string) => Promise<string> } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  const least = Math.max(0, end - 65_536);
  while (end >= least && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < least || end < 0) throw new Error("not a zip");
  const at = new Map<string, { from: number; size: number; how: number }>();
  let p = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0 && p + 46 <= bytes.length && v.getUint32(p, true) === 0x02014b50; n--) {
    const [name, extra, note] = [v.getUint16(p + 28, true), v.getUint16(p + 30, true), v.getUint16(p + 32, true)];
    at.set(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + name)), { how: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), from: v.getUint32(p + 42, true) });
    p += 46 + name + extra + note;
  }
  let left = MOST;
  return {
    names: [...at.keys()],
    async read(name) {
      const f = at.get(name);
      if (!f || f.from + 30 > bytes.length) return "";
      const from = f.from + 30 + v.getUint16(f.from + 26, true) + v.getUint16(f.from + 28, true);
      const packed = bytes.subarray(from, from + f.size);
      if (f.how === 0) return new TextDecoder().decode(packed);
      if (f.how !== 8) throw new Error("packed in a way that isn't read here");
      const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      const words = new TextDecoder();
      let out = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return out + words.decode();
        if ((left -= value.length) < 0) {
          void reader.cancel();
          throw new Error("too large");
        }
        out += words.decode(value, { stream: true });
      }
    },
  };
}

// ---------- the XML ----------

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = (s: string) =>
  s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex: string, dec: string, name: string) => {
    const n = hex ? parseInt(hex, 16) : Number(dec);
    return name ? (NAMED[name] ?? all) : n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
  });
const attr = (tag: string, name: string) => plain(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag)?.slice(1).find((x) => x !== undefined) ?? "");

/** Goes through the tags and the words between them. `open` is also told of a tag that closes itself, and then `shut`. */
function walk(xml: string, on: { open?: (name: string, tag: string) => void; shut?: (name: string) => void; text?: (words: string) => void }) {
  for (const [, comment, data, name, tag, words] of xml.matchAll(/<(?:(!--[\s\S]*?--|\?[^>]*|![A-Z][^>]*)|!\[CDATA\[([\s\S]*?)\]\]|(\/?[\w:.-]+)((?:[^>"']|"[^"]*"|'[^']*')*))>|([^<]+)/g)) {
    if (comment !== undefined) continue;
    if (data !== undefined) on.text?.(data);
    else if (words !== undefined) on.text?.(plain(words));
    else if (name[0] === "/") on.shut?.(name.slice(1));
    else {
      on.open?.(name, tag);
      if (tag.endsWith("/")) on.shut?.(name);
    }
  }
}
/** Spaces at the ends of lines and empty lines beyond one say nothing. */
const tidy = (s: string) => s.replace(/[ \t\u00a0]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();

/** Which file a relation of an Office document leads to: "rId3" → "ppt/slides/slide1.xml". */
async function links(zip: ReturnType<typeof unzip>, of: string): Promise<Map<string, string>> {
  const cut = of.lastIndexOf("/") + 1;
  const out = new Map<string, string>();
  walk(await zip.read(`${of.slice(0, cut)}_rels/${of.slice(cut)}.rels`), {
    open: (name, tag) => {
      const to = attr(tag, "Target");
      if (name.endsWith("Relationship")) out.set(attr(tag, "Id"), to.startsWith("/") ? to.slice(1) : of.slice(0, cut) + to);
    },
  });
  return out;
}

// ---------- each kind ----------

/** Paragraphs, lists and tables of WordprocessingML and DrawingML, as Markdown. */
function flow(xml: string): string {
  let out = "";
  let on = false;
  let skip = 0;
  let cells = 0;
  let begun = false;
  let head = "";
  const start = () => {
    if (begun) return;
    begun = true;
    if (!cells) out += head;
  };
  walk(xml, {
    open: (name, tag) => {
      const n = name.replace(/^\w+:/, "");
      // The same text box once more, for old programs.
      if (n === "Fallback") skip++;
      if (skip) return;
      if (n === "t") on = true;
      else if (n === "p" || n === "tr") [begun, head] = [false, ""];
      else if (n === "tab" && !/\bval=/.test(tag)) out += "\t";
      else if (n === "br" || n === "cr") out += cells ? " " : "\n";
      else if (n === "tc") cells++;
      else if (n === "pStyle") {
        const level = /^(?:heading|nag\S*?wek|berschrift|titre)\s*([1-6])$/i.exec(attr(tag, "w:val"))?.[1];
        if (level) head = `${"#".repeat(Number(level))} `;
        else if (/^(title|tytu)/i.test(attr(tag, "w:val"))) head = "# ";
      } else if (n === "numPr" && !head) head = "- ";
    },
    shut: (name) => {
      const n = name.replace(/^\w+:/, "");
      if (n === "Fallback") skip--;
      if (skip) return;
      if (n === "t") on = false;
      else if (n === "p") out += cells ? " " : "\n";
      else if (n === "tc") {
        cells--;
        out = `${out.trimEnd()} | `;
      } else if (n === "tr") out = `${out.replace(/ \| $/, "")}\n`;
      else if (n === "tbl") out += "\n";
    },
    text: (words) => {
      if (!on || skip) return;
      start();
      out += words;
    },
  });
  return tidy(out);
}

async function word(zip: ReturnType<typeof unzip>): Promise<Words> {
  const notes = flow(await zip.read("word/footnotes.xml"));
  return { text: flow(await zip.read("word/document.xml")) + (notes && `\n\n## Footnotes\n${notes}`) };
}

async function slides(zip: ReturnType<typeof unzip>): Promise<Words> {
  const to = await links(zip, "ppt/presentation.xml");
  const order: string[] = [];
  walk(await zip.read("ppt/presentation.xml"), { open: (name, tag) => void (name.endsWith(":sldId") && order.push(to.get(attr(tag, "r:id")) ?? "")) });
  const out: string[] = [];
  for (const [i, at] of order.entries()) out.push(`## Slide ${i + 1}\n${flow(await zip.read(at))}`);
  return { text: out.join("\n\n"), parts: order.length };
}

const quoted = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
/** "AB" → 27 */
const column = (ref: string) => [...(/^[A-Z]+/.exec(ref)?.[0] ?? "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
/** Excel counts days, and the hours as a part of one. */
function day(n: number, from1904: boolean): string {
  const at = new Date(Math.round((n + (from1904 ? 1462 : 0) - 25_569) * 86_400) * 1000);
  if (Number.isNaN(at.getTime())) return String(n);
  const [date, time] = at.toISOString().slice(0, 19).split("T");
  return n < 1 ? time : time === "00:00:00" ? date : `${date} ${time}`;
}

async function sheets(zip: ReturnType<typeof unzip>): Promise<Words> {
  const shared: string[] = [];
  let on = false;
  let small = false;
  walk(await zip.read("xl/sharedStrings.xml"), {
    open: (name) => {
      if (name === "si") shared.push("");
      else if (name === "rPh") small = true;
      else if (name === "t") on = !small;
    },
    shut: (name) => {
      if (name === "rPh") small = false;
      else if (name === "t") on = false;
    },
    text: (w) => {
      if (on) shared[shared.length - 1] += w;
    },
  });
  /** The looks of cells that make a day out of a number. */
  const days = new Set<number>();
  const own = new Map<number, string>();
  let looks = -1;
  walk(await zip.read("xl/styles.xml"), {
    open: (name, tag) => {
      if (name === "numFmt") own.set(Number(attr(tag, "numFmtId")), attr(tag, "formatCode"));
      else if (name === "cellXfs") looks = 0;
      else if (name === "xf" && looks >= 0) {
        const id = Number(attr(tag, "numFmtId"));
        if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dmyh]/i.test((own.get(id) ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""))) days.add(looks);
        looks++;
      }
    },
    shut: (name) => {
      if (name === "cellXfs") looks = -1;
    },
  });
  const to = await links(zip, "xl/workbook.xml");
  const order: { name: string; at: string }[] = [];
  let from1904 = false;
  walk(await zip.read("xl/workbook.xml"), {
    open: (name, tag) => {
      if (name === "sheet") order.push({ name: attr(tag, "name"), at: to.get(attr(tag, "r:id")) ?? "" });
      else if (name === "workbookPr") from1904 = /^(1|true)$/.test(attr(tag, "date1904"));
    },
  });
  const out: string[] = [];
  for (const { name: title, at } of order) {
    const rows: string[] = [];
    let row: string[] = [];
    let cell = { col: 0, kind: "", look: 0 };
    let words = "";
    let reads = false;
    walk(await zip.read(at), {
      open: (name, tag) => {
        if (name === "row") row = [];
        else if (name === "c") {
          const col = column(attr(tag, "r"));
          cell = { col: col < 0 ? row.length : Math.min(col, 1000), kind: attr(tag, "t"), look: Number(attr(tag, "s")) };
          words = "";
        } else if (name === "v" || name === "t") reads = true;
      },
      shut: (name) => {
        if (name === "v" || name === "t") reads = false;
        else if (name === "c" && words) {
          while (row.length < cell.col) row.push("");
          row[cell.col] = cell.kind === "s" ? (shared[Number(words)] ?? "") : cell.kind === "b" ? (words === "1" ? "TRUE" : "FALSE") : !cell.kind || cell.kind === "n" ? (days.has(cell.look) ? day(Number(words), from1904) : words) : words;
        } else if (name === "row" && row.some(Boolean)) rows.push(row.map(quoted).join(","));
      },
      text: (w) => {
        if (reads) words += w;
      },
    });
    out.push(`## Sheet: ${title}\n${rows.join("\n") || "(empty)"}`);
  }
  return { text: out.join("\n\n"), parts: order.length };
}

/** OpenDocument: words, tables and slides stand in one file. */
async function open(zip: ReturnType<typeof unzip>): Promise<Words> {
  let out = "";
  let cells = 0;
  let deep = 0;
  let parts = 0;
  let list = 0;
  /** Empty cells next to each other are written once, with their number. */
  let again = 1;
  walk(await zip.read("content.xml"), {
    open: (name, tag) => {
      if (name === "text:h" || name === "text:p") {
        if (!deep++ && !cells) out += name === "text:h" ? `${"#".repeat(Math.min(6, Number(attr(tag, "text:outline-level")) || 1))} ` : list ? "- " : "";
      } else if (name === "text:list") list++;
      else if (name === "text:tab") out += "\t";
      else if (name === "text:line-break") out += cells ? " " : "\n";
      else if (name === "text:s") out += " ".repeat(Math.min(80, Number(attr(tag, "text:c")) || 1));
      else if (name === "table:table-cell") {
        cells++;
        again = Math.min(200, Number(attr(tag, "table:number-columns-repeated")) || 1);
      } else if (name === "table:table") out += `\n## ${attr(tag, "table:name")}\n`;
      else if (name === "draw:page") out += `\n## Slide ${++parts}\n`;
    },
    shut: (name) => {
      if (name === "text:h" || name === "text:p") {
        deep--;
        out += cells ? " " : "\n";
      } else if (name === "text:list") list--;
      else if (name === "table:table-cell") {
        cells--;
        out = `${out.replace(/ $/, "")}${" | ".repeat(again)}`;
      } else if (name === "table:table-row") out = `${out.replace(/[ |]+$/, "")}\n`;
    },
    text: (w) => {
      if (deep) out += w;
    },
  });
  return { text: tidy(out), parts: parts || undefined };
}

/** What stands in `bytes`, if it is a document of an office. null: it is something else in a zip. */
export async function officeText(bytes: Uint8Array<ArrayBuffer>): Promise<Words | null> {
  const zip = unzip(bytes);
  const has = (name: string) => zip.names.includes(name);
  if (has("word/document.xml")) return word(zip);
  if (has("xl/workbook.xml")) return sheets(zip);
  if (has("ppt/presentation.xml")) return slides(zip);
  if (has("content.xml") && has("mimetype")) return open(zip);
  return null;
}

/** RTF: words between commands. */
export function rtfText(raw: string): string {
  let out = "";
  /** Whether each open group is one whose words aren't shown, and how many signs follow a \u for old programs. */
  const groups: { hush: boolean; skip: number }[] = [{ hush: false, skip: 1 }];
  const page = /\\ansicpg(\d+)/.exec(raw)?.[1] ?? "1252";
  let letters: TextDecoder;
  try {
    letters = new TextDecoder(`windows-${page}`);
  } catch {
    letters = new TextDecoder("windows-1252");
  }
  let drop = 0;
  for (const [all, hex, name, arg, sign] of raw.matchAll(/\\'([\da-f]{2})|\\([a-z]+)(-?\d+)? ?|\\([^a-z])|[{}]|[^\\{}\r\n]/gi)) {
    const now = groups[groups.length - 1];
    if (all === "{") groups.push({ ...now });
    else if (all === "}") {
      if (groups.length > 1) groups.pop();
    } else if (sign === "*") now.hush = true;
    else if (name) {
      if (/^(fonttbl|colortbl|stylesheet|info|pict|object|header\w?|footer\w?|themedata|generator|listtable|listoverridetable)$/.test(name)) now.hush = true;
      else if (now.hush) continue;
      else if (name === "par" || name === "line" || name === "row") out += "\n";
      else if (name === "tab") out += "\t";
      else if (name === "cell") out += " | ";
      else if (name === "uc") now.skip = Number(arg);
      else if (name === "u") {
        out += String.fromCharCode((Number(arg) + 65_536) % 65_536);
        drop = now.skip;
      }
    } else if (now.hush) continue;
    else if (drop > 0) drop--;
    else if (hex) out += letters.decode(Uint8Array.of(parseInt(hex, 16)));
    else out += sign === "~" ? " " : (sign ?? all);
  }
  return tidy(out);
}
