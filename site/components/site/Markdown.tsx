import { Fragment, memo, useId, type CSSProperties, type ReactNode } from "react";
import { readMarkdown, type Block, type Inline, type Kind } from "@/lib/markdown";
import { tex } from "@/lib/tex";
import { CodeBox, Jump, Picture } from "./MarkdownParts";

/**
 * Markdown, all of it (lib/markdown.ts reads it), for Kroak's replies, posts, pages and files. It builds React elements,
 * never HTML strings, so nothing in a text can run as code. Each block fades in a beat after the one before.
 *
 * With `rich` it reads whole documents, a README for example: pictures and links to other files are drawn by whoever
 * asks for it.
 */
export type Rich = {
  image: (src: string, alt: string) => ReactNode;
  /** An address that isn't on the web: a file next to this one. */
  file: (href: string, label: ReactNode) => ReactNode;
};
export type Words = Record<"copy" | "copied" | "picture" | "done" | "todo" | "more" | "notes" | "back" | "table" | Kind, string>;
const WORDS: Words = { copy: "Copy this", copied: "Copied", picture: "Show the picture", done: "Done:", todo: "To do:", more: "More", notes: "Footnotes", back: "Back to the text", table: "Table", note: "Note", tip: "Tip", important: "Important", warning: "Warning", caution: "Caution" };

const WEB = /^(https?:\/\/|mailto:|tel:)/i;
/** An address on this site, and not one of its actions. */
const HERE = /^\/(?![/\\]|api(?:\/|$))/;

type Props = {
  text: string;
  className?: string;
  rich?: Rich;
  words?: Words;
  /** Pictures of other sites: shown, or shown once somebody asks for them. */
  pictures?: "show" | "ask";
};

