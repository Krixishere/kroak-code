"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { IconCode, IconMaximize, IconPlus, IconSearch } from "@/components/keyline";
import Seg from "@/components/kropla/Seg";
import { CopyButton } from "@/components/ui/Feedback";
import { addFiles, chats, current, newChat } from "@/lib/code/chats";
import { EFFECTS, type Effect } from "@/lib/code/effects";
import { EFFECT_GROUPS, type EffectGroup } from "@/lib/code/effects/list";
import { toast } from "@/lib/toast";
import Preview from "./Preview";
import { tr } from "@/lib/code/i18n";
import { useGuest } from "./place";

type Show = EffectGroup | "all";
const TABS: Show[] = ["all", "back", "text", "pointer", "parts"];

export default function Effects({ onCode }: { onCode: () => void }) {
  chats.use();
  const guest = useGuest();
  const project = current();
  const [show, setShow] = useState<Show>("all");
  const [q, setQ] = useState("");
  const need = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = EFFECTS.filter((e) => (show === "all" || e.group === show) && need.every((w) => `${e.name} ${tr(e.name)} ${e.note} ${tr(e.note)} ${tr(EFFECT_GROUPS[e.group])}`.toLowerCase().includes(w)));
  return (
    <div className="cd-fx">
      <header>
        <Seg
          label={tr("Show")}
          tabs
          value={show}
          onChange={setShow}
          options={TABS.map((g) => ({ value: g, label: g === "all" ? tr("All") : tr(EFFECT_GROUPS[g]), count: g === "all" ? EFFECTS.length : EFFECTS.filter((e) => e.group === g).length }))}
        />
        <label className="cd-find">
          <IconSearch size={15} strokeWidth={1.75} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search")} aria-label={tr("Search the effects")} />
        </label>
      </header>
      <ul className="cd-effects">
        {list.map((e) => (
          <Card key={e.id} effect={e} project={project?.files.length ? project.title || tr("the open project") : null} onCode={onCode} />
        ))}
      </ul>
      {!list.length && <p className="cd-none">{tr("No effect matches.")}</p>}
    </div>
  );
}

function Card({ effect: e, project, onCode }: { effect: Effect; project: string | null; onCode: () => void }) {
  const box = useRef<HTMLLIElement>(null);
  // Fifty pages running at once is too much: only those in sight run.
  const [near, setNear] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([x]) => setNear(x.isIntersecting), { rootMargin: "120px" });
    if (box.current) io.observe(box.current);
    return () => io.disconnect();
  }, []);
  const files = useMemo(() => [{ path: "index.html", text: e.page }], [e]);
  return (
    <li ref={box} data-wide={e.wide || undefined}>
      <div className="cd-effect">{near && <Preview files={files} title={tr("{0}, running", tr(e.name))} />}</div>
      <div className="cd-effect-words">
        <h3>{tr(e.name)}</h3>
        <p>{tr(e.note)}</p>
      </div>
      <div className="cd-effect-acts">
        <button type="button" className="icon-btn" aria-label={tr("{0} on the whole screen", tr(e.name))} title={tr("On the whole screen")} onClick={() => box.current?.querySelector(".cd-effect")?.requestFullscreen?.()}>
          <IconMaximize size={16} strokeWidth={1.75} />
        </button>
        <CopyButton text={e.page} label={tr("Copy the code of {0}", tr(e.name))} />
        {project && (
          <button
            type="button"
            className="icon-btn"
            aria-label={tr("Add to {0}", project)}
            title={tr("Add to {0}", project)}
            onClick={() => {
              addFiles([{ path: `effects/${e.id}.html`, text: e.page }]);
              toast(tr("effects/{0}.html is in {1}", e.id, project));
            }}
          >
            <IconPlus size={17} strokeWidth={2} />
          </button>
        )}
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => {
            newChat(files, tr(e.name));
            onCode();
          }}
        >
          <IconCode size={16} strokeWidth={1.75} /> {tr("Change it")}
        </button>
      </div>
    </li>
  );
}
