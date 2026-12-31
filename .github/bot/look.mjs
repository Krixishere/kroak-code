// What the bot sees in a pull request. It only reads: nothing of what somebody sent is ever run here, and nothing of it gets
// into the comment except as short pieces of plain text.
import { wrongText } from "../../scripts/models.mjs";

/** A piece of somebody else's text, so that it can't mention, link or format anything. */
export const code = (s) => `\`${String(s).replace(/[^\x20-\x7e]|`/g, "?").slice(0, 120)}\``;

/** The first that fits counts. `care`: a mistake here can reach keys, computers or releases. */
export const AREAS = [
  { test: /^\.(github|signpath)\//, name: "GitHub", label: "github", care: "This runs on GitHub and decides what is tested. A changed check may say yes to anything." },
  { test: /(^|\/)(package(-lock)?\.json|Cargo\.(toml|lock)|\.npmrc|\.cargo\/.*|rust-toolchain.*)$/, name: "Dependencies", label: "dependencies", care: "Code by others that becomes part of the app. Look up each new name." },
  { test: /^src-tauri\/(tauri\.conf\.json|capabilities\/)/, name: "What the window may do", label: "rust", care: "Permissions of the window, and the key that updates are checked with." },
  { test: /^src-tauri\//, name: "Rust", label: "rust", care: "Keys, requests and commands on the computer of whoever uses the app." },
  { test: /^(scripts\/(?!models\.mjs)|vite\.config\.ts$|tsconfig\.json$|index\.html$)/, name: "Build", label: "build", care: "This runs while a release is built, next to the key that signs it." },
  { test: /^app\/(lib\/(accounts|native|net|computer|auth|ai|chatgpt-brain|shared-brain|shared-models)\.ts|shims\/|components\/code\/(Accounts|Computer|Updates)\.tsx)/, name: "Keys and the computer", label: "app", care: "Where keys are entered, requests leave, or the AI is allowed onto the computer." },
  { test: /^(site|public)\//, name: "Taken from the site", label: "from the site", note: "These files are made by `npm run sync`. A fix here is welcome, but it has to be carried over to the site as well, or the next sync takes it away." },
  { test: /^(models\/.*|scripts\/models\.mjs)$/, name: "Models", label: "models" },
  { test: /^app\//, name: "App", label: "app" },
  { test: /^tests\//, name: "Tests", label: "tests" },
  { test: /\.md$|^LICENSE$/, name: "Texts", label: "documentation" },
  { test: /./, name: "Other", care: "This is no place the project knows." },
];

const SECRETS = [
  /sk-ant-[a-z0-9]+-[\w-]{40,}/,
  /\bsk-(?:proj-|or-v1-)?[A-Za-z0-9_-]{40,}/,
  /\bgh[pousr]_[A-Za-z0-9]{36}/,
  /\bgithub_pat_\w{60,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[\w-]{35}/,
  /\bxox[abprs]-[\w-]{20,}/,
  /\bnpm_[A-Za-z0-9]{36}/,
  /\bgsk_[A-Za-z0-9]{40,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  // The key that signs updates, as Tauri writes it.
  /dW50cnVzdGVkIGNvbW1lbnQ6IH(?:JzaWduIGVuY3J5cHRlZCBzZWNyZXQga2V5|NlY3JldC)/,
];
/** Letters nobody sees, and ones that turn the order around: what is read is then not what runs. */
const HIDDEN = /[\u00ad\u200b\u200e\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\ufeff]|[\u{e0000}-\u{e007f}]/u;
const PROGRAM = /\.(?:exe|dll|so|dylib|node|wasm|msi|dmg|pkg|app|deb|rpm|jar|class|bin|com|scr|bat|cmd|vbs|lnk|zip|gz|tgz|xz|7z|rar|iso)$/i;
const RISKS = [
  [/\beval\s*\(|new Function\s*\(/, "runs text as code"],
  [/dangerouslySetInnerHTML|\.(?:inner|outer)HTML\s*=|insertAdjacentHTML|document\.write/, "puts text into the page as HTML"],
  [/\bchild_process\b|\bexecSync\b|\bspawnSync\b|Command::new/, "starts a program"],
  [/\bunsafe\s*(?:\{|fn|impl)/, "unsafe Rust"],
  [/\bsecrets\.|pull_request_target|workflow_run|permissions:|--no-verify|ignore-scripts=false/, "touches rights or secrets of GitHub"],
  [/"(?:pre|post)?install"\s*:|"prepare"\s*:/, "runs when somebody installs the project"],
  [/danger_accept_invalid|rejectUnauthorized|allow-same-origin|"csp"|dangerous[A-Z_]/, "loosens a protection"],
  [/fromCharCode|\batob\s*\(|[A-Za-z0-9+/]{200,}={0,2}/, "text that can’t be read as it stands"],
];
/** Addresses that say nothing. */
const KNOWN = /^(?:github\.com|docs\.github\.com|www\.w3\.org|schema\.tauri\.app|tauri\.app|v\d\.tauri\.app|docs\.rs|crates\.io|registry\.npmjs\.org|www\.npmjs\.com|developer\.mozilla\.org|example\.(?:com|org))$/;

/** The lines a patch adds, with their numbers. */
export function added(patch = "") {
  const out = [];
  let n = 0;
  for (const line of patch.split("\n")) {
    const at = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(line);
    if (at) n = Number(at[1]);
    else if (line[0] === "+") out.push({ n: n++, text: line.slice(1) });
    else if (line[0] === " ") n++;
  }
  return out;
}

const some = (list, max = 8) => `${list.slice(0, max).join(", ")}${list.length > max ? ` and ${list.length - max} more` : ""}`;

/**
 * files: as GitHub lists them. read(path): the whole text of a file as it is in the pull request, or null.
 * Gives what has to go (stop), what the owner should look at (care), and the rest.
 */
export async function look(files, read) {
  const stop = [];
  const care = [];
  const notes = [];
  const areas = new Map();
  const hosts = new Map();
  const deps = new Set();
  const models = [];
  for (const f of files) {
    const area = AREAS.find((a) => a.test.test(f.filename));
    areas.set(area, [...(areas.get(area) ?? []), f.filename]);
    // Taken out of where it was careful, into where it isn't.
    const before = f.previous_filename && AREAS.find((a) => a.test.test(f.previous_filename));
    if (before?.care && before !== area) areas.set(before, [...(areas.get(before) ?? []), f.previous_filename]);
    const at = code(f.filename);
    if (f.status !== "removed" && PROGRAM.test(f.filename)) stop.push(`${at} is a program or an archive. Only sources can be taken in.`);
    if (f.status === "removed" && /^tests\/|\.test\.\w+$/.test(f.filename)) care.push(`${at} is a test, and it is taken out.`);
    if (f.patch === undefined && f.status !== "removed" && (f.changes > 0 || !/\.(?:png|jpe?g|gif|webp|ico|icns|woff2?)$/i.test(f.filename)) && f.status !== "renamed") care.push(`${at} can’t be read here (too long, or not text). Look at it by hand.`);
    const lines = added(f.patch);
    const generated = /(^|\/)(package-lock\.json|Cargo\.lock)$/.test(f.filename);
    for (const { n, text } of lines) {
      const where = `${at}, line ${n}`;
      if (!generated && SECRETS.some((s) => s.test(text))) stop.push(`${where} looks like a key. Revoke it where it is from: whoever saw this page has it. Then take it out of the branch’s history.`);
      if (HIDDEN.test(text)) stop.push(`${where} holds letters that nobody can see.`);
      if (generated) {
        const from = /"resolved": "https?:\/\/([^/"]+)|source = "(?!registry\+https:\/\/github\.com\/rust-lang\/crates\.io-index")([^"]+)"/.exec(text);
        const place = from?.[1] ?? from?.[2];
        if (place && place !== "registry.npmjs.org") care.push(`${where}: a package comes from ${code(place)}, not from the usual registry.`);
        continue;
      }
      if (/\.md$/.test(f.filename)) continue;
      for (const [r, what] of RISKS) if (r.test(text)) care.push(`${where}: ${what}.`);
      for (const [, host] of text.matchAll(/(?:https?|wss?):\/\/([a-z0-9.-]+)/gi)) if (!KNOWN.test(host.toLowerCase())) hosts.set(host.toLowerCase(), f.filename);
    }
    if (/(^|\/)package\.json$/.test(f.filename)) for (const { text } of lines) for (const [, name, v] of text.matchAll(/"(@?[\w./-]+)":\s*"([~^]?\d[^"]*|(?:git|http|file|npm|github):[^"]*)"/g)) if (name !== "version") deps.add(`${name} ${v}`);
    if (/(^|\/)Cargo\.toml$/.test(f.filename)) for (const { text } of lines) for (const [, name, v] of text.matchAll(/^([\w-]+)\s*=\s*(.+)$/g)) if (/^["{]/.test(v) && /\d|git|path/.test(v) && name !== "version") deps.add(`${name} ${v}`);
    const service = /^models\/([^/]+)$/.exec(f.filename)?.[1];
    if (service && service !== "README.md" && f.status !== "removed") {
      if (!service.endsWith(".json")) stop.push(`${at}: only .json files belong into models/.`);
      else {
        const text = await read(f.filename);
        const no = text === null ? ["It couldn’t be read."] : wrongText(service.slice(0, -5), text);
        for (const n of no) stop.push(`${at}: ${n.replace(/[^\x20-\x7e’–]|[<>@]/g, "?")}`);
        if (!no.length) {
          const s = JSON.parse(text);
          models.push(`${code(s.name)}: ${s.models.length} ${s.models.length === 1 ? "model" : "models"}. A person’s key goes to ${code(new URL(s.api).hostname)}. Is that the real address of this service?`);
        }
      }
    }
  }
  if (deps.size) care.push(`New or changed dependencies: ${some([...deps].map(code), 12)}.`);
  if (hosts.size) care.push(`Addresses in the new lines: ${some([...hosts.keys()].map(code), 12)}.`);
  for (const a of areas.keys()) if (a.note) notes.push(a.note);
  const unique = (l) => [...new Set(l)];
  return {
    stop: unique(stop),
    care: unique(care),
    models,
    notes,
    areas: [...areas].map(([a, list]) => ({ name: a.name, care: a.care, files: unique(list) })),
    labels: unique([...[...areas.keys()].map((a) => a.label).filter(Boolean), ...([...areas.keys()].some((a) => a.care) || care.length ? ["look closely"] : [])]),
  };
}

export const MARK = "<!-- kroak-bot -->";
const list = (l, max = 25) => l.slice(0, max).map((x) => `- ${x}`).join("\n") + (l.length > max ? `\n- and ${l.length - max} more` : "");

/** The comment. `tests`: how the Check workflow stands, and where it can be read. */
export function comment(seen, { sha, tests, outsider }) {
  const part = (title, text) => (text ? [`### ${title}`, text] : []);
  const careful = seen.areas.filter((a) => a.care);
  return [
    MARK,
    seen.stop.length ? `**${seen.stop.length === 1 ? "One thing has" : `${seen.stop.length} things have`} to be fixed first.**` : "**Nothing stands in the way.** The owner of the project looks at it next and decides.",
    ...part("To fix", list(seen.stop)),
    ...part("Models", list(seen.models)),
    ...part("What it touches", list(seen.areas.map((a) => `${a.name}: ${some(a.files.map(code), 6)}`))),
    ...part("For whoever approves", [careful.length && list(careful.map((a) => `**${a.name}.** ${a.care}`)), seen.care.length && list(seen.care), "- [ ] I read every changed line\n- [ ] I know why each new address and dependency is there\n- [ ] The tests passed, and they still test the same"].filter(Boolean).join("\n\n")),
    ...(seen.notes.length ? [list(seen.notes)] : []),
    `Tests: ${tests}`,
    ...(outsider ? ["Thank you for the pull request. What helps it along is in [CONTRIBUTING.md](../blob/main/CONTRIBUTING.md)."] : []),
    `<sub>Read at ${sha.slice(0, 7)} without running any of it. A new commit is looked at again and needs a new approval. This finds the usual things, and it doesn’t replace reading the change.</sub>`,
  ].join("\n\n");
}
