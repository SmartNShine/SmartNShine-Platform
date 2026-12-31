import {useEffect, useId, useState} from "react";
import {Check, Eye, EyeOff, Users} from "lucide-react";
import {Link} from "react-router-dom";
import {answerSharing, getSharing} from "@/api/offer.api";

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500";
const fieldClass =
  "mt-1.5 h-11 w-full rounded-xl border border-brand-300 bg-white px-3 text-base text-zinc-950 focus-visible:border-brand-500 focus-visible:outline-none " +
  "focus-visible:ring-4 focus-visible:ring-brand-500/25 dark:border-brand-800 dark:bg-zinc-950 dark:text-white dark:[color-scheme:dark]";
const labelClass = "block text-sm font-medium text-zinc-800 dark:text-zinc-200";
const mainButton = `rounded-xl bg-action px-5 py-2.5 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60 ${focusRing}`;
const quietButton = `rounded-xl border border-brand-400 px-5 py-2.5 text-sm font-semibold text-brand-950 hover:bg-brand-100 disabled:opacity-60 dark:border-brand-700 dark:text-brand-100 dark:hover:bg-brand-900/30 ${focusRing}`;

// Keep both lists true: they describe what the placement dashboard shows about one student.
const VISIBLE = [
  "Your name, photo, college email, branch, passing year and roll number",
  "How many resumes you've made, their titles, the skills in them and which sections are filled in",
  "Your mock interview scores, strengths and weak areas, including interviews you've already done",
  "Your readiness score, when you joined and when you last logged in",
];
const PRIVATE = ["The text of your resumes", "Your interview answers and recordings"];

function List({title, items, icon: Icon, tone}) {
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-2 space-y-1.5">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
            <Icon aria-hidden="true" className={`mt-1 h-4 w-4 shrink-0 ${tone}`} />{item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Asks a student who claimed a college offer whether the placement cell can see their progress,
 * and lets them change the answer. Shows nothing when there is no college to ask about.
 * `onlyWhenAsked` hides it once the question has been answered on an earlier visit.
 */
export default function SharingCard({onlyWhenAsked = false, className = ""}) {
  const id = useId();
  const [sharing, setSharing] = useState(null);
  const [open, setOpen] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let current = true;
    // The page works without this card, so a failed request just leaves it out.
    getSharing().then((result) => {
      if (!current) return;
      setSharing(result);
      setOpen(result?.state === "ask");
    }).catch(() => {});
    return () => {
      current = false;
    };
  }, []);

  if (!sharing || (onlyWhenAsked && sharing.state !== "ask" && !answered)) return null;
  const {state, shortName, institutionName, branches = [], years = []} = sharing;

  const send = async (answer) => {
    setBusy(true);
    setProblem("");
    try {
      setSharing(await answerSharing(answer));
      setAnswered(true);
      setOpen(false);
    } catch (error) {
      setProblem(error.message);
    } finally {
      setBusy(false);
    }
  };
  const agree = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const branch = form.get("branch");
    send({share: true, branchId: branch === "other" ? null : branch, passingYear: Number(form.get("year")), rollNumber: form.get("roll")});
  };
  const stop = () => {
    const plan = sharing.collegePlan ? "You'll also lose the plan it gives you. Your student offer stays the same." : "Your plan stays the same.";
    if (window.confirm(`Stop sharing? ${shortName} won't see you in its dashboard any more. ${plan}`)) send({share: false});
  };

  const titles = {
    on: `${shortName}'s placement cell can see your progress`,
    off: `${shortName}'s placement cell can't see your progress`,
    removed: `${shortName} took you off its student list`,
  };
  const texts = {
    on: "This helps them see how prepared you are for placements.",
    off: "Your plan works the same either way.",
    removed: "Ask the placement cell to add you again if this is a mistake. Your plan isn't affected.",
  };

  return (
    <section aria-labelledby={`${id}-title`}
      className={`rounded-2xl border border-brand-300 bg-brand-50 p-5 text-left font-sans text-zinc-900 dark:border-brand-800/60 dark:bg-[#21180a] dark:text-white sm:p-6 ${className}`}>
      <div className="flex items-start gap-4">
        <span className="rounded-xl bg-action p-3 text-action-fg"><Users aria-hidden="true" className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1" aria-live="polite">
          <h2 id={`${id}-title`} className="text-xl font-bold [overflow-wrap:anywhere]">
            {open ? `Share your progress with ${shortName}?` : titles[state]}
          </h2>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
            {open
              ? `The placement cell of ${institutionName} would like to see how you're preparing. It's your choice: you keep the full offer if you say no.`
              : texts[state]}
            {!open && onlyWhenAsked && <> You can change this on <Link to="/subscription" className={`font-medium underline underline-offset-2 ${focusRing}`}>your plan page</Link>.</>}
          </p>
        </div>
      </div>

      {open && (
        <form onSubmit={agree} className="mt-5 space-y-5 border-t border-brand-300/70 pt-5 dark:border-brand-800/50">
          <div className="grid gap-5 md:grid-cols-2">
            <List title="They can see" items={VISIBLE} icon={Eye} tone="text-brand-700 dark:text-brand-400" />
            <List title="They can't see" items={PRIVATE} icon={EyeOff} tone="text-zinc-500 dark:text-zinc-400" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={labelClass}>Branch
              <select name="branch" required defaultValue="" autoFocus={state === "off"} className={fieldClass}>
                <option value="" disabled>Choose your branch</option>
                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                <option value="other">Not in this list</option>
              </select>
            </label>
            <label className={labelClass}>Passing year
              <select name="year" required defaultValue="" className={fieldClass}>
                <option value="" disabled>Choose the year</option>
                {years.map((year) => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
            <label className={labelClass}>Roll number (optional)
              <input name="roll" maxLength={30} autoComplete="off" className={fieldClass} />
            </label>
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={busy} className={`inline-flex items-center gap-2 ${mainButton}`}>
              <Check aria-hidden="true" className="h-4 w-4" />Yes, share my progress
            </button>
            <button type="button" disabled={busy} onClick={() => (state === "ask" ? send({share: false}) : setOpen(false))} className={quietButton}>
              No, keep it private
            </button>
          </div>
        </form>
      )}
      {!open && ["on", "off"].includes(state) && (
        <button type="button" disabled={busy} onClick={state === "on" ? stop : () => setOpen(true)} className={`mt-4 ${quietButton}`}>
          {state === "on" ? "Stop sharing" : "Share my progress"}
        </button>
      )}
      {problem && <p role="alert" className="mt-4 text-sm text-rose-700 dark:text-rose-300">{problem}</p>}
    </section>
  );
}
