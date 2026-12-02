import React, { useCallback, useState, useRef, useEffect } from "react";
import { useNavigate, Link, useOutletContext } from "react-router-dom";
import { ArrowRight, AudioLines, Clock, FileBarChart2, History, ScanFace } from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { storage } from "@/utils/storage";
import { StudioDialog } from "@/components/interview/StudioDialog";
import { primeVoiceActivity } from "@/components/interview/voiceActivity";
import { CallEndIcon, ShieldIcon, SkipIcon } from "@/components/interview/StudioIcons";
import {
  useScreenShare,
  requestScreenShare,
  stopScreenShare,
  grabFrame,
  isFullScreenShare,
  isScreenShareSupported,
} from "@/components/interview/hooks/useScreenShare";
import { precheckScreen } from "@/api/interview.api";
import {
  INTERVIEWER_VOICES,
  SetupStep,
  MonitoringCheckStep,
  InterviewStep,
  ResultStep,
  useInterviewSpeech,
  useInterviewRecording,
  useInterviewSession,
  useCameraStream,
  useVideoRecorder,
  useProctoringEngine,
  useInterviewTurnFlow,
  useEnvironmentGuard,
  requestInterviewFullscreen,
  exitInterviewFullscreen,
  isFullscreen,
  hasUserActivation,
  getAnswerTimeLimitSec,
  CONVERSATION_PHASES,
  INTRO_ANSWER_TIME_SEC,
} from "@/components/interview";

// Screen sharing is mandatory only for TPO-assigned assessments (security plan S1.5).
// They are not linked to interview sessions yet, so self-chosen proctored mode only flags.
const SCREEN_SHARE_REQUIRED = false;
const FREE_INTERVIEW_WARNING_SECONDS = 10 * 60;

