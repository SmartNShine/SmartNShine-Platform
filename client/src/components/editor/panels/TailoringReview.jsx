import { useId, useRef, useState } from "react";
import { FileDiff, X } from "lucide-react";
import { SECTION_META } from "../constants/editorConstants";

const statuses = {
  direct: "Direct evidence",
  related: "Transferable evidence",
  missing: "No evidence in the source",
};

export default function TailoringReview({ review, inActionBar = false }) {
  const { requirements, textChanges = [], surfacedSkills, reordered = 0, summaryAddition, hasChanges } = review;
  const dialogRef = useRef(null);
  const dialogId = useId();
  const [view, setView] = useState("changes");
  const showRequirements = !hasChanges || view === "requirements";
  const actionLabel = hasChanges ? "Review edits" : "Review match";
  const reminder = hasChanges
    ? "Please review the applied edits before you save or share your resume."
    : "This scan found no resume edits to apply.";
  const groups = new Map();

  for (const change of textChanges) {
    const { section, label } = change;
    const sectionLabel = SECTION_META[section]?.label || "Resume";
    const entryLabel = section === "summary" ? "" : label;
    const key = JSON.stringify([section, entryLabel]);
    if (!groups.has(key)) groups.set(key, { sectionLabel, label: entryLabel, changes: [] });
    groups.get(key).changes.push(change);
  }

  return (
    <>
      <span className="sr-only" role="status">{reminder}</span>
      <button
        type="button"
        aria-label={actionLabel}
        aria-haspopup="dialog"
        aria-controls={dialogId}
        onClick={() => dialogRef.current?.showModal()}
        className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-blue-200 bg-blue-50 font-semibold text-blue-800 transition-colors hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:border-blue-400/25 dark:bg-blue-500/10 dark:text-blue-200 dark:hover:bg-blue-500/20 ${
          inActionBar ? "h-11 min-w-0 flex-col gap-0.5 text-[10px]" : "min-h-9 gap-1.5 px-3 text-xs"
        }`}
      >
        <FileDiff className="h-4 w-4 shrink-0" aria-hidden="true" />
        {inActionBar ? "Review" : actionLabel}
      </button>

      <dialog
        ref={dialogRef}
        id={dialogId}
        aria-labelledby={`${dialogId}-title`}
        aria-describedby={`${dialogId}-description`}
        onClose={() => setView("changes")}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="no-print fixed inset-x-0 bottom-0 top-auto mx-auto my-0 max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-gray-200 bg-white p-0 text-gray-900 shadow-2xl backdrop:bg-zinc-950/25 open:flex lg:left-auto lg:right-4 lg:top-20 lg:bottom-auto lg:max-h-[calc(100dvh-6rem)] lg:w-[34rem] lg:rounded-2xl dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
      >
        <div className="flex shrink-0 items-start gap-3 border-b border-gray-200 p-3.5 dark:border-zinc-800 sm:px-4">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
            <FileDiff className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={`${dialogId}-title`} className="text-sm font-bold">
              {hasChanges ? "Job-specific edits" : "Job match"}
            </h2>
            <p id={`${dialogId}-description`} className="mt-0.5 text-xs leading-relaxed text-gray-600 dark:text-zinc-400">
              {reminder}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close review"
            onClick={() => dialogRef.current?.close()}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-gray-600 hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {hasChanges && requirements.length > 0 && (
          <div className="flex shrink-0 gap-1 px-3.5 pt-3 dark:text-zinc-300 sm:px-4" role="group" aria-label="Review contents">
            {[
              ["changes", "Changes"],
              ["requirements", "Job requirements"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 aria-pressed:bg-blue-50 aria-pressed:text-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:aria-pressed:bg-blue-500/15 dark:aria-pressed:text-blue-200"
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div key={showRequirements ? "requirements" : "changes"} className="min-h-0 overflow-y-auto overscroll-contain px-3.5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-4">
          {showRequirements ? (
            requirements.length > 0 ? (
              <ul className="divide-y divide-gray-200 dark:divide-zinc-800">
                {requirements.map(({ requirement, status, evidence }) => (
                  <li key={requirement} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="text-sm font-semibold">{requirement}</p>
                    <p className="text-xs text-gray-600 dark:text-zinc-400">{statuses[status]}</p>
                    {evidence.length > 0 && (
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-gray-700 dark:text-zinc-300">
                        {evidence.map(({ label, excerpt }, index) => (
                          <li key={index}><strong>{label}</strong> · {excerpt}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-gray-600 dark:text-zinc-400">No job requirements were identified in this scan.</p>
          ) : (
            <div className="space-y-3">
              {(summaryAddition || reordered > 0 || surfacedSkills.length > 0) && (
                <ul className="space-y-1.5 rounded-xl bg-gray-50 px-3 py-2.5 text-xs leading-relaxed text-gray-700 dark:bg-zinc-900 dark:text-zinc-300">
                  {summaryAddition && <li><strong>Added to Summary</strong> · {summaryAddition}</li>}
                  {reordered > 0 && <li>Moved job-relevant items higher in {reordered === 1 ? "one list" : `${reordered} lists`}.</li>}
                  {surfacedSkills.length > 0 && <li>Added {surfacedSkills.join(", ")} to Skills from your projects.</li>}
                </ul>
              )}
              {[...groups.entries()].map(([key, { sectionLabel, label, changes }]) => (
                <section key={key} className="overflow-hidden rounded-xl border border-gray-200 dark:border-zinc-800">
                  <h3 className="break-words border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900">
                    {sectionLabel}{label && label !== sectionLabel && <span className="font-medium text-gray-600 dark:text-zinc-400"> · {label}</span>}
                  </h3>
                  <div className="divide-y divide-gray-200 dark:divide-zinc-800">
                    {changes.map(({ before, after }, index) => (
                      <dl key={index} className={`grid text-xs leading-relaxed ${before ? "min-[480px]:grid-cols-2" : ""}`}>
                        {before && (
                          <div className="min-w-0 break-words px-3 py-2 text-gray-600 dark:text-zinc-400">
                            <dt className="text-[11px] font-bold">Before</dt>
                            <dd>{before}</dd>
                          </div>
                        )}
                        <div className="min-w-0 break-words bg-emerald-50/75 px-3 py-2 text-gray-900 dark:bg-emerald-500/10 dark:text-zinc-100">
                          <dt className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">{before ? "After" : "Added"}</dt>
                          <dd>{after}</dd>
                        </div>
                      </dl>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
