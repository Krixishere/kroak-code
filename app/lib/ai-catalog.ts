import { getModelCatalog as fromTomdacat, type Catalog } from "@site/lib/ai-catalog";
import { accounts } from "./accounts";

/** What can be asked besides Claude and OneProvider: the models of the ChatGPT plan, and tomdacat's once its key is here. */
export async function getModelCatalog(): Promise<Catalog> {
  const { chatgpt, tomdacat } = accounts.get().now;
  const others = tomdacat ? await fromTomdacat() : undefined;
  // tomdacat may have a model of the same name.
  const plan = (chatgpt?.models ?? []).map((m) => (others?.models.some((o) => o.label === m.label) ? { ...m, label: `${m.label}, ChatGPT` } : m));
  return { models: [...plan, ...(others?.models ?? [])], at: others?.at ?? Date.now(), source: others?.source ?? "built-in" };
}