function freeInterviewTimeLabel(seconds) {
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} free interview minute${minutes === 1 ? "" : "s"} remaining`;
}

function FreeInterviewWarning({ accountId, access, canShow, onViewPlans }) {
  const storageKey = `interviewFreeTimeWarningDismissed:${accountId}`;
  const [dismissed, setDismissed] = useState(() => storage.get(storageKey, false));
  const dismiss = useCallback(() => {
    setDismissed(true);
    storage.set(storageKey, true);
  }, [storageKey]);

  const seconds = access?.remainingSeconds ?? 0;
  const open = canShow && !dismissed && access?.tier === "free" && access.canStart &&
    seconds > 0 && seconds <= FREE_INTERVIEW_WARNING_SECONDS;

  return (
    <StudioDialog
      open={open}
      tone="caution"
      icon={<Clock className="h-5 w-5" aria-hidden="true" />}
      title={freeInterviewTimeLabel(seconds)}
      description="You can still start another interview. Pro includes 10 AI interviews per billing month."
      cancelLabel="Keep practicing"
      confirmLabel="View subscription plans"
      onCancel={dismiss}
      onConfirm={() => {
        dismiss();
        onViewPlans();
      }}
    />
  );
}

function InterviewAccessNotice({ access, onEndUnfinished }) {
  if (!access || access.tier === "unlimited") return null;

  const freeExhausted = access.code === "FREE_INTERVIEW_ACCESS_EXHAUSTED";
  const proExhausted = access.code === "PRO_INTERVIEW_LIMIT_REACHED";
  const hasUnfinished = access.code === "INTERVIEW_ALREADY_ACTIVE";
  const resetDate = proExhausted && new Date(access.resetsAt).toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
  });
  let title = access.message;
  if (freeExhausted) title = "Free interview access exhausted";
  if (access.canStart && access.tier === "free") {
    title = freeInterviewTimeLabel(access.remainingSeconds);
  }
  if (access.canStart && access.tier === "pro") {
    title = `${access.remainingInterviews} of ${access.monthlyLimit} AI interviews remaining this subscription month`;
  }

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-200 bg-blue-50 px-5 py-4 dark:border-blue-900 dark:bg-blue-950/30">
      <div role="status">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h2>
        {freeExhausted && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {access.message} Pro includes 10 AI interviews per subscription month.
          </p>
        )}
        {proExhausted && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Your current allowance ends on {resetDate}.</p>
        )}
      </div>
      {freeExhausted && (
        <Link to={access.upgradeUrl} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500">
          View subscription plans <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      )}
      {hasUnfinished && onEndUnfinished && (
        <button type="button" onClick={onEndUnfinished} className="rounded-xl border border-blue-300 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:text-blue-200 dark:hover:bg-blue-950">
          End unfinished interview
        </button>
      )}
    </section>
  );
}

// Pre-start screen check. state: idle | checking | ok | issues | unavailable (check couldn't run; not blocking)
const IDLE_SCREEN_CHECK = { state: "idle", issues: [] };

const AIInterview = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const outletContext = useOutletContext();
  const setIsFocusMode = outletContext?.setIsFocusMode;
  const isProduction = import.meta.env.PROD || false;
  const [exitSessionId, setExitSessionId] = useState(null);
  const isExitModalOpen = Boolean(exitSessionId);
  const [isSkipDialogOpen, setIsSkipDialogOpen] = useState(false);
  const [isAbandoning, setIsAbandoning] = useState(false);
  // Monitoring screen (proctored): the share made before Start, and its screen check.
  const [pendingShare, setPendingShare] = useState(null); // { stream, status } | null
  const pendingShareRef = useRef(null);
  const [screenCheck, setScreenCheck] = useState(IDLE_SCREEN_CHECK);
  const [acceptScreenIssues, setAcceptScreenIssues] = useState(false);
  // { resolve } while asking for one click to enter fullscreen (the share picker used up the first one).
  const [fullscreenGate, setFullscreenGate] = useState(null);
  // Setup → monitoring check (camera, system check, consent, screen share) → interview.
  const [isMonitoringCheckOpen, setIsMonitoringCheckOpen] = useState(false);

  const [theme, setTheme] = useState(() => {
    return (
      localStorage.getItem("theme") ||
      (document.documentElement.classList.contains("dark") ? "dark" : "light")
    );
  });

  const toggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    localStorage.setItem("theme", nextTheme);
    if (nextTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };

  // Selected persona & voice engine
  const [selectedVoice] = useState("shubh");
  const [voiceEngine, setVoiceEngineState] = useState(() => {
    if (isProduction) return "sarvam";
    return localStorage.getItem("ai_interview_voice_engine") || "sarvam";
  });

  const setVoiceEngine = (engine) => {
    if (isProduction && engine === "local") {
      toast.error("Local microservices are only available in development mode.");
      return;
    }
    setVoiceEngineState(engine);
    localStorage.setItem("ai_interview_voice_engine", engine);
    toast.success(
      engine === "sarvam"
        ? "Voice Engine: Sarvam AI Cloud (Saaras & Bulbul)"
        : engine === "local"
        ? "Voice Engine: Local Microservices (Whisper & Chatterbox)"
        : engine === "browser"
        ? "Voice Engine: Browser Web Speech API"
        : "Voice Engine: Auto (Smart Hybrid Fallback)"
    );
  };

  // Ref bridge for circular dependencies between speech, recording & session
  const onVoiceSubmitBridgeRef = useRef(null);
  const setInterviewPhaseBridgeRef = useRef(null);
  const isMutedRef = useRef(false);
  const isInterviewActiveRef = useRef(false);
  const interviewPhaseRef = useRef("idle");
  const hasStartedCameraRef = useRef(false);
  const hasStartedVideoRecRef = useRef(false);
  const answerWindowOpenRef = useRef(false);

  // 1. Hook for Speech & TTS
  const speech = useInterviewSpeech({
    selectedVoice,
    voiceEngine,
    serverTtsAvailable: true,
    isMuted: isMutedRef.current,
    isMutedRef,
    isInterviewActiveRef,
    setInterviewPhase: (phase) => setInterviewPhaseBridgeRef.current?.(phase),
  });

  // 2. Hook for manual answer recording
  const recording = useInterviewRecording({
    getSelectedLanguage: () => session.selectedLanguage,
    isInterviewActiveRef,
    getInterviewPhase: () => interviewPhaseRef.current,
    onVoiceSubmit: (...args) => onVoiceSubmitBridgeRef.current?.(...args),
  });

  // 3. Hook for Session Lifecycle
  const session = useInterviewSession({
    user,
    isProduction,
    voiceEngine,
    setVoiceEngineState,
    selectedVoice,
    speakAndListen: speech.speakAndListen,
    speakSegments: speech.speakSegments,
    playFiller: speech.playFiller,
    preloadClips: speech.preloadClips,
    greetingClip: speech.greetingClip,
    stopLocalAudio: speech.stopLocalAudio,
    cleanupAudioStreams: recording.cleanupAudioStreams,
    isFinalizingRecordingRef: recording.isFinalizingRef,
    answerWindowOpenRef,
    isInterviewActiveRef,
    isMutedRef,
  });

  const handleSkip = () => setIsSkipDialogOpen(true);

  const handleConfirmSkip = async () => {
    setIsSkipDialogOpen(false);
    recording.cancelRecording();
    if (session.selectedMode !== "text") speech.playFiller("skip_ack", { delayMs: 300 });
    await session.handleSkipQuestion({ skipConfirm: true });
  };

  const handleRepeat = () => {
    if (!turnFlow.canRepeat) return;
    turnFlow.recordRepeat();
    session.handleRepeatQuestion();
  };

  // 4. Hook for Camera Video Stream
  const camera = useCameraStream({ autoStart: false });

  // 5. Hook for Session Video Recording
  const videoRecorder = useVideoRecorder();

  const activeSessionId =
    session.session?.id ||
    session.session?._id ||
    session.session?.sessionId;

  // 6. Hook for Real-time AI Proctoring & Edge Anti-Cheat
  const proctoring = useProctoringEngine({
    videoRef: camera.videoRef,
    sessionId: activeSessionId,
    isInterviewActive: session.step === "interview" && session.interviewPhase !== "completing" && session.interviewPhase !== "report-error",
    interviewStartTime: session.session?.startedAt
      ? new Date(session.session.startedAt).getTime()
      : null,
  });

  // 7. Screen sharing (proctored): still frames every 15 s and when the candidate leaves.
  const isProctored = session.proctoringLevel === "proctored";
  const isLiveInterview = session.step === "interview" && session.interviewPhase !== "completing" && session.interviewPhase !== "report-error";
  const screenShare = useScreenShare({
    active: isProctored && isLiveInterview,
    sessionId: activeSessionId,
    interviewStartTime: session.session?.startedAt ? new Date(session.session.startedAt).getTime() : null,
    required: SCREEN_SHARE_REQUIRED,
    logViolation: proctoring.logViolation,
  });

  // 8. Environment guard: time away, fullscreen, displays, virtual devices, tabs.
  const environment = useEnvironmentGuard({
    active: isLiveInterview,
    level: session.proctoringLevel,
    cameraStream: camera.stream,
    getMicStream: recording.getMicStream,
    logViolation: proctoring.logViolation,
    onAwayStart: isProctored ? screenShare.onAwayStart : undefined,
    takeAwayFrameId: isProctored ? screenShare.takeAwayFrameId : undefined,
  });

  // Freeze the turn countdown while a dialog is open, fullscreen was left or the share stopped.
  const isTimerFrozen = isExitModalOpen || isSkipDialogOpen || environment.fullscreenLost || screenShare.shareLost ||
    Boolean(screenShare.screenIssues);
  // 9. Automatic spoken turn: think time → auto-record → timed answer → auto-submit
  const isWarmUpTurn = session.conversationPhase === CONVERSATION_PHASES.WARM_UP;
  const turnFlow = useInterviewTurnFlow({
    frozen: isTimerFrozen,
    enabled: session.step === "interview" && session.selectedMode !== "text",
    interviewPhase: session.interviewPhase,
    turnKey: isWarmUpTurn ? "intro" : `q${session.currentQuestion?.number ?? 0}`,
    answerLimitSec: isWarmUpTurn
      ? INTRO_ANSWER_TIME_SEC
      : getAnswerTimeLimitSec(session.currentQuestion),
    isRecording: recording.isRecording,
    hasRecordingDraft: recording.hasRecordingDraft,
    startRecording: recording.startRecording,
    submitRecording: recording.submitRecording,
    cancelRecording: recording.cancelRecording,
    prepareMic: recording.startMicPreview,
    // Fill the processing gap like a real interviewer: a natural beat before
    // the acknowledgment (never an instant reply, and the closing mic can't
    // pick it up). Cancelled automatically if the next question is already ready.
    onAnswerEnd: (reason) => {
      speech.playFiller(reason === "timeout" ? "times_up" : "ack", {
        delayMs: reason === "timeout" ? 450 : 700 + Math.round(Math.random() * 400),
      });
    },
    answerWindowOpenRef,
  });

  useEffect(() => {
    if (session.step !== "setup") setIsMonitoringCheckOpen(false);
    if (session.step === "interview") return;
    exitInterviewFullscreen();
    screenShare.stop();
  }, [session.step]); // eslint-disable-line react-hooks/exhaustive-deps

  // Monitoring screen (proctored): the screen is shared and checked there, before Start.
  const clearPendingShare = () => {
    stopScreenShare(pendingShareRef.current?.stream);
    pendingShareRef.current = null;
    setPendingShare(null);
    setScreenCheck(IDLE_SCREEN_CHECK);
    setAcceptScreenIssues(false);
  };

  // Vision check of the shared screen: another meeting presenting it, or meeting/chat/AI apps open.
  const runScreenPrecheck = async (stream) => {
    if (!stream) return;
    setScreenCheck({ state: "checking", issues: [] });
    await new Promise((resolve) => setTimeout(resolve, 800)); // let the share picker close first
    const imageData = await grabFrame(stream);
    if (pendingShareRef.current?.stream !== stream) return;
    if (!imageData) {
      setScreenCheck({ state: "unavailable", issues: [] });
      return;
    }
    try {
      const response = await precheckScreen(imageData);
      if (pendingShareRef.current?.stream !== stream) return;
      const { checked, issues = [] } = response?.data || {};
      setScreenCheck(!checked ? { state: "unavailable", issues: [] } : issues.length ? { state: "issues", issues } : { state: "ok", issues: [] });
    } catch (error) {
      if (pendingShareRef.current?.stream !== stream) return;
      if (error?.response?.status === 429) toast.error(error.response.data?.error || "Too many screen checks. Try again shortly.");
      setScreenCheck({ state: "unavailable", issues: [] });
    }
  };

  // "Share your screen" button: the picker must open inside this click.
  const handleShareScreen = async () => {
    const result = await requestScreenShare();
    if (!result.stream) {
      if (result.status === "declined") toast.error("Screen sharing was cancelled. Choose \"Entire screen\" to continue.");
      else toast.error("Screen sharing isn't available here. Use Chrome or Edge on a computer.");
      return;
    }
    stopScreenShare(pendingShareRef.current?.stream);
    result.stream.getVideoTracks()[0]?.addEventListener("ended", () => {
      if (pendingShareRef.current?.stream !== result.stream) return; // already handed to the interview
      pendingShareRef.current = null;
      setPendingShare(null);
      setScreenCheck(IDLE_SCREEN_CHECK);
    }, { once: true });
    pendingShareRef.current = result;
    setPendingShare(result);
    setAcceptScreenIssues(false);
    void runScreenPrecheck(result.stream);
  };

  // Leaving the monitoring screen (back, or the page closes) ends a share that never started.
  useEffect(() => {
    if (session.step === "setup" && isMonitoringCheckOpen) return;
    if (pendingShareRef.current) clearPendingShare();
  }, [session.step, isMonitoringCheckOpen]);
  useEffect(() => () => stopScreenShare(pendingShareRef.current?.stream), []);

  // Fullscreen needs a recent click. Try straight away; if the click has expired, ask for one more.
  const ensureFullscreen = async () => {
    if (isFullscreen()) return true;
    if (hasUserActivation() !== false && (await requestInterviewFullscreen())) return true;
    return new Promise((resolve) => setFullscreenGate({ resolve }));
  };
  const handleEnterFullscreen = () => {
    const gate = fullscreenGate;
    if (!gate) return;
    requestInterviewFullscreen().then((entered) => {
      if (!entered) {
        toast.error("Your browser blocked fullscreen. Allow it for this site, then try again.");
        return;
      }
      setFullscreenGate(null);
      gate.resolve(true);
    });
  };
  const handleCancelFullscreen = () => {
    const gate = fullscreenGate;
    if (!gate) return;
    setFullscreenGate(null);
    gate.resolve(false);
  };
  const handleRecheckScreen = async () => {
    const clear = await screenShare.recheckScreen();
    if (clear) toast.success("Screen check passed. Back to your interview.");
    else toast.error("Still detected. Close it, stop any other screen share, then check again.");
  };
  const handleReturnToFullscreen = () => {
    environment.returnToFullscreen().then((entered) => {
      if (!entered) toast.error("Your browser blocked fullscreen. Allow it for this site, then try again.");
    });
  };

  // Setup "Launch": validate the configuration, then open the monitoring check.
  const handleOpenMonitoringCheck = () => {
    if (session.access?.canStart === false) return;
    const startError = session.getStartError();
    if (startError) {
      toast.error(startError);
      return;
    }
    setIsMonitoringCheckOpen(true);
    window.scrollTo({ top: 0 });
  };

  // Start (proctored): the screen is already shared and checked on the monitoring screen,
  // so this click is free for fullscreen, which then opens immediately.
  const handleStart = async () => {
    if (session.access?.canStart === false) {
      closeMonitoringCheck();
      return;
    }
    primeVoiceActivity(); // in the click: lets Shubh's orb follow his voice
    const startError = session.getStartError();
    if (startError) {
      toast.error(startError);
      return;
    }
    if (!isProctored) {
      if (await session.handleStartInterview() !== true) closeMonitoringCheck();
      return;
    }
    const share = pendingShareRef.current;
    if (isScreenShareSupported() && !share) {
      toast.error("Share your entire screen first.");
      return;
    }
    if (SCREEN_SHARE_REQUIRED && !isFullScreenShare(share?.status)) {
      toast.error("This assessment needs your entire screen shared. Use Chrome or Edge on a computer and choose \"Entire screen\".");
      return;
    }
    if (screenCheck.state === "checking" || (screenCheck.state === "issues" && !acceptScreenIssues)) return;
    if (!(await ensureFullscreen())) {
      toast.error("Proctored interviews run in fullscreen. Press Start again when you're ready.");
      return;
    }
    const handover = share || { stream: null, status: "unavailable", reason: "unsupported" };
    pendingShareRef.current = null; // the interview owns the stream now
    setPendingShare(null);
    screenShare.adopt(handover, {
      checked: screenCheck.state === "ok" || screenCheck.state === "issues",
      acknowledgedIssues: screenCheck.state === "issues" ? screenCheck.issues : null,
    });
    setScreenCheck(IDLE_SCREEN_CHECK);
    setAcceptScreenIssues(false);
    const started = await session.handleStartInterview({ screenShare: { status: handover.status } });
    if (started !== true) {
      closeMonitoringCheck();
    }
  };

  const closeMonitoringCheck = () => {
    camera.stopCamera();
    recording.cleanupAudioStreams();
    screenShare.stop();
    exitInterviewFullscreen();
    setIsMonitoringCheckOpen(false);
  };

  // Auto-start camera once when entering live interview
  useEffect(() => {
    if (session.step === "interview") {
      if (!hasStartedCameraRef.current) {
        hasStartedCameraRef.current = true;
        if (!camera.streamRef.current?.active) camera.startCamera();
      }
    } else {
      hasStartedCameraRef.current = false;
    }
  }, [session.step]);

  // Start background video recording once camera stream is ready in interview step
  useEffect(() => {
    if (
      session.step === "interview" &&
      camera.stream &&
      !hasStartedVideoRecRef.current
    ) {
      hasStartedVideoRecRef.current = true;
      videoRecorder.startVideoRecording({
        cameraStream: camera.stream,
      });
    } else if (session.step !== "interview") {
      hasStartedVideoRecRef.current = false;
    }
  }, [session.step, !!camera.stream]);

  // Stop video recording and upload upon interview completion
  useEffect(() => {
    if (session.step === "result" && videoRecorder.isRecordingVideo) {
      videoRecorder.stopVideoRecording().then((blob) => {
        camera.stopCamera();
        if (blob && activeSessionId) {
          videoRecorder.uploadSessionVideo(activeSessionId, blob);
        }
      });
    } else if (session.step === "result") {
      camera.stopCamera();
    }
  }, [session.step, activeSessionId, videoRecorder.isRecordingVideo]);

  // Keep phase ref synchronized with session.interviewPhase
  useEffect(() => {
    if (session.interviewPhase) {
      interviewPhaseRef.current = session.interviewPhase;
    }
  }, [session.interviewPhase]);

  // Synchronize focus mode with active live interview (hides sidebar & navbar for 100% focus)
  useEffect(() => {
    if (typeof setIsFocusMode === "function") {
      setIsFocusMode(session.step === "interview" || (session.step === "setup" && isMonitoringCheckOpen));
    }
    return () => {
      if (typeof setIsFocusMode === "function") {
        setIsFocusMode(false);
      }
    };
  }, [session.step, isMonitoringCheckOpen, setIsFocusMode]);

  // Connect bridges
  onVoiceSubmitBridgeRef.current = session.handleVoiceSubmit;
  setInterviewPhaseBridgeRef.current = (phase) => {
    interviewPhaseRef.current = phase;
    session.setInterviewPhase(phase);
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      speech.stopLocalAudio();
      recording.cleanupAudioStreams();
      camera.stopCamera();
    };
  }, []);

  // Intercept browser back button & page unload during live interview
  useEffect(() => {
    if (session.step !== "interview") return;

    window.history.pushState({ interviewActive: true }, "");

    const handlePopState = () => {
      window.history.pushState({ interviewActive: true }, "");
      setExitSessionId(activeSessionId);
    };

    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
      return "";
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [session.step, activeSessionId]);

  const handleRequestExit = () => {
    setExitSessionId(activeSessionId || session.access?.activeSessionId || null);
  };

  const handleConfirmExit = async () => {
    setIsAbandoning(true);
    try {
      if (await session.handleAbandonInterview(exitSessionId)) {
        await videoRecorder.stopVideoRecording();
        camera.stopCamera();
      }
    } finally {
      setIsAbandoning(false);
      setExitSessionId(null);
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  if (session.loading) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#121212] text-gray-900 dark:text-white flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
          <p className="text-gray-500 dark:text-gray-400">Loading AI Interview...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0A0A0B] text-gray-900 dark:text-white transition-colors duration-300">
      {session.step === "interview" ? (
        <InterviewStep
          currentQuestion={session.currentQuestion}
          selectedMode={session.selectedMode}
          selectedRole={session.selectedRole}
          interviewPhase={session.interviewPhase}
          conversationPhase={session.conversationPhase}
          elapsedTime={session.elapsedTime}
          interviewDuration={session.interviewDuration}
          isRecording={recording.isRecording}
          isPlayingAudio={speech.isPlayingAudio}
          isFillerPlaying={speech.isFillerPlaying}
          answer={session.answer}
          setAnswer={session.setAnswer}
          isSubmitting={session.isSubmitting}
          micFrequencyBins={recording.micFrequencyBins}
          liveCandidateTranscript={recording.liveCandidateTranscript}
          user={user}
          onSkip={handleSkip}
          onRequestRepeat={handleRepeat}
          onAbandon={handleRequestExit}
          onSubmitAnswer={session.handleSubmitAnswer}
          interviewer={INTERVIEWER_VOICES[selectedVoice]}
          progress={session.progress}
          questionSteps={session.questionSteps}
          turn={turnFlow}
          hasRecordingDraft={recording.hasRecordingDraft}
          onRetryReport={session.handleCompleteInterview}
          formatTime={formatTime}
          cameraVideoRef={camera.attachVideoRef}
          isCameraActive={camera.isCameraActive}
          isCameraInitializing={camera.isInitializing}
          cameraError={camera.cameraError}
          proctoringState={proctoring.proctoringState}
          activeAlert={proctoring.activeAlert}
          isPhoneInView={proctoring.isPhoneInView}
          onRetryCamera={() => camera.startCamera(camera.selectedDeviceId)}
          audioDevices={recording.audioDevices}
          selectedAudioDeviceId={recording.selectedAudioDeviceId}
          onSwitchAudioDevice={recording.switchAudioDevice}
        />
      ) : session.step === "setup" && isMonitoringCheckOpen ? (
        <MonitoringCheckStep
          proctoringLevel={session.proctoringLevel}
          screenShareRequired={SCREEN_SHARE_REQUIRED}
          roleLabel={session.selectedRole}
          isSubmitting={session.isSubmitting}
          onBack={closeMonitoringCheck}
          onBegin={handleStart}
          screenShare={{
            status: pendingShare?.status || null,
            check: screenCheck,
            acceptIssues: acceptScreenIssues,
          }}
          onShareScreen={handleShareScreen}
          onRecheckScreen={() => void runScreenPrecheck(pendingShareRef.current?.stream)}
          onAcceptScreenIssues={setAcceptScreenIssues}
          cameraStream={camera.stream}
          getMicStream={recording.getMicStream}
          cameraVideoRef={camera.attachVideoRef}
          isCameraActive={camera.isCameraActive}
          cameraError={camera.cameraError}
          isCameraInitializing={camera.isInitializing}
          onStartCamera={camera.startCamera}
          videoDevices={camera.videoDevices}
          selectedDeviceId={camera.selectedDeviceId}
          onSwitchCamera={camera.switchCamera}
          audioDevices={recording.audioDevices}
          selectedAudioDeviceId={recording.selectedAudioDeviceId}
          onSwitchAudioDevice={recording.switchAudioDevice}
          audioInputLevel={recording.audioInputLevel}
          onStartMicPreview={recording.startMicPreview}
        />
      ) : (
        <div className="workspace-container py-6 sm:py-8 space-y-8">
          {/* Page header */}
          {session.step === "setup" && (
            <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-2">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-blue-600 dark:text-sky-300">
                  <AudioLines className="h-4 w-4" aria-hidden="true" />
                  AI Interview Studio
                </p>
                <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white sm:text-3xl">
                  Practise the interview before the interview
                </h1>
                <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-sm text-gray-500 dark:text-gray-400">
                  <li className="flex items-center gap-1.5"><AudioLines className="h-4 w-4 text-gray-400" aria-hidden="true" /> Real voice conversation</li>
                  <li className="flex items-center gap-1.5"><ScanFace className="h-4 w-4 text-gray-400" aria-hidden="true" /> On-device proctoring</li>
                  <li className="flex items-center gap-1.5"><FileBarChart2 className="h-4 w-4 text-gray-400" aria-hidden="true" /> Detailed feedback report</li>
                </ul>
              </div>
              <Link
                to="/interview/history"
                id="btn-view-interview-history"
                className="group inline-flex h-10 w-fit shrink-0 items-center gap-2 rounded-full border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300 dark:hover:border-white/20 dark:hover:text-white"
              >
                <History className="h-4 w-4" aria-hidden="true" />
                Past interviews
                <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </header>
          )}

          {(session.step === "setup" || session.access?.canStart === false) && (
            <InterviewAccessNotice
              access={session.access}
              onEndUnfinished={session.step === "setup" ? handleRequestExit : undefined}
            />
          )}

          {/* Step 1: Setup */}
          {session.step === "setup" && session.access?.canStart !== false && (
            <SetupStep
              config={session.config}
              resumes={session.resumes}
              selectedType={session.selectedType}
              setSelectedType={session.setSelectedType}
              selectedRole={session.selectedRole}
              setSelectedRole={session.setSelectedRole}
              selectedLevel={session.selectedLevel}
              setSelectedLevel={session.setSelectedLevel}
              selectedMode={session.selectedMode}
              setSelectedMode={session.setSelectedMode}
              selectedLanguage={session.selectedLanguage}
              setSelectedLanguage={session.setSelectedLanguage}
              selectedResume={session.selectedResume}
              setSelectedResume={session.setSelectedResume}
              jobDescription={session.jobDescription}
              setJobDescription={session.setJobDescription}
              interviewDuration={session.interviewDuration}
              setInterviewDuration={session.setInterviewDuration}
              proctoringLevel={session.proctoringLevel}
              setProctoringLevel={session.setProctoringLevel}
              voiceAvailable={session.voiceAvailable}
              ttsAvailable={session.ttsAvailable}
              voiceEngine={voiceEngine}
              setVoiceEngine={setVoiceEngine}
              voiceProviders={session.voiceProviders}
              selectedVoice={selectedVoice}
              isProduction={isProduction}
              isSubmitting={session.isSubmitting}
              isTestingVoice={speech.isTestingVoice}
              isPlayingAudio={speech.isPlayingAudio}
              onTestVoice={speech.handleTestVoice}
              onStart={handleOpenMonitoringCheck}
            />
          )}

          {/* Step 3: Performance Scorecard */}
          {session.step === "result" && (
            <ResultStep
              result={session.result}
              canStartNewInterview={session.access?.canStart !== false}
              elapsedTime={session.elapsedTime}
              formatTime={formatTime}
              onNewInterview={() => {
                session.resetState();
                session.setStep("setup");
              }}
              onRetry={() => {
                session.resetState();
                session.setStep("setup");
              }}
              onViewHistory={() => navigate("/interview/history")}
            />
          )}
        </div>
      )}

      {user?._id && (
        <FreeInterviewWarning
          key={user._id}
          accountId={user._id}
          access={session.access}
          canShow={session.step !== "interview" && !isMonitoringCheckOpen && !isExitModalOpen && !session.isSubmitting}
          onViewPlans={() => navigate("/pricing")}
        />
      )}

      <StudioDialog
        open={isExitModalOpen}
        tone="danger"
        icon={<CallEndIcon className="h-5 w-5" />}
        title="End this interview?"
        description="Ending this interview discards your answers and closes the session without a report."
        cancelLabel="Keep going"
        confirmLabel="End interview"
        onCancel={() => setExitSessionId(null)}
        onConfirm={handleConfirmExit}
        loading={isAbandoning}
      />

      <StudioDialog
        open={environment.fullscreenLost && !screenShare.shareLost && !isExitModalOpen && session.step === "interview"}
        tone="caution"
        icon={<ShieldIcon className="h-5 w-5" />}
        title="Return to fullscreen"
        description="This is a proctored interview, so it runs in fullscreen. Your timer is paused, and the time spent outside fullscreen is recorded for review."
        cancelLabel="Return to fullscreen"
        confirmLabel="End interview"
        onCancel={handleReturnToFullscreen}
        onConfirm={handleRequestExit}
        escapeCancels={false}
      />

      <StudioDialog
        open={Boolean(screenShare.screenIssues) && !environment.fullscreenLost && !screenShare.shareLost && !isExitModalOpen && session.step === "interview"}
        tone="caution"
        icon={<ShieldIcon className="h-5 w-5" />}
        title="Close other apps to continue"
        description={`${(screenShare.screenIssues || []).join(" ")} Your timer is paused.${SCREEN_SHARE_REQUIRED ? "" : " If you continue anyway, the review will note it."}`}
        cancelLabel={screenShare.isCheckingScreen ? "Checking…" : "I've closed them, check again"}
        confirmLabel={SCREEN_SHARE_REQUIRED ? "End interview" : "Continue anyway"}
        onCancel={() => { if (!screenShare.isCheckingScreen) void handleRecheckScreen(); }}
        onConfirm={() => (SCREEN_SHARE_REQUIRED ? handleRequestExit() : screenShare.continueWithScreenIssues())}
        loading={screenShare.isCheckingScreen}
        escapeCancels={false}
      />

      <StudioDialog
        open={Boolean(fullscreenGate)}
        tone="caution"
        icon={<ShieldIcon className="h-5 w-5" />}
        title="Enter fullscreen to begin"
        description="Proctored interviews run in fullscreen. Your screen share is ready; one more click starts fullscreen and the interview."
        cancelLabel="Enter fullscreen"
        confirmLabel="Cancel"
        onCancel={handleEnterFullscreen}
        onConfirm={handleCancelFullscreen}
        escapeCancels={false}
      />

      <StudioDialog
        open={screenShare.shareLost && !isExitModalOpen && session.step === "interview"}
        tone="caution"
        icon={<ShieldIcon className="h-5 w-5" />}
        title="Share your screen again"
        description={SCREEN_SHARE_REQUIRED
          ? "This assessment needs your entire screen shared. Your timer is paused, and the time without sharing is recorded for review."
          : "Screen sharing stopped. Your timer is paused, and the time without sharing is recorded for review. You can continue without it, but the review will note it."}
        cancelLabel="Share screen again"
        confirmLabel={SCREEN_SHARE_REQUIRED ? "End interview" : "Continue without sharing"}
        onCancel={() => void screenShare.reshare()}
        onConfirm={SCREEN_SHARE_REQUIRED ? handleRequestExit : screenShare.continueWithoutShare}
        escapeCancels={false}
      />

      <StudioDialog
        open={isSkipDialogOpen}
        tone="caution"
        icon={<SkipIcon className="h-5 w-5" />}
        title="Skip this question?"
        description="A skipped question scores zero and you can't come back to it. Your timer is paused while you decide."
        cancelLabel="Keep answering"
        confirmLabel="Skip question"
        onCancel={() => setIsSkipDialogOpen(false)}
        onConfirm={handleConfirmSkip}
      />
    </div>
  );
};

export default AIInterview;
