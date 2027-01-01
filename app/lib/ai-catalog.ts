import { getModelCatalog as fromTomdacat, type Catalog } from "@site/lib/ai-catalog";
import { accounts } from "./accounts";
import { sharedModels, SHARED_SERVICES } from "./shared-models";

/** What can be asked besides Claude and OneProvider: the models of the ChatGPT plan and of a Claude account, tomdacat's once its key is here, and those of the services in models/. */
export async function getModelCatalog(): Promise<Catalog> {
  const { chatgpt, claudePlan, tomdacat, shared } = accounts.get().now;
  const others = tomdacat ? await fromTomdacat() : undefined;
  // tomdacat may have a model of the same name.
  const plan = (chatgpt?.models ?? []).map((m) => (others?.models.some((o) => o.label === m.label) ? { ...m, label: `${m.label}, ChatGPT` } : m));
  return { models: [...plan, ...(claudePlan?.models ?? []), ...(others?.models ?? []), ...SHARED_SERVICES.flatMap((s) => sharedModels(s, shared?.[s.id]?.models ?? []))], at: others?.at ?? Date.now(), source: others?.source ?? "built-in" };
}
