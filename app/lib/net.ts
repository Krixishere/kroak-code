import { send } from "./native";

// The code of the site runs here unchanged: it asks "/api/admin/code" as if a server were there, and the APIs of the
// models as if it were one. Both go through this one fetch.

type Handler = (request: Request) => Promise<Response>;
const ROUTES: Record<string, () => Promise<Handler>> = {
  "/api/admin/code": async () => (await import("@/app/api/admin/code/route")).POST,
  "/api/admin/code/dictate": async () => (await import("@/app/api/admin/code/dictate/route")).POST,
  "/api/admin/code/picture": async () => (await import("@/app/api/admin/code/picture/route")).POST,
};

const base64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 32_768) s += String.fromCharCode(...bytes.subarray(i, i + 32_768));
  return btoa(s);
};

async function outside(url: URL, input: RequestInfo | URL, init: RequestInit): Promise<Response> {
  const from = input instanceof Request ? input : null;
  const headers = new Headers(init.headers ?? from?.headers);
  const raw = init.body ?? (from?.body ? await from.arrayBuffer() : undefined);
  let body: string | undefined;
  let body64: string | undefined;
  if (typeof raw === "string") body = raw;
  else if (raw) {
    // Everything else is packed the way a browser would, form fields with their boundary included.
    const packed = new Response(raw as BodyInit);
    const type = packed.headers.get("content-type");
    if (type && !headers.has("content-type")) headers.set("content-type", type);
    body64 = base64(new Uint8Array(await packed.arrayBuffer()));
  }
  return send(url.href, { method: init.method ?? from?.method ?? "GET", headers: [...headers], body, body64, signal: init.signal ?? from?.signal });
}

/** To be called once, before anything asks for something. */
export function patchFetch() {
  const real = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    if (url.origin === location.origin) {
      const route = ROUTES[url.pathname];
      return route ? (await route())(new Request(url, init)) : real(input, init);
    }
    return url.protocol === "https:" ? outside(url, input, init) : real(input, init);
  };
}
