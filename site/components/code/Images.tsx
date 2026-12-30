"use client";

import { useEffect, useRef, useState } from "react";
import { IconAlertCircle, IconBrush, IconCode, IconDownload, IconPhotoPlus, IconPhotoUp, IconShuffle, IconSparkles, IconX } from "@/components/keyline";
import { uploadAsset } from "@/components/admin/asset-upload";
import Seg from "@/components/kropla/Seg";
import Select from "@/components/kropla/Select";
import Slider from "@/components/kropla/Slider";
import { BinMark, CopyButton } from "@/components/ui/Feedback";
import type { ModelInfo } from "@/lib/ai-models";
import { ask } from "@/lib/code/ask";
import { addFiles } from "@/lib/code/chats";
import { addPicture, asCss, asReact, dismiss, LOOKS, makeDrawing, makePhoto, paint, pictures, removePicture, toBlob, urlOf, type Look, type Picture } from "@/lib/code/pictures-client";
import { download, fileName } from "@/lib/code/project";
import { LIMIT, PICTURE_MODELS, RATIOS, type Ratio } from "@/lib/code/shared";
import { prefs, setPrefs } from "@/lib/code/store";
import { toast } from "@/lib/toast";
import { appearSoon, vanish } from "@/lib/vanish";
import { ModelPick, Working } from "./bits";
import { pictureFile, shrink } from "./files";
import { many, say, tr } from "@/lib/code/i18n";
import { useGuest } from "./place";

const STYLES = [
  { id: "none", name: "No style", add: "" },
  { id: "photo", name: "Photo", add: "photograph, natural light, 50mm lens, fine detail" },
  { id: "mono", name: "Black and white film", add: "black and white film photograph, deep blacks, visible grain, strong side light" },
  { id: "glass", name: "Liquid glass", add: "made of thick clear liquid glass, light bending at the rims, black background, studio light" },
  { id: "dots", name: "Halftone print", add: "coarse halftone print, black ink dots on white paper, high contrast" },
  { id: "clay", name: "Clay model", add: "matte clay model, soft studio light, plain background" },
  { id: "iso", name: "Isometric", add: "isometric illustration, clean geometry, flat shading, plain background" },
  { id: "line", name: "Ink drawing", add: "fine ink line drawing, white paper, no shading" },
  { id: "poster", name: "Poster", add: "screen-printed poster, two flat colours, bold simple shapes, empty space" },
] as const;

