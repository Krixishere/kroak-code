import type { Row } from "@/lib/code/diff";
import { many, tr } from "@/lib/code/i18n";

/** The lines that came and went, with their numbers. A line that is still there leads to its place in the file. */
export default function Diff({ rows, more = 0, onLine }: { rows: Row[]; more?: number; onLine?: (n: number) => void }) {
  // Lines that don't follow one another stand apart.
  const jump = (i: number) => {
    if (!i) return false;
    const [, a, b] = rows[i];
    const before = rows.slice(0, i);
    const lastA = before.findLast((r) => r[1])?.[1];
    const lastB = before.findLast((r) => r[2])?.[2];
    return Boolean((a && lastA && a > lastA + 1) || (b && lastB && b > lastB + 1));
  };
  return (
    <div className="cd-diff" tabIndex={0} role="region" aria-label={tr("What changed")}>
      <table>
        <tbody>
          {rows.map(([sign, before, after, text], i) => (
            <tr key={i} data-is={sign === "+" ? "in" : sign === "-" ? "out" : undefined} data-jump={jump(i) || undefined}>
              <td>{before || ""}</td>
              <td>
                {after && onLine ? (
                  <button type="button" aria-label={tr("Line {0}, show it in the file", after)} onClick={() => onLine(after)}>
                    {after}
                  </button>
                ) : (
                  after || ""
                )}
              </td>
              <td>
                {sign !== " " && <span className="sr-only">{sign === "+" ? tr("Added:") : tr("Removed:")}</span>}
                <span aria-hidden="true">{sign === "-" ? "−" : sign}</span>
              </td>
              <td>{text}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {more > 0 && <p>{tr("{0} more. The file has them all.", many(more, "line"))}</p>}
    </div>
  );
}
