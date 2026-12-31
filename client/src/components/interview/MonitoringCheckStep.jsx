import { useEffect, useMemo, useState } from "react";
import { CameraPreviewStage } from "./proctoring/CameraPreviewStage";
import { checkInterviewEnvironment } from "./hooks/useEnvironmentGuard";
import { InterviewGateTrail } from "./InterviewGateTrail";
import { SelectMenu } from "./SelectMenu";
import {
  AlertIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CameraIcon,
  DisplaysIcon,
  DoneIcon,
  FaceScanIcon,
  FullscreenIcon,
  MicLiveIcon,
  ScreenShareIcon,
  ShieldIcon,
  VirtualDeviceIcon,
} from "./StudioIcons";

/** One readiness row: icon tile coloured by state, label and a fix hint. */
const CheckRow = ({ icon: RowIcon, label, state, hint, actions }) => {
  const tone = {
    ok: "bg-emerald-400/10 text-emerald-300",
    warn: "bg-amber-400/10 text-amber-300",
    block: "bg-rose-500/10 text-rose-300",
    pending: "bg-white/[0.04] text-neutral-400",
  }[state];
  return (
    <li className="flex items-start gap-3 py-2.5">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}>
        <RowIcon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1 pt-0.5">
        <span className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-neutral-100">{label}</span>
          {state === "block" && <span className="ml-auto text-xs font-semibold text-rose-300">Action required</span>}
          {state === "pending" && <span className="ml-auto text-xs font-medium text-brand-400">Checking</span>}
          {state === "ok" && <DoneIcon className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
          {(state === "warn" || state === "block") && (
            <AlertIcon className={`h-3.5 w-3.5 shrink-0 ${state === "block" ? "text-rose-300" : "text-brand-300"}`} />
          )}
          {state === "pending" && (
            <span className="h-3 w-3 shrink-0 rounded-full border-2 border-white/15 border-t-brand-300 motion-safe:animate-spin" aria-label="Checking" />
          )}
        </span>
        {hint && <span className={`mt-1 block text-sm leading-snug ${state === "block" ? "text-rose-200" : "text-neutral-300"}`}>{hint}</span>}
        {actions && <span className="mt-1.5 flex flex-wrap items-center gap-2">{actions}</span>}
      </span>
    </li>
  );
};

/**
 * Device-checks gate after the instructions guide: camera, mic, environment,
 * then share + fullscreen (proctored) before the session starts.
 */
