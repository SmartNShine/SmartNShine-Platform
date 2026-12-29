import {useCallback, useState} from "react";
import {Check, Copy, Download, Link2, Mail} from "lucide-react";
import toast from "react-hot-toast";
import {campaignAPI} from "@/api/admin.api";
import AdminDialog from "./AdminDialog";
import {hintClass, inputClass, labelClass} from "./adminFormStyles";
import CampaignTable, {usePagedRows} from "./CampaignTable";
import {buttonClass, dangerClass, errorText, formatDay, Pill} from "./campaignParts";

const STATES = {working: "Working", revoked: "Revoked", expired: "Expired", claimed: "Claimed"};

const saveFile = (name, text) => {
  const url = URL.createObjectURL(new Blob([text], {type: "text/csv"}));
  const link = Object.assign(document.createElement("a"), {href: url, download: name});
  link.click();
  URL.revokeObjectURL(url);
};

/** A link is stored only as a hash, so this is the one moment it can be copied. */
function NewLink({link, note, onDone}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      toast.error("Copying was blocked. Select the link and copy it yourself.");
    }
  };
  return (
    <div role="status" className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40">
      <p className="text-sm font-semibold text-gray-900 dark:text-white">Copy this link now. It won't be shown again.</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input readOnly aria-label="Invitation link" value={link} onFocus={(event) => event.target.select()} className={`${inputClass} !mt-0 font-mono`} />
        <button type="button" onClick={copy} className={`${buttonClass} !h-10 shrink-0 bg-white dark:bg-zinc-900`}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? "Copied" : "Copy link"}
        </button>
      </div>
      <p className={hintClass}>{note} <button type="button" onClick={onDone} className="font-medium underline">Hide it</button></p>
    </div>
  );
}

