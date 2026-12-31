import {Link} from "react-router-dom";
import {GraduationCap} from "lucide-react";
import {formatDate} from "./offerText";

const TITLES = {
  active: "Your college plan is running",
  waiting: "Your college plan is waiting",
  ended: "Your college plan has ended",
};

/** The student's college offer on their plan page: what it includes and when it ends. */
export default function CollegeOfferCard({offer}) {
  const {state, inUse, name, startDate, endDate, limits} = offer;
  const ended = state === "ended";
  const paused = state === "active" && !inUse;

  let text = `Free until ${formatDate(endDate)}. It ends by itself and nothing is charged.`;
  if (state === "waiting") text = `It starts when your current plan ends, around ${formatDate(startDate)}.`;
  if (paused) text = `Your paid plan is in use now. If it ends before ${formatDate(endDate)}, this one takes over again.`;
  if (ended) text = "You're on the free plan's limits now. Your resumes, portfolios and reports are all still here.";

  return (
    <section className="mb-6 rounded-2xl border border-stone-200 bg-stone-100 p-6 text-stone-900 dark:border-white/10 dark:bg-[#21180a] dark:text-white">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className="rounded-xl bg-action p-3 text-action-fg"><GraduationCap aria-hidden="true" className="h-6 w-6" /></span>
          <div className="min-w-0">
            <h2 className="text-xl font-bold">{TITLES[state]}</h2>
            <p className="mt-0.5 text-sm text-stone-600 [overflow-wrap:anywhere] dark:text-zinc-300">{name}</p>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-700 dark:text-zinc-200">{text}</p>
          </div>
        </div>
        <Link
          to="/pricing"
          className={`shrink-0 self-start rounded-xl px-5 py-2.5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
            ended ? "bg-action text-action-fg hover:bg-action-hover" : "border border-brand-400 text-brand-900 hover:bg-brand-100 dark:border-brand-700 dark:text-brand-200 dark:hover:bg-brand-900/30"
          }`}
        >
          {ended ? "See Pro plans" : "Compare with full Pro"}
        </Link>
      </div>
      {!ended && (
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-brand-300/70 pt-5 dark:border-brand-800/50 sm:grid-cols-3 lg:grid-cols-4">
          {limits.map(({key, label, per, value}) => (
            <div key={key}>
              <dt className="text-xs text-stone-600 dark:text-zinc-400">{label}</dt>
              <dd className="mt-0.5 text-base font-semibold">{value ?? "Unlimited"}{per && value !== null ? ` a ${per}` : ""}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
