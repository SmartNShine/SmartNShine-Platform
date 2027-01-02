import {useCallback, useEffect, useRef, useState} from "react";
import {Tag} from "lucide-react";
import toast from "react-hot-toast";
import {saleAPI} from "@/api/admin.api";
import {SaleBannerStrip} from "@/components/common/SaleBanner";
import {DEFAULT_SALE_THEME, SALE_THEMES} from "@/components/common/saleThemes";
import {fromLocalInput, toLocalInput} from "@/utils/localDateTime";
import {formatRupees, percentOff} from "@/utils/planPrice";
import AdminDialog from "./components/AdminDialog";
import {headingClass, hintClass, inputClass, labelClass} from "./components/adminFormStyles";
import {buttonClass, errorText, panelClass, Pill} from "./components/campaignParts";

const PLANS = [
  {field: "proMonthlyPrice", regular: "proMonthly", tier: "pro", name: "Pro", length: "1 month"},
  {field: "oneTimePrice", regular: "oneTime", tier: "one-time", name: "21-day pass", length: "One resume, 21 days"},
];

/** Wording and colour only. Prices and dates are always the admin's own choice. */
const PRESETS = [
  {name: "New Year", title: "New Year offer", badgeText: "Limited time", theme: "new-year"},
  {name: "Republic Day", title: "Republic Day offer", badgeText: "Limited time", theme: "rakhi-festive"},
  {name: "Raksha Bandhan", title: "Raksha Bandhan offer", badgeText: "Limited time", theme: "crimson-festive"},
  {name: "Placement season", title: "Placement season offer", badgeText: "Limited time", theme: "vibrant-indigo"},
];

const STATES = {live: "Live", scheduled: "Scheduled", ended: "Ended", off: "Off"};
const primaryClass =
  "inline-flex h-10 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 " +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-50";

