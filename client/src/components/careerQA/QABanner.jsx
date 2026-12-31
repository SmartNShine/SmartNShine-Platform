import { Sparkles, Star, Flame, Briefcase, Plus } from "lucide-react";

export default function QABanner({
  totalSaved,
  onOpenJobModal,
  onOpenProjectModal,
  onOpenCustomModal,
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-stone-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-950 p-5 sm:p-6 lg:py-6 lg:px-8 shadow-xs mb-6">
      {/* Subtle Ambient Glow */}

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-700 dark:text-zinc-200 text-xs font-semibold dark:bg-white/[0.06] dark:border-white/10">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI-Grounded Studio</span>
            </div>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 dark:text-zinc-200 border border-stone-200 flex items-center gap-1.5 shadow-xs dark:bg-white/[0.06] dark:border-white/10">
              <Star className="w-3 h-3 fill-brand-400 text-brand-400" />
              <span>{totalSaved} Saved Answers</span>
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-white tracking-tight">
            Personalized Career Q&A Bank
          </h1>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
            Tailored interview responses automatically crafted from your verified projects, skills, and background. Zero hallucination.
          </p>
        </div>

        {/* Action Buttons Toolbar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onOpenJobModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 bg-stone-100 dark:bg-white/[0.06] text-stone-700 dark:text-zinc-200 hover:bg-stone-200 dark:hover:bg-white/[0.06] text-xs font-semibold transition-all shadow-xs hover:shadow-sm active:scale-95 cursor-pointer dark:border-white/10"
          >
            <Flame className="w-3.5 h-3.5 text-brand-500" />
            <span>Prepare for a Job</span>
          </button>

          <button
            onClick={onOpenProjectModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 bg-stone-100 dark:bg-white/[0.06] text-stone-700 dark:text-zinc-200 hover:bg-stone-200 dark:hover:bg-white/[0.06] text-xs font-semibold transition-all shadow-xs hover:shadow-sm active:scale-95 cursor-pointer dark:border-white/10"
          >
            <Briefcase className="w-3.5 h-3.5 text-brand-600" />
            <span>Project Architecture Q&A</span>
          </button>

          <button
            onClick={onOpenCustomModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-zinc-950 text-stone-800 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800 text-xs font-semibold transition-all shadow-xs hover:shadow-sm active:scale-95 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-brand-600" />
            <span>Add Question</span>
          </button>
        </div>
      </div>
    </div>
  );
}
