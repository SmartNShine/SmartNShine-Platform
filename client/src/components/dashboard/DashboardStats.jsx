import { FileText, Calendar, Sparkles, Layers } from "lucide-react";

export default function DashboardStats({ totalResumes, lastUpdated, proCount }) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {/* Total Resumes */}
      <div className="rounded-3xl border border-stone-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-950/80 p-6 shadow-sm hover:border-stone-300 dark:hover:border-white/15 transition-all">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs sm:text-sm font-bold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              Total Resumes
            </p>
            <p className="text-3xl sm:text-4xl font-extrabold text-stone-900 dark:text-white">
              {totalResumes}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-700 dark:text-zinc-200 border border-stone-200 flex items-center justify-center dark:bg-white/[0.06] dark:border-white/10">
            <FileText className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Last Updated */}
      <div className="rounded-3xl border border-stone-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-950/80 p-6 shadow-sm hover:border-stone-300 dark:hover:border-white/15 transition-all">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs sm:text-sm font-bold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              Last Updated
            </p>
            <p className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-white">
              {lastUpdated}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-700 dark:text-zinc-200 border border-stone-200 flex items-center justify-center dark:bg-white/[0.06] dark:border-white/10">
            <Calendar className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* AI Enhanced */}
      <div className="rounded-3xl border border-stone-200/80 dark:border-white/[0.08] bg-white dark:bg-zinc-950/80 p-6 shadow-sm hover:border-stone-300 dark:hover:border-white/15 transition-all sm:col-span-2 lg:col-span-1">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-xs sm:text-sm font-bold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              AI Optimization Active
            </p>
            <p className="text-3xl sm:text-4xl font-extrabold text-stone-900 dark:text-white">
              {totalResumes}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-700 dark:text-zinc-200 border border-stone-200 flex items-center justify-center dark:bg-white/[0.06] dark:border-white/10">
            <Sparkles className="w-6 h-6" />
          </div>
        </div>
      </div>
    </div>
  );
}
