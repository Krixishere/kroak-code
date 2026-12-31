"use client";

import { useState } from "react";
import { IconBookOpen, IconBrain, IconCheck, IconCloud, IconCpu, IconCreditCard, IconEye, IconLayers, IconPenLine, IconSearch } from "@/components/keyline";
import { AiLogo } from "@/components/brand-logos";
import { AI_LOGOS } from "@/components/brand-logos.data";
import Seg from "@/components/kropla/Seg";
import Select from "@/components/kropla/Select";
import { byFamily, familyOf, type ModelInfo } from "@/lib/ai-models";
import { limitsOf, tokens } from "@/lib/model-limits";
import { providerOf, type Provider } from "@/lib/code/provider";
import { PICTURE_MODELS } from "@/lib/code/shared";
import { chooseCodeModel, prefs } from "@/lib/code/store";
import { locale, many, manyOf, tr } from "@/lib/code/i18n";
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
  // Who serves them is the owner's business, as is the price.
  const providers = new Map<string, Provider & { n: number }>();
  if (!guest)
    for (const m of models) {
      const by = providerOf(m.id);
      providers.set(by.id, { ...by, n: (providers.get(by.id)?.n ?? 0) + 1 });
    }
  const makers = byFamily(models);
  const [maker, setMaker] = useState<string | null>(null);
  const [from, setFrom] = useState("");
  const by = providers.has(from) ? from : "";
  const most = Math.max(0, ...models.map((m) => limitsOf(m).context ?? 0));
  const list = models.filter((m) => tests[show](m) && (maker === null || familyOf(m).id === maker) && (!by || providerOf(m.id).id === by) && (!find || `${m.label} ${m.maker} ${familyOf(m).name} ${m.id}`.toLowerCase().includes(find)));
  return (
    <div className="cd-models">
      {models.length > 0 && (
        <ul className="cd-models-sum">
          <li>
            <IconLayers size={18} strokeWidth={1.75} /> <b>{models.length}</b> {manyOf(models.length, "model")}
          </li>
          {providers.size > 0 && (
            <li>
              <IconCloud size={18} strokeWidth={1.75} /> <b>{providers.size}</b> {manyOf(providers.size, "provider")}
            </li>
          )}
          <li>
            <IconBrain size={18} strokeWidth={1.75} /> <b>{models.filter(tests.think).length}</b> {tr("think first")}
          </li>
          {most > 0 && (
            <li>
              <IconBookOpen size={18} strokeWidth={1.75} /> <b>{tokens(most)}</b> {tr("tokens at once, at most")}
            </li>
          )}
        </ul>
      )}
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
        {providers.size > 1 && (
          <Select
            label={tr("Provider")}
            className="cd-models-by"
            value={by}
            onChange={setFrom}
            options={[
              { value: "", label: tr("All providers"), icon: <IconCloud size={15} strokeWidth={1.75} /> },
              ...[...providers.values()].map((x) => ({ value: x.id, label: `${x.name} (${x.n})`, icon: x.brand ? <AiLogo brand={x.brand} size={15} /> : <IconCloud size={15} strokeWidth={1.75} /> })),
            ]}
          />
        )}
        <label className="cd-find">
          <IconSearch size={15} strokeWidth={1.75} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search")} aria-label={tr("Search the models")} />
        </label>
      </header>
      {makers.length > 1 && (
        <div className="cd-makers" role="group" aria-label={tr("Who made them")}>
          {makers.map((f) => (
            <button key={f.id} type="button" aria-pressed={maker === f.id} onClick={() => setMaker(maker === f.id ? null : f.id)}>
              {f.brand in AI_LOGOS ? <AiLogo brand={f.brand} size={17} /> : <IconCpu size={17} strokeWidth={1.75} />}
              {tr(f.name)} <small>{f.models.length}</small>
            </button>
          ))}
        </div>
      )}
      {byFamily(list).map((f) => (
        <section key={f.id} aria-label={tr(f.name)}>
          <h2>
            {f.brand in AI_LOGOS && <AiLogo brand={f.brand} size={20} />} {tr(f.name)} {f.known && <span>{f.known}</span>}
          </h2>
          <ul>
            {f.models.map((m) => {
              const { context, output } = limitsOf(m);
              const cost = price(m, Boolean(guest));
              const levels = m.efforts?.length ?? 3;
              return (
              <li key={m.id}>
                <button type="button" className="cd-model" aria-pressed={m.id === now} onClick={() => chooseCodeModel(m.id, siteModel)}>
                  <span className="cd-model-top">
                    {m.brand in AI_LOGOS ? <AiLogo brand={m.brand} size={26} /> : <IconCpu size={26} strokeWidth={1.5} />}
                    <span className="cd-model-name">
                      <b>{m.label}</b>
                      <small>{guest ? tr(m.maker) : providerOf(m.id).name}</small>
                    </span>
                    {m.id === now && (
                      <span className="cd-model-on">
                        <IconCheck size={13} strokeWidth={2.5} /> <span>{tr("In use")}</span>
                      </span>
                    )}
                  </span>
                  {m.blurb && <p>{tr(m.blurb)}</p>}
                  {(context || output) && (
                    <span className="cd-model-room">
                      {context && (
                        <span title={tr("{0} tokens fit in at once: your question, the files and the conversation.", context.toLocaleString(locale()))}>
                          <IconBookOpen size={15} strokeWidth={1.75} /> <b>{tokens(context)}</b> {tr("tokens in")}
                        </span>
                      )}
                      {output && (
                        <span title={tr("It writes up to {0} tokens in one answer.", output.toLocaleString(locale()))}>
                          <IconPenLine size={15} strokeWidth={1.75} /> <b>{tokens(output)}</b> {tr("out")}
                        </span>
                      )}
                    </span>
                  )}
                  <span className="cd-model-facts">
                    {m.thinking && (
                      <span>
                        <IconBrain size={15} strokeWidth={1.75} /> {tr("Thinks, {0}", many(levels, "level"))}
                      </span>
                    )}
                    {m.vision && (
                      <span>
                        <IconEye size={15} strokeWidth={1.75} /> {tr("Sees pictures")}
                      </span>
                    )}
                    <span title={cost.title}>
                      <IconCreditCard size={15} strokeWidth={1.75} /> {cost.note}
                      {m.paidOnly && `, ${tr("Paid plan").toLowerCase()}`}
                    </span>
                  </span>
                </button>
              </li>
              );
            })}
          </ul>
        </section>
      ))}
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
