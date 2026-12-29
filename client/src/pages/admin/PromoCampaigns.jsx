import {useCallback, useEffect, useState} from "react";
import {Plus, Ticket} from "lucide-react";
import toast from "react-hot-toast";
import {campaignAPI} from "@/api/admin.api";
import CampaignDetail from "./components/CampaignDetail";
import CampaignForm from "./components/CampaignForm";
import {formatDay, SeatBar, StatusPill} from "./components/campaignParts";

export default function PromoCampaigns() {
  const [campaigns, setCampaigns] = useState(null);
  const [limitFields, setLimitFields] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const {data} = await campaignAPI.list();
      setCampaigns(data.campaigns);
      setLimitFields(data.limitFields);
      setSelectedId((current) => current ?? data.campaigns[0]?._id ?? null);
    } catch (error) {
      setCampaigns((current) => current ?? []);
      toast.error(error.response?.data?.message || "Couldn't load campaigns.");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-2xl">
            <Ticket className="h-6 w-6 text-amber-500" /> Promotional campaigns
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-zinc-400">Give students of a college the Pro plan for free, with a limit on seats and usage.</p>
        </div>
        <button type="button" onClick={() => setCreating(true)} disabled={!limitFields.length}
          className="flex h-10 items-center gap-2 self-start rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-50">
          <Plus className="h-4 w-4" /> New campaign
        </button>
      </div>

      {!campaigns && <p role="status" className="py-16 text-center text-sm text-gray-500 dark:text-zinc-400">Loading campaigns…</p>}
      {campaigns?.length === 0 && (
        <div className="rounded-2xl border border-dashed border-gray-300 px-6 py-16 text-center dark:border-zinc-700">
          <p className="font-semibold text-gray-900 dark:text-white">No campaigns yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-gray-500 dark:text-zinc-400">Create one, activate it, then make an invitation link to send to the college.</p>
        </div>
      )}
      {campaigns?.length > 0 && (
        <div className="grid items-start gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
          <nav aria-label="Campaigns" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
            {campaigns.map((campaign) => {
              const selected = campaign._id === selectedId;
              return (
                <button key={campaign._id} type="button" aria-current={selected || undefined} onClick={() => setSelectedId(campaign._id)}
                  className={`min-w-0 rounded-xl border p-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                    selected ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40" : "border-gray-200 bg-white hover:border-gray-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
                  }`}>
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 font-semibold text-gray-900 [overflow-wrap:anywhere] dark:text-white">{campaign.name}</span>
                    <StatusPill campaign={campaign} />
                  </span>
                  <span className="mt-1 block text-sm text-gray-500 dark:text-zinc-400">{campaign.institutionName}</span>
                  <SeatBar claimed={campaign.redeemedCount} seats={campaign.maxRedemptions} className="mt-3" />
                  {campaign.expiresAt && <span className="mt-2 block text-xs text-gray-500 dark:text-zinc-400">Closes {formatDay(campaign.expiresAt)}</span>}
                </button>
              );
            })}
          </nav>
          {selectedId && <CampaignDetail key={selectedId} id={selectedId} onChanged={load} />}
        </div>
      )}

      {creating && (
        <CampaignForm limitFields={limitFields} onClose={() => setCreating(false)}
          onSaved={(campaign) => {
            setCreating(false);
            setSelectedId(campaign._id);
            load();
          }} />
      )}
    </div>
  );
}
