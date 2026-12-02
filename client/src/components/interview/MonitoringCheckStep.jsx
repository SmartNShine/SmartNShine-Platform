import { useEffect, useState } from "react";
import { CameraPreviewStage } from "./proctoring/CameraPreviewStage";
import { checkInterviewEnvironment } from "./hooks/useEnvironmentGuard";
import {
  AlertIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CameraIcon,
  CopyBlockIcon,
  DisplaysIcon,
  DoneIcon,
  FaceScanIcon,
  FullscreenIcon,
  LockIcon,
  MicLiveIcon,
  ScreenShareIcon,
  ShieldIcon,
  TabAwayIcon,
  VirtualDeviceIcon,
} from "./StudioIcons";

const STEPS = ["Setup", "Monitoring", "Interview"];

const selectClass =
  "w-full min-w-0 appearance-none rounded-xl bg-white/[0.04] px-3 py-2 text-xs text-neutral-200 ring-1 ring-inset ring-white/10 " +
  "transition-colors hover:bg-white/[0.07] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 cursor-pointer";

const StepTrail = () => (
  <ol className="flex items-center gap-2 text-xs" aria-label="Progress">
    {STEPS.map((step, index) => {
      const done = index === 0;
      const current = index === 1;
      return (
        <li key={step} className="flex items-center gap-2">
          {index > 0 && <span className="h-px w-6 bg-white/15 sm:w-10" aria-hidden="true" />}
          <span className={`flex items-center gap-1.5 ${current ? "font-semibold text-white" : done ? "text-neutral-400" : "text-neutral-600"}`}
            aria-current={current ? "step" : undefined}>
            {done ? (
              <DoneIcon className="h-4 w-4 text-emerald-400" />
            ) : (
              <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] tabular-nums ${
                current ? "bg-sky-400 text-neutral-950" : "ring-1 ring-inset ring-white/15"
              }`}>{index + 1}</span>
            )}
            {step}
          </span>
        </li>
      );
    })}
  </ol>
);

/** One readiness row: icon tile coloured by state, label, a fix hint and optional actions. */
const CheckRow = ({ icon: RowIcon, label, state, hint, actions, wide = false }) => {
  const tone = {
    ok: "bg-emerald-400/10 text-emerald-300",
    warn: "bg-amber-400/10 text-amber-300",
    block: "bg-rose-500/10 text-rose-300",
    pending: "bg-white/[0.04] text-neutral-400",
    todo: "bg-white/[0.04] text-neutral-400",
  }[state];
  return (
    <li className={`flex items-start gap-2.5 rounded-xl bg-white/[0.02] p-2 ring-1 ring-inset ring-white/[0.05] ${wide ? "sm:col-span-2" : ""}`}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}>
        <RowIcon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1 pt-1">
        <span className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium leading-snug text-neutral-100">{label}</span>
          {state === "ok" && <DoneIcon className="h-4 w-4 shrink-0 text-emerald-400" />}
          {(state === "warn" || state === "block") && (
            <AlertIcon className={`h-4 w-4 shrink-0 ${state === "block" ? "text-rose-300" : "text-amber-300"}`} />
          )}
          {state === "todo" && <span className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-white/15" aria-label="To do" />}
          {state === "pending" && (
            <span className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-white/15 border-t-sky-300 motion-safe:animate-spin" aria-label="Checking" />
          )}
        </span>
        {hint && <span className="mt-0.5 block text-[11px] leading-snug text-neutral-400">{hint}</span>}
        {actions && <span className="mt-1.5 flex flex-wrap items-center gap-2">{actions}</span>}
      </span>
    </li>
  );
};

const RowButton = ({ children, ...props }) => (
  <button
    type="button"
    className="rounded-full bg-white/[0.08] px-3 py-1 text-[11px] font-semibold text-neutral-100 transition-colors hover:bg-white/[0.14] focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-50"
    {...props}
  >
    {children}
  </button>
);

const MonitorItem = ({ icon: ItemIcon, children }) => (
  <li className="flex items-start gap-2">
    <ItemIcon className="mt-px h-4 w-4 shrink-0 text-sky-300/80" />
    <span className="text-xs leading-snug text-neutral-300">{children}</span>
  </li>
);

/**
 * Full-screen step between setup and the interview: monitoring starts here
 * (camera and mic, system check, consent). Proctored: after consent the candidate
 * shares the entire screen here and it is checked for meetings / chat / AI apps;
 * the Start click then turns on fullscreen and creates the session.
 */
export const MonitoringCheckStep = ({
  proctoringLevel = "practice",
  screenShareRequired = false,
  roleLabel = "",
  isSubmitting = false,
  onBack,
  onBegin,
  // { status: null|"monitor"|"window"|"browser"|"unknown", check: { state, issues }, acceptIssues }
  screenShare = { status: null, check: { state: "idle", issues: [] }, acceptIssues: false },
  onShareScreen,
  onRecheckScreen,
  onAcceptScreenIssues,
  cameraVideoRef,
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
  const [accepted, setAccepted] = useState(false);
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
  ];
  if (isProctored) {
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
        state: !environment ? "pending" : environment.extendedDisplay === true ? "block" : "ok",
        hint: environment?.extendedDisplay === true
          ? "Disconnect or mirror extra monitors."
          : environment?.extendedDisplay === null ? "This browser can't confirm it. Use one screen only." : null,
      },
      {
        key: "fullscreen",
        icon: FullscreenIcon,
        label: "Fullscreen",
        state: !environment ? "pending" : environment.fullscreenSupported ? "ok" : "block",
        hint: environment && !environment.fullscreenSupported ? "Use a recent Chrome, Edge or Firefox." : null,
      },
    );
  }

  // Screen share + screen check (proctored). These rows drive the two-stage button below.
  const shareSupported = Boolean(environment?.screenShareSupported);
  const shareStatus = screenShare.status;
  const isPartialShare = shareStatus === "window" || shareStatus === "browser";
  const screenCheck = screenShare.check || { state: "idle", issues: [] };
  const screenRows = [];
  if (isProctored && environment) {
    if (!shareSupported) {
      screenRows.push({
        key: "share",
        icon: ScreenShareIcon,
        label: "Screen sharing",
        state: screenShareRequired ? "block" : "warn",
        hint: screenShareRequired
          ? "Not available in this browser. Use Chrome or Edge on a computer."
          : "Not available in this browser. You can still start; the review will note it.",
      });
    } else {
      screenRows.push({
        key: "share",
        icon: ScreenShareIcon,
        label: !shareStatus ? "Share your entire screen" : isPartialShare ? "Only a window is shared" : "Entire screen shared",
        state: !shareStatus ? "todo" : isPartialShare ? (screenShareRequired ? "block" : "warn") : "ok",
        hint: !shareStatus
          ? "Use the button below after ticking the box. Choose \"Entire screen\"."
          : isPartialShare ? "Share your entire screen instead, so the review sees everything." : null,
        actions: isPartialShare && <RowButton onClick={onShareScreen}>Share entire screen</RowButton>,
      });
      const issues = screenCheck.issues || [];
      screenRows.push({
        key: "apps",
        icon: DisplaysIcon,
        label: "Other apps closed",
        state: {
          idle: "todo",
          checking: "pending",
          ok: "ok",
          issues: screenShare.acceptIssues ? "warn" : "block",
          unavailable: "warn",
        }[screenCheck.state] || "todo",
        hint: {
          idle: "Close Meet, Zoom, Teams, chat and AI apps, and stop any other screen share. Checked after you share.",
          checking: "Checking your screen…",
          ok: null,
          issues: issues.join(" "),
          unavailable: "Couldn't check automatically. Close other apps; your screen is checked again during the interview.",
        }[screenCheck.state],
        actions: screenCheck.state === "issues" && (
          <>
            <RowButton onClick={onRecheckScreen}>I've closed them, check again</RowButton>
            {!screenShareRequired && (
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-neutral-400">
                <input
                  type="checkbox"
                  checked={screenShare.acceptIssues}
                  onChange={(event) => onAcceptScreenIssues?.(event.target.checked)}
                  className="h-3.5 w-3.5 cursor-pointer accent-amber-400"
                />
                Start anyway (noted for review)
              </label>
            )}
          </>
        ),
        wide: screenCheck.state === "issues" || screenCheck.state === "unavailable",
      });
    }
  }

  const blocked = [...checks, ...screenRows].some((check) => check.state === "block") || (isProctored && !environment);
  // Everything except the share itself is ready: the button offers to share.
  const needsShare = isProctored && shareSupported && !shareStatus;
  const otherBlocked = checks.some((check) => check.state === "block") || (isProctored && !environment);
  const isCheckingScreen = screenCheck.state === "checking";
  const canShare = accepted && !otherBlocked && !isSubmitting;
  const canBegin = accepted && !blocked && !needsShare && !isCheckingScreen && !isSubmitting;

  return (
    // Desktop: exactly one screen tall, nothing scrolls. Phones stack and scroll as usual.
    <div className="flex min-h-dvh flex-col bg-[#08090D] font-sans text-neutral-100 lg:h-dvh lg:overflow-hidden">
      <header className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-white/[0.06] bg-[#0C0E14]/80 px-4 py-3 backdrop-blur sm:px-6 lg:grid-cols-[1fr_auto_1fr]">
        <button
          type="button"
          onClick={onBack}
          disabled={isSubmitting}
          className="group inline-flex w-fit items-center gap-2 rounded-full px-2 py-1.5 text-sm text-neutral-400 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-50"
        >
          <ArrowLeftIcon className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
          Back to setup
        </button>
        <div className="order-3 col-span-2 flex justify-center lg:order-none lg:col-span-1">
          <StepTrail />
        </div>
        <p className="truncate text-right text-sm text-neutral-400">{roleLabel}</p>
      </header>

      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-6 p-4 sm:p-6 lg:min-h-0 lg:grid-cols-[minmax(0,1.2fr)_minmax(420px,1fr)] lg:gap-8 lg:py-5">
        {/* Camera stage */}
        <section aria-label="Camera and microphone" className="flex flex-col gap-3 lg:min-h-0">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl border border-white/[0.08] bg-black lg:aspect-auto lg:min-h-0 lg:flex-1">
            <CameraPreviewStage
              videoRef={cameraVideoRef}
              isCameraActive={isCameraActive}
              cameraError={cameraError}
              isInitializing={isCameraInitializing}
              onRetryCamera={onStartCamera}
              showGuideOval
              layout="center-stage"
            />
          </div>

          <div className="grid gap-3 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-inset ring-white/[0.06] sm:grid-cols-[auto_1fr] sm:items-center">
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
                <label className="min-w-0">
                  <span className="sr-only">Microphone</span>
                  <select value={selectedAudioDeviceId} onChange={(event) => onSwitchAudioDevice?.(event.target.value)} className={selectClass}>
                    {audioDevices.map((device, index) => (
                      <option key={device.deviceId || index} value={device.deviceId} className="bg-neutral-900">
                        {device.label || `Microphone ${index + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {videoDevices.length > 1 && (
                <label className="min-w-0">
                  <span className="sr-only">Camera</span>
                  <select value={selectedDeviceId} onChange={(event) => onSwitchCamera?.(event.target.value)} className={selectClass}>
                    {videoDevices.map((device, index) => (
                      <option key={device.deviceId || index} value={device.deviceId} className="bg-neutral-900">
                        {device.label || `Camera ${index + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>
        </section>

        {/* Readiness + consent */}
        {/* Fits the column on desktop; scrolls inside only on very short windows. */}
        <section aria-labelledby="monitoring-title" className="flex flex-col gap-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
          <div>
            <div className="flex items-center gap-2 text-sm text-sky-300">
              <ShieldIcon className="h-4 w-4" />
              {isProctored ? "Proctored interview" : "Practice interview"}
            </div>
            <h1 id="monitoring-title" className="mt-1.5 text-2xl font-semibold tracking-tight text-white">
              Let's get you ready
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-neutral-400">
              {isProctored
                ? "When everything below is green, close other apps and share your screen to begin."
                : "A quick camera and microphone check, then your interview begins."}
            </p>
          </div>

          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500">Readiness</h2>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {[...checks, ...screenRows].map(({ key, ...check }) => <CheckRow key={key} {...check} />)}
            </ul>
          </div>

          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500">During the interview</h2>
            <ul className="mt-2 grid gap-x-4 gap-y-2 sm:grid-cols-2">
              <MonitorItem icon={FaceScanIcon}>Only you on camera, no phone</MonitorItem>
              <MonitorItem icon={TabAwayIcon}>Time away from the tab or window</MonitorItem>
              <MonitorItem icon={DisplaysIcon}>Virtual devices, extra displays, second tab</MonitorItem>
              {isProctored && (
                <>
                  <MonitorItem icon={FullscreenIcon}>Fullscreen stays on; leaving pauses the timer</MonitorItem>
                  <MonitorItem icon={CopyBlockIcon}>Copying the question is blocked</MonitorItem>
                  <MonitorItem icon={ScreenShareIcon}>Screen images every 15 s, not video</MonitorItem>
                  <MonitorItem icon={DisplaysIcon}>Meet, Zoom, chat or AI apps on your screen</MonitorItem>
                </>
              )}
            </ul>
          </div>

          <p className="flex items-start gap-2.5 rounded-xl bg-white/[0.03] p-3 text-[11px] leading-snug text-neutral-400 ring-1 ring-inset ring-white/[0.06]">
            <LockIcon className="mt-px h-4 w-4 shrink-0 text-neutral-300" />
            <span>
              {isProctored
                ? "Events and snapshots are kept for a person to review. Some screen images are checked by an AI service (OpenAI). A flagged interview has its score capped until reviewed. Close anything private first; images are deleted after 30 days."
                : "In practice mode, monitoring only adds integrity notes to your report."}
            </span>
          </p>

          <div className="mt-auto space-y-2.5">
            <label className="flex cursor-pointer items-start gap-3 text-sm text-neutral-300">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(event) => setAccepted(event.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-white/20 bg-white/5 accent-sky-400"
              />
              I understand what is monitored and agree to it for this interview.
            </label>

            <button
              type="button"
              onClick={() => {
                if (needsShare) { if (canShare) onShareScreen?.(); } else if (canBegin) onBegin?.();
              }}
              disabled={needsShare ? !canShare : !canBegin}
              className="group flex h-12 w-full items-center justify-center gap-2.5 rounded-2xl bg-sky-400 px-6 text-sm font-semibold text-neutral-950 transition-[background-color,transform] duration-150 hover:bg-sky-300 active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-neutral-500"
            >
              {isSubmitting ? (
                <>
                  <span className="h-4 w-4 rounded-full border-2 border-neutral-950/30 border-t-neutral-950 motion-safe:animate-spin" aria-hidden="true" />
                  Starting interview…
                </>
              ) : isCheckingScreen ? (
                <>
                  <span className="h-4 w-4 rounded-full border-2 border-current/30 border-t-current motion-safe:animate-spin" aria-hidden="true" />
                  Checking your screen…
                </>
              ) : needsShare ? (
                <>
                  <ScreenShareIcon className="h-[18px] w-[18px]" />
                  Share your screen
                </>
              ) : (
                <>
                  Start interview
                  <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                </>
              )}
            </button>
            <p className="text-center text-xs text-neutral-500">
              {(needsShare ? otherBlocked : blocked)
                ? screenCheck.state === "issues" && !screenShare.acceptIssues
                  ? "Close the apps listed above, then check again."
                  : "Fix the items marked above to continue."
                : !accepted
                  ? "Tick the box above to continue."
                  : needsShare
                    ? "Your browser will ask what to share. Choose “Entire screen”."
                    : isCheckingScreen
                      ? "Looking for meetings, chat and AI apps on your screen."
                      : isProctored
                        ? "Start turns on fullscreen. The interviewer will greet you first."
                        : "The interviewer will greet you first."}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};

export default MonitoringCheckStep;
