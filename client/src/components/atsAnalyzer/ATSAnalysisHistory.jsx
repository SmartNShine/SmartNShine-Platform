import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, History, X } from "lucide-react";
import { resumeAPI } from "@/api/api";
import { getErrorMessage } from "@/utils/errorHandler";
import { getScoreTierMeta } from "@/utils/scorePresentation";
import ATSResultsBreakdown from "./ATSResultsBreakdown";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const actionClass = "rounded-lg px-3 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-50 dark:text-brand-300 dark:hover:bg-brand-500/10";

function HistoryReport({ report }) {
  const [expandedSections, setExpandedSections] = useState({ recommendations: false, strengths: false, keywords: true });
  const [showAllImprovements, setShowAllImprovements] = useState(false);
  const matchedKeywords = report.result.present_keywords || [];

  return (
    <div className="space-y-4 px-3 pb-3 sm:px-4 sm:pb-4">
      {report.partial && (
        <p className="text-xs text-stone-600 dark:text-zinc-400">
          This older scan retained the job description and keywords only.
        </p>
      )}
      <details className="rounded-xl bg-zinc-50 p-3 dark:bg-white/[0.04]">
        <summary className="cursor-pointer text-sm font-semibold">Job description</summary>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-zinc-700 dark:text-zinc-300">
          {report.jobDescription}
        </p>
      </details>
      {matchedKeywords.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Matching keywords</h3>
          <ul className="flex flex-wrap gap-2">
            {matchedKeywords.map((keyword, index) => (
              <li key={index} className="max-w-full break-words rounded-lg bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                {keyword}
              </li>
            ))}
          </ul>
        </div>
      )}
      <ATSResultsBreakdown
        analysisResult={report.result}
        expandedSections={expandedSections}
        toggleSection={(section) => setExpandedSections((current) => ({ ...current, [section]: !current[section] }))}
        showAllImprovements={showAllImprovements}
        setShowAllImprovements={setShowAllImprovements}
        showRecommendations={!report.partial}
        showStrengths={!report.partial}
      />
    </div>
  );
}

