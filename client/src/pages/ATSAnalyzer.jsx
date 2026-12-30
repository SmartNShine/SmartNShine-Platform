import CareerContextFields from "@/components/common/CareerContextFields";
import { useCareerContext } from "@/hooks/useCareerBranch";
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import SEO from "@/components/common/SEO";
import { resumeAPI } from "@/api/api";
import { useAuth } from "@/context/AuthContext";
import { useToggle } from "@/hooks";
import { useATSScanSession } from "@/hooks/useATSScanSession";
import { getErrorMessage, handleApiError } from "@/utils/errorHandler";
import { Loader2, Sparkles } from "lucide-react";
import { TEMPLATE_COMPONENTS } from "@/components/editor/templateConfig";
import ATSAnalysisHistory from "@/components/atsAnalyzer/ATSAnalysisHistory";
import {
  ATSAnalyzerBanner,
  ATSJobDescriptionInput,
  ATSResumeSelector,
  ATSScoreHero,
  ATSResultsBreakdown,
  ATSEmptyState,
  ATSLoadingState,
} from "@/components/atsAnalyzer";

export default function ATSAnalyzer() {
  const { user } = useAuth();
  const owner = user ? `account:${user._id || user.id || user.email}` : "guest";
  return <ATSScanner key={owner} user={user} owner={owner} />;
}

function getScanRetryTime(error) {
  const header = error.response?.headers?.["retry-after"];
  if (error.response?.status !== 429 || !header) return 0;
  const now = Date.now();
  const time = /^\d+$/.test(header) ? now + Number(header) * 1000 : Date.parse(header);
  return Number.isFinite(time) && time > now ? time : 0;
}

