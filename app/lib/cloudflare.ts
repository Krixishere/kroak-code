import { accounts, STAND } from "./accounts";

type Input = Record<string, unknown> & { multipart?: { body?: ReadableStream; contentType: string } };

/** Workers AI over its API, in the place of the binding the site has. */
async function run(model: string, input: Input): Promise<unknown> {
  const { id } = accounts.get().now.cloudflare!;
  const form = input.multipart;
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${id}/ai/run/${model}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${STAND.cloudflare}`, "Content-Type": form?.contentType ?? "application/json" },
    body: form ? await new Response(form.body).arrayBuffer() : JSON.stringify(input),
    signal: AbortSignal.timeout(120_000),
  });
  if (/^image\//.test(res.headers.get("content-type") ?? "")) return res;
  const body = (await res.json().catch(() => null)) as { result?: unknown; errors?: { code?: number; message?: string }[] } | null;
  const wrong = body?.errors?.[0];
  if (!res.ok || !body?.result) throw new Error(wrong ? `${wrong.code ?? ""} ${wrong.message ?? ""}`.trim() : `HTTP ${res.status}`);
  return body.result;
}
export const cloudflare = async () => ({ env: accounts.get().now.cloudflare ? { AI: { run } } : {} });
