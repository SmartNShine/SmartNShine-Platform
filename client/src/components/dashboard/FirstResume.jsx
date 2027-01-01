import {useEffect, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {ArrowLeft, ArrowRight, FileUp, Loader2, PencilLine} from "lucide-react";
import UpgradeRequiredModal from "@/components/common/modals/UpgradeRequiredModal";
import {useOpenSavedResume, useResumeImport} from "@/hooks/useResumeImport";
import {EMPTY_ANSWERS, FIRST_TEMPLATE, buildFirstResume} from "./firstResumeDraft";

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500";
const panel = "rounded-3xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950";
const choice =
  `group flex h-full w-full cursor-pointer flex-col items-start gap-6 p-6 text-left transition-colors hover:border-zinc-900 dark:hover:border-zinc-300 sm:p-8 ${panel} ${focusRing}`;
const fieldClass =
  "mt-1.5 w-full rounded-xl border border-zinc-300 bg-white px-3.5 text-base text-zinc-950 placeholder:text-zinc-500 focus-visible:border-brand-500 " +
  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white";
const mainButton =
  `inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-action px-6 text-base font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60 ${focusRing}`;
const quietButton =
  `inline-flex h-12 items-center justify-center gap-2 rounded-xl px-3 text-base font-medium text-zinc-700 hover:text-zinc-950 disabled:opacity-60 dark:text-zinc-300 dark:hover:text-white ${focusRing}`;
const linkClass = `rounded font-medium text-zinc-900 underline underline-offset-4 dark:text-white ${focusRing}`;

const STEPS = [
  {
    title: "About you",
    hint: "This goes at the top of your resume.",
    fields: [
      {name: "name", label: "Full name", required: true, autoComplete: "name", maxLength: 100, wide: true},
      {name: "email", label: "Email", type: "email", autoComplete: "email", maxLength: 200},
      {name: "phone", label: "Phone", type: "tel", autoComplete: "tel", maxLength: 20},
      {name: "location", label: "City", placeholder: "Pune, Maharashtra", maxLength: 100},
      {name: "targetJobRole", label: "Job you want", placeholder: "Software developer", maxLength: 160},
    ],
  },
  {
    title: "Education and skills",
    hint: "Your latest degree or diploma is enough for now.",
    fields: [
      {name: "institution", label: "College", required: true, maxLength: 200, wide: true},
      {name: "degree", label: "Degree", placeholder: "B.Tech", maxLength: 100},
      {name: "field", label: "Branch or subject", placeholder: "Computer Science", maxLength: 100},
      {name: "endDate", label: "Year you finish", placeholder: "2027", inputMode: "numeric", pattern: "(19|20)[0-9]{2}", title: "Four digits, like 2027", maxLength: 4},
      {name: "gpa", label: "CGPA", placeholder: "8.2", inputMode: "decimal", pattern: "[0-9]{1,2}([.][0-9]{1,2})?", title: "A number, like 8.2", maxLength: 4},
      {name: "skills", label: "Skills", placeholder: "Python, SQL, public speaking", hint: "Put a comma between them.", maxLength: 1000, rows: 2, wide: true},
    ],
  },
  {
    title: "One project",
    hint: "A college project, an internship task or anything you built. You can leave this empty and add it later.",
    fields: [
      {name: "projectName", label: "Project name", placeholder: "Library management system", maxLength: 150, wide: true},
      {name: "projectTools", label: "What you used", placeholder: "Java, MySQL", hint: "Put a comma between them.", maxLength: 300, wide: true},
      {
        name: "projectPoints", label: "What you did and what came of it", maxLength: 2000, rows: 4, wide: true, hint: "Write one point on each line.",
        placeholder: "Built the book issue and return screens\nCut the time to find a book by adding search",
      },
    ],
  },
];

function readSaved(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key)) || {};
  } catch {
    return {};
  }
}

