export const formatDay = (value) =>
  value ? new Date(value).toLocaleDateString("en-IN", {day: "numeric", month: "short", year: "numeric"}) : "—";

export const errorText = (error, fallback = "That didn't work. Please try again.") => error.response?.data?.message || fallback;

export const buttonClass =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-700 hover:bg-gray-50 " +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-50 " +
  "dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800";
export const dangerClass =
  "text-sm font-medium text-rose-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 " +
  "focus-visible:outline-rose-500 disabled:opacity-50 dark:text-rose-400";
export const panelClass = "rounded-2xl border border-gray-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6";

/** What students see right now, not just the stored status: an active campaign can be full, early or over. */
export function campaignState({status, startsAt, expiresAt, redeemedCount, maxRedemptions}) {
  const now = Date.now();
  if (status === "expired" || (expiresAt && new Date(expiresAt) <= now)) return "Ended";
  if (status === "draft") return "Draft";
  if (status === "paused") return "Paused";
  if (startsAt && new Date(startsAt) > now) return "Scheduled";
  return redeemedCount >= maxRedemptions ? "Full" : "Active";
}

const TONES = {
  Active: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  Live: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  Full: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  Scheduled: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  Paused: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  Draft: "bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-zinc-300",
  Ended: "bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-zinc-300",
  Running: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  Working: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  Claimed: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  Waiting: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  Removed: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
  Revoked: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
};

export const Pill = ({label}) => (
  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[label] || TONES.Draft}`}>{label}</span>
);
export const StatusPill = ({campaign}) => <Pill label={campaignState(campaign)} />;

export const Fact = ({label, value, note}) => (
  <div>
    <dt className="text-sm text-gray-500 dark:text-zinc-400">{label}</dt>
    <dd className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-white">{value}</dd>
    {note && <dd className="mt-0.5 text-xs text-gray-500 dark:text-zinc-400">{note}</dd>}
  </div>
);

export function SeatBar({claimed, seats, className = ""}) {
  return (
    <span className={`block ${className}`}>
      <span className="flex justify-between text-xs text-gray-600 dark:text-zinc-300">
        <span className="tabular-nums">{claimed} of {seats} claimed</span>
        <span className="tabular-nums">{seats - claimed} left</span>
      </span>
      <span role="progressbar" aria-label="Seats claimed" aria-valuemin={0} aria-valuemax={seats} aria-valuenow={claimed}
        className="mt-1.5 block h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-zinc-800">
        <span className="block h-full origin-left rounded-full bg-amber-500" style={{transform: `scaleX(${claimed / seats})`}} />
      </span>
    </span>
  );
}