export default function Images({ models, siteModel, onCode }: { models: ModelInfo[]; siteModel: string; onCode: () => void }) {
  const { list, making, ready } = pictures.use();
  const p = prefs.use();
  const [mode, setMode] = useState<"photo" | "draw">("photo");
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState<(typeof STYLES)[number]["id"]>("none");
  const [id, setId] = useState(PICTURE_MODELS[0].id);
  const [ratio, setRatio] = useState<Ratio>("1:1");
  const [count, setCount] = useState(1);
  const [negative, setNegative] = useState("");
  const [seed, setSeed] = useState("");
  const m = PICTURE_MODELS.find((x) => x.id === id)!;
  const [steps, setSteps] = useState(m.steps?.start ?? 0);
  const [guidance, setGuidance] = useState(m.guidance?.start ?? 0);
  const [polishing, setPolishing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const shown = list.find((x) => x.id === open) ?? null;
  const drawer = p.model || siteModel;

  const pickModel = (next: string) => {
    const to = PICTURE_MODELS.find((x) => x.id === next)!;
    setId(to.id);
    setSteps(to.steps?.start ?? 0);
    setGuidance(to.guidance?.start ?? 0);
  };
  const go = () => {
    const text = prompt.trim();
    if (!text) return;
    const add = STYLES.find((s) => s.id === style)!.add;
    if (mode === "draw") {
      for (let i = 0; i < count; i++) void makeDrawing(text, drawer, p.think !== "off", count > 1 ? `This is version ${i + 1} of ${count}: make it clearly its own.` : "");
      return;
    }
    const size = m.size ? RATIOS.find((r) => r.id === ratio)! : { w: 1024, h: 1024 };
    for (let i = 0; i < count; i++) {
      const s = seed ? Number(seed) + i : Math.floor(Math.random() * 1e9);
      void makePhoto({ model: m.id, prompt: (add ? `${text}. ${add}` : text).slice(0, LIMIT.prompt), negative, ratio: m.size ? ratio : "1:1", seed: s, steps: m.steps && steps, guidance: m.guidance && guidance }, size);
    }
  };
  const polish = async () => {
    setPolishing(true);
    try {
      const out = await ask({ kind: "prompt", model: drawer, think: false, effort: "low", messages: [{ role: "user", content: prompt.trim() }] }, new AbortController().signal);
      const was = prompt;
      setPrompt(out.text.trim().slice(0, LIMIT.prompt));
      toast(tr("Description filled in"), { undo: () => setPrompt(was) });
    } catch (e) {
      toast.error(say((e as Error).message));
    }
    setPolishing(false);
  };

  return (
    <div className="cd-images">
      <form
        className="cd-pane cd-ask"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <Seg
          label={tr("Kind")}
          value={mode}
          onChange={setMode}
          options={[
            { value: "photo", label: tr("Picture") },
            { value: "draw", label: tr("Drawing as code") },
          ]}
        />
        <div className="cd-prompt">
          <textarea
            className="field"
            rows={5}
            value={prompt}
            maxLength={LIMIT.prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
              e.preventDefault();
              go();
            }}
            placeholder={mode === "photo" ? tr("What is in the picture?") : tr("An icon, a logo, a scene in shapes")}
            aria-label={tr("Description")}
          />
          {mode === "photo" && (
            <button type="button" className="tool-chip" disabled={!prompt.trim() || polishing} onClick={() => void polish()}>
              {polishing ? <Working /> : <IconSparkles size={13} strokeWidth={1.75} />} {tr("Fill in the details")}
            </button>
          )}
        </div>
        {mode === "photo" ? (
          <>
            <div className="cd-set">
              <span>{tr("Model")}</span>
              <Select label={tr("Picture model")} value={id} onChange={pickModel} className="cd-pick" options={PICTURE_MODELS.map((x) => ({ value: x.id, label: x.label }))} />
            </div>
            <p className="cd-hint">{tr(m.note)}</p>
            <div className="cd-set">
              <span>{tr("Style")}</span>
              <Select label={tr("Style")} value={style} onChange={setStyle} className="cd-pick" options={STYLES.map((s) => ({ value: s.id, label: tr(s.name) }))} />
            </div>
            {m.size && (
              <fieldset className="cd-ratios">
                <legend>{tr("Shape")}</legend>
                {RATIOS.map((r) => (
                  <label key={r.id}>
                    <input type="radio" name="ratio" checked={ratio === r.id} onChange={() => setRatio(r.id)} />
                    <i style={{ aspectRatio: `${r.w} / ${r.h}`, [r.w >= r.h ? "width" : "height"]: 24 }} />
                    {r.id}
                  </label>
                ))}
              </fieldset>
            )}
          </>
        ) : (
          <div className="cd-set">
            <span>{tr("Drawn by")}</span>
            <ModelPick models={models} value={drawer} onChange={(v) => setPrefs({ model: v === siteModel ? "" : v })} />
          </div>
        )}
        <div className="cd-set">
          <span>{tr("How many")}</span>
          <Seg label={tr("How many")} value={count} onChange={setCount} options={[1, 2, 3, 4].map((n) => ({ value: n, label: n }))} />
        </div>
        {mode === "photo" && (m.steps || m.seed || m.negative) && (
          <details>
            <summary>{tr("Fine tuning")}</summary>
            {m.negative && (
              <label>
                {tr("Leave out")}
                <input className="field" value={negative} maxLength={600} onChange={(e) => setNegative(e.target.value)} placeholder={tr("text, frames, blur")} />
              </label>
            )}
            {m.steps && (
              <div className="cd-slide">
                <span>
                  {tr("Steps")} <b>{steps}</b>
                </span>
                <Slider label={tr("Steps")} min={m.steps.min} max={m.steps.max} value={steps} onChange={setSteps} />
              </div>
            )}
            {m.guidance && (
              <div className="cd-slide">
                <span>
                  {tr("Sticks to the words")} <b>{guidance.toFixed(1)}</b>
                </span>
                <Slider label={tr("Sticks to the words")} min={m.guidance.min} max={m.guidance.max} step={0.5} value={guidance} onChange={setGuidance} />
              </div>
            )}
            {m.seed && (
              <label>
                {tr("Seed")}
                <span className="cd-seed">
                  <input className="field" inputMode="numeric" value={seed} onChange={(e) => setSeed(e.target.value.replace(/\D/g, "").slice(0, 9))} placeholder={tr("A new one each time")} />
                  <button type="button" className="icon-btn" aria-label={tr("Roll a seed")} title={tr("Roll a seed")} onClick={() => setSeed(String(Math.floor(Math.random() * 1e9)))}>
                    <IconShuffle size={16} strokeWidth={1.75} />
                  </button>
                </span>
              </label>
            )}
          </details>
        )}
        <button type="submit" className="btn btn-light" disabled={!prompt.trim()}>
          <IconBrush size={16} strokeWidth={1.75} /> {mode === "photo" ? (count > 1 ? tr("Make {0}", many(count, "picture")) : tr("Make the picture")) : count > 1 ? tr("Draw {0}", count) : tr("Draw it")}
        </button>
        {mode === "photo" && <p className="cd-hint">{tr("Pictures run on Cloudflare’s Workers AI and use its free daily allowance.")}</p>}
      </form>

      <section className="cd-gallery" aria-label={tr("Pictures")}>
        {ready && !list.length && !making.length ? (
          <div className="cd-empty">
            <div className="cd-nothing-dots" aria-hidden="true" />
            <p>{tr("Pictures and drawings you make are kept here, in this browser.")}</p>
          </div>
        ) : (
          <ul>
            {making.map((x) => (
              <li key={x.id} className="cd-making" data-bad={Boolean(x.error)} style={{ aspectRatio: `${x.w} / ${x.h}` }}>
                {x.error ? (
                  <>
                    <IconAlertCircle size={20} strokeWidth={1.75} />
                    <p role="alert">{say(x.error)}</p>
                    <button type="button" className="tool-chip" onClick={() => dismiss(x.id)}>
                      {tr("Close")}
                    </button>
                  </>
                ) : (
                  <span className="sr-only">{tr("Being made")}</span>
                )}
              </li>
            ))}
            {list.map((x) => (
              <li key={x.id} data-picture={x.id} style={{ aspectRatio: `${x.w} / ${x.h}` }}>
                <button type="button" onClick={() => setOpen(x.id)} aria-label={tr("Open: {0}", x.prompt.slice(0, 80))}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- kept in the browser, not on a server */}
                  <img src={urlOf(x)} alt={x.prompt} loading="lazy" data-svg={Boolean(x.svg)} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {shown && (
        <Sheet
          key={shown.id}
          picture={shown}
          onClose={() => setOpen(null)}
          onCode={onCode}
          onAgain={() => {
            setPrompt(shown.prompt);
            setMode(shown.svg ? "draw" : "photo");
            setStyle("none");
            if (!shown.svg) pickModel(shown.model);
            if (shown.seed) setSeed(String(shown.seed));
            setOpen(null);
          }}
        />
      )}
    </div>
  );
}

/** One picture, large, with the looks it can take. */
function Sheet({ picture: p, onClose, onCode, onAgain }: { picture: Picture; onClose: () => void; onCode: () => void; onAgain: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [look, setLook] = useState<Look>("none");
  const guest = useGuest();
  const [amount, setAmount] = useState(40);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    box.current?.showModal();
    const i = new Image();
    i.onload = () => {
      // A drawing is as sharp at any size, so a small one is opened large.
      const k = p.svg ? 1024 / Math.max(p.w, p.h) : 1;
      i.width = Math.round(p.w * k);
      i.height = Math.round(p.h * k);
      setImg(i);
    };
    i.src = urlOf(p);
  }, [p]);
  useEffect(() => {
    if (!img || !canvas.current) return;
    const frame = requestAnimationFrame(() => canvas.current && paint(canvas.current, img, look, amount));
    return () => cancelAnimationFrame(frame);
  }, [img, look, amount]);

  const changed = look !== "none";
  const now = async () => (changed || p.svg ? ((await toBlob(canvas.current!)) ?? p.blob) : p.blob);
  const name = fileName(p.prompt.slice(0, 40));
  const drop = () => {
    const tile = () => document.querySelector(`[data-picture="${p.id}"]`);
    let back = () => {};
    onClose();
    void vanish(tile(), () => (back = removePicture(p.id)), { fold: "none" });
    toast.info(tr("Picture deleted"), {
      undo: () => {
        back();
        appearSoon(tile, "none");
      },
    });
  };
  return (
    <dialog ref={box} className="cd-sheet-window" aria-label={tr("Picture")} onClose={onClose} onClick={(e) => e.target === e.currentTarget && box.current?.close()}>
      <div className="cd-sheet-in">
        <div className="cd-sheet-art">
          <canvas ref={canvas} role="img" aria-label={p.prompt} data-paper={Boolean(p.svg) && !changed} />
        </div>
        <div className="cd-sheet-side">
          <button type="button" className="icon-btn cd-sheet-x" aria-label={tr("Close")} onClick={() => box.current?.close()}>
            <IconX size={18} strokeWidth={2} />
          </button>
          <p className="cd-sheet-prompt">{p.prompt}</p>
          <p className="cd-hint">
            {PICTURE_MODELS.find((m) => m.id === p.model)?.label ?? p.model}, {p.w} × {p.h}
            {p.seed ? tr(", seed {0}", p.seed) : ""}
          </p>
          <div className="cd-looks" role="radiogroup" aria-label={tr("Look")}>
            {LOOKS.map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={look === l.id} onClick={() => setLook(l.id)}>
                {tr(l.name)}
              </button>
            ))}
          </div>
          {LOOKS.find((l) => l.id === look)!.amount && <Slider label={tr("How much")} value={amount} onChange={setAmount} />}
          <div className="cd-sheet-acts">
            {p.svg && !changed && (
              <>
                <CopyButton text={p.svg} className="btn btn-outline" size={15}>
                  {tr("SVG")}
                </CopyButton>
                <CopyButton text={() => asReact(p.svg!)} className="btn btn-outline" size={15}>
                  {tr("React")}
                </CopyButton>
                <CopyButton text={() => asCss(p.svg!)} className="btn btn-outline" size={15}>
                  {tr("CSS")}
                </CopyButton>
              </>
            )}
            {changed && (
              <button
                type="button"
                className="btn btn-light"
                onClick={async () => {
                  const c = canvas.current!;
                  const blob = await toBlob(c);
                  if (blob) addPicture({ prompt: p.prompt, model: p.model, blob, seed: p.seed, w: c.width, h: c.height });
                  toast(tr("Kept as a new picture"));
                  box.current?.close();
                }}
              >
                {tr("Keep this look")}
              </button>
            )}
            <button
              type="button"
              className="btn btn-outline"
              onClick={async () => {
                if (p.svg && !changed) addFiles([{ path: `${name}.svg`, text: p.svg }]);
                else {
                  const address = await shrink(await now());
                  if (!address) return toast.error(tr("This picture can’t be read"));
                  addFiles([pictureFile(name, address)]);
                }
                toast(tr("It’s in the open project"));
                onCode();
              }}
            >
              <IconCode size={16} strokeWidth={1.75} /> {tr("Use in code")}
            </button>
            <button type="button" className="btn btn-outline" onClick={async () => (p.svg && !changed ? download(p.blob, `${name}.svg`) : download(await now(), `${name}.${changed || p.svg || p.blob.type === "image/png" ? "png" : p.blob.type === "image/webp" ? "webp" : "jpg"}`))}>
              <IconDownload size={16} strokeWidth={1.75} /> {tr("Download")}
            </button>
            {!guest && (
              <button
                type="button"
                className="btn btn-outline"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const blob = await now();
                  const res = await uploadAsset(new File([blob], `${name}.png`, { type: blob.type }));
                  if (res.ok) toast(tr("Saved in Assets"));
                  else toast.error(say(res.error));
                  setBusy(false);
                }}
              >
                {busy ? <Working /> : <IconPhotoUp size={16} strokeWidth={1.75} />} {tr("Save to Assets")}
              </button>
            )}
            <button type="button" className="btn btn-outline" onClick={onAgain}>
              <IconPhotoPlus size={16} strokeWidth={1.75} /> {tr("More like it")}
            </button>
            <button type="button" className="btn btn-outline" onClick={drop}>
              <BinMark size={15} /> {tr("Delete")}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
