import {useCallback, useEffect, useState} from "react";
import toast from "react-hot-toast";
import {getAIExtractionUsage, resetUserExtractionCounter} from "@/api/admin.api";
import {buttonClass, errorText, panelClass} from "./components/campaignParts";
import {headingClass, hintClass, inputClass, labelClass} from "./components/adminFormStyles";

const PLANS = {free: "Free", "one-time": "One-time pass", pro: "Pro"};

/** Who uploaded resume files today, and how close they are to their plan's daily limit. */
export default function AIExtractionManagement() {
  const [data, setData] = useState(null); // null while loading, false if that failed
  const [search, setSearch] = useState("");
  const [plan, setPlan] = useState("all");
  const [resetting, setResetting] = useState(null);

  const load = useCallback(
    () => getAIExtractionUsage().then((response) => setData(response.data.data)).catch(() => setData(false)),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  const retry = () => {
    setData(null);
    load();
  };

  const reset = async ({userId, name}) => {
    if (!window.confirm(`Set today's upload count for ${name} back to 0?`)) return;
    setResetting(userId);
    try {
      await resetUserExtractionCounter(userId);
      toast.success(`${name} can upload again today.`);
      await load();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setResetting(null);
    }
  };

  if (!data) {
    return (
      <div role="status" className="py-16 text-center text-sm text-gray-500 dark:text-zinc-400">
        {data === null ? "Loading…" : (
          <>
            <p className="mb-3">Couldn&apos;t load today&apos;s uploads.</p>
            <button type="button" onClick={retry} className={buttonClass}>Try again</button>
          </>
        )}
      </div>
    );
  }

  const {summary, users} = data;
  const wanted = search.trim().toLowerCase();
  const shown = users.filter(({name, email, tier}) =>
    (plan === "all" || tier === plan) && `${name} ${email}`.toLowerCase().includes(wanted));
  const totals = [["Files uploaded", summary.uploads], ["People", summary.people], ["At their limit", summary.atLimit]];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">Resume uploads today</h2>
          <p className={`mt-1 ${hintClass}`}>
            Files the AI could read. Each person&apos;s count starts again about a day after it last started. Admins aren&apos;t counted.
          </p>
        </div>
        <button type="button" onClick={load} className={buttonClass}>Refresh</button>
      </div>

      <dl className="grid gap-4 sm:grid-cols-3">
        {totals.map(([label, count]) => (
          <div key={label} className={panelClass}>
            <dt className={hintClass}>{label}</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-gray-900 dark:text-white">{count}</dd>
          </div>
        ))}
      </dl>

      {users.length === 0 ? (
        <p className={`${panelClass} text-sm text-gray-600 dark:text-zinc-400`}>Nobody has uploaded a resume today.</p>
      ) : (
        <section className={panelClass}>
          <h3 className={headingClass}>People who uploaded</h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              Name or email
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} className={inputClass} />
            </label>
            <label className={labelClass}>
              Plan
              <select value={plan} onChange={(event) => setPlan(event.target.value)} className={inputClass}>
                <option value="all">All plans</option>
                {Object.entries(PLANS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead className="text-gray-500 dark:text-zinc-400">
                <tr>
                  {["Person", "Plan", "Uploads today", "Daily limit"].map((label) => (
                    <th key={label} scope="col" className="py-2 pr-4 font-medium">{label}</th>
                  ))}
                  <th scope="col" className="py-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-900 dark:divide-zinc-800 dark:text-white">
                {shown.map((user) => (
                  <tr key={user.userId}>
                    <th scope="row" className="py-2.5 pr-4 font-medium">
                      {user.name}
                      <span className={`block font-normal ${hintClass}`}>{user.email}</span>
                    </th>
                    <td className="py-2.5 pr-4">{PLANS[user.tier] || user.tier}</td>
                    <td className="py-2.5 pr-4 tabular-nums">
                      {user.uploads}{" "}
                      {user.atLimit && <span className="text-amber-700 dark:text-amber-400">At limit</span>}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums">{user.limit ?? "No limit"}</td>
                    <td className="py-2.5 text-right">
                      <button type="button" disabled={resetting === user.userId} onClick={() => reset(user)} className={buttonClass}>
                        {resetting === user.userId ? "Resetting…" : "Reset count"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length === 0 && <p className="py-6 text-center text-sm text-gray-500 dark:text-zinc-400">Nobody matches.</p>}
          </div>
        </section>
      )}
    </div>
  );
}