export default memo(function Markdown({ text, className = "", rich, words = WORDS, pictures = "ask" }: Props) {
  const own = useId().replace(/[^\w-]/g, "");
  const { blocks, notes } = readMarkdown(text, Boolean(rich));
  const ids = new Set<string>();
  const find = (of: Block[]): void => of.forEach((b) => (b.t === "h" ? ids.add(b.id) : "of" in b && b.t !== "p" ? find(b.of as Block[]) : undefined));
  find(blocks);
  const copy: [string, string] = [words.copy, words.copied];
  /** A note is asked for once or more; only the first place gets the name the way back leads to. */
  const asked = new Set<string>();

  const line = (of: Inline[]): ReactNode[] =>
    of.map((x, i) => {
      switch (x.t) {
        case "text":
          return x.v;
        case "code":
          return <code key={i}>{x.v}</code>;
        case "br":
          return <br key={i} />;
        case "math":
          return (
            <span key={i} className="md-math">
              {tex(x.v, x.big)}
            </span>
          );
        case "note": {
          const n = notes.findIndex((f) => f.id === x.id) + 1;
          const first = !asked.has(x.id);
          asked.add(x.id);
          return (
            <sup key={i} className="md-ref">
              <Jump to={`${own}n${n}`} id={first ? `${own}r${n}` : undefined} aria-label={`${words.notes} ${n}`}>
                {n}
              </Jump>
            </sup>
          );
        }
        case "image": {
          if (rich) return <Fragment key={i}>{rich.image(x.src, x.alt)}</Fragment>;
          const near = HERE.test(x.src) || /^data:image\/(png|jpe?g|gif|webp|avif);/i.test(x.src);
          return near || /^https:\/\//i.test(x.src) ? <Picture key={i} src={x.src} alt={x.alt} title={x.title} width={x.width} ask={!near && pictures === "ask"} word={words.picture} /> : x.alt;
        }
        case "link": {
          const label = line(x.of);
          if (WEB.test(x.href))
            return (
              <a key={i} href={x.href} title={x.title} target="_blank" rel="noreferrer noopener">
                {label}
              </a>
            );
          if (x.href.startsWith("#")) {
            let id = x.href.slice(1);
            try {
              id = decodeURIComponent(id);
            } catch {
              /* a lone % stays as it is */
            }
            id = id.toLowerCase();
            if (ids.has(id))
              return (
                <Jump key={i} to={own + id} title={x.title}>
                  {label}
                </Jump>
              );
          }
          if (rich) return <Fragment key={i}>{rich.file(x.href, label)}</Fragment>;
          return HERE.test(x.href) ? (
            <a key={i} href={x.href} title={x.title}>
              {label}
            </a>
          ) : (
            <Fragment key={i}>{label}</Fragment>
          );
        }
        default: {
          const Tag = x.t;
          return <Tag key={i}>{line(x.of)}</Tag>;
        }
      }
    });

  /** `tight`: the words of a list's item stand in it without a paragraph around them. */
  const draw = (of: Block[], top = false, tight = false): ReactNode[] =>
    of.map((b, i) => {
      const style = top ? ({ "--i": i } as CSSProperties) : undefined;
      const block = top ? " md-block" : "";
      switch (b.t) {
        case "h":
          return (
            <p key={i} id={own + b.id} tabIndex={-1} className={`md-h${block}`} role="heading" aria-level={Math.min(6, b.level + 1)} data-level={b.level} style={style}>
              {line(b.of)}
            </p>
          );
        case "list": {
          const List = b.start === undefined ? "ul" : "ol";
          return (
            <List key={i} className={`md-list${block}`} data-loose={b.loose || undefined} start={b.start === 1 ? undefined : b.start} style={style}>
              {b.items.map((item, j) => (
                <li key={j} data-tick={item.tick}>
                  {item.tick !== undefined && <span className="sr-only">{item.tick ? words.done : words.todo} </span>}
                  {draw(item.of, false, !b.loose)}
                </li>
              ))}
            </List>
          );
        }
        case "quote":
          return (
            <blockquote key={i} className={`md-quote${block}`} data-kind={b.kind} style={style}>
              {b.kind && <strong className="md-kind">{words[b.kind]}</strong>}
              {draw(b.of)}
            </blockquote>
          );
        case "rule":
          return <hr key={i} className="md-rule" />;
        case "table":
          return (
            <div key={i} className={`md-table${block}`} style={style} tabIndex={0} role="region" aria-label={words.table}>
              <table>
                <thead>
                  <tr>
                    {b.head.map((c, j) => (
                      <th key={j} scope="col" style={{ textAlign: b.sides[j] }}>
                        {line(c)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, y) => (
                    <tr key={y}>
                      {r.map((c, j) => (
                        <td key={j} style={{ textAlign: b.sides[j] }}>
                          {line(c)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        case "code":
          return <CodeBox key={i} text={b.text} lang={b.lang} name={b.name} words={copy} style={style} />;
        case "math":
          return (
            <div key={i} className={`md-sum${block}`} style={style} tabIndex={0}>
              {tex(b.v, true)}
            </div>
          );
        case "more":
          return (
            <details key={i} className={`md-more${block}`} open={b.open || undefined} style={style}>
              <summary>{b.head.length ? line(b.head) : words.more}</summary>
              <div>{draw(b.of)}</div>
            </details>
          );
        case "terms":
          return (
            <dl key={i} className={`md-terms${block}`} style={style}>
              {b.items.map((x, j) => (
                <Fragment key={j}>
                  <dt>{line(x.head)}</dt>
                  {x.of.map((d, k) => (
                    <dd key={k}>{line(d)}</dd>
                  ))}
                </Fragment>
              ))}
            </dl>
          );
        default:
          return tight ? (
            <Fragment key={i}>{line(b.of)}</Fragment>
          ) : (
            <p key={i} className={`md-p${block}`} style={style}>
              {line(b.of)}
            </p>
          );
      }
    });

  return (
    <div className={`md ${className}`}>
      {draw(blocks, true)}
      {notes.length > 0 && (
        <ol className="md-notes" aria-label={words.notes}>
          {notes.map((n, i) => (
            <li key={n.id} id={`${own}n${i + 1}`} tabIndex={-1}>
              {draw(n.of, false, n.of.length === 1)}{" "}
              <Jump to={`${own}r${i + 1}`} aria-label={words.back}>
                ↩
              </Jump>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
});
