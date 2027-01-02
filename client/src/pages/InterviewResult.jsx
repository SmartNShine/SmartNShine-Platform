import {averageByMainQuestion, questionLabels, questionProgress} from "../utils/interviewQuestions";
import {useState, useEffect, useMemo} from "react";
import {useParams, useNavigate, Link} from "react-router-dom";
import toast from "react-hot-toast";
import {useAuth} from "@/context/AuthContext";
import interviewAPI from "@/api/interview.api";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  AreaChart,
  Area,
} from "recharts";
import {
  Award,
  Clock,
  Calendar,
  Target,
  TrendingUp,
  TrendingDown,
  Minus,
  ArrowLeft,
  Download,
  Share2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Loader2,
  Sparkles,
  MessageSquare,
  BookOpen,
  Lightbulb,
  Play,
  FileText,
  Briefcase,
  Code,
  Users,
  CheckCircle,
  BarChart3,
  Activity,
  Zap,
  Tag,
  ShieldCheck,
  Check,
} from "lucide-react";
import { IntegrityTimeline } from "@/components/interview/proctoring/IntegrityTimeline";
import { getReportAudit } from "@/components/interview/proctoring/reportAudit";

const typeIcons = {
  "resume-based": FileText,
  "job-description": Briefcase,
  technical: Code,
  behavioral: Users,
  mixed: Sparkles,
};

// The measured dimensions of one answer. A dimension an older session never scored is left out.
const ANSWER_DIMENSIONS = [
  {label: "Relevance", bar: "bg-emerald-500", read: (e) => e.relevance},
  {label: "Accuracy", bar: "bg-blue-500", read: (e) => e.technicalAccuracy},
  {label: "Depth", bar: "bg-violet-500", read: (e) => e.depthAndTradeoffs},
  {label: "Evidence", bar: "bg-brand-500", read: (e) => e.evidenceAndGrounding},
  {label: "Clarity", bar: "bg-cyan-500", read: (e) => e.clarity},
];

const KEY_POINT_STATUS = {
  covered: {label: "covered", tone: "text-emerald-500 dark:text-emerald-400", Icon: Check},
  partial: {label: "partly", tone: "text-amber-600 dark:text-amber-400", Icon: Minus},
  missed: {label: "missed", tone: "text-stone-500 dark:text-gray-400", Icon: Minus},
  wrong: {label: "incorrect", tone: "text-rose-600 dark:text-rose-400", Icon: XCircle},
};

