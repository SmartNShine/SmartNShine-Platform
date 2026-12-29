import {useCallback, useEffect, useState} from "react";
import {Pause, Pencil, Play, Square} from "lucide-react";
import toast from "react-hot-toast";
import {campaignAPI} from "@/api/admin.api";
import CampaignForm from "./CampaignForm";
import CampaignInvitations from "./CampaignInvitations";
import CampaignStudents from "./CampaignStudents";
import {buttonClass, campaignState, errorText, formatDay, panelClass, SeatBar, StatusPill} from "./campaignParts";

const REASONS = {
  personal_account: "Personal Google account", wrong_domain: "Another college or company", auth_cancelled: "Cancelled at Google",
  auth_failed: "Google sign-in failed", email_unverified: "Email not verified by Google", already_redeemed: "Already claimed",
  existing_plan: "Already has a paid plan", seats_full: "No seats left", not_invited: "Not on the email list",
  email_mismatch: "Used someone else's invitation", account_conflict: "Linked to another Google account",
  account_blocked: "Account disabled", staff_account: "Staff account", invitation_revoked: "Link was replaced",
  invitation_expired: "Link expired", campaign_paused: "Campaign paused", campaign_expired: "Campaign ended",
};

const Fact = ({label, value, note}) => (
  <div>
    <dt className="text-sm text-gray-500 dark:text-zinc-400">{label}</dt>
    <dd className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-white">{value}</dd>
    {note && <dd className="mt-0.5 text-xs text-gray-500 dark:text-zinc-400">{note}</dd>}
  </div>
);

function planEnds({firstEndsAt, lastEndsAt}) {
  if (!firstEndsAt) return "None yet";
  const [first, last] = [formatDay(firstEndsAt), formatDay(lastEndsAt)];
  return first === last ? `Ending ${first}` : `Ending from ${first} to ${last}`;
}

export default function CampaignDetail({id, onChanged}) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("invitations");

  const load = useCallback(async () => {
    try {
      const response = await campaignAPI.detail(id);
      setData(response.data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);
  const changed = () => {
    load();
    onChanged();
  };

  const setStatus = async (status, question) => {
    if (question && !window.confirm(question)) return;
    setBusy(true);
    try {
      await campaignAPI.setStatus(id, status);
      toast.success({active: "Campaign is open.", paused: "Campaign paused.", expired: "Campaign ended."}[status]);
      changed();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return (
      <div className={`${panelClass} text-center text-sm text-gray-500 dark:text-zinc-400`}>
        {failed ? <button type="button" onClick={load} className={buttonClass}>Couldn't load. Try again</button> : "Loading…"}
      </div>
    );
  }
  const {campaign, stats, limitFields} = data;
  const {status} = campaign;

  return (
    <div className="min-w-0 space-y-6">
      <section className={panelClass}>
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
          <div className="min-w-0">
            <h2 className="flex flex-wrap items-center gap-2.5 text-lg font-bold text-gray-900 [overflow-wrap:anywhere] dark:text-white">{campaign.name} <StatusPill campaign={campaign} /></h2>
            <p className="mt-1 text-sm text-gray-500 [overflow-wrap:anywhere] dark:text-zinc-400">
              {campaign.institutionName}, {campaign.allowedDomains.map((domain) => `@${domain}`).join(", ")}. {campaign.durationDays} days of Pro.
              {campaign.startsAt && ` Opens ${formatDay(campaign.startsAt)}.`}{campaign.expiresAt && ` Closes ${formatDay(campaign.expiresAt)}.`}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {status !== "active" && <button type="button" disabled={busy} onClick={() => setStatus("active")} className={buttonClass}><Play className="h-4 w-4" />{status === "draft" ? "Activate" : "Open again"}</button>}
            {status === "active" && <button type="button" disabled={busy} onClick={() => setStatus("paused")} className={buttonClass}><Pause className="h-4 w-4" />Pause</button>}
            {["active", "paused"].includes(status) && (
              <button type="button" disabled={busy} className={buttonClass}
                onClick={() => setStatus("expired", "End this campaign? Nobody new can claim. Students who already claimed keep their plan.")}>
                <Square className="h-4 w-4" />End
              </button>
            )}
            <button type="button" onClick={() => setEditing(true)} className={buttonClass}><Pencil className="h-4 w-4" />Edit</button>
          </div>
        </div>

        <SeatBar claimed={stats.claimed} seats={stats.seats} className="mt-6 max-w-xl" />
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
          <Fact label="Google sign-ins" value={stats.signIns.started} note={`${stats.signIns.succeeded} accepted, ${stats.signIns.failed} refused`} />
          <Fact label="Sign-ins that claimed" value={stats.conversion === null ? "—" : `${Math.round(stats.conversion * 100)}%`} note={`${stats.claimed} ${stats.claimed === 1 ? "seat" : "seats"} claimed`} />
          <Fact label="Plans running" value={stats.plans.running}
            note={planEnds(stats.plans)} />
          <Fact label="Working links" value={stats.invitations.working} note={`${stats.invitations.expired} expired, ${stats.invitations.revoked} revoked`} />
        </dl>
        {stats.refusals.length > 0 && (
          <div className="mt-6 border-t border-gray-200 pt-5 dark:border-zinc-800">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Why students were refused</h3>
            <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600 dark:text-zinc-300">
              {stats.refusals.map(({reason, count}) => <li key={reason}>{REASONS[reason] || reason}: <span className="tabular-nums">{count}</span></li>)}
            </ul>
          </div>
        )}
      </section>

      <section className={panelClass}>
        <div role="tablist" aria-label="Campaign records" className="-mx-1 mb-5 flex gap-1 border-b border-gray-200 dark:border-zinc-800">
          {[["invitations", "Invitations"], ["students", `Students (${stats.claimed})`]].map(([key, label]) => (
            <button key={key} type="button" role="tab" id={`campaign-tab-${key}`} aria-controls="campaign-panel" aria-selected={tab === key} onClick={() => setTab(key)}
              className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500 ${
                tab === key ? "border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300" : "border-transparent text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white"
              }`}>
              {label}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="campaign-panel" aria-labelledby={`campaign-tab-${tab}`}>
          {tab === "invitations"
            ? <CampaignInvitations campaign={campaign} open={campaignState(campaign) === "Active"} onChanged={changed} />
            : <CampaignStudents campaign={campaign} running={stats.plans.running} onChanged={changed} />}
        </div>
      </section>

      {editing && (
        <CampaignForm campaign={campaign} limitFields={limitFields} onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            changed();
          }} />
      )}
    </div>
  );
}
