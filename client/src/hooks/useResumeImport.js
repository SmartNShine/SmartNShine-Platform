import {useCallback, useState} from "react";
import {useNavigate} from "react-router-dom";
import {useDropzone} from "react-dropzone";
import toast from "react-hot-toast";
import {resumeAPI} from "@/api/api";
import {useAuth} from "@/context/AuthContext";
import {parseValidationErrors} from "@/utils/errorHandler";

const FILE_TYPES = {
  "application/pdf": [".pdf"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "application/msword": [".doc"],
};

/**
 * Saves a new resume before opening it, so closing the editor can't lose it. If it can't be saved
 * (the monthly limit, a field the server refuses), it opens unsaved and the editor warns on leaving.
 * Resolves to whether it was saved.
 */
export function useOpenSavedResume() {
  const navigate = useNavigate();
  return useCallback(
    async (draft) => {
      const entry = {fromDashboard: true, selectedTemplate: draft.templateId};
      let state = {...entry, resumeData: draft, unsavedImport: true};
      try {
        const {data} = await resumeAPI.save(draft);
        state = {...entry, resumeData: data};
      } catch (error) {
        console.error("First save failed:", error);
        toast("Your resume is open but not saved yet. Press Save to keep it.", {duration: 6000});
      }
      navigate("/editor", {state});
      return !state.unsavedImport;
    },
    [navigate]
  );
}

/** Reads a PDF or Word resume and hands the sections to `onParsed`. */
export function useResumeImport(onParsed) {
  const {user} = useAuth();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [upgradeMessage, setUpgradeMessage] = useState("");

  const onDrop = async ([file], rejected) => {
    if (!file) {
      if (rejected.length) setError("Choose one PDF or Word file, up to 5 MB.");
      return;
    }
    await importFile(file);
  };

  const importFile = async (file) => {
    setError("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("resume", file);
      const response = await resumeAPI.upload(formData);
      const resumeData = response.data?.data;
      if (!resumeData || typeof resumeData !== "object" || Array.isArray(resumeData)) {
        setError("The uploaded file could not be parsed into a resume. Please try again.");
        return;
      }
      if (response.data.aiUsed === null) toast(response.data.message);
      await onParsed(resumeData);
    } catch (err) {
      console.error("Upload error:", err);
      const {upgradeRequired, quotaExceeded, message} = err.response?.data || {};
      if (user?.role !== "admin" && (upgradeRequired || quotaExceeded)) {
        setUpgradeMessage(message || "Upgrade to access this premium feature!");
      } else {
        setError(parseValidationErrors(err));
      }
    } finally {
      setUploading(false);
    }
  };

  const dropzone = useDropzone({
    onDrop,
    accept: FILE_TYPES,
    multiple: false,
    maxSize: 5 * 1024 * 1024,
    disabled: uploading,
  });

  return {...dropzone, importFile, uploading, error, upgradeMessage, closeUpgrade: () => setUpgradeMessage("")};
}
