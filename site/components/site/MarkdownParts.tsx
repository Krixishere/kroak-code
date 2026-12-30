"use client";

import { memo, useState } from "react";
import { CopyButton } from "@/components/ui/Feedback";
import { highlight } from "@/lib/code/highlight";
import { calm } from "@/lib/settings";

// The parts of a Markdown text that do something.

const ENDS: Record<string, string> = { javascript: "js", typescript: "ts", python: "py", bash: "sh", shell: "sh", zsh: "sh", console: "sh", powershell: "sh", ps1: "sh", dockerfile: "sh", env: "sh", ruby: "rb", yml: "yaml", patch: "diff", text: "txt", plaintext: "txt", markdown: "md", rust: "rs", golang: "go", kotlin: "kt" };
const NAMES: Record<string, string> = { js: "JavaScript", ts: "TypeScript", tsx: "TSX", jsx: "JSX", py: "Python", sh: "Shell", html: "HTML", css: "CSS", scss: "SCSS", json: "JSON", yaml: "YAML", toml: "TOML", sql: "SQL", md: "Markdown", lua: "Lua", luau: "Luau", rb: "Ruby", rs: "Rust", go: "Go", kt: "Kotlin", java: "Java", php: "PHP", c: "C", cpp: "C++", "c++": "C++", cs: "C#", "c#": "C#", csharp: "C#", swift: "Swift", xml: "XML", svg: "SVG", diff: "Diff", vue: "Vue", svelte: "Svelte", graphql: "GraphQL" };

export const CodeBox = memo(function CodeBox({ text, lang, name, words, style }: { text: string; lang: string; name?: string; words: [copy: string, copied: string]; style?: React.CSSProperties }) {
  const end = ENDS[lang] ?? (lang || "txt");
  const title = name ?? NAMES[end] ?? (end === "txt" ? "" : lang);
  return (
    <div className="md-box md-block" data-bare={!title || undefined} style={style}>
      <div className="md-box-top">
        <span>{title}</span>
        <CopyButton text={text} label={words[0]} copied={words[1]} size={14} />
      </div>
      <pre className="md-code" tabIndex={0}>
        <code>{highlight(`x.${end}`, text).map(([k, t], i) => (k ? <span key={i} className={`hl-${k}`}>{t}</span> : t))}</code>
      </pre>
    </div>
  );
});

/** A link to another place in the same text. The address of the page stays as it is. */
export function Jump({ to, children, ...rest }: { to: string } & Omit<React.ComponentProps<"a">, "href" | "onClick">) {
  return (
    <a
      {...rest}
      href={`#${to}`}
      onClick={(e) => {
        const el = document.getElementById(to);
        e.preventDefault();
        el?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "center" });
        el?.focus({ preventScroll: true });
      }}
    >
      {children}
    </a>
  );
}

/**
 * A picture from another site. In an answer it waits to be asked for: by loading by itself it would tell that site who
 * reads, and whatever a text slipped into the address.
 */
export function Picture({ src, alt, title, width, ask, word }: { src: string; alt: string; title?: string; width?: number; ask: boolean; word: string }) {
  const [on, setOn] = useState(!ask);
  const [gone, setGone] = useState(false);
  if (on && !gone)
    // eslint-disable-next-line @next/next/no-img-element -- any address, of any size
    return <img className="md-img" src={src} alt={alt} title={title} width={width} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setGone(true)} />;
  let host = "";
  try {
    host = new URL(src).hostname.replace(/^www\./, "");
  } catch {
    /* an address of this site */
  }
  return gone ? (
    <span className="md-chip">{alt || host}</span>
  ) : (
    <button type="button" className="md-chip" title={src} onClick={() => setOn(true)}>
      {word}: {alt || host}
      {alt && host && <small> {host}</small>}
    </button>
  );
}
