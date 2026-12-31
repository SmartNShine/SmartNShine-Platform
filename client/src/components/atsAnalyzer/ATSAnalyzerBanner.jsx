import { ScanSearch, Zap, Brain, Award } from "lucide-react";

export default function ATSAnalyzerBanner({ actions }) {
  return (
    <div className="relative flex flex-col gap-4 overflow-hidden rounded-2xl sm:rounded-3xl border border-stone-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-950 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between lg:gap-6 lg:py-6 lg:px-8 shadow-xs mb-6">

      <div className="relative z-10 space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-stone-100 border border-stone-200 text-stone-700 dark:text-zinc-200 text-xs font-bold w-fit dark:bg-white/[0.06] dark:border-white/10">
          <ScanSearch className="w-3.5 h-3.5" aria-hidden="true" />
          <span>AI ATS Diagnostic Suite</span>
        </div>

        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-stone-900 dark:text-white tracking-tight">
          ATS Resume Analyzer
        </h1>

        <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-300 max-w-2xl leading-relaxed">
          Review resume quality for any profession. Add a job description to estimate relevant qualification and skill alignment. These estimates do not reproduce an employer’s ATS.
        </p>

        {/* Highlight Pills */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 pt-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300 text-xs font-medium">
            <Zap className="w-3.5 h-3.5 text-brand-500" aria-hidden="true" />
            <span>Keyword Gap Detection</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300 text-xs font-medium">
            <Brain className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" />
            <span>Semantic Role Matching</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300 text-xs font-medium">
            <Award className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
            <span>ATS Compatibility Score</span>
          </div>
        </div>
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 lg:max-w-[55%] lg:shrink-0 lg:justify-end">
          {actions}
        </div>
      )}
    </div>
  );
}
