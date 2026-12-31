"use client";

import { freeName, pin, pinned } from "@/lib/code/chats";
import { lang, many, tr } from "@/lib/code/i18n";
import { toast } from "@/lib/toast";
import { LIMIT, type Doc, type Shot } from "@/lib/code/shared";
import { pictureFile, safeName, shotOf, shrink } from "./files";

// What somebody gives to the conversation, made into what a model can take: pictures to see, and the words of everything
// else. All of it happens in the browser.

/** Why a file can't go along, in words that end a sentence. */
class Unread extends Error {}
export type Given = { shots: Shot[]; docs: Doc[] };

/** A page with fewer letters than this is most likely a picture of a page. */
const BARE = 60;
const WAIT = 60_000;

/** Lets go of a file that never ends. */
const within = <T,>(ms: number, what: Promise<T>) => {
  let bell: ReturnType<typeof setTimeout>;
  return Promise.race([what, new Promise<never>((_, no) => (bell = setTimeout(() => no(new Unread(tr("it takes too long to open"))), ms)))]).finally(() => clearTimeout(bell));
};

// ---------- PDF ----------

type Item = { str?: string; hasEOL?: boolean };
type Page = { getTextContent: () => Promise<{ items: Item[] }>; getViewport: (o: { scale: number }) => { width: number; height: number }; render: (o: { canvas: HTMLCanvasElement; viewport: unknown; background: string }) => { promise: Promise<void> }; cleanup: () => void };
type Pdf = { numPages: number; getPage: (n: number) => Promise<Page> };
type Reader = { GlobalWorkerOptions: { workerSrc: string }; getDocument: (o: object) => { promise: Promise<Pdf>; destroy: () => Promise<void> } };

let reader: Promise<Reader> | null = null;
const at = (file: string) => new URL(`/read/${file}`, location.href).href;
/** PDF.js, fetched with the first PDF (scripts/read.mjs). */
const pdfReader = () =>
  (reader ??= (import(/* webpackIgnore: true */ /* turbopackIgnore: true */ /* @vite-ignore */ at("pdf.js")) as Promise<Reader>).then(
    (r) => {
      r.GlobalWorkerOptions.workerSrc = at("pdf.worker.js");
      return r;
    },
    () => {
      reader = null;
      throw new Unread(tr("the PDF reader didn’t load, try again"));
    },
  ));

async function readPdf(file: File, name: string, room: number): Promise<Given> {
  const { getDocument } = await pdfReader();
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), useWasm: false, wasmUrl: at(""), useWorkerFetch: false, disableWorkerRendering: true, verbosity: 0 });
  try {
    const pdf = await task.promise;
    let text = "";
    let letters = 0;
    let n = 0;
    while (n < pdf.numPages && text.length < LIMIT.attachedText) {
      const page = await pdf.getPage(++n);
      const words = (await page.getTextContent()).items.map((i) => (i.str ?? "") + (i.hasEOL ? "\n" : "")).join("").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
      letters += words.replace(/\s/g, "").length;
      text += `${text && "\n\n"}[page ${n}]\n${words}`;
      page.cleanup();
    }
    const cut = n < pdf.numPages || text.length > LIMIT.attachedText;
    const shots: Shot[] = [];
    // Scanned, or drawn: it is looked at.
    if (letters / n < BARE)
      for (let k = 1; k <= Math.min(pdf.numPages, room); k++) {
        const page = await pdf.getPage(k);
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 1280 / Math.max(size.width, size.height) });
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = [Math.ceil(viewport.width), Math.ceil(viewport.height)];
        await page.render({ canvas, viewport, background: "#fff" }).promise;
        const shot = await shotOf({ path: tr("{0}, page {1}", name, k), text: canvas.toDataURL("image/jpeg", 0.9) });
        if (shot) shots.push(shot);
        page.cleanup();
      }
    if (!letters && !shots.length) throw new Unread(room ? tr("no words were found in it") : tr("its pages are pictures, and there is no room for more of them"));
    return { shots, docs: letters ? [{ name, size: file.size, text: text.slice(0, LIMIT.attachedText), parts: pdf.numPages, ...(cut && { cut }) }] : [] };
  } finally {
    void task.destroy().catch(() => {});
  }
}

// ---------- everything else ----------

