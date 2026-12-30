export async function readJson<T>(request: Request, max: number): Promise<T | null | "too_large"> {
  const text = await request.text();
  if (text.length > max) return "too_large";
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
