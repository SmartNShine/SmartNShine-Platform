import { FileText, Edit, Edit3, Trash2, Calendar, CreditCard, Lock, CheckCircle2, User } from "lucide-react";

export default function ResumeCard({
  resume,
  isAdmin,
  onLoad,
  onEditInfo,
  onDelete,
  onUnlockOneTime,
  getResumeAccessBadge,
}) {
  const isLocked = !isAdmin && resume.access?.upgradeRequired;
  const badge = getResumeAccessBadge(resume);
  const BadgeIcon = badge.icon;

  const formattedDate = new Date(resume.updatedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <article
      className={`group rounded-3xl border p-6 sm:p-7 flex flex-col justify-between transition-all duration-300 shadow-sm hover:shadow-xl bg-white dark:bg-zinc-950 ${
        isLocked
          ? "border-stone-200 bg-stone-100 dark:bg-white/[0.06] dark:border-white/10"
          : "border-stone-200/90 dark:border-white/[0.1] hover:border-stone-300 dark:hover:border-white/20"
      }`}
    >
      <div className="space-y-4">
        {/* Top Header Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border shadow-2xs ${
                isLocked
                  ? "bg-stone-100 text-stone-700 dark:text-zinc-200 border-stone-200 dark:bg-white/[0.06] dark:border-white/10"
                  : "bg-stone-100 text-stone-700 dark:text-zinc-200 border-stone-200 dark:bg-white/[0.06] dark:border-white/10"
              }`}
            >
              {isLocked ? <Lock className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
            </div>

            <div className="min-w-0">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${badge.className}`}>
                <BadgeIcon className="h-3 w-3" />
                <span>{badge.label}</span>
              </span>
            </div>
          </div>

          <button
            onClick={() => onEditInfo(resume)}
            className="p-2 text-stone-400 hover:text-brand-700 dark:hover:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-500/10 rounded-xl transition-colors cursor-pointer"
            title="Edit resume name & notes"
          >
            <Edit3 className="w-4 h-4" />
          </button>
        </div>

        {/* Resume Title & Target Name */}
        <div className="space-y-1.5 pt-1">
          <h3 className="text-lg sm:text-xl font-bold text-stone-900 dark:text-white tracking-tight line-clamp-1 group-hover:text-brand-700 dark:group-hover:text-brand-400 transition-colors">
            {resume.resumeTitle || resume.name || "Untitled Resume"}
          </h3>

          {resume.name && (
            <p className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-stone-600 dark:text-zinc-400">
              <User className="w-3.5 h-3.5 text-stone-400" />
              <span className="truncate">{resume.name}</span>
            </p>
          )}

          {resume.description && (
            <p className="text-xs sm:text-sm text-stone-600 dark:text-zinc-400 line-clamp-2 leading-relaxed pt-1">
              {resume.description}
            </p>
          )}
        </div>

        {/* Date Meta */}
        <div className="flex items-center gap-2 text-xs sm:text-sm text-stone-500 dark:text-zinc-400 pt-1">
          <Calendar className="w-4 h-4 text-stone-400" />
          <span>Updated {formattedDate}</span>
        </div>
      </div>

      {/* Action Footer */}
      <div className="pt-6 mt-6 border-t border-stone-100 dark:border-white/[0.08] flex items-center gap-3">
        <button
          type="button"
          onClick={() => onLoad(resume._id)}
          className="flex-1 flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-white dark:text-black dark:hover:bg-gray-100 font-bold transition-all duration-200 text-xs sm:text-sm shadow-xs active:scale-95 cursor-pointer"
        >
          <Edit className="w-4 h-4" />
          <span>Edit in Builder</span>
        </button>

        {isLocked && (
          <button
            type="button"
            onClick={() => onUnlockOneTime(resume)}
            className="p-3 border border-stone-200 bg-stone-100 text-stone-700 dark:text-zinc-200 hover:bg-stone-200 rounded-2xl transition-all cursor-pointer dark:bg-white/[0.06] dark:border-white/10 dark:hover:bg-white/10"
            title="Unlock AI & Export with One-Time Access"
          >
            <CreditCard className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onDelete(resume._id)}
          className="p-3 border border-stone-200 dark:border-white/10 text-stone-400 hover:border-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-2xl transition-all cursor-pointer"
          title="Delete Resume"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </article>
  );
}
