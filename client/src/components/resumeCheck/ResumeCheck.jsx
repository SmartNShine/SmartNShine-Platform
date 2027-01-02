import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Check, FileUp, Loader2, Wrench } from "lucide-react";
import { resumeAPI } from "@/api/api";
import { focusRing, palette } from "@/components/landing-v2/workflowPreviews";
import { useAuth } from "@/context/AuthContext";
import { dropCheckedResume, keepCheckedResume } from "@/utils/checkedResume";

const MAX_SIZE = 5 * 1024 * 1024;
const WRONG_FILE = "Choose one PDF or Word (DOCX) file, up to 5 MB.";
const button = `inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-6 text-base font-semibold ${focusRing}`;
const note = "text-[15px] leading-relaxed text-stone-600 dark:text-zinc-400";

/** Checks a resume without an account, then offers to open it in the editor. */
export default function ResumeCheck() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ step: "start" }); // start, checking or done
  const [dragging, setDragging] = useState(false);
  const [opening, setOpening] = useState(false);
  const heading = useRef(null);
  // The built page shows the file box before this code has loaded. This is that first box, which React is about to replace.
  const [firstBox] = useState(() => (import.meta.env.SSR ? null : document.querySelector("input[data-first-box]")));

  useEffect(() => {
    if (state.step === "done") heading.current?.focus();
  }, [state.step]);

  const check = async (files) => {
    setDragging(false);
    const [file] = files;
    if (!file) return;
    if (files.length > 1 || file.size > MAX_SIZE || !/\.(pdf|docx)$/i.test(file.name)) {
      setState({ step: "start", error: WRONG_FILE });
      return;
    }
    setState({ step: "checking" });
    try {
      const { data } = await resumeAPI.quickCheck(file);
      setState({ step: "done", file, ...data });
    } catch (error) {
      setState({ step: "start", error: error.response?.data?.error || "We couldn't reach the checker. Check your internet and try again." });
    }
  };

  // A file chosen in that first box still counts, also when the file picker was open while it was replaced.
  useEffect(() => {
    if (!firstBox) return undefined;
    const take = () => check([...firstBox.files]);
    take();
    firstBox.addEventListener("change", take);
    return () => firstBox.removeEventListener("change", take);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the code takes over
  }, []);

  const openInEditor = async () => {
    setOpening(true);
    await keepCheckedResume(state.file);
    if (user) navigate("/upload");
    else navigate("/register", { state: { from: { pathname: "/upload" }, message: "Create your free account to fix your resume in the editor." } });
  };
  const startAgain = () => {
    dropCheckedResume();
    setState({ step: "start" });
  };

  if (state.step === "checking") {
    return (
      <div role="status" className="flex min-h-72 flex-col items-center justify-center gap-3 text-center">
        <Loader2 aria-hidden="true" className={`h-8 w-8 animate-spin motion-reduce:animate-none ${palette.accent}`} />
        <p className="text-xl font-semibold">Checking your resume</p>
      </div>
    );
  }

  if (state.step === "done") {
    const toFix = state.checks.filter(({ ok }) => !ok);
    const fine = state.checks.filter(({ ok }) => ok);
    return (
      <div>
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          {!state.readable ? "We couldn't read any words in this file" : toFix.length ? `${fine.length} of ${state.checks.length} checks passed` : "It passed every check"}
        </h2>
        <p className={`mt-1 ${note} [overflow-wrap:anywhere]`}>{state.file.name}</p>

        {!state.readable && (
          <p className="mt-5 text-base leading-relaxed">
            It is probably a scan or a picture, so hiring software would see an empty page. Save it as a PDF from Word or Google Docs and check it again, or write it fresh in our editor.
          </p>
        )}
        {toFix.length > 0 && (
          <ul className="mt-5 space-y-3">
            {toFix.map(({ id, title, advice }) => (
              <li key={id} className={`flex gap-3 rounded-2xl p-4 ${palette.tile}`}>
                <Wrench aria-hidden="true" className={`mt-1 h-4 w-4 shrink-0 ${palette.accent}`} />
                <div>
                  <p className="text-base font-semibold">{title}</p>
                  <p className={`mt-1 ${note}`}>{advice}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {fine.length > 0 && (
          <details className="mt-5" open={toFix.length === 0}>
            <summary className={`cursor-pointer rounded py-1 text-base font-medium ${focusRing}`}>What is already fine ({fine.length})</summary>
            <ul className="mt-2 space-y-2">
              {fine.map(({ id, title }) => (
                <li key={id} className={`flex gap-3 ${note}`}>
                  <Check aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
                  {title}
                </li>
              ))}
            </ul>
          </details>
        )}

        <div className="mt-7 flex flex-col gap-2 sm:flex-row sm:items-center">
          {state.readable && (
            <button type="button" onClick={openInEditor} disabled={opening} className={`${button} ${palette.button} disabled:opacity-60`}>
              {toFix.length ? "Fix it in the editor" : "Open it in the editor"}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
          <button type="button" onClick={startAgain} className={`${button} underline decoration-2 underline-offset-4 ${palette.link}`}>
            Check another file
          </button>
        </div>
        {state.readable && (
          <p className={`mt-3 ${note}`}>
            {user ? "We fill in the sections from this file, and you check them." : "You make a free account first. Then we fill in the sections from this file, and you check them."}
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-2xl font-semibold tracking-tight">Check your resume now</h2>
      <p className={`mt-1 ${note}`}>Free, and you don&apos;t need an account.</p>
      <label
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          check([...event.dataTransfer.files]);
        }}
        className={`mt-5 flex min-h-52 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-stone-900 dark:has-[:focus-visible]:outline-white ${
          dragging ? "border-brand-500" : "border-stone-300 hover:border-stone-900 dark:border-zinc-700 dark:hover:border-zinc-300"}`}
      >
        <input
          type="file" aria-label="Resume file" className="sr-only" data-first-box={import.meta.env.SSR || undefined}
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={(event) => check([...event.target.files])}
        />
        <FileUp aria-hidden="true" className={`h-8 w-8 ${palette.accent}`} />
        <span className="text-lg font-semibold">{dragging ? "Drop it here" : "Choose your resume"}</span>
        <span className={note}>PDF or Word (DOCX), up to 5 MB</span>
      </label>
      {state.error && <p role="alert" className="mt-4 text-base font-medium text-rose-700 dark:text-rose-300">{state.error}</p>}
      <p className={`mt-4 ${note}`}>We read the file once and don&apos;t keep it. No AI is used for this check.</p>
    </div>
  );
}