/** Text as it was written: UTF-8 or UTF-16, or what Windows used before. null: it isn't text. */
function letters(bytes: Uint8Array<ArrayBuffer>): string | null {
  const wide = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : null;
  if (wide) return new TextDecoder(wide).decode(bytes);
  if (bytes.subarray(0, 8000).includes(0)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Signs like ³ in the middle of a word are the ł of a Polish text.
    const west = new TextDecoder("windows-1252").decode(bytes);
    const old = lang() === "pl" || /\p{L}[³¹¿]\p{L}/u.test(west) ? new TextDecoder("windows-1250").decode(bytes) : west;
    // Control signs in it: not a text of any kind.
    return /[\x01-\x08\x0e-\x1a\x7f-\x9f]/.test(old.slice(0, 8000)) ? null : old;
  }
}

async function readOne(file: File, name: string, room: number): Promise<Given> {
  if (file.size > LIMIT.fileSize) throw new Unread(tr("it’s larger than {0} MB", LIMIT.fileSize / 1e6));
  if (!file.size) throw new Unread(tr("it’s empty"));
  if ((file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif|ico)$/i.test(file.name)) && !/svg/.test(file.type)) {
    if (!room) throw new Unread(tr("{0} pictures at most go along with one question", LIMIT.pictures));
    const address = await shrink(file);
    if (!address) throw new Unread(tr("this kind of picture doesn’t open here, save it as JPG or PNG"));
    const kept = pictureFile(name, address);
    const shot = await shotOf(kept);
    if (!shot) throw new Unread(tr("this kind of picture doesn’t open here, save it as JPG or PNG"));
    return { shots: [{ ...shot, path: kept.path, file: kept.text }], docs: [] };
  }
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const starts = (...b: number[]) => b.every((x, i) => head[i] === x);
  if (new TextDecoder("latin1").decode(head).includes("%PDF-")) return readPdf(file, name, room);
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) throw new Unread(tr("it’s in an old format or has a password, save it as DOCX, XLSX, PPTX or PDF"));
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = (text: string, more?: Partial<Doc>): Given => {
    if (!text.trim()) throw new Unread(tr("no words were found in it"));
    return { shots: [], docs: [{ name, size: file.size, text: text.slice(0, LIMIT.attachedText), ...(text.length > LIMIT.attachedText && { cut: true }), ...more }] };
  };
  if (starts(0x50, 0x4b, 3, 4)) {
    const { officeText } = await import("@/lib/code/office");
    const words = await officeText(bytes);
    if (!words) throw new Unread(tr("unpack it first and add the files"));
    return doc(words.text, { parts: words.parts });
  }
  const text = letters(bytes)?.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  if (text === undefined) throw new Unread(tr("neither words nor a picture were found in it"));
  if (text.startsWith("{\\rtf")) return doc((await import("@/lib/code/office")).rtfText(text));
  return doc(text, { name: safeName(name), whole: text.length <= LIMIT.attachedText || undefined });
}

/** One file for the conversation. `room`: how many pictures still fit. Throws an Error whose words end "… can’t be read: ". */
export async function readForChat(file: File, name: string, room: number): Promise<Given> {
  try {
    return await within(WAIT, readOne(file, name, room));
  } catch (e) {
    if (e instanceof Unread) throw e;
    const said = e instanceof Error ? e.name : "";
    throw new Error(said === "PasswordException" ? tr("it has a password") : tr("it’s damaged, or not what its name says"));
  }
}

/** Takes files along with the next question, one after the other. */
export async function attach(list: File[]) {
  const free = LIMIT.docs - pinned.get().docs.length - pinned.get().reading.length;
  if (list.length > free) toast.error(tr("{0} go along at most, the rest is left out", many(LIMIT.docs, "file")));
  const all = list.slice(0, Math.max(0, free)).map((file) => {
    // What a phone or a clipboard calls every picture says nothing, and the name also stands in what the model reads.
    const name = freeName(file.name.replace(/[\x00-\x1f"<>\[\];]/g, " ").trim().slice(-80) || "file");
    pinned.set((s) => ({ reading: [...s.reading, name] }));
    return { file, name };
  });
  const bad: string[] = [];
  for (const { file, name } of all) {
    try {
      const { shots, docs } = await readForChat(file, name, LIMIT.pictures - pinned.get().shots.length);
      if (shots.length) pin(shots);
      pinned.set((s) => ({ docs: [...s.docs, ...docs] }));
    } catch (e) {
      bad.push(tr("{0} can’t be read: {1}", file.name, e instanceof Error ? e.message : ""));
    }
    pinned.set((s) => ({ reading: s.reading.filter((n) => n !== name) }));
  }
  if (bad.length) toast.error(`${bad[0]}.${bad.length > 1 ? ` ${tr("Left out besides: {0}", bad.length - 1)}` : ""}`);
}
