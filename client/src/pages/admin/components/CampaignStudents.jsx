import {useCallback, useState} from "react";
import {Download} from "lucide-react";
import {Link} from "react-router-dom";
import toast from "react-hot-toast";
import {campaignAPI} from "@/api/admin.api";
import AdminDialog from "./AdminDialog";
import {hintClass, inputClass, labelClass} from "./adminFormStyles";
import CampaignTable, {usePagedRows} from "./CampaignTable";
import {buttonClass, dangerClass, errorText, formatDay, Pill} from "./campaignParts";

const STATES = {active: "Running", waiting: "Waiting", ended: "Ended", revoked: "Removed"};
const SHARING = {accepted: "Shares progress", declined: "Said no to sharing"};

export default function CampaignStudents({campaign, running, onChanged}) {
  const [dialog, setDialog] = useState(null); // {type: "extend" | "remove-all", row}
  const [busy, setBusy] = useState(false);
  const fetchPage = useCallback((params) => campaignAPI.redemptions(campaign._id, params), [campaign._id]);
  const table = usePagedRows(fetchPage);

  /** Run one change, say how it went, and refresh the lists. */
  const act = async (request, message) => {
    setBusy(true);
    try {
      const {data} = await request();
      toast.success(message(data));
      setDialog(null);
      table.reload();
      onChanged();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const remove = (row) => {
    if (!window.confirm(`Remove the college plan of ${row.email}? They go back to the free plan now. Their resumes stay, and the seat stays used.`)) return;
    act(() => campaignAPI.revokeAccess(campaign._id, row._id), () => "Plan removed.");
  };

  const exportCsv = async () => {
    try {
      const {data} = await campaignAPI.exportRedemptions(campaign._id);
      const url = URL.createObjectURL(data);
      Object.assign(document.createElement("a"), {href: url, download: `${campaign.slug}-students.csv`}).click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Couldn't export the list. Please try again.");
    }
  };

  return (
    <div className="space-y-5">
      <CampaignTable table={table} searchLabel="Search by name or email" empty="Nobody has claimed yet." columns={["Seat", "Student", "Claimed", "Plan ends", "Status", ""]}
        renderRow={(row) => (
          <tr key={row._id}>
            <td className="px-4 py-3 tabular-nums">{row.seatNumber}</td>
            <td className="min-w-[13rem] px-4 py-3">
              <Link to={`/admin/users/${row.userId}`} className="font-medium text-gray-900 hover:underline dark:text-white">{row.name || "No name"}</Link>
              <span className="block text-xs text-gray-500 [overflow-wrap:anywhere] dark:text-zinc-400">{row.email}</span>
            </td>
            <td className="whitespace-nowrap px-4 py-3">{formatDay(row.redeemedAt)}</td>
            <td className="whitespace-nowrap px-4 py-3">{formatDay(row.planEndsAt)}</td>
            <td className="px-4 py-3">
              <Pill label={STATES[row.state]} />
              {campaign.institutionId && <span className="mt-1 block text-xs text-gray-500 dark:text-zinc-400">{SHARING[row.sharing] ?? "Hasn't answered"}</span>}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right">
              {row.state !== "revoked" && (
                <span className="inline-flex gap-4">
                  <button type="button" disabled={busy} onClick={() => setDialog({type: "extend", row})} className="text-sm font-medium text-indigo-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:text-indigo-400">Add days</button>
                  <button type="button" disabled={busy} onClick={() => remove(row)} className={dangerClass}>Remove</button>
                </span>
              )}
            </td>
          </tr>
        )}>
        <button type="button" onClick={exportCsv} className={buttonClass}><Download className="h-4 w-4" />Export CSV</button>
      </CampaignTable>
      {running > 0 && (
        <button type="button" onClick={() => setDialog({type: "remove-all"})} className={dangerClass}>Remove the plan of every student in this campaign</button>
      )}

      {dialog?.type === "extend" && (
        <AdminDialog title="Add days" subtitle={dialog.row.email} size="sm" busy={busy} submitLabel="Add days" onClose={() => setDialog(null)}
          onSubmit={(event) => {
            event.preventDefault();
            const days = Number(new FormData(event.currentTarget).get("days"));
            act(() => campaignAPI.extendAccess(campaign._id, dialog.row._id, days), (data) => `Plan now ends ${formatDay(data.endDate)}.`);
          }}>
          <label className={labelClass}>Extra days
            <input name="days" type="number" required min={1} max={365} defaultValue={15} className={inputClass} />
            <span className={`mt-1 block font-normal ${hintClass}`}>A plan that has already ended starts again from today.</span>
          </label>
        </AdminDialog>
      )}
      {dialog?.type === "remove-all" && (
        <AdminDialog title="Remove every student's plan" size="sm" busy={busy} busyLabel="Removing…" submitLabel="Remove all plans" onClose={() => setDialog(null)}
          onSubmit={(event) => {
            event.preventDefault();
            const confirm = String(new FormData(event.currentTarget).get("confirm")).trim();
            act(() => campaignAPI.revokeAllAccess(campaign._id, confirm), (data) => `Removed ${data.revoked} ${data.revoked === 1 ? "plan" : "plans"}.`);
          }}>
          <p className="mb-5 text-sm leading-relaxed text-gray-700 dark:text-zinc-300">All students in this campaign go back to the free plan now. This can't be undone. To only stop new claims, end the campaign instead.</p>
          <label className={labelClass}>Type {campaign.slug} to confirm
            <input name="confirm" required autoComplete="off" className={inputClass} />
          </label>
        </AdminDialog>
      )}
    </div>
  );
}
