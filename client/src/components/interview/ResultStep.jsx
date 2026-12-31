import React from "react";
import {
  Award,
  BarChart3,
  CheckCircle,
  XCircle,
  BookOpen,
  RefreshCw,
  Calendar,
  FileText,
  Sparkles,
  Lightbulb,
} from "lucide-react";
import { IntegrityTimeline } from "./proctoring/IntegrityTimeline";

const defaultFormatTime = (seconds) => {
  if (!seconds || isNaN(seconds)) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
};

// Result Step Component
export const ResultStep = ({
  result,
  canStartNewInterview = true,
  elapsedTime,
  formatTime,
  onNewInterview,
  onRetry,
  onViewHistory,
}) => {
  if (!result) return null;

  // Skills this interview did not measure have no score; leave them out instead of showing 0.
  const scored = (group) => Object.entries(group || {}).filter(([, item]) => typeof item?.score === "number");
  const competencies = scored(result.radarCompetencies);
  const skills = scored(result.skillBreakdown);

  const safeFormatTime = typeof formatTime === "function" ? formatTime : defaultFormatTime;

  const scoreColor =
    result.overallScore >= 70
      ? "text-green-500"
      : result.overallScore >= 50
        ? "text-yellow-500"
        : "text-red-500";

  return (
    <div className="mx-auto max-w-[1200px] space-y-4">
      {/* Overall Score */}
      <div className="bg-white dark:bg-zinc-950 rounded-xl border border-gray-200 dark:border-white/10 p-4 sm:p-5 text-center">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-3">
          <Award className="w-4 h-4" />
          Interview Complete
        </div>
        <h2 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-white mb-3">
          Your Performance Report
        </h2>
        <div className="relative w-24 h-24 mx-auto mb-3">
          <svg viewBox="0 0 144 144" className="w-full h-full transform -rotate-90">
            <circle
              cx="72"
              cy="72"
              r="64"
              fill="none"
              stroke="currentColor"
              strokeWidth="10"
              className="text-gray-200 dark:text-white/10"
            />
            <circle
              cx="72"
              cy="72"
              r="64"
              fill="none"
              stroke="url(#scoreGradient)"
              strokeWidth="10"
              strokeDasharray={`${(result.overallScore / 100) * 402} 402`}
              strokeLinecap="round"
            />
            <defs>
              <linearGradient
                id="scoreGradient"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop
                  offset="0%"
                  className={`${result.overallScore >= 70 ? "stop-color-green-500" : result.overallScore >= 50 ? "stop-color-yellow-500" : "stop-color-red-500"}`}
                  style={{
                    stopColor:
                      result.overallScore >= 70
                        ? "#22c55e"
                        : result.overallScore >= 50
                          ? "#eab308"
                          : "#ef4444",
                  }}
                />
                <stop
                  offset="100%"
                  className={`${result.overallScore >= 70 ? "stop-color-emerald-500" : result.overallScore >= 50 ? "stop-color-orange-500" : "stop-color-pink-500"}`}
                  style={{
                    stopColor:
                      result.overallScore >= 70
                        ? "#10b981"
                        : result.overallScore >= 50
                          ? "#f97316"
                          : "#ec4899",
                  }}
                />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className={`text-2xl font-semibold tabular-nums ${scoreColor}`}>
              {result.overallScore}
            </span>
          </div>
        </div>
        <p className="text-base font-semibold text-gray-700 dark:text-gray-300">
          {result.grade} - {result.performanceLevel}
        </p>
        <p className="text-gray-500 dark:text-gray-400 mt-2">
          Duration: {safeFormatTime(elapsedTime || result?.duration || 0)} |{" "}
          {result.metrics?.answeredQuestions || 0}/{result.metrics?.totalQuestions || 0}{" "}
          questions answered
        </p>
      </div>

      {/* Summary */}
      <div className="bg-white dark:bg-zinc-950 rounded-xl border border-gray-200 dark:border-white/10 p-4 sm:p-5">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
          Summary
        </h3>
        <p className="text-gray-600 dark:text-gray-400 leading-relaxed">
          {result.summary}
          <span className="mt-2 block text-xs text-gray-500">Practice feedback based on this session, not a hiring decision.</span>
        </p>
      </div>

      {/* 5D Executive Radar Competencies */}
      {competencies.length > 0 && (
        <div className="bg-white dark:bg-zinc-950 rounded-xl border border-amber-200 dark:border-amber-500/20 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-700 dark:text-amber-400" />
              Role-Relevant Competency Review
            </h3>
            <span className="text-xs px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-500/30">
              Bloom Cognitive Evaluation
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {competencies.map(([key, item]) => {
              const labelMap = {
                technicalDepth: "Professional Knowledge & Accuracy",
                architecturalTradeoffs: "Practical Reasoning & Trade-offs",
                evidenceAndGrounding: "Evidence & Concrete Grounding",
                starProblemSolving: "STAR & Practical Ownership",
                communicationSignal: "Communication Clarity",
              };
              const score = item?.score || 0;
              return (
                <div
                  key={key}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.025] border border-slate-200/80 dark:border-white/10 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-bold text-slate-800 dark:text-gray-200">
                        {labelMap[key] || key}
                      </span>
                      <span
                        className={`text-xs font-mono font-bold ${
                          score >= 80
                            ? "text-emerald-600 dark:text-emerald-400"
                            : score >= 60
                            ? "text-blue-600 dark:text-blue-400"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {score}%
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-white/10 rounded-full h-1.5 mb-2 overflow-hidden">
                      <div
                        className={`h-1.5 rounded-full ${
                          score >= 80
                            ? "bg-emerald-500"
                            : score >= 60
                            ? "bg-blue-500"
                            : "bg-amber-500"
                        }`}
                        style={{ width: `${score}%` }}
                      />
                    </div>
                  </div>
                  {item?.summary && (
                    <p className="text-[11px] text-slate-600 dark:text-gray-400 leading-relaxed mt-1">
                      {item.summary}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Skill Breakdown */}
      {skills.length > 0 && (
        <div className="bg-white dark:bg-zinc-950 rounded-xl border border-gray-200 dark:border-white/10 p-4 sm:p-5">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-5 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-amber-700 dark:text-amber-400" />
            Skill Breakdown
          </h3>
          <div className="space-y-5">
            {skills.map(([skill, data]) => (
              <div key={skill}>
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-gray-700 dark:text-gray-300 capitalize font-medium">
                    {skill.replace(/([A-Z])/g, " $1").trim()}
                  </span>
                  <span
                    className={`font-bold ${data.score >= 70 ? "text-green-500" : data.score >= 50 ? "text-yellow-500" : "text-red-500"}`}
                  >
                    {data.score}%
                  </span>
                </div>
                <div className="w-full bg-gray-200 dark:bg-white/10 rounded-full h-2.5 overflow-hidden">
                  <div
                    className={`h-2.5 rounded-full transition-all duration-500 ${
                      data.score >= 70
                        ? "bg-gradient-to-r from-green-500 to-emerald-500"
                        : data.score >= 50
                          ? "bg-gradient-to-r from-yellow-500 to-orange-500"
                          : "bg-gradient-to-r from-red-500 to-amber-500"
                    }`}
                    style={{ width: `${data.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI Proctoring & Integrity Audit Timeline */}
      {result.proctoringAudit && (
        <IntegrityTimeline
          proctoringAudit={result.proctoringAudit}
          videoRecordingUrl={result.videoRecordingUrl}
          sessionId={result.sessionId?._id || result.sessionId}
        />
      )}

      {/* Strengths & Weaknesses */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-zinc-950 rounded-xl border border-green-200 dark:border-green-500/20 p-4 sm:p-5">
          <h3 className="text-lg font-semibold text-green-600 dark:text-green-400 mb-4 flex items-center gap-2">
            <CheckCircle className="w-5 h-5" />
            Demonstrated Strengths
          </h3>
          <ul className="space-y-3">
            {result.strengths?.map((s, i) => (
              <li
                key={i}
                className="text-gray-600 dark:text-gray-400 flex items-start gap-3 text-sm leading-relaxed"
              >
                <span className="w-2 h-2 rounded-full bg-green-500 mt-2 flex-shrink-0"></span>
                {s}
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white dark:bg-zinc-950 rounded-xl border border-red-200 dark:border-red-500/20 p-4 sm:p-5">
          <h3 className="text-lg font-semibold text-red-600 dark:text-red-400 mb-4 flex items-center gap-2">
            <XCircle className="w-5 h-5" />
            Areas for Technical Growth
          </h3>
          <ul className="space-y-3">
            {result.weaknesses?.map((w, i) => (
              <li
                key={i}
                className="text-gray-600 dark:text-gray-400 flex items-start gap-3 text-sm leading-relaxed"
              >
                <span className="w-2 h-2 rounded-full bg-red-500 mt-2 flex-shrink-0"></span>
                {w}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 14-Day Growth Roadmap */}
      {result.studyRoadmap?.length > 0 && (
        <div className="bg-white dark:bg-zinc-950 rounded-xl border border-amber-200 dark:border-amber-500/20 p-4 sm:p-5">
          <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-amber-700 dark:text-amber-400" />
            Personalized 14-Day Growth Roadmap
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {result.studyRoadmap.map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.025] border border-slate-200/80 dark:border-white/10"
              >
                <span className="text-[11px] font-mono font-bold uppercase text-amber-700 dark:text-amber-400">
                  {item.day}
                </span>
                <h4 className="text-sm font-bold text-slate-800 dark:text-gray-200 mt-1 mb-2">
                  {item.focus}
                </h4>
                <p className="text-xs text-slate-500 dark:text-gray-400">
                  <span className="font-semibold text-slate-700 dark:text-gray-300">Resource:</span>{" "}
                  {item.recommendedResource}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Resume Optimization Recommendations */}
      {result.resumeImprovements?.length > 0 && (
        <div className="bg-white dark:bg-zinc-950 rounded-xl border border-amber-200 dark:border-amber-500/20 p-4 sm:p-5">
          <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
            <FileText className="w-5 h-5 text-amber-700 dark:text-amber-400" />
            Resume Bullet Optimization Suggestions
          </h3>
          <ul className="space-y-2.5">
            {result.resumeImprovements.map((tip, idx) => (
              <li
                key={idx}
                className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.025] border border-slate-200/80 dark:border-white/10 text-xs text-slate-700 dark:text-gray-300 flex items-start gap-2.5"
              >
                <Lightbulb className="mt-px h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Practice Areas */}
      {result.practiceAreas?.length > 0 && (
        <div className="bg-white dark:bg-zinc-950 rounded-xl border border-gray-200 dark:border-white/10 p-4 sm:p-5">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-amber-700 dark:text-amber-400" />
            Recommended Practice Areas
          </h3>
          <div className="flex flex-wrap gap-2">
            {result.practiceAreas.map((area, i) => (
              <span
                key={i}
                className="px-4 py-2 bg-gradient-to-r from-amber-500/10 to-amber-500/10 dark:from-amber-500/20 dark:to-amber-500/20 text-amber-700 dark:text-amber-400 rounded-full text-sm font-medium border border-amber-500/20"
              >
                {area}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-4">
        {canStartNewInterview && (
          <button
            onClick={onNewInterview || onRetry}
            className="flex-1 py-3 bg-zinc-900 hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 text-white font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors"
          >
            <RefreshCw className="w-5 h-5" />
            Practice Again
          </button>
        )}
        <button
          onClick={onViewHistory || (() => { window.location.href = "/interview/history"; })}
          className="flex-1 py-4 bg-gray-100/80 hover:bg-gray-200 dark:bg-white/10 dark:hover:bg-white/20 border border-amber-500/30 text-amber-700 dark:text-amber-400 hover:border-amber-500/50 font-semibold rounded-xl flex items-center justify-center gap-2 transition-all"
        >
          <BarChart3 className="w-5 h-5" />
          View History
        </button>
      </div>
    </div>
  );
};
