import {useCallback, useEffect, useState} from "react";
import {getUserJourney} from "@/api/admin.api";
import {buttonClass, panelClass} from "./components/campaignParts";
import {headingClass, hintClass} from "./components/adminFormStyles";

const PERIODS = [["30", "Last 30 days"], ["90", "Last 90 days"], ["all", "All time"]];
const STEPS = [
  ["signedUp", "Signed up"],
  ["savedResume", "Saved a resume"],
  ["downloaded", "Downloaded a PDF"],
  ["paid", "Paid"],
];

const share = (count, total) => (total ? `${Math.round((count / total) * 100)}%` : "—");
/** The server starts weeks and months at midnight in India, so they are shown in that time too. */
const startOf = (value, period) => new Date(value).toLocaleDateString("en-IN", {
  ...(period === "week" && {day: "numeric"}), month: "short", year: "numeric", timeZone: "Asia/Kolkata",
});

export default function UserJourney() {
  const [days, setDays] = useState("30");
  const [data, setData] = useState(null); // null while loading, false if that failed
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setData(null);
    getUserJourney(days)
      .then((response) => current && setData(response.data.data))
      .catch(() => current && setData(false));
    return () => {
      current = false;
    };
  }, [days, attempt]);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">User Journey</h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-600 dark:text-zinc-400">
            How far people get after they sign up. Staff and demo college students aren&apos;t counted.
          </p>
        </div>
        <div role="group" aria-label="When they signed up" className="flex flex-wrap gap-2">
          {PERIODS.map(([value, label]) => (
            <button
              key={value} type="button" aria-pressed={days === value} onClick={() => setDays(value)}
              className={`${buttonClass} ${days === value ? "!border-indigo-600 !bg-indigo-600 !text-white" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {!data ? (
        <div role="status" className="py-16 text-center text-sm text-gray-500 dark:text-zinc-400">
          {data === null ? "Loading…" : (
            <>
              <p className="mb-3">Couldn&apos;t load these numbers.</p>
              <button type="button" onClick={retry} className={buttonClass}>Try again</button>
            </>
          )}
        </div>
      ) : data.total.signedUp === 0 ? (
        <p className={`${panelClass} text-sm text-gray-600 dark:text-zinc-400`}>Nobody signed up in this period.</p>
      ) : (
        <>
          <ol className={`${panelClass} space-y-5`}>
            {STEPS.map(([step, label]) => (
              <li key={step}>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-sm font-medium text-gray-900 dark:text-white">{label}</span>
                  <span className="text-sm tabular-nums text-gray-600 dark:text-zinc-400">
                    <strong className="text-lg font-semibold text-gray-900 dark:text-white">{data.total[step]}</strong>{" "}
                    ({share(data.total[step], data.total.signedUp)})
                  </span>
                </div>
                <div aria-hidden="true" className="mt-2 h-2.5 overflow-hidden rounded-full bg-gray-100 dark:bg-zinc-800">
                  <div className="h-full origin-left rounded-full bg-indigo-500" style={{transform: `scaleX(${data.total[step] / data.total.signedUp})`}} />
                </div>
              </li>
            ))}
          </ol>

          <section className={panelClass}>
            <h2 className={headingClass}>By the {data.period} they signed up</h2>
            <p className={`mt-1 ${hintClass}`}>The newest people have had less time to reach the later steps.</p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="text-gray-500 dark:text-zinc-400">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-medium">{data.period === "week" ? "Week of" : "Month"}</th>
                    {STEPS.map(([step, label]) => <th key={step} scope="col" className="py-2 pl-4 text-right font-medium">{label}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 tabular-nums text-gray-900 dark:divide-zinc-800 dark:text-white">
                  {data.rows.map((row) => (
                    <tr key={row.start}>
                      <th scope="row" className="whitespace-nowrap py-2.5 pr-4 font-medium">{startOf(row.start, data.period)}</th>
                      {STEPS.map(([step]) => (
                        <td key={step} className="py-2.5 pl-4 text-right">
                          {row[step]}
                          {step !== "signedUp" && <span className="ml-1.5 inline-block w-10 text-gray-500 dark:text-zinc-400">{share(row[step], row.signedUp)}</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className={panelClass}>
            <h2 className={headingClass}>How new resumes were started</h2>
            <p className={`mt-1 ${hintClass}`}>Made in this period, including by people who signed up earlier. Resumes started in other ways aren&apos;t counted.</p>
            <p className="mt-2 text-sm text-gray-700 dark:text-zinc-300">
              {data.startedFrom.upload} from an uploaded file, {data.startedFrom.guided} by answering the questions, {data.startedFrom.checker ?? 0} after the free resume check.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
