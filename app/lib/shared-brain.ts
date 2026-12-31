import { tomdacatBrain, type Brain } from "@site/lib/kroak-agent";
import { tr } from "@/lib/code/i18n";
import { sharedParts, sharedStand } from "./shared-models";
import { TomdacatError } from "./tomdacat";

/** What went wrong at a service of models/, with its name in it. */
function trouble(e: TomdacatError, name: string): string {
  if (e.status === 401 || e.status === 403) return tr("{0} doesn’t accept this key.", name);
  if (e.status === 402) return tr("Your account at {0} has nothing left to pay with.", name);
  if (e.status === 429) return tr("That was a lot at once for {0}, or its limit is used up.", name);
  if (e.status === 404) return tr("{0} doesn’t have this model any more.", name);
  if (e.status === 0) return tr("Couldn’t reach {0}. Try again.", name);
  if (e.status >= 500) return tr("{0} has trouble right now.", name);
  return `${tr("{0} couldn’t answer", name)}${e.message ? `: ${e.message}` : ""}.`;
}

export function sharedBrain(opts: Parameters<typeof tomdacatBrain>[0]): Brain {
  const found = sharedParts(opts.model);
  if (!found) throw new TomdacatError(404, tr("That model isn’t available right now. Pick another one."), "told");
  const { service, name } = found;
  const brain = tomdacatBrain({ ...opts, model: name, credentials: { key: sharedStand(service.id), url: `${service.api}/chat/completions` } });
  return {
    async *round(at) {
      try {
        yield* brain.round(at);
      } catch (e) {
        throw e instanceof TomdacatError && e.type !== "empty" ? new TomdacatError(e.status, trouble(e, service.name), "told") : e;
      }
    },
    answer: (calls, results) => brain.answer(calls, results),
  };
}
