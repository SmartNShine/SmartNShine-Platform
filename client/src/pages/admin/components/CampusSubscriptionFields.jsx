import {useState} from "react";
import {CalendarPlus, ChevronDown} from "lucide-react";
import {
  addCampusDays, campusDateLabel, campusFeatures, campusToday, hasUnexpiredPaidPlan, TRIAL_SLOT_DAYS,
} from "@/utils/campusSubscription";
import {headingClass, hintClass, inputClass, labelClass} from "./adminFormStyles";

const PLAN_TYPES = [
  {value: "trial", label: "Free trial", hint: `${TRIAL_SLOT_DAYS} days at a time`},
  {value: "paid", label: "Paid", hint: "Payment received"},
  {value: "pending", label: "Pending", hint: "No access until paid"},
  {value: "waived", label: "Waived", hint: "Full access, no fee"},
];

const actionClass = "inline-flex items-center gap-1.5 rounded text-sm font-medium text-indigo-600 hover:text-indigo-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300";

function yearEnd(start) {
  const date = new Date(start);
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/** What saving these terms means for the campus, in one sentence. */
function accessSummary({suspended, status, payment, start, end, today}) {
  const blocked = (text) => ({blocked: true, text});
  if (suspended) return blocked("This campus is suspended. It stays blocked until you reactivate it.");
  if (status !== "active") return blocked(`A ${status} plan blocks access for officers and students.`);
  if (!start || !end) return blocked("Choose the plan dates.");
  if (end < today) return blocked(`This plan ended on ${campusDateLabel(end)}. Extend it to restore access.`);
  if (payment === "pending") return blocked("Officers and students have no access until payment is confirmed.");
  if (start > today) return {text: `Access starts on ${campusDateLabel(start)} and ends after ${campusDateLabel(end)}.`};
  return {text: `Officers and linked students have access until the end of ${campusDateLabel(end)} (IST).`};
}

export default function CampusSubscriptionFields({institution}) {
  const plan = institution?.campusSubscription;
  const today = campusToday();
  const savedTrial = plan?.paymentStatus === "trial";
  const terms = plan && !savedTrial
    ? {planName: plan.plan, amount: plan.amount, start: plan.startDate, end: plan.endDate}
    : {planName: "Campus", amount: "", start: today, end: yearEnd(today)};

  const [payment, setPayment] = useState(plan?.paymentStatus || "pending");
  const [status, setStatus] = useState(plan?.status || "active");
  const [planName, setPlanName] = useState(terms.planName);
  const [amount, setAmount] = useState(terms.amount);
  const [start, setStart] = useState(terms.start);
  const [end, setEnd] = useState(terms.end);
  // A trial is a start date plus a number of 15-day slots, so its end date is always valid.
  const [trialStart, setTrialStart] = useState(savedTrial ? plan.startDate : today);
  const [trialDays, setTrialDays] = useState(savedTrial
    ? Math.round((Date.parse(plan.endDate) - Date.parse(plan.startDate)) / 86400000) + 1
    : TRIAL_SLOT_DAYS);

  const used = institution?.studentSeatsUsed || 0;
  const isTrial = payment === "trial";
  const trialEnd = trialStart ? addCampusDays(trialStart, trialDays - 1) : "";
  // Based on the saved plan, so an active paid plan must be cancelled and saved first.
  const trialBlocked = hasUnexpiredPaidPlan(institution);
  const summary = accessSummary({
    suspended: institution?.status === "suspended", status, payment, today,
    start: isTrial ? trialStart : start, end: isTrial ? trialEnd : end,
  });

  const choosePayment = (value) => {
    setPayment(value);
    if (value === "trial") setStatus("active");
    if (value === "waived" && amount === "") setAmount(0);
  };

  const extendTrial = () => {
    if (!trialEnd || trialEnd < today) {
      setTrialStart(today);
      setTrialDays(TRIAL_SLOT_DAYS);
    } else {
      setTrialDays(trialDays + TRIAL_SLOT_DAYS);
    }
  };

  const renewYear = () => {
    if (end && end >= today) {
      setEnd(yearEnd(addCampusDays(end, 1)));
    } else {
      setStart(today);
      setEnd(yearEnd(today));
    }
  };

  return (
    <div className="space-y-6">
      <fieldset>
        <legend className={headingClass}>Plan</legend>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PLAN_TYPES.map(({value, label, hint}) => (
            <label key={value} className="relative">
              <input type="radio" name="paymentStatus" value={value} checked={payment === value}
                disabled={value === "trial" && trialBlocked} onChange={() => choosePayment(value)}
                className="peer absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-lg opacity-0 disabled:cursor-not-allowed" />
              <span className="pointer-events-none block h-full rounded-lg border border-gray-300 px-3 py-2.5 peer-hover:border-gray-400 peer-checked:border-indigo-600 peer-checked:bg-indigo-50 peer-checked:ring-1 peer-checked:ring-indigo-600 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-500 peer-disabled:border-gray-200 peer-disabled:bg-gray-50 peer-disabled:opacity-60 dark:border-zinc-700 dark:peer-hover:border-zinc-500 dark:peer-checked:border-indigo-400 dark:peer-checked:bg-indigo-500/15 dark:peer-checked:ring-indigo-400 dark:peer-disabled:border-zinc-800 dark:peer-disabled:bg-zinc-900">
                <span className="block text-sm font-semibold text-gray-900 dark:text-white">{label}</span>
                <span className="mt-0.5 block text-xs text-gray-600 dark:text-zinc-400">{hint}</span>
              </span>
            </label>
          ))}
        </div>
        {trialBlocked && (
          <p className={`mt-2 ${hintClass}`}>
            Free trial is unavailable because this campus has a {plan.paymentStatus} plan until {campusDateLabel(plan.endDate)}.
            To start one, set the plan status to Cancelled and save first.
          </p>
        )}

        {isTrial ? (
          <div className="mt-4 grid items-end gap-4 sm:grid-cols-2">
            <input type="hidden" name="plan" value={savedTrial ? plan.plan : "Free trial"} />
            <input type="hidden" name="amount" value="0" />
            <input type="hidden" name="endDate" value={trialEnd} />
            <label className={labelClass}>Trial starts
              <input className={inputClass} type="date" name="startDate" required
                value={trialStart} onChange={(event) => setTrialStart(event.target.value)} />
            </label>
            <div className="flex min-h-10 items-center justify-between gap-3">
              <p className="text-sm text-gray-600 dark:text-zinc-400">
                <span className="block font-semibold text-gray-900 dark:text-white">
                  {trialEnd ? `Ends ${campusDateLabel(trialEnd)}` : "Choose a start date"}
                </span>
                {trialDays} days in total
              </p>
              <button type="button" onClick={extendTrial}
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-800 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900">
                <CalendarPlus className="h-4 w-4" />
                Extend by {TRIAL_SLOT_DAYS} days
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>Plan name
              <input className={inputClass} required maxLength={80} name="plan" pattern=".*\S.*"
                value={planName} onChange={(event) => setPlanName(event.target.value)} placeholder="Campus Pro" />
            </label>
            <label className={labelClass}>Amount in rupees
              <span className="relative block">
                <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-3 flex h-10 items-center text-sm text-gray-500 dark:text-zinc-400">₹</span>
                <input className={`${inputClass} pl-7 tabular-nums`} name="amount" type="number" min="0" step="0.01" required
                  placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} />
              </span>
            </label>
            <label className={labelClass}>Starts
              <input className={inputClass} type="date" name="startDate" required
                value={start} onChange={(event) => setStart(event.target.value)} />
            </label>
            <label className={labelClass}>Ends
              <input className={inputClass} type="date" name="endDate" required min={start}
                value={end} onChange={(event) => setEnd(event.target.value)} />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:col-span-2">
              <p className={hintClass}>This only records the payment. Nothing is charged from here.</p>
              {plan && !savedTrial && (
                <button type="button" onClick={renewYear} className={actionClass}>
                  <CalendarPlus className="h-4 w-4" />
                  Renew for one year
                </button>
              )}
            </div>
          </div>
        )}
      </fieldset>

      <div className="grid gap-4 border-t border-gray-200 pt-5 dark:border-zinc-800 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Student seats
            <input className={`${inputClass} tabular-nums`} name="studentLimit" type="number" required
              min={Math.max(1, used)} max={500000} step={1}
              defaultValue={institution?.studentLimit ?? (institution ? Math.max(1, used) : 500)} />
          </label>
          <p className={`mt-1.5 ${hintClass}`}>
            {used ? `${used} in use, including pending invites` : "None in use yet"}
          </p>
        </div>
        <div>
          <label className={labelClass}>Plan status
            <span className="relative block">
              <select className={`${inputClass} appearance-none pr-9`} name="planStatus" value={status}
                onChange={(event) => setStatus(event.target.value)}>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none absolute bottom-3 right-3 h-4 w-4 text-gray-500 dark:text-zinc-400" />
            </span>
          </label>
        </div>
        <p role="status" className={`rounded-lg px-3 py-2.5 text-sm leading-relaxed sm:col-span-2 ${summary.blocked
          ? "bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
          : "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200"}`}>
          {summary.text}
        </p>
      </div>

      <fieldset className="border-t border-gray-200 pt-5 dark:border-zinc-800">
        <legend className="sr-only">Features</legend>
        <h3 className={headingClass}>Features</h3>
        <p className={`mt-1 ${hintClass}`}>The overview, student directory and settings are always included.</p>
        <div className="mt-3 grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {Object.entries(campusFeatures).map(([key, label]) => (
            <label key={key} className="-mx-2 flex min-h-9 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-gray-800 hover:bg-gray-50 dark:text-zinc-200 dark:hover:bg-zinc-900">
              <input type="checkbox" name="features" value={key}
                className="h-4 w-4 shrink-0 accent-indigo-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
                defaultChecked={plan ? Boolean(plan.features?.includes(key)) : true} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
