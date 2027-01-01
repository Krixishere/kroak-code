// Pictures in the size they are shown in. One from Assets may be 2400 pixels wide, and a phone shows it in 400.

/** The widths `/a/[id]?w=` makes; any other gets the picture as it is, so nobody can have a thousand sizes made. */
export const PICTURE_WIDTHS = [192, 480, 960, 1600] as const;

const OWN = /^\/a\/[a-z0-9]{10,24}$/;

/** The same picture, at most `w` wide. Pictures from elsewhere stay as they are. */
export const sized = (src: string, w: (typeof PICTURE_WIDTHS)[number]) => (OWN.test(src) ? `${src}?w=${w}` : src);

/** For an <img>: the browser takes the width that fits its screen. `sizes` says how wide the picture is laid out. */
export const fitting = (src: string, sizes: string) =>
  OWN.test(src) ? { src: `${src}?w=960`, srcSet: PICTURE_WIDTHS.slice(1).map((w) => `${src}?w=${w} ${w}w`).join(", "), sizes } : { src };
