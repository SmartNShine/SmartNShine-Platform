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
    <section className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-6 text-gray-900 dark:border-amber-800/60 dark:bg-[#21180a] dark:text-white">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className="rounded-xl bg-amber-500 p-3 text-black"><GraduationCap aria-hidden="true" className="h-6 w-6" /></span>
          <div className="min-w-0">
            <h2 className="text-xl font-bold">{TITLES[state]}</h2>
            <p className="mt-0.5 text-sm text-gray-600 [overflow-wrap:anywhere] dark:text-zinc-300">{name}</p>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-gray-700 dark:text-zinc-200">{text}</p>
          </div>
        </div>
        <Link
          to="/pricing"
          className={`shrink-0 self-start rounded-xl px-5 py-2.5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
            ended ? "bg-amber-500 text-black hover:bg-amber-400" : "border border-amber-400 text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:text-amber-200 dark:hover:bg-amber-900/30"
          }`}
        >
          {ended ? "See Pro plans" : "Compare with full Pro"}
        </Link>
      </div>
      {!ended && (
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-amber-300/70 pt-5 dark:border-amber-800/50 sm:grid-cols-3 lg:grid-cols-4">
          {limits.map(({key, label, per, value}) => (
            <div key={key}>
              <dt className="text-xs text-gray-600 dark:text-zinc-400">{label}</dt>
              <dd className="mt-0.5 text-base font-semibold">{value ?? "Unlimited"}{per && value !== null ? ` a ${per}` : ""}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
