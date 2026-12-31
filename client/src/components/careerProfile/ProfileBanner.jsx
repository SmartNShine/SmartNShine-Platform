import { Sparkles, Upload, TrendingUp, MessageSquare } from "lucide-react";

export default function ProfileBanner({
  completeness,
  sections,
  onOpenAIModal,
  onOpenImportModal,
}) {
  return (
    <div className="space-y-6">
      {/* Top Banner Card */}
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-stone-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-950 p-5 sm:p-6 lg:py-6 lg:px-8 shadow-xs">
        {/* Subtle Ambient Glow */}

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-700 dark:text-zinc-200 text-xs font-semibold dark:bg-white/[0.06] dark:border-white/10">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Single Source of Truth</span>
              </div>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5 shadow-xs">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>{completeness?.totalScore || 0}% Complete</span>
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-white tracking-tight">
              Master Career Profile
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
              Your unified professional repository. Enter your career information once and reuse everywhere across resumes, ATS analysis, and interview prep.
            </p>
          </div>

          {/* Quick Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={onOpenAIModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 bg-stone-100 dark:bg-white/[0.06] text-stone-700 dark:text-zinc-200 hover:bg-stone-200 dark:hover:bg-white/[0.06] text-xs font-semibold transition-all shadow-xs hover:shadow-sm active:scale-95 cursor-pointer dark:border-white/10"
              title="Paste raw notes and let AI structure it"
            >
              <Sparkles className="w-3.5 h-3.5 text-brand-600" />
              <span>AI Fast Import</span>
            </button>

            <button
              onClick={onOpenImportModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-zinc-950 text-stone-800 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800 text-xs font-semibold transition-all shadow-xs hover:shadow-sm active:scale-95 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-brand-600" />
              <span>Import from Resume</span>
            </button>

            <a
              href="/career-qa"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 bg-stone-100 text-stone-700 dark:text-zinc-200 hover:bg-stone-200 text-xs font-semibold transition-all shadow-xs hover:shadow-sm active:scale-95 cursor-pointer dark:bg-white/[0.06] dark:border-white/10 dark:hover:bg-white/10"
            >
              <MessageSquare className="w-3.5 h-3.5 text-brand-600" />
              <span>Application Q&A</span>
            </a>
          </div>
        </div>
      </div>

      {/* Completeness & Metrics Grid */}
      <div className="bg-white dark:bg-zinc-950/90 rounded-2xl p-4 sm:p-5 border border-stone-200/80 dark:border-white/[0.08] shadow-sm dark:shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-bold text-stone-500 dark:text-zinc-400 uppercase tracking-wider">
            Profile Completeness
          </p>
          <span className="text-xl font-extrabold text-brand-700 dark:text-brand-400">
            {completeness?.totalScore || 0}%
          </span>
        </div>

        <div className="w-full bg-stone-100 dark:bg-zinc-900 h-2.5 rounded-full overflow-hidden mb-5">
          <div
            className="h-full bg-gradient-to-r from-brand-500 via-brand-500 to-emerald-500 transition-all duration-500 rounded-full"
            style={{ width: `${completeness?.totalScore || 0}%` }}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {sections
            .filter((s) => s.id !== "additional")
            .map((s) => {
              const score = completeness?.sections?.[s.id] || 0;
              return (
                <div
                  key={s.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-stone-100 dark:bg-zinc-900/60 border border-stone-100 dark:border-white/[0.06] text-xs"
                >
                  <span className="text-stone-600 dark:text-zinc-400 truncate font-medium">
                    {s.label}
                  </span>
                  <span
                    className={`font-bold ml-1.5 text-xs ${
                      score >= 80
                        ? "text-emerald-600 dark:text-emerald-400"
                        : score > 0
                        ? "text-brand-600 dark:text-brand-400"
                        : "text-stone-400"
                    }`}
                  >
                    {score >= 80 ? "✓" : `${score}%`}
                  </span>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