const InterviewResult = () => {
  const {sessionId} = useParams();
  const navigate = useNavigate();
  const {user} = useAuth();

  const [result, setResult] = useState(null);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [expandedQuestion, setExpandedQuestion] = useState(null);
  const [activeChartTab, setActiveChartTab] = useState("progression"); // 'progression' | 'radar'

  useEffect(() => {
    if (!user) {
      navigate("/login");
      return;
    }
    loadResult();
  }, [user, navigate, sessionId]);

  const loadResult = async () => {
    try {
      const response = await interviewAPI.getResult(sessionId);
      setResult(response.data.result);
      setSession(response.data.session);
    } catch (error) {
      console.error("Failed to load result:", error);
      toast.error("Failed to load interview result");
      navigate("/interview/history");
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const formatDuration = (seconds) => {
    if (!seconds) return "N/A";
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  const getScoreColor = (score) => {
    if (typeof score !== "number") return "text-stone-400";
    if (score >= 80) return "text-emerald-400";
    if (score >= 60) return "text-amber-400";
    return "text-rose-400";
  };

  const getScoreBgColor = (score) => {
    if (typeof score !== "number") return "bg-stone-500/10 text-stone-400 border-stone-500/20";
    if (score >= 80) return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
    if (score >= 60) return "bg-amber-500/10 text-amber-400 border-amber-500/20";
    return "bg-rose-500/10 text-rose-400 border-rose-500/20";
  };

  const handleDownloadReport = () => {
    const reportText = generateTextReport();
    const blob = new Blob([reportText], {type: "text/plain"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `interview-report-${session?.role || "mock"}-${sessionId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Report downloaded!");
  };

  const generateTextReport = () => {
    let report = `
========================================
SMARTNSHINE AI INTERVIEW PERFORMANCE REPORT
========================================
Date: ${formatDate(result?.createdAt || session?.createdAt)}
Role: ${session?.role}
Type: ${session?.interviewType}
Experience Level: ${session?.experienceLevel}
Status: ${session?.status}

OVERALL SCORE: ${result?.overallScore || 0}% (${result?.grade || "N/A"})

========================================
QUESTIONS & CANDIDATE ANSWERS
========================================
`;
    const labels = questionLabels(session?.questions);
    session?.questions?.forEach((q, i) => {
      const qText = q.questionText || q.question || `Question ${i + 1}`;
      const ansText = q.userAnswer || q.transcribedText || q.answer || "Not answered";
      const score = q.evaluation?.score ?? q.score ?? "N/A";
      const feedback = q.evaluation?.feedback || q.feedback || "No feedback recorded";

      report += `
[${labels[i].full}] ${qText}
Category: ${q.category || "General"} | Difficulty: ${q.difficulty || "Medium"}
Score: ${score}%
Candidate Answer:
${ansText}

Interviewer Feedback:
${feedback}
----------------------------------------
`;
    });

    if (result?.overallFeedback) {
      report += `
========================================
OVERALL FEEDBACK
========================================
${result.overallFeedback}
`;
    }

    return report;
  };

  // Prepare chart dataset per question
  const perQuestionChartData = useMemo(() => {
    if (!session?.questions) return [];
    const labels = questionLabels(session.questions);
    return session.questions.map((q, idx) => {
      const score =
        typeof q.evaluation?.score === "number"
          ? q.evaluation.score
          : typeof q.score === "number"
            ? q.score
            : 0;
      const hasAnswered = Boolean(
        q.userAnswer || q.transcribedText || q.answer
      );
      return {
        name: labels[idx].short,
        fullName: labels[idx].full,
        score: hasAnswered ? score : 0,
        category: q.category || "General",
        difficulty: q.difficulty || "Medium",
        hasAnswered,
      };
    });
  }, [session]);

  // Scored by the strict-v2 or evidence-v3 rules, where monitoring never changes the score.
  const isAnswerScored = Boolean(result?.scoring?.version) && result.scoring.version !== "strict-v1";

  // Averages of the measured dimensions. Skipped questions count 0, like the overall score.
  const competencyRadarData = useMemo(() => {
    return ANSWER_DIMENSIONS.map(({label, read}) => {
      const score = averageByMainQuestion(session?.questions, (q) => (q.evaluation ? read(q.evaluation) : null));
      return score === null ? null : {subject: label, score, fullMark: 100};
    }).filter(Boolean);
  }, [session]);

  // Calculate highest scoring question
  const bestQuestion = useMemo(() => {
    if (!session?.questions?.length) return null;
    let best = null;
    let maxScore = -1;
    const labels = questionLabels(session.questions);
    session.questions.forEach((q, i) => {
      const s = q.evaluation?.score ?? q.score ?? 0;
      if (s > maxScore && (q.userAnswer || q.transcribedText)) {
        maxScore = s;
        best = {label: labels[i].short, score: s, category: q.category};
      }
    });
    return best;
  }, [session]);

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-100 dark:bg-[#09090b] flex flex-col items-center justify-center gap-4">
        <Loader2 className="w-10 h-10 animate-spin text-brand-600" />
        <p className="text-stone-500 dark:text-gray-400 text-sm animate-pulse">
          Loading interview results and analytical breakdown...
        </p>
      </div>
    );
  }

  if (!result || !session) {
    return (
      <div className="min-h-screen bg-stone-100 dark:bg-[#09090b] flex flex-col items-center justify-center p-4">
        <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-white/10 rounded-xl p-6 max-w-md text-center">
          <AlertCircle className="w-16 h-16 text-rose-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-stone-900 dark:text-white mb-2">
            Interview Report Not Found
          </h2>
          <p className="text-stone-500 dark:text-gray-400 text-sm mb-6">
            The requested session could not be found or has not generated data yet.
          </p>
          <Link
            to="/interview/history"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-action text-action-fg font-medium hover:bg-action-hover transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to History
          </Link>
        </div>
      </div>
    );
  }

  const Icon = typeIcons[session.interviewType] || Sparkles;
  const TrendIcon =
    result.comparisonData?.trend === "improving"
      ? TrendingUp
      : result.comparisonData?.trend === "declining"
        ? TrendingDown
        : Minus;

  const {answered: answeredCount, total: totalCount} = questionProgress(session);
  const labels = questionLabels(session.questions);
  const isPartialSession = session.status !== "completed";
  const reportAudit = getReportAudit(result, session);

  return (
    <div className="min-h-screen bg-stone-100 dark:bg-[#09090b] py-5 sm:py-6 transition-colors">
      <div className="workspace-container !max-w-[1280px] space-y-5">
        {/* Top Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <Link
            to="/interview/history"
            className="inline-flex items-center gap-2 text-sm font-medium text-stone-500 dark:text-gray-400 hover:text-brand-700 dark:hover:text-brand-400 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Interview History
          </Link>

          <div className="flex items-center gap-3">
            <button
              onClick={handleDownloadReport}
              className="inline-flex min-h-9 items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-white/10 text-zinc-700 dark:text-zinc-200 transition-colors"
            >
              <Download className="w-4 h-4 text-brand-500" />
              Download Report
            </button>
            <Link
              to="/interview"
              className="inline-flex min-h-9 items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 transition-colors"
            >
              <Play className="w-4 h-4" />
              Start New Interview
            </Link>
          </div>
        </div>

        {/* Main Overview Card */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-zinc-950 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-white/10">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-lg bg-zinc-100 text-zinc-600 dark:bg-white/[0.06] dark:text-zinc-300 border border-zinc-200 dark:border-white/10 flex items-center justify-center shrink-0">
                <Icon className="w-6 h-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-white">
                    {session.role} Interview Report
                  </h1>
                  {isPartialSession && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-100 border border-stone-200 text-stone-700 capitalize dark:text-zinc-200 dark:bg-white/[0.06] dark:border-white/10">
                      {session.status} Report
                    </span>
                  )}
                </div>
                <p className="text-stone-500 dark:text-gray-400 capitalize text-sm">
                  {session.interviewType?.replace("-", " ")} • {session.experienceLevel} Level
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-2 text-xs text-stone-500 dark:text-gray-400">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-brand-500" />
                    {formatDate(result.createdAt || session.createdAt)}
                  </span>
                  {session.totalDurationSeconds > 0 && (
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-brand-500" />
                      {formatDuration(session.totalDurationSeconds)}
                    </span>
                  )}
                  <span className="flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                    {answeredCount} of {totalCount} Questions Answered
                  </span>
                </div>
              </div>
            </div>

            {/* Score Ring */}
            <div className="flex items-center justify-start sm:justify-end shrink-0">
              <div className="flex items-center gap-3 text-left">
                <div className="relative w-20 h-20 shrink-0">
                  <svg viewBox="0 0 112 112" className="w-full h-full transform -rotate-90">
                    <circle
                      cx="56"
                      cy="56"
                      r="46"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="9"
                      className="text-stone-200 dark:text-white/10"
                    />
                    <circle
                      cx="56"
                      cy="56"
                      r="46"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="9"
                      strokeDasharray={`${2 * Math.PI * 46}`}
                      strokeDashoffset={`${
                        2 * Math.PI * 46 * (1 - (result.overallScore || 0) / 100)
                      }`}
                      strokeLinecap="round"
                      className={`${getScoreColor(result.overallScore)} transition-all duration-1000`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className={`text-lg font-semibold tabular-nums ${getScoreColor(result.overallScore)}`}>
                      {result.overallScore || 0}%
                    </span>
                    <span className="text-xs font-semibold text-stone-500 dark:text-gray-400">
                      Grade {result.grade || "N/A"}
                    </span>
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Performance
                  </p>
                  <p className="mt-0.5 text-[11px] text-stone-500 dark:text-gray-400">
                    {isAnswerScored ? "Answer score" : "Interview score"}
                  </p>
                  {result.scoring?.integrityReviewRequired && (
                    <p className="mt-1 text-xs font-medium text-brand-700 dark:text-brand-300">Integrity review required</p>
                  )}

                  {result.comparisonData && (
                    <div className="flex items-center justify-center gap-1 text-xs">
                      <TrendIcon
                        className={`w-3.5 h-3.5 ${
                          result.comparisonData.trend === "improving"
                            ? "text-emerald-400"
                            : result.comparisonData.trend === "declining"
                              ? "text-rose-400"
                              : "text-stone-400"
                        }`}
                      />
                      <span className="text-stone-500 dark:text-gray-400">
                        {result.comparisonData.trend === "improving"
                          ? `+${result.comparisonData.percentageChange}% improvement`
                          : result.comparisonData.trend === "declining"
                            ? `${result.comparisonData.percentageChange}% decline`
                            : "Steady"}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Quick Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-3 pt-4">
            <div className="px-3 py-1 border-l border-zinc-200 dark:border-white/10">
              <span className="text-xs text-stone-400 block mb-1">Answer Rate</span>
              <div className="flex items-baseline gap-1">
                <span className="text-base font-semibold text-stone-900 dark:text-white">
                  {Math.round((answeredCount / totalCount) * 100)}%
                </span>
                <span className="text-xs text-stone-500">
                  ({answeredCount}/{totalCount})
                </span>
              </div>
            </div>

            <div className="px-3 py-1 border-l border-zinc-200 dark:border-white/10">
              <span className="text-xs text-stone-400 block mb-1">Best Question</span>
              <div className="flex items-baseline gap-1">
                <span className="text-base font-semibold text-emerald-400">
                  {bestQuestion ? bestQuestion.label : "—"}
                </span>
                {bestQuestion && (
                  <span className="text-xs text-emerald-500 font-medium">
                    ({bestQuestion.score}%)
                  </span>
                )}
              </div>
            </div>

            <div className="px-3 py-1 border-l border-zinc-200 dark:border-white/10">
              <span className="text-xs text-stone-400 block mb-1">Avg Response Depth</span>
              <span className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {result.overallScore >= 75 ? "Advanced" : result.overallScore >= 50 ? "Solid" : "Basic"}
              </span>
            </div>

            <div className="px-3 py-1 border-l border-zinc-200 dark:border-white/10">
              <span className="text-xs text-stone-400 block mb-1">Assessment Level</span>
              <span className="text-base font-semibold text-zinc-900 dark:text-zinc-100 capitalize">
                {session.experienceLevel}
              </span>
            </div>
          </div>

          {result.performanceNotes?.hasConductIssue && (
            <div className="mt-6 rounded-xl border border-stone-200 bg-stone-100 px-4 py-3 text-sm text-stone-700 dark:text-zinc-200 dark:bg-white/[0.06] dark:border-white/10">
              <p className="font-semibold">Policy / conduct note</p>
              <p className="mt-1 text-xs leading-relaxed text-brand-800/90 dark:text-brand-100/80">
                One or more answers triggered a conduct or empty-answer score cap.
                {result.performanceNotes.abuseFlags?.length
                  ? ` ${result.performanceNotes.abuseFlags.join(" · ")}`
                  : ""}{" "}
                This affects the performance score only — integrity monitoring is listed separately below.
              </p>
            </div>
          )}
        </div>

        {/* Visual Analytics & Graphs Section */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-zinc-950 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-base font-semibold text-stone-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-brand-500" />
                Performance Visual Analytics
              </h2>
              <p className="text-xs text-stone-500 dark:text-gray-400 mt-0.5">
                Detailed progression chart across each interview question and core evaluation competencies
              </p>
            </div>

            <div className="flex rounded-xl bg-stone-100 dark:bg-zinc-900 p-1 border border-stone-200 dark:border-white/10 self-start sm:self-auto">
              <button
                onClick={() => setActiveChartTab("progression")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  activeChartTab === "progression"
                    ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                    : "text-stone-600 dark:text-gray-400 hover:text-stone-900 dark:hover:text-white"
                }`}
              >
                Question Progression
              </button>
              <button
                onClick={() => setActiveChartTab("radar")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  activeChartTab === "radar"
                    ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                    : "text-stone-600 dark:text-gray-400 hover:text-stone-900 dark:hover:text-white"
                }`}
              >
                Competency Radar
              </button>
            </div>
          </div>

          {/* Tab 1: Per-Question Score Bar / Progression Chart */}
          {activeChartTab === "progression" && (
            <div>
              <div className="h-[270px] min-h-[270px] w-full min-w-0">
                <ResponsiveContainer width="100%" height={270} minWidth={0}>
                  <BarChart
                    data={perQuestionChartData}
                    margin={{top: 15, right: 10, left: -20, bottom: 5}}
                  >
                    <XAxis
                      dataKey="name"
                      stroke="#888888"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#888888"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 75, 100]}
                    />
                    <Tooltip
                      content={({active, payload}) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="bg-zinc-950/95 backdrop-blur-md border border-white/10 p-3 rounded-xl shadow-2xl text-xs text-white">
                              <p className="font-bold text-sm text-amber-400">{data.fullName}</p>
                              <p className="text-stone-400 mt-0.5 capitalize">{data.category} • {data.difficulty}</p>
                              <div className="mt-2 flex items-center justify-between gap-4 font-semibold">
                                <span>Score:</span>
                                <span className={data.score >= 75 ? "text-emerald-400" : data.score >= 50 ? "text-amber-400" : "text-rose-400"}>
                                  {data.hasAnswered ? `${data.score}%` : "Not Answered"}
                                </span>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar
                      dataKey="score"
                      radius={[8, 8, 0, 0]}
                      maxBarSize={45}
                      onClick={(entry, idx) => setExpandedQuestion(idx)}
                      cursor="pointer"
                    >
                      {perQuestionChartData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={
                            !entry.hasAnswered
                              ? "#4B5563"
                              : entry.score >= 80
                                ? "#10B981"
                                : entry.score >= 60
                                  ? "#bd5730"
                                  : "#6366F1"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Chart Legend */}
              <div className="flex flex-wrap items-center justify-center gap-5 mt-4 pt-4 border-t border-stone-100 dark:border-white/5 text-xs text-stone-500 dark:text-gray-400">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-md bg-emerald-500" />
                  <span>High Score (80-100%)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-md bg-brand-500" />
                  <span>Moderate (60-79%)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-md bg-brand-500" />
                  <span>Developing (&lt;60%)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-md bg-stone-600" />
                  <span>Unanswered / Skipped</span>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Competency Radar Chart */}
          {activeChartTab === "radar" && (
            <div className="h-[270px] min-h-[270px] w-full min-w-0 flex items-center justify-center">
              <ResponsiveContainer width="100%" height={270} minWidth={0}>
                <RadarChart data={competencyRadarData} outerRadius="75%">
                  <PolarGrid stroke="#374151" strokeDasharray="3 3" />
                  <PolarAngleAxis dataKey="subject" stroke="#9CA3AF" fontSize={12} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} stroke="#4B5563" fontSize={10} />
                  <Radar
                    name="Candidate Score"
                    dataKey="score"
                    stroke="#bd5730"
                    fill="#bd5730"
                    fillOpacity={0.4}
                  />
                  <Tooltip
                    content={({active, payload}) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="bg-zinc-950/95 backdrop-blur-md border border-white/10 p-2.5 rounded-xl shadow-xl text-xs text-white">
                            <p className="font-bold text-brand-400">{data.subject}</p>
                            <p className="mt-1 font-semibold text-emerald-400">{data.score}%</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Overall Feedback Box */}
        {result.overallFeedback && (
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-zinc-950 sm:p-5">
            <h3 className="text-base font-semibold text-stone-900 dark:text-white mb-3 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-brand-500" />
              Interviewer Summary & Strategic Feedback
            </h3>
            <p className="text-stone-600 dark:text-gray-300 leading-relaxed text-sm">
              {result.overallFeedback}
            </p>
          </div>
        )}

        {/* Integrity lane — does not change overallScore */}
        {reportAudit && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 px-1">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              <div>
                <h2 className="text-base font-semibold text-stone-900 dark:text-white">Integrity notes</h2>
                <p className="text-xs text-stone-500 dark:text-gray-400">
                  {isAnswerScored
                    ? "Review the monitoring signals alongside your answer score."
                    : "Monitoring signals recorded during the interview."}
                </p>
              </div>
            </div>
            <IntegrityTimeline
              proctoringAudit={reportAudit}
              videoRecordingUrl={result.videoRecordingUrl || session.videoRecordingUrl}
              sessionId={session._id || session.id || sessionId}
            />
          </div>
        )}

        {/* Questions & Detailed Per-Question Metrics Section */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-zinc-950 sm:p-5">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-base font-semibold text-stone-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-brand-500" />
              Per-Question Breakdown & Spoken Answers ({session.questions?.length || 0})
            </h3>
            <span className="text-xs text-stone-500 dark:text-gray-400">
              Expand questions for full rubric evaluation
            </span>
          </div>

          <div className="space-y-4">
            {session.questions?.map((q, i) => {
              const qText = q.questionText || q.question || `Question ${i + 1}`;
              const ansText = q.userAnswer || q.transcribedText || q.answer;
              const hasAnswered = Boolean(ansText && ansText.trim().length > 0);
              const score =
                typeof q.evaluation?.score === "number"
                  ? q.evaluation.score
                  : typeof q.score === "number"
                    ? q.score
                    : null;
              const feedback = q.evaluation?.feedback || q.feedback;
              const strengths = q.evaluation?.strengths || q.strengths || [];
              const improvements = q.evaluation
                ? [...(q.evaluation.weaknesses || []), ...(q.evaluation.improvementTips || [])]
                : q.improvements || [];
              const suggestedAnswer = q.evaluation?.suggestedAnswer || q.suggestedAnswer;
              const missingKeywords = q.evaluation?.missingKeywords || [];
              const expectedKeywords = q.expectedKeywords || [];

              const isExpanded = expandedQuestion === i;

              const dimensions = ANSWER_DIMENSIONS
                .map((dimension) => ({...dimension, value: q.evaluation ? dimension.read(q.evaluation) : null}))
                .filter(({value}) => typeof value === "number");
              const keyPoints = q.evaluation?.keyPoints || [];
              const factualErrors = q.evaluation?.factualErrors || [];

              return (
                <div
                  key={i}
                  className={`rounded-xl border transition-all duration-200 overflow-hidden ${
                    hasAnswered
                      ? score >= 75
                        ? "border-emerald-500/30 bg-emerald-500/5"
                        : score >= 50
                          ? "border-stone-200 bg-stone-100 dark:bg-white/[0.06] dark:border-white/10"
                          : "border-indigo-500/20 bg-indigo-500/5"
                      : "border-stone-200 dark:border-white/10 bg-stone-100 dark:bg-white/[0.025] opacity-80"
                  }`}
                >
                  <button
                    onClick={() => setExpandedQuestion(isExpanded ? null : i)}
                    className="w-full p-4 flex items-center justify-between text-left hover:bg-stone-100/50 dark:hover:bg-white/5 transition-colors gap-3"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center text-xs font-bold shrink-0 ${getScoreBgColor(
                          score
                        )}`}
                      >
                        {typeof score === "number" ? `${score}%` : hasAnswered ? <Check className="h-4 w-4" aria-label="Answered" /> : "—"}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-900 dark:text-white text-sm truncate">
                          {labels[i].full}: {qText}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-stone-500 dark:text-gray-400 capitalize">
                          <span>{q.category || "General"}</span>
                          <span>•</span>
                          <span>{q.difficulty || "Medium"}</span>
                          {hasAnswered ? (
                            <span className="text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded text-[11px]">
                              Answered
                            </span>
                          ) : (
                            <span className="text-stone-400 bg-stone-500/10 px-1.5 py-0.2 rounded text-[11px]">
                              Skipped / Pending
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-stone-400 shrink-0">
                      {isExpanded ? (
                        <ChevronUp className="w-5 h-5 text-brand-500" />
                      ) : (
                        <ChevronDown className="w-5 h-5" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="p-5 pt-2 border-t border-stone-100 dark:border-white/5 space-y-4 text-sm">
                      {/* Full Question Text */}
                      <div className="bg-stone-100 border border-stone-200 p-3.5 rounded-xl dark:bg-white/[0.06] dark:border-white/10">
                        <h4 className="text-xs font-semibold text-brand-400 uppercase tracking-wider mb-1">
                          Interview Question
                        </h4>
                        <p className="text-stone-800 dark:text-brand-100 text-sm font-medium">
                          {qText}
                        </p>
                      </div>

                      {/* Candidate Spoken/Typed Answer */}
                      <div>
                        <h4 className="text-xs font-semibold text-stone-500 dark:text-gray-400 uppercase tracking-wider mb-1.5">
                          Your Spoken Answer
                        </h4>
                        <div className="text-stone-800 dark:text-gray-200 bg-white dark:bg-zinc-950 border border-stone-200 dark:border-white/10 p-3.5 rounded-xl leading-relaxed">
                          {hasAnswered ? (
                            ansText
                          ) : (
                            <span className="italic text-stone-400">
                              No answer recorded for this question.
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Per-Question Multi-Dimension Score Meters */}
                      {hasAnswered && typeof score === "number" && (
                        <div className="p-4 rounded-xl bg-stone-100 dark:bg-white/[0.025] border border-stone-100 dark:border-white/5">
                          <h4 className="text-xs font-semibold text-stone-500 dark:text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                            <Activity className="w-3.5 h-3.5 text-brand-500" />
                            Question Scoring Breakdown
                          </h4>
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                            {dimensions.map(({label, value, bar}) => (
                              <div key={label}>
                                <div className="flex justify-between text-xs mb-1">
                                  <span className="text-stone-500 dark:text-gray-400">{label}</span>
                                  <span className="font-semibold text-stone-800 dark:text-gray-200">{value}%</span>
                                </div>
                                <div className="h-1.5 bg-stone-200 dark:bg-white/10 rounded-full overflow-hidden">
                                  <div className={`h-full rounded-full ${bar}`} style={{width: `${value}%`}} />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* What a good answer needed */}
                      {hasAnswered && keyPoints.length > 0 && (
                        <div>
                          <h4 className="text-xs font-semibold text-stone-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                            What a good answer covers
                          </h4>
                          <ul className="space-y-1.5 text-sm">
                            {keyPoints.map(({point, status}, kIdx) => {
                              const {label, tone, Icon} = KEY_POINT_STATUS[status] || KEY_POINT_STATUS.missed;
                              return (
                                <li key={kIdx} className="flex items-start gap-2 text-stone-700 dark:text-gray-300">
                                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} aria-hidden="true" />
                                  <span>{point} <span className={`text-xs font-medium ${tone}`}>({label})</span></span>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}

                      {/* Incorrect statements */}
                      {factualErrors.length > 0 && (
                        <div className="p-3.5 rounded-xl bg-rose-500/5 border border-rose-500/20">
                          <h4 className="text-xs font-bold text-rose-500 dark:text-rose-400 mb-2">Corrections</h4>
                          <ul className="space-y-2 text-xs text-stone-700 dark:text-gray-300">
                            {factualErrors.map(({claim, correction}, eIdx) => (
                              <li key={eIdx}>
                                <span className="text-stone-500 dark:text-gray-400">You said: {claim}</span>
                                {correction && <span className="block mt-0.5">Actually: {correction}</span>}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Keywords Breakdown */}
                      {(expectedKeywords.length > 0 || missingKeywords.length > 0) && (
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                          {expectedKeywords.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-stone-400 font-medium">Key Concepts:</span>
                              {expectedKeywords.map((kw, kIdx) => (
                                <span
                                  key={kIdx}
                                  className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 border border-stone-200 dark:text-zinc-200 dark:bg-white/[0.06] dark:border-white/10"
                                >
                                  {kw}
                                </span>
                              ))}
                            </div>
                          )}
                          {missingKeywords.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-rose-400 font-medium">Missing:</span>
                              {missingKeywords.map((mkw, mIdx) => (
                                <span
                                  key={mIdx}
                                  className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-300 border border-rose-500/20"
                                >
                                  {mkw}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Feedback */}
                      {feedback && (
                        <div>
                          <h4 className="text-xs font-semibold text-brand-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5" />
                            AI Evaluation & Feedback
                          </h4>
                          <p className="text-stone-700 dark:text-gray-300 bg-stone-100 dark:bg-white/[0.025] p-3.5 rounded-xl border border-stone-100 dark:border-white/5 leading-relaxed">
                            {feedback}
                          </p>
                        </div>
                      )}

                      {/* Strengths & Weaknesses Grid */}
                      {(strengths.length > 0 || improvements.length > 0) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                          {strengths.length > 0 && (
                            <div className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
                              <h5 className="text-xs font-bold text-emerald-400 flex items-center gap-1.5 mb-2">
                                <CheckCircle2 className="w-4 h-4" />
                                Demonstrated Strengths
                              </h5>
                              <ul className="space-y-1.5 text-xs text-stone-700 dark:text-gray-300">
                                {strengths.map((st, sIdx) => (
                                  <li key={sIdx} className="flex items-start gap-1.5">
                                    <span className="text-emerald-400 mt-0.5">•</span>
                                    <span>{st}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {improvements.length > 0 && (
                            <div className="p-3.5 rounded-xl bg-stone-100 border border-stone-200 dark:bg-white/[0.06] dark:border-white/10">
                              <h5 className="text-xs font-bold text-brand-400 flex items-center gap-1.5 mb-2">
                                <AlertCircle className="w-4 h-4" />
                                Growth & Improvement Tips
                              </h5>
                              <ul className="space-y-1.5 text-xs text-stone-700 dark:text-gray-300">
                                {improvements.map((tip, tIdx) => (
                                  <li key={tIdx} className="flex items-start gap-1.5">
                                    <span className="text-brand-400 mt-0.5">•</span>
                                    <span>{tip}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Suggested Answer Model */}
                      {suggestedAnswer && (
                        <div className="bg-gradient-to-r from-brand-500/10 to-brand-500/10 border border-brand-500/20 p-3.5 rounded-xl">
                          <h5 className="text-xs font-bold text-brand-400 flex items-center gap-1.5 mb-1.5">
                            <Lightbulb className="w-4 h-4 text-brand-400" />
                            Sample High-Impact Answer
                          </h5>
                          <p className="text-xs text-stone-700 dark:text-gray-300 leading-relaxed">
                            {suggestedAnswer}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4 pb-12">
          <Link
            to="/interview"
            className="w-full sm:w-auto px-8 py-3.5 bg-zinc-900 hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 text-white font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors text-sm"
          >
            <Play className="w-4 h-4" />
            Practice Another Interview
          </Link>
          <Link
            to="/interview/history"
            className="w-full sm:w-auto px-8 py-3.5 border border-stone-200 dark:border-white/10 text-stone-700 dark:text-gray-200 font-semibold rounded-xl hover:bg-stone-100 dark:hover:bg-white/10 transition-all text-sm flex items-center justify-center"
          >
            View All Past Sessions
          </Link>
        </div>
      </div>
    </div>
  );
};

export default InterviewResult;
