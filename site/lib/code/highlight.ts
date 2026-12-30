// Colours for code, in black and white: what matters is bright, what explains is dim. One regular expression a
// language, no library. Returns pieces of text, never HTML.

export type Piece = [kind: "" | "c" | "s" | "k" | "n" | "f" | "t" | "p", text: string];

const JS = "abstract as async await break case catch class const continue debugger declare default delete do else enum export extends false finally for from function get if implements import in instanceof interface keyof let namespace new null of private protected public readonly return satisfies set static super switch this throw true try type typeof undefined var void while with yield";
const LUA = "and break continue do else elseif end export false for function if in local nil not or repeat return self then true type until while";
const PY = "and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return self True try while with yield";
const SQLISH = "fn let mut pub struct impl use mod match func package go defer chan map range echo fi then esac done int float double char bool string final override using include";

const words = (s: string) => new Set(s.split(" "));
const SQL = "select from where insert into values update set delete create table index view drop alter add column primary key foreign references not null unique default check join left right inner outer full on as and or in is like between order by group having limit offset union all distinct case when then else end exists with returning begin commit rollback";
const SETS = { sql: words(`${SQL} ${SQL.toUpperCase()}`), js: words(JS), lua: words(LUA), py: words(PY), other: words(`${JS} ${LUA} ${PY} ${SQLISH}`) };

// comment | string | number | word (followed by a call?) | punctuation
const C_LIKE = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|`(?:\\.|[^`\\])*`?)|(\b\d[\w.]*\b|#[0-9a-fA-F]{3,8}\b)|([A-Za-z_$][\w$]*)(?=(\s*\()?)|([{}()[\];,.<>=+\-*/%!&|?:~^]+)/g;
const HASHY = /(#[^\n]*)|("""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(\b\d[\w.]*\b)|([A-Za-z_$][\w$]*)(?=(\s*\()?)|([{}()[\];,.<>=+\-*/%!&|?:~^]+)/g;
const LUAY = /(--\[\[[\s\S]*?(?:\]\]|$)|--[^\n]*)|(\[\[[\s\S]*?(?:\]\]|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|`(?:\\.|[^`\\\n])*`?)|(\b\d[\w.]*\b)|([A-Za-z_][\w]*)(?=(\s*\()?)|([{}()[\];,.<>=+\-*/%#:~^]+)/g;
// comment | string | number and unit | property, variable or @rule | selector-ish | punctuation
const CSS = /(\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(#[0-9a-fA-F]{3,8}\b|-?(?:\d+\.?\d*|\.\d+)[a-z%]*)|(@[\w-]+|--[\w-]+|[\w-]+(?=\s*:[^;{}]*[;}\n]))(?=(\s*\()?)|([{}();:,>+~*])/g;

function scan(text: string, re: RegExp, set: Set<string> | null, out: Piece[]) {
  let at = 0;
  re.lastIndex = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > at) out.push(["", text.slice(at, m.index)]);
    const [all] = m;
    out.push([m[1] ? "c" : m[2] ? "s" : m[3] ? "n" : m[4] ? (!set || set.has(all) ? "k" : m[5] ? "f" : "") : "p", all]);
    at = m.index + all.length;
    if (!all) re.lastIndex++;
  }
  if (at < text.length) out.push(["", text.slice(at)]);
}

function markup(text: string, out: Piece[]) {
  const re = /(<!--[\s\S]*?(?:-->|$))|(<!?\/?)([\w:-]+)((?:"[^"]*"|'[^']*'|[^"'>])*)(\/?>?)/g;
  let at = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > at) out.push(["", text.slice(at, m.index)]);
    at = re.lastIndex;
    if (m[1]) {
      out.push(["c", m[1]]);
      continue;
    }
    out.push(["p", m[2]], ["t", m[3]]);
    for (const a of m[4].matchAll(/("[^"]*"|'[^']*')|([^"'=\s/]+)|([\s=/]+)/g)) out.push([a[1] ? "s" : a[2] ? "f" : "p", a[0]]);
    if (m[5]) out.push(["p", m[5]]);
    // What stands inside is another language.
    const inner = m[2] === "<" && !m[5].startsWith("/") && /^(script|style)$/i.exec(m[3]);
    if (inner) {
      const end = text.slice(at).search(new RegExp(`</${inner[1]}`, "i"));
      const body = end < 0 ? text.slice(at) : text.slice(at, at + end);
      if (/^style$/i.test(inner[1])) scan(body, CSS, null, out);
      else scan(body, C_LIKE, SETS.js, out);
      at += body.length;
      re.lastIndex = at;
    }
  }
  if (at < text.length) out.push(["", text.slice(at)]);
}

export function highlight(path: string, text: string): Piece[] {
  const end = path.split(".").pop()?.toLowerCase() ?? "";
  // Very long files stay plain, so typing in them doesn't lag.
  if (text.length > 80_000 || ["md", "txt", "csv"].includes(end)) return [["", text]];
  const out: Piece[] = [];
  if (["diff", "patch"].includes(end)) for (const l of text.split(/(?<=\n)/)) out.push([l[0] === "+" ? "k" : l[0] === "-" ? "c" : l.startsWith("@@") ? "s" : "", l]);
  else if (end === "sql") scan(text, LUAY, SETS.sql, out);
  else if (["html", "htm", "svg", "xml", "vue", "svelte"].includes(end)) markup(text, out);
  else if (["css", "scss", "less"].includes(end)) scan(text, CSS, null, out);
  else if (["py", "sh", "bash", "yml", "yaml", "toml", "rb"].includes(end)) scan(text, HASHY, SETS.py, out);
  else if (["lua", "luau"].includes(end)) scan(text, LUAY, SETS.lua, out);
  else scan(text, C_LIKE, ["js", "mjs", "cjs", "ts", "mts", "cts", "tsx", "jsx", "json", "jsonc", "mdx"].includes(end) ? SETS.js : SETS.other, out);
  return out;
}
