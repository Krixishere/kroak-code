import { tr } from "@/lib/code/i18n";
import { native } from "./native";

/** The hidden folder of this app in the Google Drive of the person who signed in. One file for each conversation. */
const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
/** What Google takes in one go, with some room for the names around it. */
const ONE_GO = 4_500_000;

export type Copy = { /** The conversation. */ id: string; file: string; /** Of what is in it. */ sum: string; /** Deleted by the person, on some computer. */ gone: boolean };

async function call(url: string, init: RequestInit = {}, again = false): Promise<Response> {
  const res = await fetch(url, { ...init, headers: { Authorization: "Bearer vault:google", ...init.headers }, signal: AbortSignal.timeout(120_000) });
  if (res.ok) return res;
  if (res.status === 401 && !again) {
    await native.googleRenew();
    return call(url, init, true);
  }
  const why = ((await res.json().catch(() => null)) as { error?: { errors?: { reason?: string }[] } } | null)?.error?.errors?.[0]?.reason ?? "";
  if (why === "storageQuotaExceeded") throw new Error(tr("Your Google storage is full."));
  if (why === "accessNotConfigured") throw new Error(tr("Google Drive isn’t switched on for Kroak Code yet."));
  if (res.status === 429 || /rateLimit/i.test(why)) throw new Error(tr("Google asks for a pause. It goes on by itself."));
  throw new Error(tr("Google Drive didn’t answer ({0}). It is tried again.", res.status));
}

type File = { id: string; md5Checksum?: string; appProperties?: { chat?: string; gone?: string } };
export async function copies(): Promise<{ copies: Copy[]; files: string[] }> {
  const all: File[] = [];
  let page = "";
  do {
    const q = new URLSearchParams({ spaces: "appDataFolder", pageSize: "1000", orderBy: "modifiedTime desc", fields: "nextPageToken,files(id,md5Checksum,appProperties)", ...(page && { pageToken: page }) });
    const body = (await (await call(`${API}?${q}`)).json()) as { files?: File[]; nextPageToken?: string };
    all.push(...(body.files ?? []));
    page = body.nextPageToken ?? "";
  } while (page);
  // Two computers may have made a file for the same conversation at once: the newest counts.
  const seen = new Map<string, Copy>();
  for (const f of all) {
    const id = f.appProperties?.chat;
    if (id && !seen.has(id)) seen.set(id, { id, file: f.id, sum: f.md5Checksum ?? "", gone: f.appProperties?.gone === "1" });
  }
  return { copies: [...seen.values()], files: all.map((f) => f.id) };
}
export const fetchCopy = async (file: string) => (await call(`${API}/${encodeURIComponent(file)}?alt=media`)).text();
export const dropFile = (file: string) => call(`${API}/${encodeURIComponent(file)}`, { method: "DELETE" });

/** Writes a conversation, or only the note that it was deleted. */
export async function putCopy(id: string, text: string, { file, gone = false }: { file?: string; gone?: boolean } = {}): Promise<Copy> {
  const about = JSON.stringify({ name: `${id}.json`, appProperties: { chat: id, gone: gone ? "1" : null }, ...(!file && { parents: ["appDataFolder"] }) });
  const [url, method] = file ? [`${UPLOAD}/${encodeURIComponent(file)}`, "PATCH"] : [UPLOAD, "POST"];
  const fields = "fields=id,md5Checksum";
  const bytes = new TextEncoder().encode(text);
  let res: Response;
  if (bytes.length < ONE_GO) {
    const edge = `kroak-${crypto.randomUUID()}`;
    const body = `--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${about}\r\n--${edge}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${edge}--`;
    res = await call(`${url}?uploadType=multipart&${fields}`, { method, headers: { "Content-Type": `multipart/related; boundary=${edge}` }, body });
  } else {
    const start = await call(`${url}?uploadType=resumable&${fields}`, { method, headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "application/json" }, body: about });
    const to = start.headers.get("location");
    if (!to || new URL(to).host !== "www.googleapis.com") throw new Error(tr("Google Drive didn’t answer ({0}). It is tried again.", start.status));
    res = await call(to, { method: "PUT", headers: { "Content-Type": "application/json" }, body: text });
  }
  const f = (await res.json()) as File;
  return { id, file: f.id, sum: f.md5Checksum ?? "", gone };
}
