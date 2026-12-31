import { BarChart3, ChevronRight } from "lucide-react";

export default function EditorMiniScoreBar({ atsScore, onOpenAnalysis }) {
  if (!atsScore) return null;

  const isHigh = atsScore.totalScore >= 80;
  const isMid = atsScore.totalScore >= 60;

  const bgColor = isHigh ? "#dcfce7" : isMid ? "#fef9c3" : "#fee2e2";
  const textColor = isHigh ? "#15803d" : isMid ? "#854d0e" : "#b91c1c";
  const dotColor = isHigh ? "#16a34a" : isMid ? "#ca8a04" : "#dc2626";

  return (
    <div className="relative z-20 mb-3 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm border border-stone-200/90 dark:border-zinc-800 rounded-xl shadow-xs">
      <div className="flex items-center justify-between px-3.5 py-2.5 gap-3">
        {/* Left: Score pills */}
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs font-semibold text-stone-700 dark:text-gray-300 hidden sm:block shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-brand-700" /> Resume Score
            </span>
          </span>

          {/* ATS pill */}
          <div
            className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0"
            style={{ backgroundColor: bgColor, color: textColor }}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: dotColor }}
            />
            ATS {atsScore.totalScore}/100
          </div>

          {/* Mini progress bar */}
          <div className="hidden sm:flex items-center gap-2 w-24 shrink-0">
            <div className="flex-1 h-1.5 bg-stone-200 dark:bg-zinc-700 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${atsScore.totalScore}%`,
                  backgroundColor: dotColor,
                }}
              />
            </div>
          </div>

          {/* Level label */}
          <span className="hidden md:block text-xs text-stone-500 dark:text-gray-400 truncate">
            {atsScore.level?.label}
          </span>
        </div>

        {/* Right: CTA button */}
        <button
          onClick={onOpenAnalysis}
          className="shrink-0 flex items-center gap-1 text-xs font-semibold text-brand-700 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 bg-brand-50 dark:bg-brand-900/20 hover:bg-brand-100 dark:hover:bg-brand-900/40 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
        >
          <span>Full Analysis</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
