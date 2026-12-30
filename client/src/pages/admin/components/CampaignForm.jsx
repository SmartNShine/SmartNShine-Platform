import {useEffect, useState} from "react";
import toast from "react-hot-toast";
import {campaignAPI, getInstitutions} from "@/api/admin.api";
import AdminDialog from "./AdminDialog";
import {headingClass, hintClass, inputClass, labelClass} from "./adminFormStyles";
import {errorText} from "./campaignParts";

/** ISO date to the value a datetime-local input wants, in the admin's own time zone. */
const toLocal = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const toIso = (value) => (value ? new Date(value).toISOString() : null);

const checkClass = "mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500";

/** Create or edit a campaign. The server checks every value again. */
export default function CampaignForm({campaign, limitFields, onClose, onSaved}) {
  const [busy, setBusy] = useState(false);
  const claimed = campaign?.redeemedCount ?? 0;
  const [colleges, setColleges] = useState(null); // null until loaded, false if that failed
  const [collegeId, setCollegeId] = useState(campaign?.institutionId ?? "");
  const [seats, setSeats] = useState(campaign?.maxRedemptions ?? 100);
  const college = colleges && colleges.find(({_id}) => _id === collegeId);

  useEffect(() => {
    getInstitutions().then(({data}) => setColleges(data.institutions)).catch(() => setColleges(false));
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const get = (name) => String(form.get(name) ?? "").trim();
    const body = {
      name: get("name"),
      institutionName: get("institutionName"),
      institutionShortName: get("institutionShortName"),
      logoUrl: get("logoUrl"),
      allowedDomains: get("allowedDomains"),
      durationDays: get("durationDays"),
      maxRedemptions: get("maxRedemptions"),
      startsAt: toIso(get("startsAt")),
      expiresAt: toIso(get("expiresAt")),
      existingPlanPolicy: get("existingPlanPolicy"),
      additionalVerification: form.has("emailCode") ? "email_otp" : "none",
      invitedEmailsOnly: form.has("invitedEmailsOnly"),
      limits: Object.fromEntries(limitFields.map(({key}) => [key, get(`limit-${key}`) || null])),
      // Left out when the list didn't load, so saving can't unlink the college by accident.
      ...(colleges && {institutionId: college ? collegeId : null}),
      ...(campaign ? {applyLimitsToClaimed: form.has("applyLimitsToClaimed")} : {slug: get("slug")}),
    };
    setBusy(true);
    try {
      const {data} = campaign ? await campaignAPI.update(campaign._id, body) : await campaignAPI.create(body);
      toast.success(campaign ? "Campaign saved." : "Campaign created as a draft.");
      onSaved(data.campaign);
    } catch (error) {
      toast.error(errorText(error));
      setBusy(false);
    }
  };

  return (
    <AdminDialog title={campaign ? "Edit campaign" : "New campaign"} subtitle={campaign?.name} busy={busy}
      submitLabel={campaign ? "Save changes" : "Create draft"} onClose={onClose} onSubmit={submit}>
      <div className="space-y-8">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className={`mb-3 ${headingClass}`}>College</legend>
          <label className={`${labelClass} sm:col-span-2`}>Campaign name
            <input name="name" required maxLength={120} defaultValue={campaign?.name} placeholder="SGGS Exclusive Student Offer" className={inputClass} />
          </label>
          <label className={labelClass}>Institution name
            <input name="institutionName" required maxLength={160} defaultValue={campaign?.institutionName} placeholder="SGGS Institute" className={inputClass} />
          </label>
          <label className={labelClass}>Short name
            <input name="institutionShortName" maxLength={40} defaultValue={campaign?.institutionShortName} placeholder="SGGS" className={inputClass} />
          </label>
          <label className={labelClass}>College email domains
            <input name="allowedDomains" required defaultValue={campaign?.allowedDomains.join(", ")} placeholder="sggs.ac.in" className={inputClass} />
            <span className={`mt-1 block font-normal ${hintClass}`}>Matched exactly. Separate several with commas.</span>
          </label>
          <label className={labelClass}>Name in the link
            <input name="slug" required={!campaign} disabled={Boolean(campaign)} maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={campaign?.slug} placeholder="sggs" className={`${inputClass} disabled:opacity-60`} />
            <span className={`mt-1 block font-normal ${hintClass}`}>{campaign ? "Fixed, because links already use it." : "Small letters, numbers and dashes. It can't be changed later."}</span>
          </label>
          <label className={`${labelClass} sm:col-span-2`}>Placement dashboard
            <select value={college ? collegeId : ""} disabled={!colleges} onChange={(event) => setCollegeId(event.target.value)} className={`${inputClass} disabled:opacity-60`}>
              <option value="">{colleges === null ? "Loading colleges…" : colleges ? "Not linked" : "Couldn't load colleges"}</option>
              {(colleges || []).map(({_id, name}) => <option key={_id} value={_id}>{name}</option>)}
            </select>
            <span className={`mt-1 block font-normal ${hintClass}`}>
              {college && college.studentLimit - college.studentSeatsUsed < seats - claimed
                ? `This college has room for ${Math.max(0, college.studentLimit - college.studentSeatsUsed)} more students, fewer than the seats left here. Raise its limit under Campus & TPO Management.`
                : "After claiming, students are asked whether this college's placement officers can see their progress. Add colleges under Campus & TPO Management."}
            </span>
          </label>
          <label className={`${labelClass} sm:col-span-2`}>Logo address
            <input name="logoUrl" type="url" maxLength={500} defaultValue={campaign?.logoUrl} placeholder="https://" className={inputClass} />
            <span className={`mt-1 block font-normal ${hintClass}`}>Only use a logo the college has approved. Without one, the page shows the name.</span>
          </label>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className={`mb-3 ${headingClass}`}>Offer</legend>
          <label className={labelClass}>Seats
            <input name="maxRedemptions" type="number" required min={Math.max(1, claimed)} max={100000} value={seats} onChange={(event) => setSeats(event.target.value)} className={inputClass} />
            {claimed > 0 && <span className={`mt-1 block font-normal ${hintClass}`}>{claimed} already claimed.</span>}
          </label>
          <label className={labelClass}>Length of the Pro trial, in days
            <input name="durationDays" type="number" required min={1} max={1095} defaultValue={campaign?.durationDays ?? 15} className={inputClass} />
            {claimed > 0 && <span className={`mt-1 block font-normal ${hintClass}`}>Changes only affect new claims.</span>}
          </label>
          <label className={labelClass}>Opens
            <input name="startsAt" type="datetime-local" defaultValue={toLocal(campaign?.startsAt)} className={inputClass} />
            <span className={`mt-1 block font-normal ${hintClass}`}>Empty means as soon as it's active.</span>
          </label>
          <label className={labelClass}>Closes
            <input name="expiresAt" type="datetime-local" defaultValue={toLocal(campaign?.expiresAt)} className={inputClass} />
            <span className={`mt-1 block font-normal ${hintClass}`}>Empty means until the seats run out.</span>
          </label>
        </fieldset>

        <fieldset>
          <legend className={headingClass}>Usage limits for each student</legend>
          <p className={`mb-3 mt-1 ${hintClass}`}>Leave a box empty to use the Pro plan's own limit. 0 turns the feature off. If the plan is 28 days or shorter, a monthly limit is the total for the whole plan.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {limitFields.map(({key, label, per, default: fallback, max}) => (
              <label key={key} className={labelClass}>{label}{per ? ` a ${per}` : ""}
                <input name={`limit-${key}`} type="number" min={0} max={max ?? 100000}
                  defaultValue={(campaign ? campaign.limits?.[key] : fallback) ?? ""} placeholder={max === null ? "Unlimited" : `${max}, the Pro limit`} className={inputClass} />
              </label>
            ))}
          </div>
          {claimed > 0 && (
            <label className="mt-4 flex items-start gap-2.5 text-sm text-gray-700 dark:text-zinc-300">
              <input type="checkbox" name="applyLimitsToClaimed" className={checkClass} />
              Also use these limits for the {claimed} {claimed === 1 ? "student" : "students"} who already claimed
            </label>
          )}
        </fieldset>

        <fieldset className="space-y-4">
          <legend className={`mb-3 ${headingClass}`}>Who can claim</legend>
          <label className="flex items-start gap-2.5 text-sm text-gray-700 dark:text-zinc-300">
            <input type="checkbox" name="invitedEmailsOnly" defaultChecked={campaign?.invitedEmailsOnly} className={checkClass} />
            <span>Only students on my email list
              <span className={`block ${hintClass}`}>The shared link then works only for emails you've added under Invitations.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 text-sm text-gray-700 dark:text-zinc-300">
            <input type="checkbox" name="emailCode" defaultChecked={campaign?.additionalVerification === "email_otp"} className={checkClass} />
            <span>Also email a 6-digit code after Google sign-in
              <span className={`block ${hintClass}`}>Checks the mailbox once more. It isn't two-step verification, because the same Google account opens that mailbox.</span>
            </span>
          </label>
          <label className={labelClass}>If the student already has a paid plan
            <select name="existingPlanPolicy" defaultValue={campaign?.existingPlanPolicy ?? "keep_existing"} className={inputClass}>
              <option value="keep_existing">Keep it, and don't use a seat</option>
              <option value="start_after_existing">Give a seat, and start the free plan when theirs ends</option>
            </select>
          </label>
        </fieldset>
      </div>
    </AdminDialog>
  );
}
