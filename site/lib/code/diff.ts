/** One line of what changed: "+" came, "-" went, " " stands next to them. Its number before and after, 0 where it isn't. */
export type Row = [sign: "+" | "-" | " ", before: number, after: number, text: string];

/** Lines shown around a change, how many of them are kept, and how long one may be. */
const AROUND = 2;
const KEPT = 240;
const LONG = 300;
/** Past this many pairs of lines the middle counts as written anew: comparing them all would hold the page up. */
const PAIRS = 4_000_000;

/** What changed between two texts, line by line, as the longest run of lines they share leaves it. */
export function diff(before: string, after: string): { plus: number; minus: number; rows: Row[]; /** Lines of it that aren't kept. */ more: number } {
  const a = before.replace(/\n$/, "").split("\n");
  const b = after.replace(/\n$/, "").split("\n");
  let top = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  let end = 0;
  while (end < a.length - top && end < b.length - top && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const n = a.length - top - end;
  const m = b.length - top - end;

  const all: Row[] = [];
  const same = (i: number, j: number) => all.push([" ", i + 1, j + 1, a[i]]);
  const gone = (i: number) => all.push(["-", i + 1, 0, a[i]]);
  const came = (j: number) => all.push(["+", 0, j + 1, b[j]]);
  for (let i = 0; i < top; i++) same(i, i);
  if (n * m > PAIRS) {
    for (let i = 0; i < n; i++) gone(top + i);
    for (let j = 0; j < m; j++) came(top + j);
  } else {
    // longest[i][j]: how many lines the rest of both share, from i and j on.
    const w = m + 1;
    const longest = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--) longest[i * w + j] = a[top + i] === b[top + j] ? longest[(i + 1) * w + j + 1] + 1 : Math.max(longest[(i + 1) * w + j], longest[i * w + j + 1]);
    let i = 0;
    let j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a[top + i] === b[top + j]) same(top + i++, top + j++);
      else if (i < n && (j >= m || longest[(i + 1) * w + j] >= longest[i * w + j + 1])) gone(top + i++);
      else came(top + j++);
    }
  }
  for (let i = 0; i < end; i++) same(a.length - end + i, b.length - end + i);

  const near = new Set<number>();
  all.forEach(([sign], at) => {
    if (sign !== " ") for (let k = at - AROUND; k <= at + AROUND; k++) near.add(k);
  });
  const rows = all.filter((_, at) => near.has(at));
  return {
    plus: all.filter((r) => r[0] === "+").length,
    minus: all.filter((r) => r[0] === "-").length,
    rows: rows.slice(0, KEPT).map(([s, x, y, t]) => [s, x, y, t.length > LONG ? `${t.slice(0, LONG)}…` : t]),
    more: Math.max(0, rows.length - KEPT),
  };
}
