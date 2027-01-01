// The few places where the app differs from the site inside a file. `npm run sync` makes these changes to its copies, and
// stops when one of the texts isn't there any more: then the site has changed there, and the change has to be looked at.
// Words alone are changed in app/lib/code/words.ts.

/** Each: the text to look for, once in the file, and what to put there. With `until`, everything up to that text goes. */
export const patches = {
  "components/code/Side.tsx": [
    { find: `import Link from "next/link";\n`, put: `import { AccountKey } from "./Account";\n` },
    {
      find: `            ) : (
              <Link href="/admin"`,
      until: `            <button type="button" className="cd-key" aria-label={tr("Settings, Ctrl comma")}`,
      put: `            ) : (
              <AccountKey onOpen={() => onSettings("accounts")} />
            )}\n`,
    },
  ],
  // GSAP is free of charge but not open source, and the app holds nothing that isn't (sync.mjs leaves its file out).
  "lib/code/kit-list.json": [{ find: ` },\n "gsap": {`, until: `\n}`, put: ` }` }],
  "lib/code/prompts.ts": [{ find: `@react-three/fiber, gsap, styled-components`, put: `@react-three/fiber, styled-components` }],
  "components/code/ChatList.tsx": [{ find: `              <Item icon={<IconCloudUp`, until: `              <Item icon={<IconFileDownload`, put: "" }],
  "components/code/Effects.tsx": [{ find: `      {!guest && <p className="cd-hint">`, until: `    </div>\n  );\n}`, put: "" }],
  "components/code/bits.tsx": [
    {
      find: `  if (m.free || (m.cost`,
      put: `  if (isChatGpt(m.id)) return { note: tr("ChatGPT plan"), title: tr("Uses what is included in your ChatGPT plan, or its credits.") };\n  const no = stopped(m.id);\n  if (no?.why === "plan") return { note: tr("Not in {0}", no.plan), title: [stopLine(no), stopHelp(no)].join(" ") };\n  if (isClaudePlan(m.id)) return { note: tr("Claude account"), title: tr("Uses what is included in your Claude plan, or is billed to your Console organization if you signed in with it.") };\n  if (isShared(m.id)) return sharedPrice(m);\n  if (m.free || (m.cost`,
    },
    { find: `return "now";`, put: `return tr("now");` },
    { find: `import { byFamily, fitEffort, isClaude,`, put: `import { isChatGpt } from "@/lib/accounts";\nimport { stopHelp, stopLine, stopped } from "@/lib/claude-limits";\nimport { isClaudePlan } from "@/lib/claude-plan";\nimport { isShared, sharedPrice } from "@/lib/shared-models";\nimport { byFamily, fitEffort, isClaude,` },
  ],
  "components/code/Chat.tsx": [
    { find: `onKit={onKit}>\n`, put: `onKit={onKit} note={none && <PlanStop stop={none} model={model} models={models} onModel={(id) => chooseCodeModel(id, siteModel)} onAccounts={onAccounts} />}>\n        <ComputerPick onMore={onComputer} />\n` },
    { find: `  const info = models.find((m) => m.id === model);\n`, put: `  const info = models.find((m) => m.id === model);\n  const none = useStopped(model);\n` },
    { find: `onOpenFile, onKit }: {`, put: `onOpenFile, onKit, onComputer, onAccounts }: { onComputer: () => void; onAccounts: () => void;` },
    { find: `import Busy from "./Busy";`, put: `import { CLAUDE_USAGE, PlanNote, USAGE } from "./Accounts";\nimport { ComputerPick } from "./Computer";\nimport { isChatGpt, LIMIT_REACHED } from "@/lib/accounts";\nimport { useStopped } from "@/lib/claude-limits";\nimport { CLAUDE_LIMIT, isClaudePlan } from "@/lib/claude-plan";\nimport { lookAtPlan, PlanRoom, PlanStop } from "./PlanLimits";\nimport Busy from "./Busy";` },
    { find: `model={info} />}\n      </Composer>`, put: `model={info} onOpen={() => lookAtPlan(model)}>{(isChatGpt(model) || isClaudePlan(model)) && <PlanRoom model={model} />}</Room>}\n        {isChatGpt(model) ? <PlanNote /> : isClaudePlan(model) && <PlanNote claude />}\n      </Composer>` },
    {
      find: `                    {m.details && (`,
      put: `                    {(m.error?.startsWith(LIMIT_REACHED) || m.error?.startsWith(tr(CLAUDE_LIMIT))) && (
                      <a className="btn btn-light" href={m.error.startsWith(LIMIT_REACHED) ? USAGE : CLAUDE_USAGE} target="_blank" rel="noreferrer">
                        {tr("Manage usage")}
                      </a>
                    )}
                    {m.details && (`,
    },
  ],
  "components/code/Models.tsx": [
    { find: `onConnect: (provider: "claude" | "oneprovider") => void`, put: `onConnect: (page: "accounts") => void` },
    {
      find: `      {!claude && !guest && (`,
      until: `      <h2>{tr("For pictures")}</h2>`,
      put: `      {!(claude && oneprovider) && (
        <button type="button" className="btn btn-outline cd-own" onClick={() => onConnect("accounts")}>
          {tr("Connect ChatGPT, Claude or another service")}
        </button>
      )}\n`,
    },
  ],
  "app/globals.css": [{ find: `@import "lenis/dist/lenis.css";\n`, put: "" }],
  "components/code/Waves.tsx": [
    { find: `import { prefs } from "@/lib/code/store";`, put: `import { useAsleep } from "@/lib/asleep";\nimport { prefs } from "@/lib/code/store";` },
    { find: `  const still = useSystem(SYSTEM_CALM) || calm || scene === "still";`, put: `  const asleep = useAsleep();\n  const still = useSystem(SYSTEM_CALM) || calm || scene === "still" || (asleep && !busy);` },
  ],
  "components/code/Studio.tsx": [
    { find: `        <Chat\n`, put: `        <Chat\n          onComputer={() => setSettings("computer")}\n          onAccounts={() => setSettings("accounts")}\n` },
    // What stands behind the other tabs isn't needed to start.
    ...["Agents", "Effects", "Images", "Kit", "Models"].map((n) => ({ find: `import ${n} from "./${n}";\n`, put: "" })),
    { find: `import { Place, usePlace, type Guest } from "./place";\n`, put: `import { Place, usePlace, type Guest } from "./place";\nimport { later } from "@/lib/later";\n\n${["Agents", "Effects", "Images", "Kit", "Models"].map((n) => `const ${n} = later(() => import("./${n}"));\n`).join("")}` },
    { find: `import Link from "next/link";\n`, put: `import { useMenu } from "@/lib/menu";\n` },
    { find: `  const [want, setWant] = useState<{ path: string;`, put: `  useMenu({ fresh, go, settings: setSettings });\n  const [want, setWant] = useState<{ path: string;` },
    { find: ` oneprovider={oneprovider} onCode={toCode} />\n    </div>`, put: ` oneprovider={oneprovider} />\n    </div>` },
    {
      find: `                {tr("The AI has no key yet, so nothing answers here.")}`,
      until: `              </>\n            )}\n          </p>`,
      put: `                {tr("Nothing is connected yet, so nothing answers here.")}{" "}
                <button type="button" onClick={() => setSettings("accounts")}>
                  {tr("Continue with ChatGPT")}
                </button>{" "}
                <button type="button" onClick={() => setSettings("accounts")}>
                  {tr("Use your Claude account")}
                </button>{" "}
                <button type="button" onClick={() => setSettings("accounts")}>
                  {tr("Use a key of your own")}
                </button>\n`,
    },
  ],
  "components/code/Settings.tsx": [
    { find: `import Link from "next/link";\nimport { useRouter } from "next/navigation";\n`, put: "" },
    { find: `import Desktop from "./Desktop";\n`, put: "" },
    { find: `          {at === "app" && <Desktop />}\n`, put: "" },
    { find: `import { useGuest, usePlace } from "./place";`, put: `import { usePlace } from "./place";\nimport Accounts from "./Accounts";\nimport { ComputerPage } from "./Computer";\nimport { AppPage } from "./Updates";\nimport { AccountHint } from "./Account";` },
    { find: `export type Page = "answers" | "chat" | "oneprovider" | "claude" | "editor" | "storage" | "app";`, put: `export type Page = "accounts" | "computer" | "answers" | "chat" | "editor" | "storage" | "app";` },
    { find: `const PAGES = [`, put: `const PAGES = [\n  { value: "accounts", label: "Accounts" },\n  { value: "computer", label: "Computer" },` },
    { find: `  { value: "claude", label: "Claude" },\n  { value: "oneprovider", label: "OneProvider" },\n  { value: "storage", label: "Storage" },`, put: `  { value: "storage", label: "Storage" },` },
    { find: `  const guest = useGuest();\n  const box`, put: `  const box` },
    { find: `{said(PAGES).filter((x) => !guest || (x.value !== "claude" && x.value !== "oneprovider")).map(`, put: `{said(PAGES).map(` },
    { find: `          {(at === "claude" || at === "oneprovider") && !guest && <Connection provider={at} {...rest} />}\n`, put: `          {at === "accounts" && <Accounts />}\n          {at === "computer" && <ComputerPage />}\n          {at === "app" && <AppPage />}\n` },
    { find: `          {at === "storage" && (`, until: `        </div>\n      </div>\n    </dialog>`, put: `          {at === "storage" && <Storage />}\n` },
    { find: `type ConnectionName = "claude" | "oneprovider";`, until: `function EditorPage()`, put: "" },
    { find: `function Storage({ onCode }: { onCode: () => void }) {\n  const guest = useGuest();`, put: `function Storage() {` },
    { find: `clear the browser’s data.")}\n        </p>`, put: `clear the browser’s data.")}\n        </p>\n        <AccountHint />` },
    { find: `      <Kept onCode={onCode} />`, until: `      <section>\n        <h3>{tr("Settings")}</h3>`, put: "" },
    { find: `/** The copies on the site.`, put: "", until: null },
    { find: `, onCode, ...rest }: Props & { page: Page | null; onPage: (p: Page | null) => void; onCode: () => void })`, put: `, ...rest }: Props & { page: Page | null; onPage: (p: Page | null) => void })` },
  ],
  // Light on nothing instead of light on black, so that the glass of the window goes on between the shapes.
  // The same API at another address, for the services in models/. They refuse a level of thinking in their own ways.
  "lib/tomdacat.ts": [
    { find: `export type Credentials = { key: string; password?: string;`, put: `export type Credentials = { key: string; url?: string; password?: string;` },
    { find: `\${ONEPROVIDER_URL}/chat/completions\` : TOMDACAT_URL`, put: `\${ONEPROVIDER_URL}/chat/completions\` : (opts.credentials.url ?? TOMDACAT_URL)` },
    { find: `password?: never };`, put: `password?: never; url?: never };` },
    { find: `if (viaOneProvider && effort && wrong`, put: `if ((viaOneProvider || opts.credentials.url) && effort && wrong` },
    { find: `const cacheKey = viaOneProvider`, put: `const cacheKey = opts.credentials.url ? \`\${opts.credentials.url} \${opts.model}\` : viaOneProvider` },
  ],
  "app/api/admin/code/route.ts": [
    { find: `import { whoCodes }`, put: `import { aboutComputer, computerTools } from "@/lib/computer";\nimport { whoCodes }` },
    // On the computer an answer takes as many steps as the work does; whoever asked can stop it.
    { find: `const ROUNDS = 7;`, put: `const ROUNDS = 7;\nconst COMPUTER_ROUNDS = 60;\nconst COMPUTER_MS = 2 * 3600e3;` },
    { find: `  const system = codePrompt(`, put: `  const onComputer = ask.kind === "code" && !ask.look && one?.tools !== false ? await aboutComputer() : "";\n  const system = codePrompt(` },
    { find: `tests: ask.tests ?? "always" });\n  const messages`, put: `tests: ask.tests ?? "always" }) + (onComputer && \`\\n\\n\${onComputer}\`);\n  const messages` },
    { find: `AbortSignal.timeout(TOTAL_MS)`, put: `AbortSignal.timeout(onComputer ? COMPUTER_MS : TOTAL_MS)` },
    { find: `const { tools, close } = kitTools(servers, signal);`, put: `const hands = onComputer ? computerTools(ask.files ?? [], ask.folder ?? "", signal) : [];\n      const { tools: theirs, close } = kitTools(servers, signal);\n      const tools = [...hands, ...theirs.filter((t) => !hands.some((h) => h.name === t.name))];` },
    { find: `round === ROUNDS;`, put: `round === (onComputer ? COMPUTER_ROUNDS : ROUNDS);` },
    {
      find: `  const own = claude?.models.find(`,
      put: `  // Nor may one of a ChatGPT plan or a Claude account, or of a service in models/, that isn't here any more.
  if ((isChatGpt(ask.model) || isClaudePlan(ask.model) || isShared(ask.model)) && !catalog.models.some((m) => m.id === ask.model)) return Response.json({ error: "That model isn’t available right now. Pick another one." }, { status: 400 });
  const own = claude?.models.find(`,
    },
    { find: `import { getModelCatalog } from "@/lib/ai-catalog";`, put: `import { isChatGpt } from "@/lib/accounts";\nimport { isClaudePlan } from "@/lib/claude-plan";\nimport { isShared } from "@/lib/shared-models";\nimport { getModelCatalog } from "@/lib/ai-catalog";` },
    { find: "`No AI key yet. Add one on the ${settings.name} page, or connect Claude or OneProvider in Settings.`", put: `"Nothing is connected yet. Sign in with ChatGPT or Claude, or add a key in Settings."` },
  ],
};
/** How often a text stands in another. */
const times = (all, one) => all.split(one).length - 1;
export function patch(rel, text) {
  for (const { find, until, put } of patches[rel] ?? []) {
    if (times(text, find) !== 1) throw new Error(`${rel}: this stands there ${times(text, find)} times instead of once:\n${find}`);
    const at = text.indexOf(find);
    // No \`until\`: only the text itself. null: to the end of the file.
    const end = until === undefined ? at + find.length : until === null ? text.length : text.indexOf(until, at);
    if (end < 0) throw new Error(`${rel}: after\n${find}\nthis is missing:\n${until}`);
    text = text.slice(0, at) + put + text.slice(end);
  }
  return text;
}
