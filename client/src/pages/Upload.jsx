import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import SEO from "@/components/common/SEO";
import UpgradeRequiredModal from "@/components/common/modals/UpgradeRequiredModal";
import { FIRST_TEMPLATE } from "@/components/dashboard/firstResumeDraft";
import { useOpenSavedResume, useResumeImport } from "@/hooks/useResumeImport";
import { takeCheckedResume } from "@/utils/checkedResume";
import {
  UploadBanner,
  UploadDropzone,
  UploadActionOptions,
  UploadWorkflowGuide,
  UploadSecurityNotice,
} from "@/components/upload";

export default function Upload() {
  const navigate = useNavigate();
  const openSaved = useOpenSavedResume();
  const fromChecker = useRef(false);
  const { getRootProps, getInputProps, importFile, isDragActive, uploading, error, upgradeMessage, closeUpgrade } =
    useResumeImport((resumeData) =>
      fromChecker.current
        ? openSaved({ ...resumeData, startedFrom: "checker", templateId: FIRST_TEMPLATE, resumeTitle: resumeData.resumeTitle || "My resume" })
        : navigate("/editor", { state: { resumeData, fromUpload: true, unsavedImport: true } })
    );

  // Someone who pressed "Fix it in the editor" after the free check has already chosen their file.
  useEffect(() => {
    const file = takeCheckedResume();
    if (!file) return;
    fromChecker.current = true;
    importFile(file);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);

  // Create blank resume and navigate to editor
  const createBlankResume = () => {
    navigate("/editor", {
      state: { resumeData: { name: "" }, fromUpload: true },
    });
  };

  return (
    <div className="min-h-screen dark:bg-[#09090b] text-stone-900 dark:text-zinc-100 transition-colors duration-200">
      <SEO
        title="Upload Your Resume - AI Enhancer | SmartNShine"
        description="Upload your existing resume to let our AI extract, categorize, and transform it into an ATS-optimized, recruiter-ready resume in seconds."
        keywords="upload resume, AI resume parser, convert resume to ATS, PDF resume extractor"
        url="https://smartnshine.in/upload"
      />

      <div className="workspace-container py-6 sm:py-8 space-y-8">
        {/* Top Hero Banner */}
        <UploadBanner />

        {/* Dropzone Card */}
        <UploadDropzone
          getRootProps={getRootProps}
          getInputProps={getInputProps}
          isDragActive={isDragActive}
          uploading={uploading}
          error={error}
        />

        {/* Start from scratch */}
        <UploadActionOptions
          onCreateBlank={createBlankResume}
          uploading={uploading}
        />

        {/* Workflow & Benefits Grid */}
        <UploadWorkflowGuide />

        {/* Privacy Notice */}
        <UploadSecurityNotice />
      </div>

      {/* Upgrade Modal */}
      {upgradeMessage && (
        <UpgradeRequiredModal
          isOpen
          onClose={closeUpgrade}
          message={upgradeMessage}
          title="Upgrade Required"
          feature="AI Resume Parsing"
        />
      )}
    </div>
  );
}
