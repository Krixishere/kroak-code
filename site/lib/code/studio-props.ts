import { codeKeys, getAiSettings, keyHint, resolveProvider } from "@/lib/ai";
import { getModelCatalog } from "@/lib/ai-catalog";
import { modelInfo } from "@/lib/ai-models";
import type { Coder } from "@/lib/coders";
import { forPage, getSavedKit } from "./kit";
import { readLang } from "./lang-server";

/** What the page of Kroak Code starts with: everything for the owner; for somebody added under People, only what is theirs. */
export async function studioProps(coder?: Coder) {
  const [ai, provider, { claude, oneprovider }, catalog, kit, lang] = await Promise.all([
    getAiSettings(),
    resolveProvider(),
    codeKeys(coder),
    getModelCatalog(),
    coder ? { skills: [], servers: [] } : getSavedKit(),
    readLang(),
  ]);
  const ids = [...new Set([ai.defaultModel, ...ai.models, ...catalog.models.map((m) => m.id)])];
  const others = provider.kind === "none" ? [] : ids.map((id) => modelInfo(id, ai.modelDetails[id], catalog.models));
  // tomdacat may have a model of the same name.
  const own = (claude?.models ?? []).map((m) => (others.some((o) => o.label === m.label) ? { ...m, label: `${m.label.replace(/^Claude /, "")}${coder ? ", Claude" : ", own key"}` } : m));
  const models = [...own, ...others, ...(oneprovider?.models ?? [])];
  return {
    name: `${ai.name} Code`,
    models: models.length ? models : ids.map((id) => modelInfo(id, ai.modelDetails[id], catalog.models)),
    siteModel: provider.kind === "none" && models.length ? models[0].id : ai.defaultModel,
    ready: models.length > 0,
    oneprovider: oneprovider ? { hint: keyHint(oneprovider.key), at: oneprovider.at } : null,
    claude: claude && !coder ? { hint: keyHint(claude.key), models: claude.models.map((m) => m.label), at: claude.at } : null,
    mine: forPage(kit),
    lang,
  };
}