const formatMoment = (value) =>
  new Date(value).toLocaleString("en-IN", {day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit"});

const toForm = (sale) => ({
  title: sale.title,
  badgeText: sale.badgeText,
  ctaText: sale.ctaText,
  theme: SALE_THEMES[sale.theme] ? sale.theme : DEFAULT_SALE_THEME,
  proMonthlyPrice: String(sale.proMonthlyPrice ?? ""),
  oneTimePrice: String(sale.oneTimePrice ?? ""),
  startDate: toLocalInput(sale.startDate),
  endDate: toLocalInput(sale.endDate),
});

const toBody = (form, enabled) => ({
  ...form,
  enabled,
  proMonthlyPrice: form.proMonthlyPrice === "" ? null : Number(form.proMonthlyPrice),
  oneTimePrice: form.oneTimePrice === "" ? null : Number(form.oneTimePrice),
  startDate: fromLocalInput(form.startDate),
  endDate: fromLocalInput(form.endDate),
});

function statusText({state, startDate, endDate}) {
  if (state === "live") return `Customers get the sale prices until ${formatMoment(endDate)}. Regular prices then return by themselves.`;
  if (state === "scheduled") return `Starts by itself on ${formatMoment(startDate)} and ends on ${formatMoment(endDate)}. Until then, customers pay the regular prices.`;
  if (state === "ended") return `The last sale ended on ${formatMoment(endDate)}. Customers pay the regular prices.`;
  return "No sale is running. Customers pay the regular prices.";
}

export default function PricingSale() {
  const [data, setData] = useState(null); // null while loading, false if that failed
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [dialog, setDialog] = useState(null); // "publish" or "end"
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);

  const show = useCallback((result) => {
    setData(result);
    setForm(toForm(result.sale));
    setErrors({});
  }, []);
  const load = useCallback(() => {
    setData(null);
    saleAPI.get().then((response) => show(response.data)).catch(() => setData(false));
  }, [show]);
  useEffect(load, [load]);

  if (!data) {
    return (
      <div className="py-16 text-center text-sm text-gray-500 dark:text-zinc-400" role="status">
        {data === null ? "Loading prices…" : (
          <>
            <p className="mb-3">Couldn&apos;t load the prices.</p>
            <button type="button" onClick={load} className={buttonClass}>Try again</button>
          </>
        )}
      </div>
    );
  }

  const {sale, regularPrices} = data;
  const running = sale.state === "live" || sale.state === "scheduled";
  const changed = JSON.stringify(form) !== JSON.stringify(toForm(sale));
  const startsLater = Boolean(form.startDate) && new Date(form.startDate) > new Date();
  const plans = PLANS.map((plan) => {
    const regularPrice = regularPrices[plan.regular];
    const price = Number(form[plan.field]);
    const onSale = form[plan.field] !== "" && Number.isInteger(price) && price >= 1 && price < regularPrice;
    return {...plan, regularPrice, price: onSale ? price : regularPrice, onSale};
  });
  const offers = plans.filter(({onSale}) => onSale);
  const preview = {...form, title: form.title || "Your title", ctaText: form.ctaText || "Button", endDate: fromLocalInput(form.endDate), offers};
  const previewEnded = Boolean(form.endDate) && new Date(form.endDate) <= new Date();
  const showBanner = offers.length > 0 && !previewEnded;

  const set = (fields) => {
    setForm((current) => ({...current, ...fields}));
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !(field in fields))));
  };
  const endIn = (days) => {
    const end = startsLater ? new Date(form.startDate) : new Date();
    end.setDate(end.getDate() + days);
    end.setHours(23, 59, 0, 0);
    set({endDate: toLocalInput(end)});
  };

  const run = async (request, message) => {
    setBusy(true);
    try {
      const response = await request();
      show(response.data);
      toast.success(message(response.data.sale.state));
    } catch (error) {
      setErrors(error.response?.data?.errors ?? {});
      toast.error(errorText(error));
    } finally {
      setBusy(false);
      setDialog(null);
    }
  };
  const save = (enabled) => run(() => saleAPI.save(toBody(form, enabled)), (state) =>
    ({live: "The sale is live.", scheduled: "The sale is scheduled."})[state] ?? "Draft saved.");
  const saveDraft = () => formRef.current.reportValidity() && save(false);
  const publish = (event) => {
    event.preventDefault();
    if (offers.length) setDialog("publish");
    else setErrors({proMonthlyPrice: "Enter a sale price for at least one plan."});
  };

  const field = (name) => ({
    name,
    value: form[name],
    onChange: (event) => set({[name]: event.target.value}),
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
    className: `${inputClass} ${errors[name] ? "border-rose-500 dark:border-rose-500" : ""}`,
  });
  const problem = (name) => errors[name] && (
    <span id={`${name}-error`} role="alert" className="mt-1 block text-xs font-normal text-rose-700 dark:text-rose-400">{errors[name]}</span>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-2xl">
            <Tag className="h-6 w-6 text-rose-500" /> Pricing and sale <Pill label={STATES[sale.state]} />
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-600 dark:text-zinc-400">{statusText(sale)}</p>
        </div>
        {running && (
          <button type="button" disabled={busy} onClick={() => setDialog("end")}
            className="h-10 shrink-0 self-start rounded-lg border border-rose-300 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 disabled:opacity-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40">
            {sale.state === "live" ? "End sale now" : "Unschedule"}
          </button>
        )}
      </div>

      {/* At full width, because that is how visitors on a computer see it. */}
      {showBanner && (
        <section aria-label="Banner on a computer" className="hidden lg:block">
          <p className={`mb-1.5 ${hintClass}`}>{sale.state === "live" && !changed ? "On your site now" : "Preview on a computer"}</p>
          <div inert="" className="sale-banner-preview isolate overflow-hidden rounded-lg pb-10">
            <SaleBannerStrip sale={preview} blendIntoPage />
          </div>
        </section>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        <form ref={formRef} onSubmit={publish} className="space-y-6">
          <section className={panelClass}>
            <h2 className={headingClass}>Sale prices</h2>
            <p className={`mt-1 ${hintClass}`}>Leave a box empty to keep that plan at its regular price.</p>
            <div className="mt-4 divide-y divide-gray-200 dark:divide-zinc-800">
              {plans.map(({field: name, name: plan, length, regularPrice, price, onSale}) => (
                <div key={name} className="grid grid-cols-2 items-start gap-x-4 gap-y-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_110px_170px_80px]">
                  <div>
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">{plan}</p>
                    <p className={hintClass}>{length}</p>
                  </div>
                  <div className="text-right sm:text-left">
                    <p className={hintClass}>Regular</p>
                    <p className="mt-1.5 text-sm font-medium leading-10 tabular-nums text-gray-900 dark:text-white">{formatRupees(regularPrice)}</p>
                  </div>
                  <label className="block">
                    <span className={`block ${hintClass}`}>Sale price</span>
                    <span className="relative block">
                      <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-3 text-sm leading-10 text-gray-500 dark:text-zinc-400">₹</span>
                      <input {...field(name)} type="number" inputMode="numeric" min={1} max={regularPrice - 1} step={1} placeholder={String(regularPrice)}
                        aria-label={`${plan} sale price in rupees`} className={`${field(name).className} pl-7 tabular-nums`} />
                    </span>
                    {problem(name)}
                  </label>
                  <div className="text-right">
                    <p className={hintClass}>Discount</p>
                    <p className={`mt-1.5 text-sm font-semibold leading-10 tabular-nums ${onSale ? "text-emerald-700 dark:text-emerald-400" : "text-gray-500 dark:text-zinc-400"}`}>
                      {onSale ? `${percentOff(price, regularPrice)}% off` : "None"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className={panelClass}>
            <h2 className={headingClass}>Dates</h2>
            <p className={`mt-1 ${hintClass}`}>Times are in your time zone, {Intl.DateTimeFormat().resolvedOptions().timeZone.replace("Calcutta", "Kolkata")}.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>Starts
                <input {...field("startDate")} type="datetime-local" />
                {problem("startDate") || <span className={`mt-1 block font-normal ${hintClass}`}>Empty means as soon as you start it.</span>}
              </label>
              <div>
                <label className={labelClass}>Ends
                  <input {...field("endDate")} type="datetime-local" required min={toLocalInput(new Date())} />
                  {problem("endDate")}
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {[1, 3, 7].map((days) => (
                    <button key={days} type="button" onClick={() => endIn(days)} className={`${buttonClass} h-8 px-2.5 text-xs`}>
                      {days === 1 ? "1 day" : `${days} days`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className={panelClass}>
            <h2 className={headingClass}>Banner</h2>
            <p className={`mt-1 ${hintClass}`}>Shown at the top of the home page, pricing page and other public pages. Prices and the countdown are added for you.</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className={hintClass}>Start from</span>
              {PRESETS.map(({name, ...wording}) => (
                <button key={name} type="button" onClick={() => set({...wording, ctaText: "See the offer"})} className={`${buttonClass} h-8 px-2.5 text-xs`}>{name}</button>
              ))}
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className={`${labelClass} sm:col-span-2`}>Title
                <input {...field("title")} required maxLength={60} placeholder="New Year offer" />
                {problem("title")}
              </label>
              <label className={labelClass}>Label
                <input {...field("badgeText")} maxLength={24} placeholder="Limited time" />
                {problem("badgeText") || <span className={`mt-1 block font-normal ${hintClass}`}>Optional. Hidden on phones.</span>}
              </label>
              <label className={labelClass}>Button text
                <input {...field("ctaText")} required maxLength={24} placeholder="See the offer" />
                {problem("ctaText") || <span className={`mt-1 block font-normal ${hintClass}`}>Opens the pricing page.</span>}
              </label>
            </div>
            <fieldset className="mt-4">
              <legend className={labelClass}>Colour</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {Object.entries(SALE_THEMES).map(([key, {label, banner}]) => (
                  <label key={key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 py-1.5 pl-1.5 pr-3 text-sm text-gray-700 has-[:checked]:border-indigo-500 has-[:checked]:bg-indigo-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-500/40 dark:border-zinc-700 dark:text-zinc-200 dark:has-[:checked]:border-indigo-500 dark:has-[:checked]:bg-indigo-950/40">
                    <input type="radio" name="theme" value={key} checked={form.theme === key} onChange={() => set({theme: key})} className="sr-only" />
                    <span aria-hidden="true" className={`h-6 w-10 rounded-md ${banner}`} />
                    {label}
                  </label>
                ))}
              </div>
              {problem("theme")}
            </fieldset>
          </section>

          {(changed || !running) && (
            <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
              {changed && <p className="mr-auto pl-2 text-sm text-gray-600 dark:text-zinc-400">You have unsaved changes.</p>}
              {changed && <button type="button" disabled={busy} onClick={() => show(data)} className={`${buttonClass} h-10`}>Discard</button>}
              {!running && changed && <button type="button" disabled={busy} onClick={saveDraft} className={`${buttonClass} h-10`}>Save draft</button>}
              <button type="submit" disabled={busy} className={primaryClass}>
                {running ? "Save changes" : startsLater ? "Schedule sale" : "Start sale"}
              </button>
            </div>
          )}
        </form>

        <aside aria-label="Preview" className={`${panelClass} space-y-5 xl:sticky xl:top-20`}>
          <div>
            <h2 className={headingClass}>Preview</h2>
            <p className={`mt-1 ${hintClass}`}>See how your colours and offer text look on the site.</p>
          </div>
          {showBanner ? (
            <div>
              <p className={`mb-1.5 ${hintClass}`}>On a phone</p>
              <div inert="" className="sale-banner-preview isolate overflow-hidden rounded-lg pb-7">
                <SaleBannerStrip sale={preview} compact blendIntoPage />
              </div>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500 dark:border-zinc-700 dark:text-zinc-400">
              {offers.length ? "Choose an end in the future to see the banner." : "Enter a sale price to see the banner."}
            </p>
          )}
          <div>
            <p className={`mb-1.5 ${hintClass}`}>Price at checkout during the sale</p>
            <dl className="divide-y divide-gray-200 rounded-lg border border-gray-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
              {plans.map(({field: name, name: plan, price, regularPrice, onSale}) => (
                <div key={name} className="flex items-baseline justify-between gap-3 px-4 py-3">
                  <dt className="text-gray-700 dark:text-zinc-300">{plan}</dt>
                  <dd className="tabular-nums">
                    {onSale && <s className="mr-2 text-gray-500 dark:text-zinc-400">{formatRupees(regularPrice)}</s>}
                    <span className="font-semibold text-gray-900 dark:text-white">{formatRupees(price)}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </aside>
      </div>

      {dialog === "publish" && (
        <AdminDialog size="sm" busy={busy} onClose={() => setDialog(null)}
          title={running ? "Save changes to this sale?" : startsLater ? "Schedule this sale?" : "Start this sale now?"}
          submitLabel={running ? "Save changes" : startsLater ? "Schedule sale" : "Start sale"}
          onSubmit={(event) => {
            event.preventDefault();
            save(true);
          }}>
          <dl className="space-y-3 text-sm">
            {[
              ...plans.map(({name, price, regularPrice, onSale}) => [name, onSale
                ? `${formatRupees(regularPrice)} to ${formatRupees(price)} (${percentOff(price, regularPrice)}% off)`
                : `Stays ${formatRupees(regularPrice)}`]),
              ["Starts", startsLater ? formatMoment(form.startDate) : "Now"],
              ["Ends", formatMoment(form.endDate)],
            ].map(([term, detail]) => (
              <div key={term} className="flex justify-between gap-4">
                <dt className="text-gray-600 dark:text-zinc-400">{term}</dt>
                <dd className="text-right font-medium">{detail}</dd>
              </div>
            ))}
          </dl>
        </AdminDialog>
      )}
      {dialog === "end" && (
        <AdminDialog size="sm" busy={busy} busyLabel="Ending…" onClose={() => setDialog(null)}
          title={sale.state === "live" ? "End the sale now?" : "Unschedule this sale?"}
          submitLabel={sale.state === "live" ? "End sale" : "Unschedule"}
          onSubmit={(event) => {
            event.preventDefault();
            run(saleAPI.end, () => "The sale is off. Regular prices apply.");
          }}>
          <p className="text-sm text-gray-700 dark:text-zinc-300">
            The banner disappears and new orders use the regular prices. People who already bought keep their plans. Your sale details stay here, so you can start it again.
          </p>
        </AdminDialog>
      )}
    </div>
  );
}
