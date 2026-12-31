import type { ModelInfo } from "./ai-models";

/**
 * How much a model reads at once and writes in one answer, in tokens, for lists that don't say. Taken from the lists of
 * the makers and the services that sell their models, December 2026. What isn't here stays unsaid instead of guessed.
 */
const K = 1000;
const M = 1_000_000;
const LIMITS: [RegExp, number, number?][] = [
  [/^claude-haiku-4-5/, 200 * K, 64 * K],
  [/^claude-(?:opus-(?:4-[6-8]|5)|sonnet-(?:4-6|5)|haiku-5|fable-5)/, M, 128 * K],
  [/^gpt-(?:5-[4-6]|6)(?!.*-(?:mini|nano))/, 1_050_000, 128 * K],
  [/^gpt-5-(?:3-codex|(?:4-)?(?:mini|nano))/, 400 * K, 128 * K],
  [/^gpt-oss-/, 131_072],
  [/^gemini-(?:2-5-flash-lite|3-(?:1-(?:pro|flash-lite)|5-flash|7-flash|8-flash)|3-flash|4-(?:hydrogen|neon|argon|carbon))/, 1_048_576, 65_536],
  [/^grok-4-[5-7]/, 500 * K],
  [/^grok-4-3/, M],
  [/^deepseek-v4/, M, 384 * K],
  [/^glm-5-[2-4]/, M, 131_072],
  [/^kimi-k3/, 1_048_576],
  [/^kimi-k2-[67]/, 262_144],
  [/^minimax-m3-1/, M, 524_288],
  [/^mimo-v2-6/, 1_048_576, 131_072],
  [/^step-5/, M],
  [/^nemotron-3-5-bolt/, 65_536],
  [/^mistral-large-(?:4|latest)/, 1_048_576, 262_144],
  [/^mistral-(?:medium|small)-latest/, 262_144],
  [/^codestral-latest/, 256 * K],
  [/^muse-spark-open/, 1_048_576],
  [/^subq-savant-1-[45]/, 4_194_304],
];

export type Limits = { context?: number; output?: number };
/** What the list of the service said comes first. A ChatGPT plan gives its models another room than the API does. */
export function limitsOf(m: Pick<ModelInfo, "id" | "context" | "output">): Limits {
  if (m.context || m.id.startsWith("chatgpt:")) return { context: m.context, output: m.output };
  const id = (m.id.split(/[:/]/).at(-1) ?? "").toLowerCase().replace(/[._]/g, "-");
  const known = LIMITS.find(([name]) => name.test(id));
  return { context: known?.[1], output: m.output ?? known?.[2] };
}

const binary = (n: number) => n % 65_536 === 0;
/** 1048576 → "1M", 1050000 → "1.05M", 262144 → "256K". The way makers write them. */
export function tokens(n: number): string {
  if (n >= 950_000) return `${Number((n / (binary(n) ? 1_048_576 : M)).toFixed(2))}M`;
  return `${Math.round(n / (binary(n) ? 1024 : K))}K`;
}
