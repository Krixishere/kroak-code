import { makeState } from "@/lib/code/store";
import { fetchMe, putMe } from "./copies";

/*
 * How somebody wants to be called, and their picture: kept in their account and the same on every computer. A copy lies
 * here, so that it is there from the first moment and without a network.
 */
const KEY = "kroak:me";
/** `at`: the version of the account this is. `mine`: changed here, and the account doesn't know yet. */
type Me = { user: string; name: string; picture: string; at: number; mine: boolean };
const NOBODY: Me = { user: "", name: "", picture: "", at: 0, mine: false };

const read = (): Me => {
  try {
    return { ...NOBODY, ...(JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Me> | null) };
  } catch {
    return NOBODY;
  }
};
export const me = makeState<Me>(read());
function write(next: Partial<Me>) {
  me.set(next);
  try {
    localStorage.setItem(KEY, JSON.stringify(me.get()));
  } catch {
    /* then it is fetched again next time */
  }
}

/** Another account has another name. */
export const meOf = (user: string) => user !== me.get().user && write({ ...NOBODY, user });
export const forgetMe = () => write(NOBODY);
/** Shown at once; the next sync tells the account. */
export const changeMe = (next: { name?: string; picture?: string }) => write({ ...next, mine: true });

/** `there`: the version the account has. Left out by a site that knows nothing of names yet. */
export async function syncMe(there: number | undefined) {
  if (there === undefined) return;
  const { user, name, picture, at, mine } = me.get();
  const still = () => me.get().user === user;
  if (mine) {
    const now = await putMe(name, picture);
    // Changed once more meanwhile, that goes next time.
    if (still()) write({ at: now, mine: me.get().name !== name || me.get().picture !== picture });
  } else if (there !== at) {
    const news = await fetchMe();
    if (still() && !me.get().mine) write(news);
  }
}

const SIDE = 192;
/** A photo as it is kept: the middle of it, square and small. Null: that is no picture this computer can open. */
export async function portrait(file: Blob): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(file);
    const side = Math.min(bmp.width, bmp.height);
    const c = document.createElement("canvas");
    c.width = c.height = SIDE;
    const g = c.getContext("2d")!;
    g.fillRect(0, 0, SIDE, SIDE);
    g.imageSmoothingQuality = "high";
    // Taller than wide it is mostly a person, whose face is in the upper part.
    g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) * 0.3, side, side, 0, 0, SIDE, SIDE);
    bmp.close();
    const webp = c.toDataURL("image/webp", 0.88);
    // The engine of the Mac writes no WebP and hands back a PNG.
    return webp.startsWith("data:image/webp") ? webp : c.toDataURL("image/jpeg", 0.88);
  } catch {
    return null;
  }
}
