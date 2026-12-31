// Looks at the pull request a Check run belongs to, writes one comment, sets the labels and the status "Kroak bot".
//
//   node .github/bot/run.mjs            in the workflow, after Check
//   PR=12 DRY=1 node .github/bot/run.mjs   to see on your own computer what it would say
import fs from "node:fs";
import { comment, look, MARK } from "./look.mjs";

const { GITHUB_TOKEN, GITHUB_REPOSITORY: repo = "Krixishere/kroak-code", GITHUB_API_URL: api = "https://api.github.com", GITHUB_EVENT_PATH, DRY } = process.env;
const NAME = "Kroak bot";

async function gh(path, { method = "GET", body, raw } = {}) {
  const res = await fetch(`${api}/repos/${repo}${path}`, {
    method,
    headers: { ...(GITHUB_TOKEN && { Authorization: `Bearer ${GITHUB_TOKEN}` }), Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
  });
  if (raw && res.status === 404) return null;
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return raw ? res.text() : res.status === 204 ? null : res.json();
}
async function all(path, max = 30) {
  const out = [];
  for (let page = 1; page <= max; page++) {
    const some = await gh(`${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
    out.push(...some);
    if (some.length < 100) break;
  }
  return out;
}

const event = GITHUB_EVENT_PATH ? JSON.parse(fs.readFileSync(GITHUB_EVENT_PATH, "utf8")) : {};
const run = event.workflow_run;
const wanted = Number(process.env.PR || 0);
// A run for a fork doesn't say which pull request it belongs to: the commit does.
const pull = wanted ? await gh(`/pulls/${wanted}`) : (await all("/pulls?state=open&base=main", 5)).find((p) => p.head.sha === run?.head_sha);
if (!pull || pull.state !== "open") {
  console.log("No open pull request stands at this commit.");
  process.exit(0);
}
const { number, head } = pull;
const files = await all(`/pulls/${number}/files`);
const seen = await look(files, (path) => gh(`/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${head.sha}`, { raw: true }));
// GitHub lists no more than this many.
if (files.length >= 3000) seen.stop.push("This changes too many files to be looked at. Split it up.");

const page = run?.html_url;
const tests = !run ? "see the checks below." : run.status !== "completed" ? `[running](${page}).` : run.conclusion === "success" ? `[passed](${page}).` : `[${run.conclusion === "failure" ? "failed" : "not finished"}](${page}). They have to pass before this can be taken in.`;
const text = comment(seen, { sha: head.sha, tests, outsider: ["FIRST_TIMER", "FIRST_TIME_CONTRIBUTOR", "NONE"].includes(pull.author_association) && pull.user?.type !== "Bot" });
const status = { state: seen.stop.length ? "failure" : "success", context: NAME, description: seen.stop.length ? `${seen.stop.length} to fix first` : "Nothing stands in the way. The owner decides." };
if (DRY) {
  console.log(text, "\n", status, seen.labels);
  process.exit(0);
}

// The status first: it is what holds a merge back.
await gh(`/statuses/${head.sha}`, { method: "POST", body: { ...status, target_url: pull.html_url } });
const old = (await all(`/issues/${number}/comments`, 10)).find((c) => c.user?.login === "github-actions[bot]" && c.body?.startsWith(MARK));
if (!old) await gh(`/issues/${number}/comments`, { method: "POST", body: { body: text } });
else if (old.body !== text) await gh(`/issues/comments/${old.id}`, { method: "PATCH", body: { body: text } });
const has = pull.labels.map((l) => l.name);
const fresh = seen.labels.filter((l) => !has.includes(l));
if (fresh.length) await gh(`/issues/${number}/labels`, { method: "POST", body: { labels: fresh } });
if (has.includes("look closely") && !seen.labels.includes("look closely")) await gh(`/issues/${number}/labels/${encodeURIComponent("look closely")}`, { method: "DELETE" });
console.log(`Pull request ${number}: ${status.state}, ${seen.stop.length} to fix, ${seen.care.length} to look at.`);