export default function ATSAnalysisHistory({ unarchivedScan }) {
  const dialogId = useId();
  const dialogRef = useRef(null);
  const pageRequest = useRef(null);
  const reportRequest = useRef(null);
  const [history, setHistory] = useState({ analyses: [], nextCursor: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selection, setSelection] = useState(null);

  const localEntry = unarchivedScan && {
    id: unarchivedScan.result.scanId || "current-session",
    sourceLabel: unarchivedScan.sourceLabel,
    jobDescriptionPreview: unarchivedScan.jobDescription.trimStart().slice(0, 180).replace(/\s+/g, " "),
    matchScore: unarchivedScan.result.match_score,
  };
  const entries = localEntry && !history.analyses.some(({ id }) => id === localEntry.id)
    ? [localEntry, ...history.analyses]
    : history.analyses;

  useEffect(() => () => {
    pageRequest.current?.abort();
    reportRequest.current?.abort();
  }, []);

  const loadPage = async (before) => {
    pageRequest.current?.abort();
    const controller = new AbortController();
    pageRequest.current = controller;
    setLoading(true);
    setError("");
    try {
      const { data } = await resumeAPI.listATSAnalyses({ before, signal: controller.signal });
      if (!controller.signal.aborted) {
        setHistory((current) => ({
          analyses: before ? [...current.analyses, ...data.analyses] : data.analyses,
          nextCursor: data.nextCursor,
        }));
      }
    } catch (requestError) {
      if (!controller.signal.aborted) setError(getErrorMessage(requestError));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const loadReport = async (id) => {
    reportRequest.current?.abort();
    if (id === localEntry?.id) {
      setSelection({ id, report: unarchivedScan });
      return;
    }

    const controller = new AbortController();
    reportRequest.current = controller;
    setSelection({ id });
    try {
      const { data } = await resumeAPI.getATSAnalysis(id, { signal: controller.signal });
      if (!controller.signal.aborted) setSelection({ id, report: data });
    } catch (requestError) {
      if (!controller.signal.aborted) setSelection({ id, error: getErrorMessage(requestError) });
    }
  };

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-controls={dialogId}
        onClick={() => {
          dialogRef.current.showModal();
          void loadPage();
        }}
        className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-bold text-zinc-800 transition-colors hover:bg-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 dark:border-white/10 dark:text-zinc-100 dark:hover:bg-white/[0.06]"
      >
        <History className="h-4 w-4 shrink-0" aria-hidden="true" />
        Analysis History
      </button>
      <dialog
        ref={dialogRef}
        id={dialogId}
        aria-labelledby={`${dialogId}-title`}
        onClose={() => {
          pageRequest.current?.abort();
          reportRequest.current?.abort();
          setSelection(null);
          setHistory({ analyses: [], nextCursor: null });
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-xl backdrop:bg-zinc-950/50 open:flex dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800 sm:px-5">
          <h2 id={`${dialogId}-title`} className="text-base font-bold">Job Description Analysis History</h2>
          <button
            type="button"
            aria-label="Close analysis history"
            onClick={() => dialogRef.current.close()}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {entries.length > 0 && (
            <ul className="space-y-2">
              {entries.map((entry) => {
                const expanded = selection?.id === entry.id;
                const isLocal = entry.id === localEntry?.id;
                const matchScore = isLocal ? localEntry.matchScore : entry.matchScore;
                const sourceLabel = (isLocal && localEntry.sourceLabel) || entry.sourceLabel;
                return (
                  <li key={entry.id} className="rounded-xl border border-zinc-200 dark:border-zinc-800">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => {
                        if (!expanded) {
                          void loadReport(entry.id);
                        } else {
                          reportRequest.current?.abort();
                          setSelection(null);
                        }
                      }}
                      className="flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 dark:hover:bg-white/[0.04] sm:px-4"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{entry.jobDescriptionPreview}</span>
                        <span className="mt-1 flex flex-wrap gap-x-2 text-xs text-zinc-600 dark:text-zinc-400">
                          {entry.createdAt ? (
                            <time dateTime={entry.createdAt}>{dateFormat.format(new Date(entry.createdAt))}</time>
                          ) : <span>This session</span>}
                          {sourceLabel && <span className="max-w-full truncate">{sourceLabel}</span>}
                          {entry.partial && !isLocal && <span>Partial report</span>}
                        </span>
                      </span>
                      {Number.isFinite(matchScore) && (
                        <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-bold ${getScoreTierMeta(matchScore).badgeClass}`}>
                          {matchScore}% match
                        </span>
                      )}
                      <ChevronDown className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
                    </button>
                    {expanded && (
                      <>
                        {selection.report ? (
                          <HistoryReport report={selection.report} />
                        ) : selection.error ? (
                          <div className="px-3 pb-3 text-sm">
                            <p role="alert">{selection.error}</p>
                            <button type="button" className={actionClass} onClick={() => loadReport(entry.id)}>Retry report</button>
                          </div>
                        ) : (
                          <p role="status" className="px-3 pb-3 text-sm text-zinc-600 dark:text-zinc-400">Loading report…</p>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {loading && <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">Loading analysis history…</p>}
          {error && (
            <div className="space-y-1">
              <p role="alert" className="text-sm">{error}</p>
              <button type="button" className={actionClass} onClick={() => loadPage(history.nextCursor || undefined)}>Retry history</button>
            </div>
          )}
          {!loading && !error && !entries.length && (
            <p className="py-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
              No analyses yet. Completed ATS scans will appear here.
            </p>
          )}
          {!error && history.nextCursor && (
            <button type="button" className={actionClass} disabled={loading} onClick={() => loadPage(history.nextCursor)}>
              Load older analyses
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}
