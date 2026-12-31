import {useState} from "react";
import {CalendarPlus, Play} from "lucide-react";
import {Link} from "react-router-dom";
import toast from "react-hot-toast";
import {updateCampusTrial} from "@/api/admin.api";
import {campusDateLabel, TRIAL_SLOT_DAYS} from "@/utils/campusSubscription";
import {buttonClass, errorText, Fact, panelClass} from "./campaignParts";

const linkClass = "font-medium text-indigo-700 underline underline-offset-2 dark:text-indigo-400";
const noteClass = "mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100";
const CampusPage = () => <Link to="/admin/institutions" className={linkClass}>Campus &amp; TPO Management</Link>;

/** What officers can open today, in words, and which button changes it. */
function accessOf({status, trial, legacy, paymentStatus, endDate}) {
  if (status === "suspended") return {text: "Suspended. Officers can't sign in."};
  if (legacy) {
    return {text: "No plan set", action: "start", note: "Officers can use the whole dashboard with no end date. Start the trial to give it one."};
  }
  if (trial) return {text: `Free trial until ${campusDateLabel(endDate)}`, action: "extend"};
  if (status === "active") return {text: `Campus plan until ${campusDateLabel(endDate)}`};
  if (status === "expired" && paymentStatus === "trial") return {text: `Free trial ended ${campusDateLabel(endDate)}`, action: "extend"};
  if (status === "scheduled") return {text: "Starts later"};
  return {text: status === "expired" ? `Ended ${campusDateLabel(endDate)}` : "Not active", action: "start"};
}

/** The placement dashboard behind a campaign: who shares, and how long the college's officers have access. */
export default function CampaignCollege({college, seats, onEdit, onChanged}) {
  const [busy, setBusy] = useState(false);

  if (!college || college.missing) {
    return (
      <section className={panelClass}>
        <h3 className="font-semibold text-gray-900 dark:text-white">Placement dashboard</h3>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-gray-600 dark:text-zinc-300">
          {college?.missing
            ? "The college linked to this campaign was deleted, so students can't share their progress."
            : "No college is linked, so its placement officers can't see how students are doing."}{" "}
          Add the college under <CampusPage /> first if it isn't there, then choose it here.
        </p>
        <button type="button" onClick={onEdit} className={`mt-4 ${buttonClass}`}>Choose the college</button>
      </section>
    );
  }

  const {name, officers, sharing, studentSeats} = college;
  const {text, action, note} = accessOf(college.access);
  const room = Math.max(0, (studentSeats.limit ?? 0) - studentSeats.used);
  const stillToShare = Math.max(0, seats - sharing.sharing);

  const changeTrial = async () => {
    const question = action === "start"
      ? `Give ${name}'s officers the placement dashboard free for ${TRIAL_SLOT_DAYS} days, starting today?`
      : `Add ${TRIAL_SLOT_DAYS} days to ${name}'s free trial?`;
    if (!window.confirm(question)) return;
    setBusy(true);
    try {
      const {data} = await updateCampusTrial(college._id, action);
      toast.success(data.message);
      onChanged();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={panelClass}>
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <h3 className="font-semibold text-gray-900 dark:text-white">Placement dashboard</h3>
          <p className="mt-1 text-sm text-gray-600 [overflow-wrap:anywhere] dark:text-zinc-300">{name}. {text}</p>
        </div>
        {action && (
          <button type="button" disabled={busy} onClick={changeTrial} className={`shrink-0 self-start ${buttonClass}`}>
            {action === "start" ? <Play className="h-4 w-4" /> : <CalendarPlus className="h-4 w-4" />}
            {action === "start" ? `Start ${TRIAL_SLOT_DAYS}-day trial` : `Add ${TRIAL_SLOT_DAYS} days`}
          </button>
        )}
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-6 lg:grid-cols-4">
        <Fact label="Sharing progress" value={sharing.sharing} note={`of ${sharing.claimed} who claimed`} />
        <Fact label="Said no" value={sharing.declined} note={`${sharing.unanswered} haven't answered`} />
        <Fact label="Made a resume" value={sharing.withResume} note="of those sharing" />
        <Fact label="Finished an interview" value={sharing.withInterview} note="of those sharing" />
      </dl>
      {note && <p className={noteClass}>{note}</p>}
      {officers === 0 && <p className={noteClass}>This college has no officer who can sign in. Add one under <CampusPage />.</p>}
      {room < stillToShare && (
        <p className={noteClass}>
          The college has room for {room} more {room === 1 ? "student" : "students"}, but {stillToShare} more could still share. Raise its student limit under <CampusPage />, or some students won't be able to share.
        </p>
      )}
    </section>
  );
}
