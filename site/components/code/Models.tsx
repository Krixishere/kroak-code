"use client";

import { useState } from "react";
import { IconBrain, IconCheck, IconEye, IconSearch } from "@/components/keyline";
import { AiLogo } from "@/components/brand-logos";
import Seg from "@/components/kropla/Seg";
import type { ModelInfo } from "@/lib/ai-models";
import { PICTURE_MODELS } from "@/lib/code/shared";
import { chooseCodeModel, prefs } from "@/lib/code/store";
import { tr } from "@/lib/code/i18n";
import { price } from "./bits";
import { useGuest } from "./place";

export default function Models({ models, siteModel, claude, oneprovider, onConnect }: { models: ModelInfo[]; siteModel: string; /** Its key is there. */ claude: boolean; oneprovider: boolean; onConnect: (page: "accounts") => void }) {
  const p = prefs.use();
  const guest = useGuest();
  const now = p.model || siteModel;
  const [show, setShow] = useState<"all" | "free" | "think" | "see">("all");
  const [q, setQ] = useState("");
  const find = q.trim().toLowerCase();
  const tests = { all: () => true, free: (m: ModelInfo) => Boolean(m.free), think: (m: ModelInfo) => Boolean(m.thinking), see: (m: ModelInfo) => Boolean(m.vision) };
  const list = models.filter((m) => tests[show](m) && (!find || `${m.label} ${m.maker} ${m.id}`.toLowerCase().includes(find)));
  return (
    <div className="cd-models">
      <header>
        <Seg
          label={tr("Show")}
          tabs
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: tr("All"), count: models.length },
            { value: "free", label: tr("Free"), count: models.filter(tests.free).length },
            { value: "think", label: tr("Think first"), count: models.filter(tests.think).length },
            { value: "see", label: tr("Read pictures"), count: models.filter(tests.see).length },
          ]}
        />
        <label className="cd-find">
          <IconSearch size={15} strokeWidth={1.75} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search")} aria-label={tr("Search the models")} />
        </label>
      </header>
      <ul>
        {list.map((m) => (
          <li key={m.id}>
            <button type="button" className="cd-model" aria-pressed={m.id === now} onClick={() => chooseCodeModel(m.id, siteModel)}>
              <span className="cd-model-top">
                <AiLogo brand={m.brand} size={22} />
                {m.id === now && (
                  <span className="cd-model-on">
                    <IconCheck size={13} strokeWidth={2.5} /> {tr("In use")}
                  </span>
                )}
              </span>
              <b>{m.label}</b>
              <small>{tr(m.maker)}</small>
              {m.blurb && <p>{tr(m.blurb)}</p>}
              <span className="cd-model-facts">
                <span title={price(m, Boolean(guest)).title}>{price(m, Boolean(guest)).note}</span>
                {m.thinking && (
                  <span>
                    <IconBrain size={14} strokeWidth={1.75} /> {tr("Thinks")}
                  </span>
                )}
                {m.vision && (
                  <span>
                    <IconEye size={14} strokeWidth={1.75} /> {tr("Sees")}
                  </span>
                )}
                {m.paidOnly && <span>{tr("Paid plan")}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!list.length && <p className="cd-none">{tr("No model matches.")}</p>}
      <p className="cd-hint">{tr("Prices are tomdacat credits for a million tokens. The one you press answers in Code, and in every agent without a model of its own.")}</p>
      {!(claude && oneprovider) && (
        <button type="button" className="btn btn-outline cd-own" onClick={() => onConnect("accounts")}>
          {tr("Connect ChatGPT, Claude or another service")}
        </button>
      )}
      <h2>{tr("For pictures")}</h2>
      <ul>
        {PICTURE_MODELS.map((m) => (
          <li key={m.id} className="cd-model">
            <b>{m.label}</b>
            <p>{tr(m.note)}</p>
            <span className="cd-model-facts">
              {m.size && <span>{tr("Any shape")}</span>}
              {m.negative && <span>{tr("Leaves things out")}</span>}
              {m.seed && <span>{tr("Repeatable")}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
