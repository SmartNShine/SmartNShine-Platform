import {
  Lightbulb,
  SearchX,
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  PencilLine,
} from "lucide-react";

export default function ATSResultsBreakdown({
  analysisResult,
  expandedSections,
  toggleSection,
  showAllImprovements,
  setShowAllImprovements,
  onEditResume,
  showRecommendations = true,
  showKeywords = true,
  showStrengths = true,
}) {
  const improvements = analysisResult.improvements || [];
  const strengths = analysisResult.strengths || [];
  const missingKeywords = analysisResult.missing_keywords || [];
  const visibleImprovements = showAllImprovements
    ? improvements
    : improvements.slice(0, 5);

  return (
    <div className="space-y-4">
      {[
        ["Missing required qualifications", analysisResult.missing_required_skills],
        ["Missing preferred qualifications", analysisResult.missing_preferred_skills],
        ["Qualification gaps", analysisResult.qualification_gaps],
        ["Experience gaps", analysisResult.experience_gaps],
        ["Transferable skills", analysisResult.transferable_skills],
        ["Score explanations", analysisResult.score_explanations],
        ["Interview preparation topics", analysisResult.interview_topics],
        ["Learning recommendations", analysisResult.learning_recommendations],
      ].filter(([, items]) => items?.length).map(([title, items]) => (
        <details key={title} className="rounded-2xl border border-stone-200 p-4 dark:border-white/10">
          <summary className="cursor-pointer text-sm font-semibold">{title}</summary>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-stone-600 dark:text-zinc-400">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </details>
      ))}
      {analysisResult.jobAnalysis && <details className="rounded-2xl border border-stone-200 p-4 dark:border-white/10">
        <summary className="cursor-pointer text-sm font-semibold">Job requirements: {analysisResult.jobAnalysis.jobTitle || "Target role"}</summary>
        <dl className="mt-3 space-y-2 text-sm">{Object.entries(analysisResult.jobAnalysis).filter(([, value]) => Array.isArray(value) ? value.length : value).map(([key, value]) => <div key={key}><dt className="font-semibold">{key.replace(/([A-Z])/g, " $1")}</dt><dd className="text-stone-600 dark:text-zinc-400">{Array.isArray(value) ? value.join("; ") : value}</dd></div>)}</dl>
      </details>}

      {/* 1. Top Recommendations */}
      {showRecommendations && <div className="bg-white dark:bg-zinc-950 rounded-3xl p-5 sm:p-6 border border-zinc-200/90 dark:border-white/10 shadow-xs">
        <button
          type="button"
          onClick={() => toggleSection("recommendations")}
          className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-stone-100 dark:bg-white/[0.06] border border-stone-200 rounded-2xl flex items-center justify-center text-stone-700 dark:text-zinc-200 shrink-0 dark:border-white/10">
              <Lightbulb className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h4 className="text-base sm:text-lg font-bold text-stone-900 dark:text-white">
                Recommendations
              </h4>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-zinc-400">
                {improvements.length} high-impact improvements detected
              </p>
            </div>
          </div>
          {expandedSections.recommendations ? (
            <ChevronUp className="w-5 h-5 text-stone-400" />
          ) : (
            <ChevronDown className="w-5 h-5 text-stone-400" />
          )}
        </button>

        {expandedSections.recommendations && (
          <div className="mt-4 space-y-2.5 pt-2 border-t border-stone-100 dark:border-white/5">
            {visibleImprovements.length > 0 ? (
              visibleImprovements.map((tip, index) => (
                <div
                  key={index}
                  className="flex flex-col items-stretch gap-3 rounded-2xl border border-zinc-200 p-3.5 dark:border-white/10 sm:flex-row sm:items-start"
                >
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-stone-100 text-stone-700 dark:text-zinc-200 text-xs font-bold shrink-0 tabular-nums dark:bg-white/[0.06]">
                    {index + 1}
                  </span>
                  <p className="text-xs sm:text-sm font-medium text-stone-800 dark:text-zinc-200 leading-relaxed">
                    {tip}
                  </p>
                  {onEditResume && (
                    <button
                      type="button"
                      onClick={() => onEditResume(tip)}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-stone-100 px-2.5 py-2 text-[11px] font-bold text-stone-700 dark:text-zinc-200 transition-colors hover:bg-stone-200 sm:ml-auto dark:bg-white/[0.06] dark:border-white/10 dark:hover:bg-white/10"
                    >
                      <PencilLine className="h-3.5 w-3.5" />
                      Edit this improvement
                    </button>
                  )}
                </div>
              ))
            ) : (
              <p className="text-xs sm:text-sm text-stone-500 dark:text-zinc-400 py-2">
                No critical improvements needed for this section.
              </p>
            )}

            {improvements.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllImprovements((prev) => !prev)}
                className="w-full py-2.5 text-xs sm:text-sm font-semibold text-brand-700 dark:text-brand-400 hover:bg-brand-500/10 rounded-xl transition-colors cursor-pointer"
              >
                {showAllImprovements
                  ? "Show Less Recommendations"
                  : `Show All ${improvements.length} Recommendations (+${
                      improvements.length - 5
                    })`}
              </button>
            )}
          </div>
        )}
      </div>}

      {/* 2. Missing Keywords */}
      {showKeywords && <div className="bg-white dark:bg-zinc-950 rounded-3xl p-5 sm:p-6 border border-zinc-200/90 dark:border-white/10 shadow-xs">
        <button
          type="button"
          onClick={() => toggleSection("keywords")}
          className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-rose-500/10 dark:bg-rose-500/20 border border-rose-500/20 rounded-2xl flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
              <SearchX className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h4 className="text-base sm:text-lg font-bold text-stone-900 dark:text-white">
                Missing Keywords
              </h4>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-zinc-400">
                {missingKeywords.length} essential job terms absent from your resume
              </p>
            </div>
          </div>
          {expandedSections.keywords ? (
            <ChevronUp className="w-5 h-5 text-stone-400" />
          ) : (
            <ChevronDown className="w-5 h-5 text-stone-400" />
          )}
        </button>

        {expandedSections.keywords && (
          <div className="mt-4 pt-2 border-t border-stone-100 dark:border-white/5">
            {missingKeywords.length > 0 ? (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {missingKeywords.map((keyword, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-bold"
                    >
                      <span>+</span>
                      <span>{keyword}</span>
                    </span>
                  ))}
                </div>
                {onEditResume && (
                  <button
                    type="button"
                    onClick={() => onEditResume(`Review missing keywords: ${missingKeywords.join(", ")}`)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-3 text-xs font-extrabold text-white shadow-lg shadow-rose-500/20 transition-colors hover:bg-rose-700"
                  >
                    <PencilLine className="h-4 w-4" />
                    Review Missing Keywords in Editor
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-stone-500 dark:text-zinc-400 py-2">
                No missing keywords! Your resume matches the job requirements closely.
              </p>
            )}
          </div>
        )}
      </div>}

      {/* 3. Strengths & Verified Signals */}
      {showStrengths && <div className="bg-white dark:bg-zinc-950 rounded-3xl p-5 sm:p-6 border border-zinc-200/90 dark:border-white/10 shadow-xs">
        <button
          type="button"
          onClick={() => toggleSection("strengths")}
          className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-500/10 dark:bg-emerald-500/20 border border-emerald-500/20 rounded-2xl flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <BadgeCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h4 className="text-base sm:text-lg font-bold text-stone-900 dark:text-white">
                Strengths
              </h4>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-zinc-400">
                {strengths.length} verified matching qualifications
              </p>
            </div>
          </div>
          {expandedSections.strengths ? (
            <ChevronUp className="w-5 h-5 text-stone-400" />
          ) : (
            <ChevronDown className="w-5 h-5 text-stone-400" />
          )}
        </button>

        {expandedSections.strengths && (
          <div className="mt-4 space-y-2.5 pt-2 border-t border-stone-100 dark:border-white/5">
            {strengths.length > 0 ? (
              strengths.map((strength, index) => (
                <div
                  key={index}
                  className="flex items-start gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5"
                >
                  <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <p className="text-xs sm:text-sm font-medium text-emerald-900 dark:text-emerald-200 leading-relaxed">
                    {strength}
                  </p>
                </div>
              ))
            ) : (
              <p className="text-xs sm:text-sm text-stone-500 dark:text-zinc-400 py-2">
                No matching strengths calculated.
              </p>
            )}
          </div>
        )}
      </div>}
    </div>
  );
}