function ATSScanner({ user, owner }) {
  const navigate = useNavigate();
  const [careerContext, setCareerContext] = useCareerContext();
  const { state, update, setSource, uploadedFile, missingAttachment } = useATSScanSession(owner);
  const { jobDescription, selectedResume, completedScan, showInputs, showAllImprovements, expandedSections } = state;
  const analysisResult = completedScan?.result;
  const unarchivedScan = analysisResult && !analysisResult.analysisId
    ? completedScan
    : state.previousUnarchivedScan;
  const [analyzing, , setAnalyzingTrue, setAnalyzingFalse] = useToggle(false);
  const [userResumes, setUserResumes] = useState([]);
  const [loadingResumes, , , setLoadingResumesFalse] = useToggle(true);
  const activeScan = useRef(null);
  const activeTailoring = useRef(null);
  const [tailoring, setTailoring] = useState(false);
  const [tailoringError, setTailoringError] = useState("");
  const [scanError, setScanError] = useState(null);
  const retryAt = scanError?.retryAt || 0;
  const scanErrorApplies = scanError?.type !== "UPLOAD_RATE_LIMIT_EXCEEDED" || Boolean(uploadedFile);
  const scanRetryBlocked = Boolean(retryAt && scanErrorApplies);
  const scanExpired = completedScan?.result.scanExpiresAt &&
    new Date(completedScan.result.scanExpiresAt).getTime() <= Date.now();
  const inputsChanged = completedScan && (
    completedScan.jobDescription !== jobDescription ||
    completedScan.resumeId !== selectedResume ||
    completedScan.attachmentId !== state.attachment?.id
  );

  const setJobDescription = (value) => update({ jobDescription: value });
  const setSelectedResume = (id) => setSource(id || null);
  const setUploadedFile = (file) => setSource(null, file);
  const setShowAllImprovements = (change) => update((current) => ({
    showAllImprovements: change(current.showAllImprovements),
  }));

  useEffect(() => () => {
    activeScan.current?.abort();
    activeTailoring.current?.abort();
  }, []);

  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setTimeout(() => {
      setScanError((current) => current?.retryAt === retryAt ? { ...current, retryAt: 0 } : current);
    }, Math.min(2_147_483_647, Math.max(0, retryAt - Date.now())));
    return () => window.clearTimeout(timer);
  }, [retryAt]);

  // Load user's resumes on mount
  useEffect(() => {
    if (owner === "guest") {
      setLoadingResumesFalse();
      return;
    }

    let active = true;
    const loadResumes = async () => {
      try {
        const response = await resumeAPI.list();
        if (!active) return;
        const resumes = response.data?.resumes || [];
        setUserResumes(resumes);
        update((current) => ({
          selectedResume: (current.selectedResume === "career-profile" || resumes.some((resume) => resume._id === current.selectedResume))
            ? current.selectedResume
            : null,
        }));
      } catch (error) {
        console.error("Failed to load resumes:", error);
      } finally {
        if (active) setLoadingResumesFalse();
      }
    };
    loadResumes();
    return () => { active = false; };
  }, [owner, setLoadingResumesFalse, update]);

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    if (
      file &&
      (file.type === "application/pdf" ||
        file.type ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
    ) {
      setUploadedFile(file);
      toast.success(`Attached ${file.name}`);
    } else {
      toast.error("Please upload a PDF or DOCX file", {
        icon: "📄",
        duration: 3000,
      });
    }
  };

  const handleAnalyze = async () => {
    if (activeScan.current || activeTailoring.current || scanRetryBlocked) return;
    if (!user) {
      toast("Please create a free account to run your AI ATS analysis", {
        icon: "✨",
        duration: 3500,
      });
      navigate("/register", {
        state: {
          from: { pathname: "/ats-analyzer" },
          message: "Create your free account to run your AI ATS resume scan and see keyword gaps.",
        },
      });
      return;
    }

    if (!selectedResume && !uploadedFile) {
      toast.error("Please select a saved resume or upload a file", {
        icon: "📁",
        duration: 3000,
      });
      return;
    }

    const controller = new AbortController();
    activeScan.current = controller;
    setScanError(null);
    setAnalyzingTrue();

    try {
      const formData = new FormData();
      formData.append("jobDescription", jobDescription);
      for (const field of ["branch", "customBranch", "professionalDomain", "targetJobRole", "customJobRole", "experienceLevel"]) if (careerContext[field]) formData.append(field, careerContext[field]);

      if (uploadedFile) {
        formData.append("resumeFile", uploadedFile);
      } else if (selectedResume === "career-profile") {
        formData.append("useCareerProfile", "true");
      } else if (selectedResume) {
        formData.append("resumeId", selectedResume);
      }

      const response = await resumeAPI.analyzeResume(formData, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setTailoringError("");
      update({
        completedScan: {
          result: response.data,
          resumeId: uploadedFile ? null : selectedResume,
          attachmentId: uploadedFile ? state.attachment?.id : undefined,
          sourceLabel: uploadedFile?.name || (selectedResume === "career-profile" ? "Master Career Profile" : "") ||
            userResumes.find((resume) => resume._id === selectedResume)?.resumeTitle,
          jobDescription,
        },
        showInputs: false,
        showAllImprovements: false,
        expandedSections: { recommendations: true, strengths: false, keywords: false },
      });
      toast.success("Analysis completed successfully!", {
        icon: "✅",
        duration: 2500,
      });
      if (response.data.analysisId === null) {
        toast.error("This result is available in this tab. It couldn't be saved to your account history.");
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setScanError({
          message: getErrorMessage(error) || "Failed to analyze resume.",
          type: error.response?.data?.type,
          retryAt: getScanRetryTime(error),
        });
      }
    } finally {
      activeScan.current = null;
      if (!controller.signal.aborted) setAnalyzingFalse();
    }
  };

  const handleCreateTailoredResume = async () => {
    if (activeScan.current || activeTailoring.current || scanExpired || !analysisResult?.scanId) return;
    const controller = new AbortController();
    activeTailoring.current = controller;
    setTailoring(true);
    setTailoringError("");
    try {
      const { data } = await resumeAPI.tailorScannedResume(analysisResult.scanId, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const { resumeData, resumePatch, sourceResumeId, sourceUpdatedAt, review } = data;
      if (review?.hasChanges && !review.selectionBase) {
        setTailoringError("This result needs a new ATS scan before you can choose individual edits.");
        return;
      }
      const templateId = Object.hasOwn(TEMPLATE_COMPONENTS, resumeData?.templateId)
        ? resumeData.templateId : "classic";
      navigate("/editor", {
        state: {
          ...(sourceResumeId ? {
            resumeId: sourceResumeId,
            tailoringPatch: resumePatch,
            tailoringSourceUpdatedAt: sourceUpdatedAt,
          } : {
            resumeData: { ...resumeData, templateId },
            selectedTemplate: templateId,
          }),
          fromATS: true,
          tailoringOwnerId: user._id || user.id,
          tailoringReview: review,
          openTailoringReview: Boolean(review?.hasChanges),
        },
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        setTailoringError(handleApiError(error, "Could not tailor the resume."));
      }
    } finally {
      activeTailoring.current = null;
      if (!controller.signal.aborted) setTailoring(false);
    }
  };

  const toggleSection = (section) => {
    update((current) => ({
      expandedSections: {
        ...current.expandedSections,
        [section]: !current.expandedSections[section],
      },
    }));
  };

  const handleEditRecommendation = (recommendation) => {
    const targetResumeId = completedScan?.resumeId;
    if (!targetResumeId) {
      if (analysisResult?.scanId && !scanExpired) void handleCreateTailoredResume();
      else toast.error("Run a new scan to open a draft from the uploaded resume.");
      return;
    }

    toast.success("Opening Resume Editor with recommendation...", {
      icon: "🎯",
      duration: 2000,
    });

    navigate("/editor", {
      state: {
        atsRecommendation: recommendation,
        fromATS: true,
        resumeId: targetResumeId,
        jobDescription: completedScan?.jobDescription,
      },
    });
  };

  return (
    <div className="min-h-screen dark:bg-[#09090b] text-gray-900 dark:text-zinc-100 transition-colors duration-200">
      <SEO
        title="Free ATS Resume Score Checker &amp; Compatibility Analyzer"
        description="Review resume quality and estimated job compatibility across professions. Compare relevant required and preferred qualifications without inventing candidate claims."
        keywords="ATS resume checker, free ATS score test, Taleo resume scanner, Workday resume checker, ATS compatibility analyzer, keyword gap scanner, resume score checker, pass ATS 2026"
        url="https://smartnshine.in/ats-analyzer"
        structuredData={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "SmartNShine ATS Resume Compatibility Analyzer",
          "applicationCategory": "BusinessApplication",
          "operatingSystem": "All",
          "url": "https://smartnshine.in/ats-analyzer",
          "offers": {
            "@type": "Offer",
            "price": "0",
            "priceCurrency": "INR"
          },
          "aggregateRating": {
            "@type": "AggregateRating",
            "ratingValue": "4.9",
            "ratingCount": "640"
          }
        }}
      />

      <div className="workspace-container py-6 sm:py-8 space-y-6">
        {/* Banner */}
        <ATSAnalyzerBanner
          actions={(user || analysisResult) && (
            <>
              {user && <ATSAnalysisHistory unarchivedScan={unarchivedScan} />}
              {analysisResult && (
                <>
                  <button
                    type="button"
                    onClick={() => update({ showInputs: !showInputs })}
                    aria-expanded={showInputs}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border border-zinc-200 dark:border-white/10 hover:bg-zinc-100 dark:hover:bg-white/[0.06] text-zinc-800 dark:text-zinc-100 transition-colors cursor-pointer"
                  >
                    {showInputs ? "Hide Input Settings" : "Modify Job Description / Resume"}
                  </button>
                  <button
                    type="button"
                    onClick={() => update({ completedScan: null, showInputs: false })}
                    disabled={analyzing || tailoring}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    Start New Analysis
                  </button>
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    disabled={analyzing || tailoring || scanRetryBlocked || (!selectedResume && !uploadedFile)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {analyzing ? "Re-analyzing..." : "Re-run Deep ATS Analysis"}
                  </button>
                </>
              )}
            </>
          )}
        />
        {missingAttachment && (
          <p role="status" className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
            Reattach {state.attachment.name} to scan it again.
          </p>
        )}

        {/* Guest Conversion Card */}
        {!user && (
          <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/[0.06] border border-amber-500/30 dark:border-amber-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-amber-500/10 border border-amber-500/20 text-amber-500 shrink-0">
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-bold text-gray-900 dark:text-white">Free ATS check</p>
                <p className="text-xs text-gray-600 dark:text-zinc-400">Create your free account or sign in with Google to get instant keyword gap reports and recommendations.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate("/register", { state: { from: { pathname: "/ats-analyzer" }, message: "Create your free account to run your AI ATS analysis." } })}
              className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-xs font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              Sign Up Free (Instant) →
            </button>
          </div>
        )}

        {scanError && scanErrorApplies && (
          <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
            <p>{scanError.message}</p>
            {scanRetryBlocked && (
              <p className="mt-1">Retry available at {new Date(retryAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })}.</p>
            )}
          </div>
        )}

        {/* If no analysis result, show the initial input & empty/loading state */}
        {!analysisResult ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: Inputs */}
            <div className="lg:col-span-6 space-y-6">
<CareerContextFields value={careerContext} onChange={setCareerContext} />
                            <ATSJobDescriptionInput
                jobDescription={jobDescription}
                setJobDescription={setJobDescription}
              />

              <ATSResumeSelector
                userResumes={userResumes}
                loadingResumes={loadingResumes}
                selectedResume={selectedResume}
                setSelectedResume={setSelectedResume}
                uploadedFile={uploadedFile}
                setUploadedFile={setUploadedFile}
                handleFileUpload={handleFileUpload}
                analyzing={analyzing}
                retryBlocked={scanRetryBlocked}
                handleAnalyze={handleAnalyze}
                jobDescription={jobDescription}
              />
            </div>

            {/* Right Column: Empty or Loading State */}
            <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-6">
              {analyzing ? <ATSLoadingState /> : <ATSEmptyState />}
            </div>
          </div>
        ) : (
          /* Output View: Full-width 2-column layout */
          <div className="space-y-6 animate-in fade-in duration-300">
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-white/10 dark:bg-zinc-950">
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-bold">Tailor this resume</h2>
                <p className="text-xs text-gray-600 dark:text-zinc-400">
                  Open {completedScan.sourceLabel || "your resume"} with the suggested edits applied. Choose which changes to keep in Resume Studio.
                </p>
                {inputsChanged && (
                  <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                    This uses the resume and job description from the displayed scan. Re-run the scan to use your updated inputs.
                  </p>
                )}
                {(scanExpired || !analysisResult.scanId) && (
                  <p className="mt-1 text-xs text-gray-600 dark:text-zinc-400">
                    {analysisResult.tailoringUnavailable || "Run a new scan to tailor this resume."}
                  </p>
                )}
                {tailoringError && <p className="mt-1 text-xs text-red-600 dark:text-red-400" role="alert">{tailoringError}</p>}
              </div>
              <button
                type="button"
                onClick={handleCreateTailoredResume}
                disabled={tailoring || analyzing || scanExpired || !analysisResult.scanId}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {tailoring ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  : <Sparkles className="h-4 w-4" aria-hidden="true" />}
                {tailoring ? "Preparing suggestions…" : "Review Job-Specific Edits"}
              </button>
            </section>

            {/* Collapsible Inputs in Output View */}
            {showInputs && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200/90 dark:border-white/10 animate-in fade-in duration-200">
                <div className="lg:col-span-6">
                  <ATSJobDescriptionInput
                    jobDescription={jobDescription}
                    setJobDescription={setJobDescription}
                  />
                </div>
                <div className="lg:col-span-6">
                  <ATSResumeSelector
                    userResumes={userResumes}
                    loadingResumes={loadingResumes}
                    selectedResume={selectedResume}
                    setSelectedResume={setSelectedResume}
                    uploadedFile={uploadedFile}
                    setUploadedFile={setUploadedFile}
                    handleFileUpload={handleFileUpload}
                    analyzing={analyzing || tailoring}
                    retryBlocked={scanRetryBlocked}
                    handleAnalyze={handleAnalyze}
                    jobDescription={jobDescription}
                  />
                </div>
              </div>
            )}

            {/* 2-Column Output Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* Left Column: Full Analysis Score & Strength Signals */}
              <div className="lg:col-span-6 space-y-6">
                <div>
                  <h2 className="text-lg font-extrabold text-gray-900 dark:text-white">Full Analysis</h2>
                  <p className="mt-1 text-xs text-gray-500 dark:text-zinc-400">Your overall ATS score and verified resume strengths.</p>
                </div>

                <ATSScoreHero analysisResult={analysisResult} />

                <ATSResultsBreakdown
                  analysisResult={analysisResult}
                  expandedSections={expandedSections}
                  toggleSection={toggleSection}
                  showAllImprovements={showAllImprovements}
                  setShowAllImprovements={setShowAllImprovements}
                  onEditResume={handleEditRecommendation}
                  showRecommendations={false}
                  showKeywords={false}
                  showStrengths={true}
                />
              </div>

              {/* Right Column: Resume Improvements & Actionable Recommendations & Missing Keywords */}
              <div className="lg:col-span-6 space-y-6">
                <div className="flex items-center justify-between rounded-2xl border border-blue-500/20 bg-blue-500/5 px-4 py-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-gray-900 dark:text-white">
                      Resume Improvements
                    </h2>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-zinc-400">
                      Choose a specific action to update your resume faster.
                    </p>
                  </div>
                  <span className="rounded-full bg-blue-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                    Next steps
                  </span>
                </div>

                <ATSResultsBreakdown
                  analysisResult={analysisResult}
                  expandedSections={expandedSections}
                  toggleSection={toggleSection}
                  showAllImprovements={showAllImprovements}
                  setShowAllImprovements={setShowAllImprovements}
                  onEditResume={handleEditRecommendation}
                  showRecommendations={true}
                  showKeywords={true}
                  showStrengths={false}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
