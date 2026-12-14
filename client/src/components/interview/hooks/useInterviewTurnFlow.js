import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ANSWER_WARNING_SEC, SILENCE_NUDGE_SEC, THINK_TIME_SEC } from "../constants";
import { playAnswerBeep, playPrepCue, playWarningTick, stopPrepCue } from "../studioSounds";

/**
 * Drives a spoken interview turn without manual record buttons:
 *
 *   interviewer finishes speaking (phase "waiting")
 *     → thinking  (THINK_TIME_SEC countdown, female prep cue + mic pre-warmed)
 *     → long loud beep, then answering (mic records automatically)
 *     → submitting (auto at 0, or early via finishNow)
 *
 * Stages: idle | thinking | starting | answering | submitting | retry | mic-error
 */
export function useInterviewTurnFlow({
  enabled,
  frozen = false,
  interviewPhase,
  turnKey,
  answerLimitSec,
  isRecording,
  hasRecordingDraft,
  micEnergyRef,
  startRecording,
  submitRecording,
  cancelRecording,
  prepareMic,
  onAnswerEnd,
  answerWindowOpenRef,
}) {
  const [stage, setStageState] = useState("idle");
  const [remainingSec, setRemainingSec] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [silenceNudge, setSilenceNudge] = useState(false);
  const [warningCue, setWarningCue] = useState(false);

  const stageRef = useRef("idle");
  const deadlineRef = useRef(0);
  const pausedRemainingMsRef = useRef(null);
  const runIdRef = useRef(0);
  const sawRecordingRef = useRef(false);
  const heardSpeechRef = useRef(false);
  const warningPlayedRef = useRef(false);
  const latest = useRef({});
  useLayoutEffect(() => {
    latest.current = {
      frozen, answerLimitSec, micEnergyRef, startRecording, submitRecording,
      cancelRecording, prepareMic, onAnswerEnd,
    };
  });

  const setStage = useCallback((next) => {
    stageRef.current = next;
    setStageState(next);
    if (answerWindowOpenRef) {
      answerWindowOpenRef.current = next === "starting" || next === "answering" || next === "submitting";
    }
  }, [answerWindowOpenRef]);

  const startCountdown = useCallback((seconds) => {
    const paused = latest.current.frozen;
    deadlineRef.current = paused ? 0 : Date.now() + seconds * 1000;
    pausedRemainingMsRef.current = paused ? seconds * 1000 : null;
    setIsPaused(paused);
    setRemainingSec(seconds);
  }, []);

  const reset = useCallback(() => {
    runIdRef.current += 1;
    deadlineRef.current = 0;
    pausedRemainingMsRef.current = null;
    heardSpeechRef.current = false;
    warningPlayedRef.current = false;
    stopPrepCue();
    setIsPaused(false);
    setRemainingSec(0);
    setSilenceNudge(false);
    setWarningCue(false);
    setStage("idle");
  }, [setStage]);

  const beginAnswer = useCallback(async () => {
    if (latest.current.frozen) return;
    const stageNow = stageRef.current;
    if (stageNow !== "thinking" && stageNow !== "mic-error" && stageNow !== "retry") return;
    const runId = ++runIdRef.current;
    setStage("starting");
    setSilenceNudge(false);
    setWarningCue(false);
    heardSpeechRef.current = false;
    warningPlayedRef.current = false;

    // Beep before the recorder starts so the cue is not in the answer audio.
    if (stageNow === "thinking") {
      stopPrepCue();
      await playAnswerBeep();
    }
    if (runIdRef.current !== runId) return;

    const started = await latest.current.startRecording();
    if (runIdRef.current !== runId) {
      if (started) latest.current.cancelRecording();
      return;
    }
    if (!started) {
      setStage("mic-error");
      return;
    }
    sawRecordingRef.current = false;
    setStage("answering");
    startCountdown(latest.current.answerLimitSec);
  }, [setStage, startCountdown]);

  const finishAnswer = useCallback((reason = "done") => {
    if (stageRef.current !== "answering") return;
    setStage("submitting");
    setRemainingSec(0);
    setSilenceNudge(false);
    setWarningCue(false);
    latest.current.submitRecording();
    latest.current.onAnswerEnd?.(reason);
  }, [setStage]);

  const submitDraft = useCallback(() => {
    if (stageRef.current !== "retry") return;
    setStage("submitting");
    latest.current.submitRecording();
    latest.current.onAnswerEnd?.("retry");
  }, [setStage]);

  useEffect(() => {
    if (!enabled || interviewPhase !== "waiting") {
      if (stageRef.current !== "idle") reset();
      return;
    }
    if (stageRef.current !== "idle" || isRecording) return;
    if (hasRecordingDraft) {
      setStage("retry");
      return;
    }
    setStage("thinking");
    setSilenceNudge(false);
    setWarningCue(false);
    heardSpeechRef.current = false;
    warningPlayedRef.current = false;
    startCountdown(THINK_TIME_SEC);
    void playPrepCue();
    void latest.current.prepareMic?.();
  }, [enabled, interviewPhase, turnKey, isRecording, hasRecordingDraft, reset, setStage, startCountdown]);

  useEffect(() => {
    if (stage === "submitting" && !isRecording && interviewPhase === "waiting") {
      setStage("retry");
    }
  }, [stage, isRecording, interviewPhase, setStage]);

  useEffect(() => {
    if (stage !== "answering") return;
    if (isRecording) {
      sawRecordingRef.current = true;
    } else if (sawRecordingRef.current) {
      setStage(hasRecordingDraft ? "retry" : "mic-error");
    }
  }, [stage, isRecording, hasRecordingDraft, setStage]);

  useEffect(() => {
    if ((stage !== "thinking" && stage !== "answering") || isPaused) return;
    const tick = () => {
      if (latest.current.frozen) return;
      const msLeft = deadlineRef.current - Date.now();
      const secLeft = Math.max(0, Math.ceil(msLeft / 1000));
      setRemainingSec(secLeft);

      if (stageRef.current === "answering") {
        const energy = Number(latest.current.micEnergyRef?.current) || 0;
        if (energy >= 12) heardSpeechRef.current = true;

        const limitMs = (latest.current.answerLimitSec || 0) * 1000;
        const elapsedSec = Math.max(0, (limitMs - Math.max(0, msLeft)) / 1000);
        if (!heardSpeechRef.current && elapsedSec >= SILENCE_NUDGE_SEC) {
          setSilenceNudge(true);
        }

        if (secLeft <= ANSWER_WARNING_SEC && !warningPlayedRef.current && msLeft > 0) {
          warningPlayedRef.current = true;
          setWarningCue(true);
          playWarningTick();
        }
      }

      if (msLeft > 0) return;
      if (stageRef.current === "thinking") void beginAnswer();
      else if (stageRef.current === "answering") finishAnswer("timeout");
    };
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [stage, isPaused, beginAnswer, finishAnswer]);

  useLayoutEffect(() => {
    if (frozen) {
      if (pausedRemainingMsRef.current === null && deadlineRef.current) {
        pausedRemainingMsRef.current = Math.max(0, deadlineRef.current - Date.now());
        deadlineRef.current = 0;
      }
      stopPrepCue();
      setIsPaused(true);
    } else {
      if (pausedRemainingMsRef.current !== null) {
        deadlineRef.current = Date.now() + pausedRemainingMsRef.current;
        pausedRemainingMsRef.current = null;
      }
      setIsPaused(false);
    }
  }, [frozen]);

  const getRemainingMs = useCallback(
    () => pausedRemainingMsRef.current ?? Math.max(0, deadlineRef.current - Date.now()),
    []
  );

  const totalSec = stage === "thinking" ? THINK_TIME_SEC : answerLimitSec;

  return {
    stage,
    remainingSec,
    totalSec,
    isPaused,
    isWarning: stage === "answering" && remainingSec <= ANSWER_WARNING_SEC,
    warningCue,
    silenceNudge,
    getRemainingMs,
    startNow: beginAnswer,
    finishNow: () => finishAnswer("done"),
    retryMic: beginAnswer,
    submitDraft,
    reset,
  };
}

export default useInterviewTurnFlow;