function GuidedForm({user, onBack}) {
  // Kept until the resume is made, so a refresh doesn't lose the answers.
  const key = `first-resume:${user?._id || user?.id || ""}`;
  const [answers, setAnswers] = useState(() => ({...EMPTY_ANSWERS, name: user?.name || "", email: user?.email || "", ...readSaved(key)}));
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const heading = useRef(null);
  const openSaved = useOpenSavedResume();
  const {title, hint, fields} = STEPS[step];
  const last = step === STEPS.length - 1;

  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(answers));
    } catch {
      // Storage is blocked; the form still works.
    }
  }, [key, answers]);
  useEffect(() => heading.current?.focus(), [step]);

  const submit = async (event) => {
    event.preventDefault();
    if (!last) return setStep(step + 1);
    setBusy(true);
    await openSaved(buildFirstResume(answers));
    sessionStorage.removeItem(key);
  };

  return (
    <form onSubmit={submit} className={`max-w-2xl p-6 sm:p-8 ${panel}`}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">Step {step + 1} of {STEPS.length}</p>
      <div aria-hidden="true" className="mt-3 flex gap-1.5">
        {STEPS.map((item, index) => (
          <span key={item.title} className={`h-1 flex-1 rounded-full ${index <= step ? "bg-brand-500" : "bg-zinc-200 dark:bg-zinc-800"}`} />
        ))}
      </div>
      <h2 ref={heading} tabIndex={-1} className="mt-6 text-2xl font-semibold tracking-tight outline-none">{title}</h2>
      <p className="mt-1 text-base text-zinc-600 dark:text-zinc-400">{hint}</p>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        {fields.map(({name, label, hint: note, wide, rows, required, ...input}) => {
          const Control = rows ? "textarea" : "input";
          return (
            <div key={name} className={wide ? "sm:col-span-2" : ""}>
              <label htmlFor={`first-${name}`} className="text-sm font-medium">
                {label}{!required && <span className="font-normal text-zinc-500 dark:text-zinc-400"> (optional)</span>}
              </label>
              <Control
                id={`first-${name}`} required={required} rows={rows} value={answers[name]} {...input}
                aria-describedby={note ? `first-${name}-note` : undefined}
                onChange={(event) => setAnswers((current) => ({...current, [name]: event.target.value}))}
                className={`${fieldClass} ${rows ? "py-2.5" : "h-12"}`}
              />
              {note && <p id={`first-${name}-note`} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{note}</p>}
            </div>
          );
        })}
      </div>

      <div className="mt-8 flex items-center justify-between gap-3">
        <button type="button" disabled={busy} onClick={() => (step ? setStep(step - 1) : onBack())} className={quietButton}>
          <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Back
        </button>
        <button type="submit" disabled={busy} className={mainButton}>
          {busy ? "Making your resume…" : last ? "Make my resume" : "Next"}
          {!busy && <ArrowRight aria-hidden="true" className="h-4 w-4" />}
        </button>
      </div>
    </form>
  );
}

/** What someone sees on the dashboard until they have made something: one question, two ways to start. */
export default function FirstResume({user}) {
  const [writing, setWriting] = useState(false);
  const openSaved = useOpenSavedResume();
  const {getRootProps, getInputProps, isDragActive, uploading, error, upgradeMessage, closeUpgrade} = useResumeImport((parsed) =>
    openSaved({...parsed, startedFrom: "upload", templateId: FIRST_TEMPLATE, resumeTitle: parsed.resumeTitle || "My resume"})
  );
  const firstName = user?.name?.trim().split(/\s+/)[0];

  return (
    <section aria-labelledby="first-resume" className="mx-auto max-w-4xl space-y-8 py-4 sm:py-10">
      <div>
        <h1 id="first-resume" className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {firstName ? `Hi ${firstName}, let's make your first resume` : "Let's make your first resume"}
        </h1>
        {!writing && !uploading && <p className="mt-3 text-lg text-zinc-600 dark:text-zinc-400">Do you have a resume already?</p>}
      </div>

      {writing ? (
        <GuidedForm user={user} onBack={() => setWriting(false)} />
      ) : uploading ? (
        <div role="status" className={`flex flex-col items-center gap-3 px-6 py-16 text-center ${panel}`}>
          <Loader2 aria-hidden="true" className="h-8 w-8 animate-spin text-brand-600 motion-reduce:animate-none" />
          <p className="text-xl font-semibold">Reading your resume</p>
          <p className="text-base text-zinc-600 dark:text-zinc-400">Keep this page open. The editor opens when your sections are ready.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div {...getRootProps({role: "button", className: `${choice} ${isDragActive ? "border-brand-500 dark:border-brand-500" : ""}`})}>
            <input {...getInputProps({"aria-label": "Resume file"})} />
            <FileUp aria-hidden="true" className="h-7 w-7 text-brand-600 dark:text-brand-400" />
            <span>
              <span className="block text-xl font-semibold">{isDragActive ? "Drop it here" : "Yes, upload it"}</span>
              <span className="mt-1.5 block text-base text-zinc-600 dark:text-zinc-400">
                Choose a PDF or Word file, up to 5 MB. We fill in the sections and you check them.
              </span>
            </span>
          </div>
          <button type="button" onClick={() => setWriting(true)} className={choice}>
            <PencilLine aria-hidden="true" className="h-7 w-7 text-brand-600 dark:text-brand-400" />
            <span>
              <span className="block text-xl font-semibold">No, help me write one</span>
              <span className="mt-1.5 block text-base text-zinc-600 dark:text-zinc-400">
                Answer three short steps about your education, skills and a project.
              </span>
            </span>
          </button>
        </div>
      )}

      {error && !uploading && !writing && (
        <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-base text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          {error} You can try another file, or answer the questions instead.
        </p>
      )}

      {!writing && !uploading && (
        <p className="text-base text-zinc-600 dark:text-zinc-400">
          Came for something else? <Link to="/interview" className={linkClass}>Practise an interview</Link>,{" "}
          <Link to="/ats-analyzer" className={linkClass}>check a resume against a job</Link> or{" "}
          <Link to="/templates" className={linkClass}>browse templates</Link>.
        </p>
      )}

      {upgradeMessage && (
        <UpgradeRequiredModal isOpen onClose={closeUpgrade} message={upgradeMessage} title="Upgrade Required" feature="AI Resume Parsing" />
      )}
    </section>
  );
}