function InviteDialog({campaign, onClose, onDone}) {
  const [emails, setEmails] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const readFile = async (event) => {
    const [file] = event.target.files;
    event.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return toast.error("That file is over 2 MB. Split it into smaller ones.");
    const text = await file.text();
    setEmails((current) => (current.trim() ? `${current.trim()}\n${text}` : text));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (result) return onClose();
    const form = new FormData(event.currentTarget);
    const expiresAt = form.get("expiresAt");
    setBusy(true);
    try {
      const {data} = await campaignAPI.invite(campaign._id, {
        emails, replace: form.has("replace"), ...(expiresAt ? {expiresAt: new Date(expiresAt).toISOString()} : {}),
      });
      setResult(data);
      onDone();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const download = () =>
    saveFile(`${campaign.slug}-invitations.csv`, ["Email,Link", ...result.links.map(({email, link}) => `${email},${link}`)].join("\r\n"));

  return (
    <AdminDialog title={result ? "Invitations created" : "Invite students by email"} busy={busy} busyLabel="Creating…"
      submitLabel={result ? "Done" : "Create links"} onClose={onClose} onSubmit={submit}>
      {result ? (
        <div className="space-y-4 text-sm text-gray-700 dark:text-zinc-300">
          <p>{result.links.length} new {result.links.length === 1 ? "link" : "links"}.
            {result.alreadyInvited > 0 && ` ${result.alreadyInvited} already had a working link, so they were left alone.`}
          </p>
          {result.links.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40">
              <p className="mb-3 font-semibold text-gray-900 dark:text-white">Download the links now. They won't be shown again.</p>
              <button type="button" onClick={download} className={`${buttonClass} bg-white dark:bg-zinc-900`}><Download className="h-4 w-4" />Download CSV</button>
              <p className={`mt-3 ${hintClass}`}>SmartNShine doesn't email students for you. Use the file with your own mail merge.</p>
            </div>
          )}
          {result.skippedCount > 0 && (
            <div>
              <p className="font-medium text-gray-900 dark:text-white">{result.skippedCount} skipped, because they aren't {campaign.allowedDomains.map((domain) => `@${domain}`).join(" or ")} addresses</p>
              <p className="mt-1 max-h-32 overflow-y-auto [overflow-wrap:anywhere]">{result.skipped.join(", ")}{result.skippedCount > result.skipped.length && ", and more"}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <label className={labelClass}>College emails
            <textarea required value={emails} onChange={(event) => setEmails(event.target.value)} rows={8}
              placeholder={`student1@${campaign.allowedDomains[0]}\nstudent2@${campaign.allowedDomains[0]}`} className={`${inputClass} !h-auto py-2.5 font-mono`} />
            <span className={`mt-1 block font-normal ${hintClass}`}>Paste a list or a whole CSV. Other columns are ignored.</span>
          </label>
          <label className={labelClass}>Or add a CSV file
            <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={readFile} className="mt-1.5 block w-full text-sm font-normal file:mr-3 file:h-9 file:rounded-lg file:border file:border-gray-300 file:bg-white file:px-3 file:text-sm file:font-medium dark:file:border-zinc-700 dark:file:bg-zinc-900 dark:file:text-zinc-200" />
          </label>
          <label className={labelClass}>Links stop working on
            <input name="expiresAt" type="datetime-local" className={inputClass} />
            <span className={`mt-1 block font-normal ${hintClass}`}>Empty means they work as long as the campaign does.</span>
          </label>
          <label className="flex items-start gap-2.5 text-sm text-gray-700 dark:text-zinc-300">
            <input type="checkbox" name="replace" className="mt-0.5 h-4 w-4 rounded border-gray-300 text-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500" />
            Replace the link of anyone already invited
          </label>
        </div>
      )}
    </AdminDialog>
  );
}

function SharedLinkDialog({campaign, onClose, onCreated}) {
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    const expiresAt = new FormData(event.currentTarget).get("expiresAt");
    setBusy(true);
    try {
      const {data} = await campaignAPI.createSharedLink(campaign._id, expiresAt ? {expiresAt: new Date(expiresAt).toISOString()} : {});
      onCreated(data);
    } catch (error) {
      toast.error(errorText(error));
      setBusy(false);
    }
  };
  return (
    <AdminDialog title="New shared link" size="sm" busy={busy} busyLabel="Creating…" submitLabel="Create link" onClose={onClose} onSubmit={submit}>
      <p className="mb-5 text-sm leading-relaxed text-gray-700 dark:text-zinc-300">Any earlier shared link stops working at once. Seats that were already claimed don't change.</p>
      <label className={labelClass}>Link stops working on
        <input name="expiresAt" type="datetime-local" className={inputClass} />
        <span className={`mt-1 block font-normal ${hintClass}`}>Empty means it works as long as the campaign does.</span>
      </label>
    </AdminDialog>
  );
}

export default function CampaignInvitations({campaign, open, onChanged}) {
  const [dialog, setDialog] = useState(null);
  const [fresh, setFresh] = useState(null);
  const fetchPage = useCallback((params) => campaignAPI.invitations(campaign._id, params), [campaign._id]);
  const table = usePagedRows(fetchPage);
  const refresh = () => {
    table.reload();
    onChanged();
  };

  const revoke = async (row) => {
    if (!window.confirm(`Stop ${row.email ? `the link for ${row.email}` : "the shared link"} from working? Students who already claimed keep their plan.`)) return;
    try {
      await campaignAPI.revokeInvitation(campaign._id, row._id);
      toast.success("Link revoked.");
      refresh();
    } catch (error) {
      toast.error(errorText(error));
    }
  };

  return (
    <div className="space-y-5">
      {fresh && (
        <NewLink key={fresh.link} link={fresh.link} onDone={() => setFresh(null)}
          note={`${fresh.expiresAt ? `It works until ${formatDay(fresh.expiresAt)}.` : "It works as long as the campaign does."}${open ? "" : " Students can use it once the campaign is open."}`} />
      )}
      <CampaignTable table={table} searchLabel="Search by email" empty="No links yet. Create a shared link to start."
        columns={["For", "Status", "Created", "Expires", ""]}
        renderRow={(row) => (
          <tr key={row._id}>
            <td className="min-w-[13rem] px-4 py-3 font-medium text-gray-900 [overflow-wrap:anywhere] dark:text-white">{row.email || "Everyone with the shared link"}</td>
            <td className="px-4 py-3"><Pill label={STATES[row.state]} /></td>
            <td className="whitespace-nowrap px-4 py-3">{formatDay(row.createdAt)}</td>
            <td className="whitespace-nowrap px-4 py-3">{row.expiresAt ? formatDay(row.expiresAt) : "With the campaign"}</td>
            <td className="px-4 py-3 text-right">{row.state === "working" && <button type="button" onClick={() => revoke(row)} className={dangerClass}>Revoke</button>}</td>
          </tr>
        )}>
        <button type="button" onClick={() => setDialog("shared")} className={buttonClass}><Link2 className="h-4 w-4" />New shared link</button>
        <button type="button" onClick={() => setDialog("emails")} className={buttonClass}><Mail className="h-4 w-4" />Invite by email</button>
      </CampaignTable>

      {dialog === "shared" && (
        <SharedLinkDialog campaign={campaign} onClose={() => setDialog(null)}
          onCreated={(data) => {
            setDialog(null);
            setFresh(data);
            refresh();
          }} />
      )}
      {dialog === "emails" && <InviteDialog campaign={campaign} onClose={() => setDialog(null)} onDone={refresh} />}
    </div>
  );
}
