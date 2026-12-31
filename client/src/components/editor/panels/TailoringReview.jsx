import { useEffect, useId, useRef, useState } from "react";
import { FileDiff, Plus, Undo2, X } from "lucide-react";
import { SECTION_META } from "../constants/editorConstants";
import "./TailoringReview.css";

const statuses = {
  direct: "Direct evidence",
  related: "Transferable evidence",
  missing: "No evidence in the source",
};

export default function TailoringReview({ review, excludedChanges = [], onChange, onBackToScan, openOnLoad, disabled }) {
  const {
    requirements = [], textChanges = [], surfacedSkills = [], reordered = 0,
    reorderedLists = [], summaryAddition, hasChanges, selectionBase,
  } = review;
  const dialogRef = useRef(null);
  const trailRef = useRef(null);
  const trailPathRef = useRef(null);
  const dialogId = useId();
  const [view, setView] = useState("changes");
  useEffect(() => {
    const dialog = dialogRef.current;
    if (openOnLoad && dialog && !dialog.open) dialog.showModal();
  }, [openOnLoad]);

  useEffect(() => {
    const trail = trailRef.current;
    const path = trailPathRef.current;
    const measure = () => {
      if (!trail.clientWidth || !trail.clientHeight) return;
      trail.style.setProperty("--tailoring-trail-perimeter", `${path.getTotalLength()}px`);
      trail.dataset.ready = "true";
    };
    const observer = new ResizeObserver(measure);
    observer.observe(trail);
    measure();
    return () => observer.disconnect();
  }, []);

  const showRequirements = !hasChanges || view === "requirements";
  const actionLabel = hasChanges ? "Review edits" : "Review match";
  const isIncluded = (id) => !excludedChanges.includes(id);
  const summaryExcerpt = !selectionBase && summaryAddition;
  const changeCount = textChanges.length + reorderedLists.length + surfacedSkills.length;
  const reminder = hasChanges
    ? selectionBase ? "Remove any edits you don’t want. You can add them back here." : "Reopen tailoring from your ATS scan to choose individual edits."
    : "This scan found no resume edits to apply.";
  const changedSections = new Set([
    ...textChanges.filter((_, index) => isIncluded(`text:${index}`)).map(({ section }) => section),
    ...reorderedLists.filter((_, index) => isIncluded(`order:${index}`)).map(({ section }) => section),
  ]);
  if (summaryExcerpt) changedSections.add("summary");
  if (surfacedSkills.some((_, index) => isIncluded(`skill:${index}`))) changedSections.add("skills");
  const hasAppliedChanges = selectionBase ? changedSections.size > 0 : hasChanges;
  const sectionLabels = Object.entries(SECTION_META)
    .filter(([section]) => changedSections.has(section))
    .map(([, { label }]) => label);
  const groups = new Map();

  for (const [index, change] of textChanges.entries()) {
    const { section, label } = change;
    const sectionLabel = SECTION_META[section]?.label || "Resume";
    const entryLabel = section === "summary" ? "" : label;
    const key = JSON.stringify([section, entryLabel]);
    if (!groups.has(key)) groups.set(key, { sectionLabel, label: entryLabel, changes: [] });
    groups.get(key).changes.push({ ...change, id: `text:${index}` });
  }

  const renderChangeAction = (id, label) => {
    if (!selectionBase) return null;
    const included = isIncluded(id);
    const Icon = included ? Undo2 : Plus;
    const action = included ? "Remove change" : "Add change";

    return (
      <button
        type="button"
        aria-label={`${action} for ${label}`}
        disabled={disabled}
        onClick={() => onChange(id, !included)}
        className="inline-flex min-h-8 shrink-0 items-center justify-center gap-1 rounded-md border border-zinc-300 bg-white px-2 text-[11px] font-semibold text-zinc-900 hover:bg-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:opacity-50 dark:hover:bg-zinc-200"
      >
        <Icon className="size-3" aria-hidden="true" />
        {action}
      </button>
    );
  };

  return (
    <>
      <div className="no-print relative mb-3 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-stone-300/70 bg-gradient-to-r from-stone-100 via-brand-50/60 to-stone-100 px-3 py-2 text-brand-950 dark:border-slate-700/60 dark:from-zinc-900 dark:via-slate-950 dark:to-zinc-900 dark:text-brand-100">
        <span className="tailoring-stripe-edge text-stone-600 dark:text-slate-400" aria-hidden="true">
          <svg ref={trailRef} className="tailoring-stripe-trail" fill="none" stroke="currentColor" strokeLinecap="round">
            <rect ref={trailPathRef} />
          </svg>
        </span>
        <FileDiff className="h-5 w-5 shrink-0 text-brand-800 dark:text-brand-300" aria-hidden="true" />
        <div className="min-w-[12rem] flex-1" role="status">
          <p className="text-sm font-semibold">
            {hasAppliedChanges ? "Resume tailored to the job description" : hasChanges ? "Job-specific edits ready to review" : "No job-specific edits applied"}
          </p>
          {hasChanges && sectionLabels.length > 0 && (
            <p className="text-xs text-brand-800 dark:text-brand-200">Updated {sectionLabels.join(", ")}</p>
          )}
        </div>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-controls={dialogId}
          onClick={() => dialogRef.current?.showModal()}
          className="ml-auto min-h-9 shrink-0 rounded-lg border border-brand-200 bg-white px-3 text-xs font-semibold text-brand-800 transition-colors hover:bg-brand-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-brand-400/25 dark:bg-brand-950/50 dark:text-brand-100 dark:hover:bg-brand-500/20"
        >
          {actionLabel}
        </button>
      </div>

      <dialog
        ref={dialogRef}
        id={dialogId}
        aria-labelledby={`${dialogId}-title`}
        aria-describedby={`${dialogId}-description`}
        onClose={() => setView("changes")}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="no-print fixed inset-x-0 bottom-0 top-auto mx-auto my-0 max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-stone-200 bg-white p-0 text-stone-900 shadow-2xl backdrop:bg-zinc-950/25 open:flex lg:left-auto lg:right-4 lg:top-20 lg:bottom-auto lg:max-h-[calc(100dvh-6rem)] lg:w-[34rem] lg:rounded-2xl dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
      >
        <div className="flex shrink-0 items-start gap-3 border-b border-stone-200 p-3.5 dark:border-zinc-800 sm:px-4">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-stone-100 text-stone-700 dark:bg-white/[0.06] dark:text-zinc-200">
            <FileDiff className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={`${dialogId}-title`} className="text-sm font-bold">
              {hasChanges ? "Job-specific edits" : "Job match"}
            </h2>
            <p id={`${dialogId}-description`} className="mt-0.5 text-xs leading-relaxed text-stone-600 dark:text-zinc-400">
              {reminder}
            </p>
            {hasChanges && selectionBase && (
              <p role="status" className="mt-1 text-xs font-semibold text-brand-800 dark:text-brand-200">
                {changeCount - excludedChanges.length} of {changeCount} changes added
              </p>
            )}
            {hasChanges && !selectionBase && (
              <button
                type="button"
                onClick={() => {
                  dialogRef.current?.close();
                  onBackToScan();
                }}
                className="mt-2 rounded-lg bg-action px-3 py-2 text-xs font-semibold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
              >
                Back to ATS scan
              </button>
            )}
          </div>
          <button
            type="button"
            aria-label="Close review"
            onClick={() => dialogRef.current?.close()}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-stone-600 hover:bg-stone-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-zinc-300 dark:hover:bg-zinc-800"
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
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-100 aria-pressed:bg-brand-50 aria-pressed:text-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:aria-pressed:bg-brand-500/15 dark:aria-pressed:text-brand-200"
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div key={showRequirements ? "requirements" : "changes"} className="min-h-0 overflow-y-auto overscroll-contain px-3.5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-4">
          {showRequirements ? (
            requirements.length > 0 ? (
              <ul className="divide-y divide-stone-200 dark:divide-zinc-800">
                {requirements.map(({ requirement, status, evidence }) => (
                  <li key={requirement} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="text-sm font-semibold">{requirement}</p>
                    <p className="text-xs text-stone-600 dark:text-zinc-400">{statuses[status]}</p>
                    {evidence.length > 0 && (
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-stone-700 dark:text-zinc-300">
                        {evidence.map(({ label, excerpt }, index) => (
                          <li key={index}><strong>{label}</strong> · {excerpt}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-stone-600 dark:text-zinc-400">No job requirements were identified in this scan.</p>
          ) : (
            <div className="space-y-3">
              {(summaryExcerpt || reordered > 0 || surfacedSkills.length > 0) && (
                <ul className="space-y-1.5 rounded-xl bg-stone-100 px-3 py-2.5 text-xs leading-relaxed text-stone-700 dark:bg-zinc-900 dark:text-zinc-300">
                  {summaryExcerpt && <li><strong>Added to Summary</strong> · {summaryExcerpt}</li>}
                  {reordered > 0 && reorderedLists.length === 0 && (
                    <li>Moved job-relevant items higher in {reordered === 1 ? "one list" : `${reordered} lists`}.</li>
                  )}
                  {reorderedLists.map(({ section, label, field, items }, index) => (
                    <li key={index} className="break-words">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <strong>{isIncluded(`order:${index}`) ? "Moved higher in" : "Move higher in"} {SECTION_META[section]?.label || "Resume"}</strong>
                          {label && <span> · {label}</span>}
                          {field && field !== "items" && <span> · {field}</span>}
                        </div>
                        {renderChangeAction(`order:${index}`, `new order for ${[SECTION_META[section]?.label, label, field].filter(Boolean).join(" ")}`)}
                      </div>
                      {items.length > 0 && (
                        <ul className="list-disc space-y-1 pl-4">
                          {items.map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}
                        </ul>
                      )}
                    </li>
                  ))}
                  {surfacedSkills.length > 0 && (
                    <li>
                      <strong>{selectionBase ? "Skills from your projects" : "Skills added from your projects"}</strong>
                      <ul className="space-y-1 pl-4">
                        {surfacedSkills.map((skill, index) => (
                          <li key={skill} className="flex items-center justify-between gap-2 break-words">
                            <span className="min-w-0">{skill}</span>
                            {renderChangeAction(`skill:${index}`, `${skill} in Skills`)}
                          </li>
                        ))}
                      </ul>
                    </li>
                  )}
                </ul>
              )}
              {[...groups.entries()].map(([key, { sectionLabel, label, changes }]) => (
                <section key={key} className="overflow-hidden rounded-xl border border-stone-200 dark:border-zinc-800">
                  <h3 className="break-words border-b border-stone-200 bg-stone-100 px-3 py-2 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900">
                    {sectionLabel}{label && label !== sectionLabel && <span className="font-medium text-stone-600 dark:text-zinc-400"> · {label}</span>}
                  </h3>
                  <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                    {changes.map(({ before, after, id }, index) => (
                      <div key={id}>
                        <dl className={`grid text-xs leading-relaxed ${before ? "min-[480px]:grid-cols-2" : ""}`}>
                          {before && (
                            <div className="min-w-0 break-words px-3 py-2 text-stone-600 dark:text-zinc-400">
                              <dt className="text-[11px] font-bold">Before</dt>
                              <dd className="whitespace-pre-wrap">{before}</dd>
                            </div>
                          )}
                          <div className={`min-w-0 break-words px-3 py-2 text-stone-900 dark:text-zinc-100 ${isIncluded(id) ? "bg-emerald-50/75 dark:bg-emerald-500/10" : "bg-stone-100 dark:bg-white/[0.06]"}`}>
                            <dt className="text-[11px] font-bold">{isIncluded(id) ? before ? "After" : "Added" : "Suggested"}</dt>
                            <dd className="whitespace-pre-wrap">{after}</dd>
                          </div>
                        </dl>
                        {selectionBase && (
                          <div className="flex justify-end border-t border-stone-200 px-2 py-1.5 dark:border-zinc-800">
                            {renderChangeAction(id, `${label || sectionLabel} edit${changes.length > 1 ? ` ${index + 1}` : ""}`)}
                          </div>
                        )}
                      </div>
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
