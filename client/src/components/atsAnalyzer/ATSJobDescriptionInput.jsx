import { FileText, CheckCircle2, WandSparkles } from "lucide-react";

const SAMPLE_JOB_DESCRIPTIONS = [
 { role: "Mechanical Design Engineer", text: "Job Title: Mechanical Design Engineer\nRequired: Mechanical design fundamentals, CAD drawings, tolerance analysis, engineering documentation and teamwork.\nPreferred: SolidWorks or equivalent CAD experience. Academic or industrial design projects are welcome." },
 { role: "Financial Analyst", text: "Job Title: Financial Analyst\nRequired: Financial statement analysis, spreadsheet skills, budgeting, clear reporting and attention to detail.\nPreferred: Financial modeling experience. No software engineering background is required." },
 { role: "Software Developer", text: "Job Title: Software Developer\nRequired: Programming fundamentals, application testing and teamwork.\nPreferred: Experience with React, Node.js or equivalent application frameworks. Academic projects or internships are welcome." },
];

export default function ATSJobDescriptionInput({
  jobDescription,
  setJobDescription,
}) {
  return (
    <div className="bg-white dark:bg-zinc-950 rounded-3xl p-6 sm:p-7 border border-zinc-200/90 dark:border-white/10 shadow-xs space-y-4">
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center bg-stone-100 border border-stone-200 text-stone-700 dark:bg-white/[0.06] dark:text-zinc-200 dark:border-white/10">
            <FileText className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-stone-900 dark:text-white">
              Job description (optional)
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-zinc-400">
              Paste a job for compatibility analysis, or leave blank for general resume quality.
            </p>
          </div>
        </div>

        {/* Quick sample chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mr-1 inline-flex items-center gap-1.5">
            <WandSparkles className="w-3.5 h-3.5 text-brand-500" aria-hidden="true" /> Try a sample:
          </span>
          {SAMPLE_JOB_DESCRIPTIONS.map((sample, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setJobDescription(sample.text)}
              className="text-xs font-medium px-2.5 py-1 rounded-full border border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-300 hover:border-brand-500/40 hover:bg-brand-500/10 hover:text-brand-700 dark:hover:text-brand-400 transition-colors cursor-pointer"
            >
              {sample.role}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <textarea
          maxLength={20000}
          value={jobDescription}
          onChange={(e) => setJobDescription(e.target.value)}
          placeholder="Paste the complete job description here...&#10;&#10;Include:&#10;• Required skills and technologies&#10;• Qualifications and years of experience&#10;• Core job responsibilities&#10;• Preferred / nice-to-have tools"
          rows={9}
          className="w-full p-4 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-white/[0.03] text-stone-900 dark:text-zinc-100 placeholder-stone-400 dark:placeholder-zinc-600 focus:ring-2 focus:ring-brand-500 focus:outline-none transition-all resize-y text-sm sm:text-base font-normal leading-relaxed"
        />
      </div>

      <div className="flex items-center justify-between gap-3 text-xs text-stone-500 dark:text-zinc-400">
        <span>{jobDescription.length.toLocaleString()} characters</span>
        {jobDescription.length > 100 && (
          <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Good length
          </span>
        )}
      </div>
    </div>
  );
}
