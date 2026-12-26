import {useState} from "react";
import {campusDateLabel, campusFeatures, campusToday, addCampusDays, hasUnexpiredPaidPlan, TRIAL_SLOT_DAYS} from "@/utils/campusSubscription";

const inputClass = "mt-1 w-full rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-gray-900 dark:text-white";

function yearEnd(start) {
  const date = new Date(start);
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export default function CampusSubscriptionFields({institution}) {
  const plan = institution?.campusSubscription;
  const today = campusToday();
  const [start, setStart] = useState(plan?.startDate || today);
  const [end, setEnd] = useState(plan?.endDate || yearEnd(today));
  const [payment, setPayment] = useState(plan?.paymentStatus || "pending");
  const [status, setStatus] = useState(plan?.status || "active");
  const [planName, setPlanName] = useState(plan?.plan || "Campus");
  const [amount, setAmount] = useState(plan?.amount ?? "");
  const used = institution?.studentSeatsUsed || 0;
  const isTrial = payment === "trial";
  // Based on the saved plan, so an active paid plan must be cancelled and saved first.
  const trialBlocked = hasUnexpiredPaidPlan(institution);

  // A free trial is ₹0 and runs in whole 15-day slots.
  const startTrial = () => {
    setPayment("trial");
    setStatus("active");
    setPlanName("Free trial");
    setAmount(0);
    setStart(today);
    setEnd(addCampusDays(today, TRIAL_SLOT_DAYS - 1));
  };

  const extendTrial = () => {
    if (end && end >= today) {
      setEnd(addCampusDays(end, TRIAL_SLOT_DAYS));
    } else {
      setStart(today);
      setEnd(addCampusDays(today, TRIAL_SLOT_DAYS - 1));
    }
  };

  const choosePayment = (value) => {
    if (value === "trial") return startTrial();
    setPayment(value);
    if (planName === "Free trial") setPlanName("Campus");
  };

  const extendYear = () => {
    if (end && end >= today) {
      const nextDay = new Date(end);
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      setEnd(yearEnd(nextDay.toISOString().slice(0, 10)));
    } else {
      setStart(today);
      setEnd(yearEnd(today));
    }
  };

  return (
    <fieldset className="space-y-4 border-t border-gray-100 pt-5 text-xs text-gray-700 dark:border-zinc-800 dark:text-zinc-300">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold uppercase tracking-wider">Campus subscription</h3>
        <div className="flex flex-wrap gap-3">
          {isTrial ? (
            <button type="button" onClick={extendTrial}
              className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
              Extend trial by {TRIAL_SLOT_DAYS} days
            </button>
          ) : !trialBlocked && (
            <button type="button" onClick={startTrial}
              className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
              Start {TRIAL_SLOT_DAYS}-day free trial
            </button>
          )}
          {plan && !isTrial && (
            <button type="button" onClick={extendYear}
              className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
              Renew for one year
            </button>
          )}
        </div>
      </div>
      {trialBlocked && (
        <p className="leading-relaxed text-gray-500 dark:text-zinc-400">
          This campus has a paid plan through {campusDateLabel(plan.endDate)}. To start a free trial, set the
          subscription status to Cancelled and save first.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Plan name *
          <input className={inputClass} required maxLength={80} name="plan" pattern=".*\S.*"
            value={planName} onChange={(event) => setPlanName(event.target.value)} placeholder="Campus Pro" />
        </label>
        <label>Student seat limit *
          <input className={inputClass} name="studentLimit" type="number" required
            min={Math.max(1, used)} max={500000} step={1}
            defaultValue={institution?.studentLimit ?? (institution ? Math.max(1, used) : 500)} />
        </label>
        <label>Amount (₹ INR) *
          <input className={inputClass} name="amount" type="number" min="0" max={isTrial ? 0 : undefined}
            step="0.01" required readOnly={isTrial}
            placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <label>Payment status
          <select className={inputClass} name="paymentStatus" value={payment}
            onChange={(event) => choosePayment(event.target.value)}>
            <option value="pending">Pending</option>
            <option value="paid">Paid</option>
            <option value="waived">Waived</option>
            <option value="trial" disabled={trialBlocked}>Free trial</option>
          </select>
        </label>
        <label>Start date *
          <input className={inputClass} type="date" name="startDate" required
            value={start} onChange={(event) => setStart(event.target.value)} />
        </label>
        <label>Expiry date *
          <input className={inputClass} type="date" name="endDate" required min={start}
            readOnly={isTrial} value={end} onChange={(event) => setEnd(event.target.value)} />
        </label>
        <label>Subscription status
          <select className={inputClass} name="planStatus" value={status}
            onChange={(event) => setStatus(event.target.value)}>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
        <p className="self-end pb-1 leading-relaxed text-gray-500 dark:text-zinc-400">
          {used} seats in use, including pending invites. Access runs through the expiry date in IST.
        </p>
      </div>
      <div>
        <h4 className="font-semibold">Optional features</h4>
        <p className="mt-1 text-gray-500 dark:text-zinc-400">Every plan includes the overview, student directory and settings.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {Object.entries(campusFeatures).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2">
              <input type="checkbox" name="features" value={key} className="accent-indigo-600"
                defaultChecked={plan ? Boolean(plan.features?.includes(key)) : true} />
              {label}
            </label>
          ))}
        </div>
      </div>
      <p role="status" className="rounded-xl bg-gray-50 p-3 leading-relaxed dark:bg-zinc-900">
        {institution?.status === "suspended" ? "The campus remains suspended until reactivated."
          : status !== "active" ? "This status blocks campus access."
          : payment === "pending" ? "Pending payment blocks access for all campus officers."
          : start > today ? "Access will start on the selected date."
          : isTrial && end < today ? "This free trial has ended. Extend it to restore access."
          : isTrial ? `Free trial: officers and linked students have access through ${end} (IST). Extend in ${TRIAL_SLOT_DAYS}-day slots, or switch to Paid to convert.`
          : end < today ? "This subscription has expired. Renew it to restore access."
          : "All campus officers will share this subscription."}
        {" "}Confirm the payment status before saving. No payment is collected here.
      </p>
    </fieldset>
  );
}
