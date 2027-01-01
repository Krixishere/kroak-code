import { useEffect, useState } from "react";
import { IconAlertCircle, IconLoader2 } from "@/components/keyline";
import { isChatGpt } from "@/lib/accounts";
import type { ModelInfo } from "@/lib/ai-models";
import { limits, lookAtLimits, sharesNow, stopHelp, stopLine, stopped, type Stop } from "@/lib/claude-limits";
import { CLAUDE_PLAN, isClaudePlan, lookAgain } from "@/lib/claude-plan";
import { atTime } from "@/lib/code/later";
import { say, tr } from "@/lib/code/i18n";
import { toast } from "@/lib/toast";
import { USAGE } from "./Accounts";
import { Bar, percent } from "./Room";

const PRICING = "https://claude.com/pricing";

/** The limits of the plan as they are now, and again when one of them starts anew. */
export function useShares() {
  const { all } = limits.use();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30e3);
    return () => clearInterval(t);
  }, []);
  return sharesNow(all, now);
}
const nameOf = (of: string) => (of === "hours" ? tr("5 hours") : of === "week" ? tr("This week") : tr("{0} this week", of));

/** How much of the plan is used: the five hours, the week, and the models with a week of their own. */
export function Limits() {
  const all = useShares();
  if (!all.length) return null;
  return (
    <ul className="ap-limits" aria-label={tr("Limits of the plan")}>
      {all.map((s) => (
        <li key={s.of}>
          <span>{nameOf(s.of)}</span>
          <b>{percent(s.used / 100)}</b>
          <Bar part={s.used / 100} />
          {s.resets && <small>{tr("Starts anew: {0}", atTime(s.resets))}</small>}
        </li>
      ))}
    </ul>
  );
}

/** Under the ring, for a model that a plan pays for. */
export function PlanRoom({ model }: { model: string }) {
  const any = limits.use().all.length > 0;
  if (isClaudePlan(model))
    return any ? (
      <section>
        <h4>{tr("Your Claude plan")}</h4>
        <Limits />
      </section>
    ) : null;
  if (!isChatGpt(model)) return null;
  return (
    <section>
      <h4>{tr("Your ChatGPT plan")}</h4>
      <p>
        {tr("OpenAI doesn’t tell apps how much of the plan is used. ChatGPT shows it.")}{" "}
        <a href={USAGE} target="_blank" rel="noreferrer">
          {tr("Manage usage")}
        </a>
      </p>
    </section>
  );
}
export const lookAtPlan = (model: string) => isClaudePlan(model) && void lookAtLimits();

/** Over the box while the picked model can’t be asked: why, and where the same model can be had. */
export function PlanStop({ stop, model, models, onModel, onAccounts }: { stop: Stop; model: string; models: ModelInfo[]; onModel: (id: string) => void; onAccounts: () => void }) {
  const [looks, setLooks] = useState(false);
  const name = model.slice(CLAUDE_PLAN.length).replace(/\[.*$/, "");
  const others = models.filter((m) => !isClaudePlan(m.id) && m.id.toLowerCase().includes(name)).slice(0, 2);
  const again = async () => {
    setLooks(true);
    try {
      if (stop.why === "plan") await lookAgain();
      await lookAtLimits(true);
      if (stopped(model)) toast.info(tr(stop.why === "plan" ? "Claude Code still says {0}. After a change of plan, sign in to Claude again in Settings." : "It is still used up.", stop.plan));
    } catch (e) {
      toast.error(say(e instanceof Error ? e.message : String(e)));
    }
    setLooks(false);
  };
  return (
    <div className="ap-stop" role="status">
      <IconAlertCircle size={17} strokeWidth={1.75} aria-hidden="true" />
      <div>
        <b>{stopLine(stop)}</b>
        <p>{stopHelp(stop)}</p>
        <div className="cd-btns">
          {others.map((m) => (
            <button key={m.id} type="button" className="btn btn-light" onClick={() => onModel(m.id)}>
              {tr("Use {0}", m.label)}
            </button>
          ))}
          {!others.length && (
            <button type="button" className="btn btn-light" onClick={onAccounts}>
              {tr("Add a key")}
            </button>
          )}
          {stop.why === "plan" && stop.more && (
            <a className="btn btn-outline" href={PRICING} target="_blank" rel="noreferrer">
              {tr("See the plans")}
            </a>
          )}
          <button type="button" className="btn btn-outline" disabled={looks} onClick={() => void again()}>
            {looks && <IconLoader2 size={16} strokeWidth={1.75} className="spin" />} {tr("Check again")}
          </button>
        </div>
      </div>
    </div>
  );
}
