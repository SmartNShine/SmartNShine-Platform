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
  inspectScreenShare,
  isPartialScreenShare,
  grabFrame,
} from "@/components/interview/hooks/useScreenShare";
import { precheckScreen } from "@/api/interview.api";
import {
  INTERVIEWER_VOICES,
  SetupStep,
  InterviewPrepStep,
  MonitoringCheckStep,
  InterviewStep,
  ResultStep,
  useInterviewSpeech,
  useInterviewRecording,
  useInterviewSession,
  useCameraStream,
  useCameraReadiness,
  useVideoRecorder,
  useProctoringEngine,
  useInterviewTurnFlow,
  useEnvironmentGuard,
  requestInterviewFullscreen,
  exitInterviewFullscreen,
  isFullscreen,
  getAnswerTimeLimitSec,
  CONVERSATION_PHASES,
  INTRO_ANSWER_TIME_SEC,
} from "@/components/interview";

// Screen sharing is mandatory only for TPO-assigned assessments (security plan S1.5).
// They are not linked to interview sessions yet, so self-chosen proctored mode only flags.
const SCREEN_SHARE_REQUIRED = false;
const IDLE_SCREEN_CHECK = { state: "idle", issues: [] };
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
  const proExhausted = access.code === "PRO_INTERVIEW_LIMIT_REACHED" || access.code === "CAMPUS_INTERVIEW_LIMIT_REACHED";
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
    title = `${access.remainingInterviews} of ${access.monthlyLimit} AI interviews remaining ${access.collegeOffer ? "in your college offer" : "this subscription month"}`;
  }
  if (access.canStart && access.tier === "campus") {
    title = `${access.remainingInterviews} of ${access.monthlyLimit} AI interviews remaining this month, provided by ${access.institutionName}`;
  }

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-stone-100 px-5 py-4 dark:border-white/10 dark:bg-white/[0.06]">
      <div role="status">
        <h2 className="text-sm font-semibold text-stone-900 dark:text-white">{title}</h2>
        {freeExhausted && (
          <p className="mt-1 text-sm text-stone-600 dark:text-slate-300">
            {access.message} Pro includes 10 AI interviews per subscription month.
          </p>
        )}
        {proExhausted && (
          <p className="mt-1 text-sm text-stone-600 dark:text-slate-300">Your current allowance ends on {resetDate}.</p>
        )}
      </div>
      {freeExhausted && (
        <Link to={access.upgradeUrl} className="inline-flex items-center gap-2 rounded-xl bg-action px-4 py-2 text-sm font-semibold text-action-fg hover:bg-action-hover">
          View subscription plans <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      )}
      {hasUnfinished && onEndUnfinished && (
        <button type="button" onClick={onEndUnfinished} className="rounded-xl border border-brand-300 px-4 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-100 dark:border-brand-800 dark:text-brand-200 dark:hover:bg-brand-950">
          End unfinished interview
        </button>
      )}
    </section>
  );
}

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
  // { previous, resolve } while asking to share the entire screen instead of a window/tab.
  const [partialShare, setPartialShare] = useState(null);
  // Setup → guide (instructions) → checks (camera / share / fullscreen) → interview.
  const [gateStep, setGateStep] = useState(null); // null | "prep" | "monitoring"
  const isPrepOpen = gateStep === "prep";
  const isMonitoringCheckOpen = gateStep === "monitoring";
  // After share succeeds, browsers usually consume the click gesture so fullscreen
  // needs a second click on the monitoring screen before the interview opens.
  const [awaitingFullscreen, setAwaitingFullscreen] = useState(false);
  const pendingShareRef = useRef(null);
  // Live checks while share is held on the monitoring screen (surface, monitors, share stop).
  const [shareGuard, setShareGuard] = useState(null);
  // Vision check of the shared screen before the interview opens.
  const [screenCheck, setScreenCheck] = useState(IDLE_SCREEN_CHECK);
  const [acceptScreenIssues, setAcceptScreenIssues] = useState(false);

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

  // 4. Hook for Camera Video Stream
  const camera = useCameraStream({ autoStart: false });
  const isProctored = session.proctoringLevel === "proctored";
  const continuitySessionRef = useRef(null);
  const cameraReadiness = useCameraReadiness({
    videoRef: camera.videoRef,
    cameraStream: camera.stream,
    enabled: session.step === "setup" && isMonitoringCheckOpen && camera.isCameraActive,
    requireContinuity: isProctored,
  });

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
    proctoringLevel: session.session?.proctoringLevel || session.proctoringLevel,
    continuitySessionRef,
    isInterviewActive: session.step === "interview" && session.interviewPhase !== "completing" && session.interviewPhase !== "report-error",
    interviewStartTime: session.session?.startedAt
      ? new Date(session.session.startedAt).getTime()
      : null,
  });

  // 7. Screen sharing (proctored): still frames every 15 s and when the candidate leaves.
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
  const isTimerFrozen = isExitModalOpen || isSkipDialogOpen || environment.fullscreenLost || screenShare.shareLost;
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
    micEnergyRef: recording.micEnergyRef,
    startRecording: recording.startRecording,
    submitRecording: recording.submitRecording,
    cancelRecording: recording.cancelRecording,
    prepareMic: recording.startMicPreview,
    // A stock line only when the reply is slow: normally the first thing heard is
    // the reaction to this answer. Cancelled automatically once that is ready.
    onAnswerEnd: (reason) => {
      speech.playFiller(reason === "timeout" ? "times_up" : "ack", {
        delayMs: reason === "timeout" ? 450 : 2500,
      });
    },
    answerWindowOpenRef,
  });

  const clearPendingShare = () => {
    stopScreenShare(pendingShareRef.current?.stream);
    pendingShareRef.current = null;
    setAwaitingFullscreen(false);
    setShareGuard(null);
    setScreenCheck(IDLE_SCREEN_CHECK);
    setAcceptScreenIssues(false);
  };

  // Vision check of the shared screen: another meeting presenting it, or meeting/chat/AI apps open.
  const runScreenPrecheck = async (stream) => {
    if (!stream) return IDLE_SCREEN_CHECK;
    setScreenCheck({ state: "checking", issues: [] });
    setAcceptScreenIssues(false);
    await new Promise((resolve) => setTimeout(resolve, 800));
    const imageData = await grabFrame(stream);
    if (pendingShareRef.current?.stream !== stream) return null;
    if (!imageData) {
      const next = { state: "unavailable", issues: [] };
      setScreenCheck(next);
      return next;
    }
    try {
      const response = await precheckScreen(imageData);
      if (pendingShareRef.current?.stream !== stream) return null;
      const { checked, issues = [] } = response?.data || {};
      const next = !checked
        ? { state: "unavailable", issues: [] }
        : issues.length
          ? { state: "issues", issues }
          : { state: "ok", issues: [] };
      setScreenCheck(next);
      return next;
    } catch (error) {
      if (pendingShareRef.current?.stream !== stream) return null;
      if (error?.response?.status === 429) toast.error(error.response.data?.error || "Too many screen checks. Try again shortly.");
      const next = { state: "unavailable", issues: [] };
      setScreenCheck(next);
      return next;
    }
  };

  useEffect(() => {
    if (session.step !== "setup") setGateStep(null);
    if (session.step === "interview") return;
    continuitySessionRef.current = null;
    clearPendingShare();
    exitInterviewFullscreen();
    screenShare.stop();
  }, [session.step]); // eslint-disable-line react-hooks/exhaustive-deps

  // Once screen is shared on monitoring: watch surface, extra displays, and share stop.
  // Tab-leave is NOT flagged here — that only starts when the interview is live.
  useEffect(() => {
    if (!awaitingFullscreen) return;

    const refresh = () => {
      const pending = pendingShareRef.current;
      if (!pending?.stream) {
        setAwaitingFullscreen(false);
        setShareGuard(null);
        return;
      }
      const next = inspectScreenShare(pending.stream, pending.status);
      if (!next.live) {
        stopScreenShare(pending.stream);
        pendingShareRef.current = null;
        setAwaitingFullscreen(false);
        setShareGuard(null);
        setScreenCheck(IDLE_SCREEN_CHECK);
        setAcceptScreenIssues(false);
        toast.error("Screen sharing stopped. Share your screen again to continue.");
        return;
      }
      if (isPartialScreenShare(next.status) || !next.coversDisplay) {
        stopScreenShare(pending.stream);
        pendingShareRef.current = null;
        setAwaitingFullscreen(false);
        setShareGuard(null);
        setScreenCheck(IDLE_SCREEN_CHECK);
        setAcceptScreenIssues(false);
        toast.error('Choose "Entire screen" — a window or browser tab is not accepted.');
        return;
      }
      pending.status = next.status;
      setShareGuard(next);
    };

    refresh();
    const timer = setInterval(refresh, 2000);
    const track = pendingShareRef.current?.stream?.getVideoTracks?.()[0];
    const onEnded = () => refresh();
    track?.addEventListener("ended", onEnded);

    const onBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      clearInterval(timer);
      track?.removeEventListener("ended", onEnded);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [awaitingFullscreen]);

  // A window or tab was shared: must pick Entire screen — window/tab shares are never accepted.
  const askForEntireScreen = (previous) => new Promise((resolve) => setPartialShare({ previous, resolve }));
  const rejectPartialShare = (share, message) => {
    stopScreenShare(share?.stream);
    toast.error(message || 'Choose "Entire screen" — a window or browser tab is not accepted.');
  };
  const handleShareEntireScreen = () => {
    const pending = partialShare;
    if (!pending) return;
    requestScreenShare().then((result) => {
      setPartialShare(null);
      if (!result.stream) {
        stopScreenShare(pending.previous.stream);
        pending.resolve({ stream: null, status: "declined", reason: "cancelled" });
        return;
      }
      stopScreenShare(pending.previous.stream);
      pending.resolve(result);
    });
  };
  const handleKeepPartialShare = () => {
    const pending = partialShare;
    if (!pending) return;
    setPartialShare(null);
    stopScreenShare(pending.previous.stream);
    pending.resolve({ stream: null, status: "declined", reason: "partial_rejected" });
  };

  // Setup "Launch": validate, then open the instructions guide (checks come after).
  const handleOpenPrepGuide = () => {
    if (session.access?.canStart === false) return;
    const startError = session.getStartError();
    if (startError) {
      toast.error(startError);
      return;
    }
    setGateStep("prep");
    window.scrollTo({ top: 0 });
  };

  const handleOpenMonitoringCheck = () => {
    setGateStep("monitoring");
    window.scrollTo({ top: 0 });
  };

  const screenCheckBlocksStart = (check) =>
    check?.state === "checking" || (check?.state === "issues" && (SCREEN_SHARE_REQUIRED || !acceptScreenIssues));

  const beginProctoredInterview = async (share, check = screenCheck) => {
    const baseline = cameraReadiness.getContinuityBaseline();
    if (!baseline) {
      exitInterviewFullscreen();
      toast.error("Center your face to finish the camera check.");
      return;
    }
    screenShare.adopt(share, {
      checked: check?.state === "ok" || check?.state === "issues",
      acknowledgedIssues: check?.state === "issues" ? check.issues : null,
    });
    pendingShareRef.current = null;
    setAwaitingFullscreen(false);
    setShareGuard(null);
    setScreenCheck(IDLE_SCREEN_CHECK);
    setAcceptScreenIssues(false);
    const started = await session.handleStartInterview({
      screenShare: { status: share.status },
      onSessionStarted: (sessionId) => { continuitySessionRef.current = { sessionId, baseline }; },
    });
    if (started !== true) closeMonitoringCheck();
  };

  // Proctored start is two gestures when needed:
  // 1) Share screen (picker spends the click) → stay on monitoring if fullscreen can't open yet
  // 2) Fresh click → enter fullscreen, then open the interview (never mid-handoff)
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
    if (!cameraReadiness.getContinuityBaseline()) {
      toast.error("Center your face to finish the camera check.");
      return;
    }

    // Phase 2: screen already shared — this click is only for fullscreen.
    if (awaitingFullscreen && pendingShareRef.current) {
      const pending = pendingShareRef.current;
      const inspected = inspectScreenShare(pending.stream, pending.status);
      if (!inspected.live || isPartialScreenShare(inspected.status) || !inspected.coversDisplay) {
        clearPendingShare();
        rejectPartialShare(pending, 'Choose "Entire screen" — a window or browser tab is not accepted.');
        return;
      }
      if (screenCheckBlocksStart(screenCheck)) {
        toast.error("Close the apps on your screen, then check again before starting.");
        return;
      }
      const enteredFullscreen = await requestInterviewFullscreen();
      if (!enteredFullscreen || !isFullscreen()) {
        toast.error("Allow fullscreen to continue. The interview stays on this screen until it is on.");
        return;
      }
      await beginProctoredInterview({ ...pending, status: inspected.status }, screenCheck);
      return;
    }

    // Phase 1: ask for screen share first (picker exits any fullscreen).
    let share = await requestScreenShare();
    if (isPartialScreenShare(share.status)) share = await askForEntireScreen(share);

    // Proctored: entire screen only. Window/tab shares and cancelled picks stay on monitoring.
    if (!share.stream) {
      toast.error('Share your entire screen to continue. Choose "Entire screen" — not a window or tab.');
      return;
    }
    {
      const inspected = inspectScreenShare(share.stream, share.status);
      if (
        isPartialScreenShare(share.status)
        || isPartialScreenShare(inspected.status)
        || !inspected.coversDisplay
      ) {
        rejectPartialShare(share);
        return;
      }
      share = { ...share, status: inspected.status };
    }

    // Hold the share while the screen is checked for meetings, chat, and AI apps.
    pendingShareRef.current = share;
    setShareGuard(inspectScreenShare(share.stream, share.status));
    setAwaitingFullscreen(true);
    const check = await runScreenPrecheck(share.stream);
    if (!check || pendingShareRef.current?.stream !== share.stream) return;
    if (check.state === "issues") return;

    // Same gesture may still allow fullscreen in some browsers — take it if we get it.
    const enteredFullscreen = await requestInterviewFullscreen();
    if (enteredFullscreen && isFullscreen()) {
      await beginProctoredInterview(share, check);
    }
  };

  const closeMonitoringCheck = () => {
    camera.stopCamera();
    recording.cleanupAudioStreams();
    clearPendingShare();
    screenShare.stop();
    exitInterviewFullscreen();
    setGateStep(null);
  };

  const backFromMonitoringToPrep = () => {
    clearPendingShare();
    screenShare.stop();
    exitInterviewFullscreen();
    camera.stopCamera();
    recording.cleanupAudioStreams();
    setGateStep("prep");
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
      setIsFocusMode(session.step === "interview" || (session.step === "setup" && Boolean(gateStep)));
    }
    return () => {
      if (typeof setIsFocusMode === "function") {
        setIsFocusMode(false);
      }
    };
  }, [session.step, gateStep, setIsFocusMode]);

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
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#121212] text-stone-900 dark:text-white flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-brand-500/20 border-t-brand-500 rounded-full animate-spin" />
          <p className="text-stone-500 dark:text-gray-400">Loading AI Interview...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-100 dark:bg-[#0A0A0B] text-stone-900 dark:text-white transition-colors duration-300">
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
          user={user}
          onSkip={handleSkip}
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
      ) : session.step === "setup" && isPrepOpen ? (
        <InterviewPrepStep
          proctoringLevel={session.proctoringLevel}
          answerMode={session.selectedMode}
          roleLabel={session.selectedRole}
          onBack={() => setGateStep(null)}
          onContinue={handleOpenMonitoringCheck}
        />
      ) : session.step === "setup" && isMonitoringCheckOpen ? (
        <MonitoringCheckStep
          proctoringLevel={session.proctoringLevel}
          screenShareRequired={SCREEN_SHARE_REQUIRED}
          awaitingFullscreen={awaitingFullscreen}
          shareGuard={shareGuard}
          screenCheck={screenCheck}
          acceptScreenIssues={acceptScreenIssues}
          onRecheckScreen={() => void runScreenPrecheck(pendingShareRef.current?.stream)}
          onAcceptScreenIssues={setAcceptScreenIssues}
          roleLabel={session.selectedRole}
          isSubmitting={session.isSubmitting}
          onBack={backFromMonitoringToPrep}
          onBegin={handleStart}
          cameraStream={camera.stream}
          getMicStream={recording.getMicStream}
          cameraVideoRef={camera.attachVideoRef}
          readiness={cameraReadiness}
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
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-brand-700 dark:text-brand-300">
                  <AudioLines className="h-4 w-4" aria-hidden="true" />
                  AI Interview Studio
                </p>
                <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-white sm:text-3xl">
                  Practise the interview before the interview
                </h1>
                <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-sm text-stone-500 dark:text-gray-400">
                  <li className="flex items-center gap-1.5"><AudioLines className="h-4 w-4 text-stone-400" aria-hidden="true" /> Real voice conversation</li>
                  <li className="flex items-center gap-1.5"><ScanFace className="h-4 w-4 text-stone-400" aria-hidden="true" /> On-device proctoring</li>
                  <li className="flex items-center gap-1.5"><FileBarChart2 className="h-4 w-4 text-stone-400" aria-hidden="true" /> Detailed feedback report</li>
                </ul>
              </div>
              <Link
                to="/interview/history"
                id="btn-view-interview-history"
                className="group inline-flex h-10 w-fit shrink-0 items-center gap-2 rounded-full border border-stone-200 bg-white px-4 text-sm font-medium text-stone-700 transition-colors hover:border-stone-300 hover:text-stone-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300 dark:hover:border-white/20 dark:hover:text-white"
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
              careerContext={session.careerContext}
              setCareerContext={session.setCareerContext}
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
              onStart={handleOpenPrepGuide}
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
          canShow={session.step !== "interview" && !gateStep && !isExitModalOpen && !session.isSubmitting}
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
        onCancel={() => void environment.returnToFullscreen()}
        onConfirm={handleRequestExit}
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
      />

      <StudioDialog
        open={Boolean(partialShare)}
        tone="caution"
        icon={<ShieldIcon className="h-5 w-5" />}
        title="Share your entire screen"
        description='You shared a window or browser tab. Proctored interviews only accept "Entire screen" — choose that in the next prompt.'
        cancelLabel="Share entire screen"
        confirmLabel="Cancel"
        onCancel={handleShareEntireScreen}
        onConfirm={handleKeepPartialShare}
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