export const MonitoringCheckStep = ({
  proctoringLevel = "practice",
  screenShareRequired = false,
  /** Screen is shared; waiting for a dedicated fullscreen click before starting. */
  awaitingFullscreen = false,
  /** Live share inspection while held on this screen (surface, monitors, tab leave). */
  shareGuard = null,
  screenCheck = { state: "idle", issues: [] },
  acceptScreenIssues = false,
  onRecheckScreen,
  onAcceptScreenIssues,
  roleLabel = "",
  isSubmitting = false,
  onBack,
  onBegin,
  cameraVideoRef,
  readiness,
  cameraStream,
  getMicStream,
  isCameraActive = false,
  cameraError = null,
  isCameraInitializing = false,
  onStartCamera,
  videoDevices = [],
  selectedDeviceId = "",
  onSwitchCamera,
  audioDevices = [],
  selectedAudioDeviceId = "",
  onSwitchAudioDevice,
  audioInputLevel = 0,
  onStartMicPreview,
}) => {
  const isProctored = proctoringLevel === "proctored";
  const [environment, setEnvironment] = useState(null);
  const [micHeard, setMicHeard] = useState(false);

  // Monitoring starts as soon as this screen opens.
  useEffect(() => {
    if (!isCameraActive && !isCameraInitializing) {
      onStartCamera?.();
      onStartMicPreview?.();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (audioInputLevel > 5 && !micHeard) setMicHeard(true);
  }, [audioInputLevel, micHeard]);

  // System check: re-run when devices change or the camera starts.
  useEffect(() => {
    let cancelled = false;
    const run = () => checkInterviewEnvironment({ cameraStream, micStream: getMicStream?.() }).then((result) => { if (!cancelled) setEnvironment(result); });
    run();
    const timer = setInterval(run, 5000);
    navigator.mediaDevices?.addEventListener?.("devicechange", run);
    return () => {
      cancelled = true;
      clearInterval(timer);
      navigator.mediaDevices?.removeEventListener?.("devicechange", run);
    };
  }, [isCameraActive, cameraStream, getMicStream, selectedDeviceId, selectedAudioDeviceId]);

  const visionChecks = useMemo(() => {
    if (!isCameraActive) return [];
    if (readiness.status === "unavailable") {
      return [{
        key: "vision",
        icon: FaceScanIcon,
        label: "Face check",
        state: isProctored ? "block" : "warn",
        hint: isProctored ? "The camera check couldn't load. Restart the camera or reload this page." : "Couldn't load the face checker. Keep only yourself in view.",
      }];
    }
    if (readiness.status !== "ready") {
      return [
        {
          key: "lighting",
          icon: CameraIcon,
          label: "Lighting / clear feed",
          state: "pending",
          hint: "Checking that your camera isn't covered…",
        },
        {
          key: "face",
          icon: FaceScanIcon,
          label: "Face in view",
          state: "pending",
          hint: "Looking for your face in the guide oval…",
        },
        {
          key: "alone",
          icon: FaceScanIcon,
          label: "Only you in frame",
          state: "pending",
          hint: "Confirming nobody else is visible…",
        },
      ];
    }

    const multi = readiness.faceCount > 1;
    return [
      {
        key: "lighting",
        icon: CameraIcon,
        label: "Lighting / clear feed",
        state: readiness.lightingOk ? "ok" : "block",
        hint: readiness.lightingOk
          ? null
          : "Your camera looks black or covered. Uncover the lens and face a light source.",
      },
      {
        key: "face",
        icon: FaceScanIcon,
        label: "Face in view",
        state: readiness.faceOk
          ? readiness.framedOk || multi
            ? "ok"
            : "warn"
          : readiness.isBlack
            ? "pending"
            : "block",
        hint: readiness.faceOk
          ? readiness.framedOk || multi
            ? null
            : "Move a bit so your face sits inside the oval."
          : readiness.isBlack
            ? "Waiting for a clear picture…"
            : "Center your face in the oval and look at the screen.",
      },
      {
        key: "alone",
        icon: FaceScanIcon,
        label: "Only you in frame",
        state: multi ? "block" : readiness.aloneOk ? "ok" : "pending",
        hint: multi
          ? "Another person is visible. Ask them to step out of the camera view."
          : null,
      },
    ];
  }, [isCameraActive, isProctored, readiness]);

  const guideStatus = !isCameraActive || readiness.status === "pending"
    ? "pending"
    : readiness.status === "unavailable"
      ? "warn"
      : !readiness.pass
        ? "bad"
        : (isProctored ? readiness.continuityReady : readiness.framedOk)
          ? "ok"
          : "warn";

  // state: ok | warn (start allowed) | block (start disabled) | pending
  const checks = [
    {
      key: "camera",
      icon: CameraIcon,
      label: "Camera",
      state: isCameraActive ? "ok" : isCameraInitializing ? "pending" : isProctored ? "block" : "warn",
      hint: isCameraActive ? null : cameraError ? "Allow camera access in your browser, then try again." : "Turning on your camera…",
    },
    {
      key: "mic",
      icon: MicLiveIcon,
      label: "Microphone",
      state: micHeard ? "ok" : "pending",
      hint: micHeard ? null : "Say a few words. The level meter under the camera should move.",
    },
    ...visionChecks,
  ];
  const poseHints = {
    "too-far": "Move closer to the camera until your face is large enough in the guide.",
    "head-tilted": "Adjust your head slightly so both eyes are visible to the camera.",
    "face-turned": "Turn your face toward the camera so both eyes are clearly visible.",
    calibrating: "Keep looking straight ahead for about two seconds while the camera check finishes.",
    recheck: "A different face pattern was detected. Click Detect face to run the check again.",
  };
  const continuityHint = readiness.status === "unavailable"
    ? "Camera verification could not load. Restart the camera or reload this page."
    : !readiness.pass
      ? "Make sure your camera is clear and only your face is visible."
      : poseHints[readiness.continuityStatus] || "Look toward the camera, then click Detect face if the check does not finish.";
  if (isProctored) {
    checks.push({
      key: "continuity",
      label: "Face continuity check",
      icon: FaceScanIcon,
      state: readiness.continuityReady ? "ok" : readiness.status === "unavailable" ? "block" : "pending",
      hint: readiness.continuityReady ? null : continuityHint,
      actions: readiness.continuityReady ? (
        <button type="button" onClick={readiness.recheckFace}
          disabled={!isCameraActive || isSubmitting}
          className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-stone-200 bg-stone-100 px-3 text-sm font-semibold text-stone-700 transition-colors hover:bg-stone-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-300 disabled:opacity-40 dark:text-zinc-200 dark:bg-white/[0.06] dark:border-white/10 dark:hover:bg-white/10">
          <FaceScanIcon className="h-4 w-4" />
          Detect face again
        </button>
      ) : null,
    });
    const virtual = environment?.virtualDevices || [];
    checks.push(
      {
        key: "virtual",
        icon: VirtualDeviceIcon,
        label: "Real camera and microphone",
        state: !environment ? "pending" : virtual.length ? "block" : "ok",
        hint: virtual.length ? `Switch away from ${virtual.join(", ")}.` : null,
      },
      {
        key: "display",
        icon: DisplaysIcon,
        label: "Single display",
        state: (() => {
          const extended = shareGuard?.extendedDisplay ?? environment?.extendedDisplay;
          if (extended == null && !environment) return "pending";
          if (extended === true) return "block";
          if (extended === false) return "ok";
          return environment?.extendedDisplay === null ? "warn" : "pending";
        })(),
        hint: (() => {
          const extended = shareGuard?.extendedDisplay ?? environment?.extendedDisplay;
          if (extended === true) return "Disconnect or mirror extra monitors — we can see this while your screen is shared.";
          if (extended === null) return "This browser can't confirm it. Use one screen only.";
          return null;
        })(),
      },
      {
        key: "fullscreen",
        icon: FullscreenIcon,
        label: "Fullscreen",
        state: !environment
          ? "pending"
          : !environment.fullscreenSupported
            ? "block"
            : awaitingFullscreen
              ? "warn"
              : "ok",
        hint: !environment
          ? null
          : !environment.fullscreenSupported
            ? "Use a recent Chrome, Edge or Firefox."
            : awaitingFullscreen
              ? "Screen is shared. Click below to enter fullscreen — the interview opens right after."
              : null,
      },
      {
        key: "share",
        icon: ScreenShareIcon,
        label: "Screen sharing",
        state: !environment
          ? "pending"
          : !environment.screenShareSupported
            ? screenShareRequired ? "block" : "warn"
            : shareGuard && !shareGuard.live
              ? "block"
              : shareGuard && !shareGuard.coversDisplay
                ? "block"
                : "ok",
        hint: !environment
          ? null
          : !environment.screenShareSupported
            ? screenShareRequired
              ? "Not available in this browser. Use Chrome or Edge on a computer."
              : "Not available in this browser. Use Chrome or Edge on a computer."
            : shareGuard && !shareGuard.live
              ? "Sharing stopped. Click below to share again."
              : shareGuard && !shareGuard.coversDisplay
                ? shareGuard.surface === "browser"
                  ? "Browser tab shares are not accepted. Choose Entire screen."
                  : "Window shares are not accepted. Choose Entire screen."
                : shareGuard?.live
                  ? "Entire screen is shared — keep it running until the interview ends."
                  : null,
      },
    );
    if (screenCheck.state !== "idle") {
      const issues = screenCheck.issues || [];
      checks.push({
        key: "apps",
        icon: DisplaysIcon,
        label: "Other apps closed",
        state: {
          checking: "pending",
          ok: "ok",
          issues: acceptScreenIssues ? "warn" : "block",
          unavailable: "warn",
        }[screenCheck.state] || "pending",
        hint: {
          checking: "Checking your screen…",
          ok: null,
          issues: issues.join(" "),
          unavailable: "Couldn't check automatically. Close other apps; your screen is checked again during the interview.",
        }[screenCheck.state],
        actions: screenCheck.state === "issues" && (
          <>
            <button
              type="button"
              onClick={onRecheckScreen}
              className="rounded-full bg-white/[0.08] px-3 py-1 text-[11px] font-semibold text-neutral-100 transition-colors hover:bg-white/[0.14] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-300"
            >
              I've closed them, check again
            </button>
            {!screenShareRequired && (
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-neutral-400">
                <input
                  type="checkbox"
                  checked={acceptScreenIssues}
                  onChange={(event) => onAcceptScreenIssues?.(event.target.checked)}
                  className="h-3.5 w-3.5 cursor-pointer accent-brand-400"
                />
                Start anyway (noted for review)
              </label>
            )}
          </>
        ),
      });
    }
  }
  const visionBlocking = isCameraActive && readiness.status === "ready" && !readiness.pass;
  const visionPending = isCameraActive && readiness.status === "pending";
  const continuityPending = isProctored && !readiness.continuityReady;
  const screenBlocked = isProctored && (
    screenCheck.state === "checking"
    || (screenCheck.state === "issues" && (screenShareRequired || !acceptScreenIssues))
  );
  const blocked =
    checks.some((check) => check.state === "block") ||
    visionBlocking ||
    visionPending ||
    continuityPending ||
    screenBlocked ||
    (isProctored && !environment);
  const canBegin = !blocked && !isSubmitting;
  const blockingChecks = checks.filter((check) =>
    check.state === "block" || (check.state === "pending" && (
      check.key === "continuity" ||
      (visionPending && ["lighting", "face", "alone"].includes(check.key)) ||
      (isProctored && (!environment || check.key === "apps") && check.key !== "mic")
    ))
  );
  const primaryBlock = blockingChecks[0];
  const blockingLabels = blockingChecks.map((check) => check.label).join(", ");
  useEffect(() => {
    if (import.meta.env.DEV) {
      console.debug("[Interview readiness]", {
        canBegin,
        blockingChecks: blockingLabels,
        cameraStatus: readiness.status,
        continuityStatus: isProctored ? readiness.continuityStatus : undefined,
      });
    }
  }, [blockingLabels, canBegin, isProctored, readiness.status, readiness.continuityStatus]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#08090D] font-sans text-neutral-100">
      <header className="grid shrink-0 grid-cols-[1fr_auto] items-center gap-3 border-b border-white/[0.06] bg-[#0C0E14]/80 px-4 py-2.5 backdrop-blur sm:px-6 lg:grid-cols-[1fr_auto_1fr]">
        <button
          type="button"
          onClick={onBack}
          disabled={isSubmitting}
          className="group inline-flex w-fit items-center gap-2 rounded-full px-2 py-1.5 text-sm text-neutral-400 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-300 disabled:opacity-50"
        >
          <ArrowLeftIcon className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
          Back to setup
        </button>
        <div className="order-3 col-span-2 flex justify-center lg:order-none lg:col-span-1">
          <InterviewGateTrail current="checks" />
        </div>
        <p className="truncate text-right text-sm text-neutral-400">{roleLabel}</p>
      </header>

      <main className="mx-auto grid min-h-0 w-full max-w-7xl flex-1 gap-4 overflow-hidden p-3 sm:p-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(340px,1fr)] lg:gap-6 lg:p-5">
        {/* Camera stage */}
        <section aria-label="Camera and microphone" className="flex min-h-0 flex-col gap-2.5">
          <div className="relative min-h-0 w-full flex-1 overflow-hidden rounded-2xl border border-white/[0.08] bg-black max-lg:aspect-[4/3] max-lg:flex-none max-lg:max-h-[42dvh]">
            <CameraPreviewStage
              videoRef={cameraVideoRef}
              isCameraActive={isCameraActive}
              cameraError={cameraError}
              isInitializing={isCameraInitializing}
              onRetryCamera={onStartCamera}
              showGuideOval
              guideStatus={guideStatus}
              guideLabel={isProctored && readiness.pass && !readiness.continuityReady
                ? "Face check in progress"
                : undefined}
              layout="center-stage"
            />
          </div>

          <div className="grid shrink-0 gap-2 rounded-xl bg-white/[0.03] p-2.5 ring-1 ring-inset ring-white/[0.06] sm:grid-cols-[auto_1fr] sm:items-center">
            <div className="flex items-center gap-2.5">
              <MicLiveIcon className={`h-5 w-5 ${micHeard ? "text-emerald-300" : "text-neutral-400"}`} />
              <div className="flex h-5 items-end gap-[3px]" aria-label={`Microphone level ${Math.round(audioInputLevel)}%`} role="meter"
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(audioInputLevel)}>
                {Array.from({ length: 14 }, (_, bar) => {
                  const lit = audioInputLevel >= ((bar + 1) / 14) * 70;
                  return (
                    <span key={bar}
                      className={`w-[3px] rounded-full transition-[height,background-color] duration-75 ${lit ? "bg-emerald-300" : "bg-white/10"}`}
                      style={{ height: `${30 + ((bar * 37) % 70)}%` }} />
                  );
                })}
              </div>
            </div>
            <div className="grid min-w-0 gap-2 sm:grid-cols-2">
              {audioDevices.length > 0 && (
                <SelectMenu
                  label="Microphone"
                  variant="studio"
                  placement="top"
                  icon={MicLiveIcon}
                  placeholder="Select microphone"
                  value={selectedAudioDeviceId}
                  onChange={(deviceId) => onSwitchAudioDevice?.(deviceId)}
                  options={audioDevices.map((device, index) => ({
                    value: device.deviceId,
                    label: device.label || `Microphone ${index + 1}`,
                    icon: MicLiveIcon,
                  }))}
                />
              )}
              {videoDevices.length > 1 && (
                <SelectMenu
                  label="Camera"
                  variant="studio"
                  placement="top"
                  icon={CameraIcon}
                  placeholder="Select camera"
                  value={selectedDeviceId}
                  onChange={(deviceId) => onSwitchCamera?.(deviceId)}
                  options={videoDevices.map((device, index) => ({
                    value: device.deviceId,
                    label: device.label || `Camera ${index + 1}`,
                    icon: CameraIcon,
                  }))}
                />
              )}
            </div>
          </div>
        </section>

        {/* Readiness + consent — viewport-locked; checklist scrolls if needed */}
        <section aria-labelledby="monitoring-title" className="flex min-h-0 flex-col gap-3 max-lg:overflow-y-auto max-lg:scrollbar-dark lg:overflow-hidden">
          <div className="shrink-0">
            <div className="flex items-center gap-2 text-sm text-brand-400">
              <ShieldIcon className="h-[18px] w-[18px]" />
              {isProctored ? "Proctored interview" : "Practice interview"}
            </div>
            <h1 id="monitoring-title" className="mt-1.5 text-xl font-semibold tracking-tight text-white sm:text-2xl">
              Device checks
            </h1>
            <p className="mt-1 text-sm leading-snug text-neutral-400">
              {!isProctored
                ? "When everything is green, start the interview."
                : awaitingFullscreen
                  ? "Screen is shared. Enter fullscreen below to open the interview."
                  : "When everything is green, share your entire screen to begin."}
            </p>
          </div>

          <div className="min-h-0 flex-1 lg:overflow-y-auto lg:scrollbar-dark lg:pr-0.5">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500">Readiness</h2>
            <ul className="mt-0.5 divide-y divide-white/[0.05]">
              {checks.map(({ key, ...check }) => <CheckRow key={key} {...check} />)}
            </ul>
          </div>

          <div className="shrink-0 space-y-2.5 border-t border-white/[0.06] pt-3">
            {blocked && !isSubmitting && (
              <div className="rounded-xl border border-stone-200 bg-stone-100 px-4 py-3 dark:bg-white/[0.06] dark:border-white/10" role="status" aria-live="polite">
                <div className="flex items-center gap-2 text-sm font-semibold text-brand-200">
                  <AlertIcon className="h-5 w-5 shrink-0" />
                  {primaryBlock ? `Waiting for: ${primaryBlock.label}` : "Device checks are still in progress"}
                </div>
                <p className="mt-1 text-sm leading-relaxed text-brand-100">
                  {primaryBlock?.hint || "Complete the highlighted checks above to start the interview."}
                </p>
                {blockingChecks.length > 1 && <p className="mt-1 text-xs text-brand-200">Also waiting for {blockingChecks.slice(1).map((check) => check.label).join(", ")}.</p>}
                {continuityPending && (
                  <button type="button" onClick={readiness.recheckFace}
                    disabled={!isCameraActive || isSubmitting}
                    className="mt-3 inline-flex min-h-9 items-center gap-2 rounded-lg bg-brand-400 px-4 text-sm font-semibold text-neutral-950 hover:bg-brand-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-300 disabled:opacity-40">
                    <FaceScanIcon className="h-4 w-4" />
                    Detect face
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => { if (canBegin) onBegin?.(); }}
              disabled={!canBegin}
              className="group flex h-11 w-full items-center justify-center gap-2.5 rounded-2xl bg-brand-400 px-6 text-sm font-semibold text-neutral-950 transition-[background-color,transform] duration-150 hover:bg-brand-600 active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-neutral-500"
            >
              {isSubmitting || screenCheck.state === "checking" ? (
                <>
                  <span className="h-4 w-4 rounded-full border-2 border-neutral-950/30 border-t-neutral-950 motion-safe:animate-spin" aria-hidden="true" />
                  {screenCheck.state === "checking" ? "Checking your screen…" : "Starting interview…"}
                </>
              ) : awaitingFullscreen ? (
                <>
                  <FullscreenIcon className="h-[18px] w-[18px]" />
                  Enter fullscreen and start
                  <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                </>
              ) : (
                <>
                  {isProctored && <ScreenShareIcon className="h-[18px] w-[18px]" />}
                  {isProctored ? "Share screen and start" : "Start interview"}
                  <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                </>
              )}
            </button>
            {!blocked && <p className="text-center text-xs text-neutral-400">
              {screenCheck.state === "checking"
                ? "Looking for meetings, chat and AI apps on your screen."
                : screenCheck.state === "issues" && !acceptScreenIssues
                  ? "Close the apps listed above, then check again."
                  : visionPending
                ? "Hold still for a moment while we check your camera view…"
                : blocked
                  ? "Fix the items marked above to continue."
                  : awaitingFullscreen
                    ? "One more click — browsers need a fresh gesture for fullscreen after sharing."
                    : isProctored
                      ? "You'll share your screen first. If fullscreen needs another click, it stays on this screen."
                      : "The interviewer will greet you first."}
            </p>}
          </div>
        </section>
      </main>
    </div>
  );
};

export default MonitoringCheckStep;
