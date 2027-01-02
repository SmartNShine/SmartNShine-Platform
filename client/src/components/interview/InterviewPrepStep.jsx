import { useState } from "react";
import { InterviewGateTrail } from "./InterviewGateTrail";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  DisplaysIcon,
  FaceScanIcon,
  FullscreenIcon,
  LockIcon,
  MicLiveIcon,
  ScreenShareIcon,
  ShieldIcon,
  TabAwayIcon,
} from "./StudioIcons";

const Section = ({ icon: Icon, title, children }) => (
  <section className="rounded-2xl bg-white/[0.03] p-4 ring-1 ring-inset ring-white/[0.06] sm:p-5">
    <div className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-stone-700 dark:text-zinc-200 dark:bg-white/[0.06]">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <h2 className="text-[15px] font-semibold tracking-tight text-white">{title}</h2>
    </div>
    <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-neutral-300">{children}</ul>
  </section>
);

const Bullet = ({ children }) => (
  <li className="flex items-start gap-2.5">
    <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-neutral-500" aria-hidden="true" />
    <span>{children}</span>
  </li>
);

/**
 * Instructions-only gate between setup and device checks.
 * Keeps monitoring screen focused on readiness, not reading.
 */
export const InterviewPrepStep = ({
  proctoringLevel = "practice",
  answerMode = "live",
  roleLabel = "",
  onBack,
  onContinue,
}) => {
  const isProctored = proctoringLevel === "proctored";
  const isVoice = answerMode !== "text";
  const [accepted, setAccepted] = useState(false);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#08090D] font-sans text-neutral-100">
      <header className="grid shrink-0 grid-cols-[1fr_auto] items-center gap-3 border-b border-white/[0.06] bg-[#0C0E14]/80 px-4 py-2.5 backdrop-blur sm:px-6 lg:grid-cols-[1fr_auto_1fr]">
        <button
          type="button"
          onClick={onBack}
          className="group inline-flex w-fit items-center gap-2 rounded-full px-2 py-1.5 text-sm text-neutral-400 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-300"
        >
          <ArrowLeftIcon className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
          Back to setup
        </button>
        <div className="order-3 col-span-2 flex justify-center lg:order-none lg:col-span-1">
          <InterviewGateTrail current="guide" />
        </div>
        <p className="truncate text-right text-sm text-neutral-400">{roleLabel}</p>
      </header>

      <main className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-4 overflow-hidden p-3 sm:p-5">
        <div className="shrink-0">
          <div className="flex items-center gap-2 text-sm text-brand-400">
            <ShieldIcon className="h-[18px] w-[18px]" />
            {isProctored ? "Proctored interview guide" : "Practice interview guide"}
          </div>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-white sm:text-[28px]">
            How this interview works
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-snug text-neutral-400">
            Read this once, then continue to camera and device checks. Checks stay on the next screen so this page can stay clear.
          </p>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto scrollbar-dark pr-0.5">
          <div className="grid gap-3 md:grid-cols-2">
            <Section icon={MicLiveIcon} title="How it goes">
              <Bullet>Your interviewer greets you, then asks questions one at a time.</Bullet>
              <Bullet>Each answer has a time limit. The next question starts after you finish or time runs out.</Bullet>
              <Bullet>At the end you get a report with scores, strengths, and what to improve.</Bullet>
            </Section>

            <Section icon={FaceScanIcon} title="How to answer">
              {isVoice ? (
                <>
                  <Bullet>Wait until the interviewer finishes speaking, then answer out loud in English.</Bullet>
                  <Bullet>Speak clearly at a natural pace. Short pauses to think are fine.</Bullet>
                  <Bullet>Stay facing the camera — only you should be in view.</Bullet>
                </>
              ) : (
                <>
                  <Bullet>Type your answer in the box at your own pace within the time limit.</Bullet>
                  <Bullet>Write in English. Clear structure beats long, messy paragraphs.</Bullet>
                  <Bullet>Submit when you are done — you cannot return to a skipped question.</Bullet>
                </>
              )}
            </Section>

            <Section icon={TabAwayIcon} title="What not to do">
              <Bullet>Close other tabs and windows first — keep only this interview tab open.</Bullet>
              <Bullet>Do not use a phone, notes, or have someone else in frame.</Bullet>
              {isProctored ? (
                <>
                  <Bullet>
                    Share <span className="font-medium text-neutral-100">Entire screen</span> only — a window or browser tab is rejected.
                  </Bullet>
                  <Bullet>Do not leave fullscreen or this tab once the interview starts — that is recorded.</Bullet>
                </>
              ) : (
                <Bullet>Avoid switching apps mid-answer if you can — practice like the real thing.</Bullet>
              )}
              <Bullet>Do not copy the question text{isProctored ? " — it is blocked in proctored mode" : ""}.</Bullet>
            </Section>

            <Section icon={LockIcon} title="What you don't need to fear">
              <Bullet>Nothing is auto-failed. Integrity notes are for a person to review.</Bullet>
              <Bullet>Nervousness is normal — clear thinking matters more than perfect English.</Bullet>
              {isProctored ? (
                <>
                  <Bullet>Screen stills are snapshots, not a video, and are deleted after 30 days.</Bullet>
                  <Bullet>Close private notifications before sharing so they do not appear in stills.</Bullet>
                </>
              ) : (
                <Bullet>Practice mode only adds light integrity notes to your report.</Bullet>
              )}
              <Bullet>You can end the interview anytime — unfinished answers are discarded.</Bullet>
            </Section>
          </div>

          {isProctored && (
            <div className="rounded-2xl bg-brand-400/[0.06] p-4 ring-1 ring-inset ring-brand-400/20">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-brand-400/90">Quick room checklist</h2>
              <p className="mt-2 text-[12px] leading-snug text-neutral-300">
                The camera checks that the same person stays in view during the interview.
              </p>
              <ul className="mt-2 grid gap-2 text-[12px] leading-snug text-neutral-300 sm:grid-cols-2">
                <li className="flex items-start gap-2">
                  <DisplaysIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-400/80" />
                  One display — unplug or mirror extras
                </li>
                <li className="flex items-start gap-2">
                  <ScreenShareIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-400/80" />
                  Entire screen share when asked
                </li>
                <li className="flex items-start gap-2">
                  <FullscreenIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-400/80" />
                  Stay in fullscreen after start
                </li>
                <li className="flex items-start gap-2">
                  <TabAwayIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-400/80" />
                  Stay on this tab until you finish
                </li>
              </ul>
            </div>
          )}
        </div>

        <div className="shrink-0 space-y-2.5 border-t border-white/[0.06] pt-3">
          <label className="flex cursor-pointer items-start gap-3 text-[13px] text-neutral-300">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-white/20 bg-white/5 accent-brand-400"
            />
            I have read these instructions and understand what is monitored for this interview.
          </label>
          <button
            type="button"
            onClick={() => { if (accepted) onContinue?.(); }}
            disabled={!accepted}
            className="group flex h-11 w-full items-center justify-center gap-2.5 rounded-2xl bg-brand-400 px-6 text-sm font-semibold text-neutral-950 transition-[background-color,transform] duration-150 hover:bg-brand-600 active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-neutral-500 sm:w-auto sm:min-w-[240px] sm:px-8"
          >
            Continue to device checks
            <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
          </button>
          <p className="text-[11px] text-neutral-500 sm:text-left">
            Next: camera, microphone, and {isProctored ? "screen share + fullscreen" : "a quick environment check"}.
          </p>
        </div>
      </main>
    </div>
  );
};

export default InterviewPrepStep;
