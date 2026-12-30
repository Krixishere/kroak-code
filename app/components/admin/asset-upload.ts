import { native } from "@/lib/native";

/** The site puts pictures into its Assets; the app into the Pictures folder of the computer. */
export async function uploadAsset(file: File): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await native.savePicture(file.name, new Uint8Array(await file.arrayBuffer()));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}
