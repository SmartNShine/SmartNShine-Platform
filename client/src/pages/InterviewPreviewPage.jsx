import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Mic, MicOff } from "lucide-react";
import { ExecutiveStudioStage } from "@/components/interview/ExecutiveStudioStage";
import {
  ANSWER_WARNING_SEC,
  INTERVIEWER_VOICES,
  THINK_TIME_SEC,
} from "@/components/interview/constants";

const ANSWER_LIMIT_SEC = 120;
const SAMPLE_QUESTIONS = [
  {
    number: 1,
    type: "System Architecture",
    text: "Could you walk me through the architecture of a high-traffic system you designed, and how you handled database scaling, caching, and state management?",
  },
  {
    number: 2,
    type: "Concurrency & Real-time Sync",
    isFollowUp: true,
    leadIn: "Partly there. You covered database scaling, but not what happens when the cache and the database disagree.",
    text: "How would you design a real-time collaborative document editor supporting thousands of concurrent users with WebSocket synchronization?",
  },
  {
    number: 3,
    type: "Incident Post-Mortem",
    text: "Tell me about a high-severity production outage you navigated. How did you triage root cause under pressure, and what safeguards did you put in place?",
  },
];

/** Map playground modes → real interview phase + turn stage. */
const MODES = {
  asking: { label: "AI Speaking", interviewPhase: "asking", turnStage: "idle" },
  thinking: { label: "Think time", interviewPhase: "waiting", turnStage: "thinking" },
  answering: { label: "Answering", interviewPhase: "waiting", turnStage: "answering" },
  processing: { label: "Processing", interviewPhase: "processing", turnStage: "submitting" },
};

const formatTime = (secs) => {
  const mins = Math.floor(secs / 60);
  const s = secs % 60;
  return `${mins.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
};

export default function InterviewPreviewPage() {
  const [mode, setMode] = useState("thinking");
  const [topicIdx, setTopicIdx] = useState(0);
  const [candidateLiveTranscript, setCandidateLiveTranscript] = useState("");
  const [elapsedTime, setElapsedTime] = useState(180);
  const [remainingSec, setRemainingSec] = useState(THINK_TIME_SEC);
  const [isLiveMicActive, setIsLiveMicActive] = useState(false);
  const [micFrequencyBins, setMicFrequencyBins] = useState(new Array(16).fill(3));

  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const streamRef = useRef(null);
  const animFrameIdRef = useRef(null);
  const speechRecRef = useRef(null);
  const deadlineRef = useRef(0);
  const remainingMsRef = useRef(THINK_TIME_SEC * 1000);

  const modeConfig = MODES[mode];
  const currentQ = SAMPLE_QUESTIONS[topicIdx];
  const turnTotalSec = mode === "thinking" ? THINK_TIME_SEC : ANSWER_LIMIT_SEC;

  const startDeadline = useCallback((totalSec) => {
    const ms = totalSec * 1000;
    remainingMsRef.current = ms;
    deadlineRef.current = Date.now() + ms;
    setRemainingSec(totalSec);
  }, []);

  // Restart the countdown whenever the simulated turn stage changes.
  useEffect(() => {
    if (mode === "thinking") startDeadline(THINK_TIME_SEC);
    else if (mode === "answering") startDeadline(ANSWER_LIMIT_SEC);
    else {
      deadlineRef.current = 0;
      remainingMsRef.current = 0;
      setRemainingSec(0);
    }
  }, [mode, topicIdx, startDeadline]);

  // Session clock + turn remaining so header/status stay in sync with TurnTimer.
  useEffect(() => {
    let elapsedTick = 0;
    const id = setInterval(() => {
      elapsedTick += 1;
      if (elapsedTick % 4 === 0) setElapsedTime((t) => t + 1);

      if (mode !== "thinking" && mode !== "answering") return;
      const ms = Math.max(0, deadlineRef.current - Date.now());
      remainingMsRef.current = ms;
      const secs = Math.ceil(ms / 1000);
      setRemainingSec(secs);
      // Mirror live pacing: think ends → answer; answer ends → processing.
      if (ms <= 0) setMode(mode === "thinking" ? "answering" : "processing");
    }, 250);
    return () => clearInterval(id);
  }, [mode]);

  const getRemainingMs = useCallback(() => {
    if (mode !== "thinking" && mode !== "answering") return 0;
    if (!deadlineRef.current) return remainingMsRef.current;
    return Math.max(0, deadlineRef.current - Date.now());
  }, [mode]);

  const isWarning = mode === "answering" && remainingSec <= ANSWER_WARNING_SEC && remainingSec > 0;

  const turn = useMemo(
    () => ({
      stage: modeConfig.turnStage,
      remainingSec,
      totalSec: turnTotalSec,
      isPaused: false,
      isWarning,
      warningCue: isWarning,
      silenceNudge: false,
      getRemainingMs,
      startNow: () => setMode("answering"),
      finishNow: () => setMode("processing"),
      retryMic: () => setMode("answering"),
      submitDraft: () => setMode("processing"),
      reset: () => setMode("thinking"),
    }),
    [modeConfig.turnStage, remainingSec, turnTotalSec, isWarning, getRemainingMs]
  );

  const toggleLiveMic = async () => {
    if (isLiveMicActive) {
      if (speechRecRef.current) {
        try { speechRecRef.current.stop(); } catch (_) {}
        speechRecRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (audioContextRef.current && audioContextRef.current.state !== "closed") {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
      analyserRef.current = null;
      setIsLiveMicActive(false);
      setMicFrequencyBins(new Array(16).fill(3));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      audioContextRef.current = ctx;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;
      ctx.createMediaStreamSource(stream).connect(analyser);

      try {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRec) {
          const rec = new SpeechRec();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = "en-US";
          let transcriptBuf = "";
          rec.onresult = (e) => {
            let interim = "";
            for (let i = e.resultIndex; i < e.results.length; ++i) {
              if (e.results[i].isFinal) transcriptBuf += e.results[i][0].transcript + " ";
              else interim += e.results[i][0].transcript;
            }
            const liveText = (transcriptBuf + interim).trim();
            if (liveText) setCandidateLiveTranscript(liveText);
          };
          rec.onerror = (e) => console.warn("Live STT notice:", e.error);
          rec.start();
          speechRecRef.current = rec;
        }
      } catch (sttErr) {
        console.warn("Speech recognition error:", sttErr);
      }

      setIsLiveMicActive(true);
      if (mode !== "answering") setMode("answering");
    } catch (err) {
      console.error("Microphone access denied:", err);
      alert("Microphone permission was denied or is unavailable.");
    }
  };

  // Frequency visualizer (live mic or simulated bars while answering).
  useEffect(() => {
    let isRunning = true;
    const sampleAudio = () => {
      if (!isRunning) return;

      if (analyserRef.current && isLiveMicActive) {
        const bufferLength = analyserRef.current.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        analyserRef.current.getByteFrequencyData(dataArray);
        const binCount = 16;
        const binSize = Math.max(1, Math.floor(bufferLength / binCount));
        const levels = [];
        for (let i = 0; i < binCount; i++) {
          let sum = 0;
          for (let j = 0; j < binSize; j++) sum += dataArray[i * binSize + j] || 0;
          const avg = sum / binSize;
          levels.push(avg < 6 ? 3 : Math.max(3, Math.min(54, Math.round((avg / 255) * 50) + 3)));
        }
        setMicFrequencyBins(levels);
      } else if (mode === "answering") {
        setMicFrequencyBins([4, 6, 8, 12, 16, 22, 18, 14, 10, 8, 6, 4, 3, 3, 3, 3]);
      } else {
        setMicFrequencyBins(new Array(16).fill(3));
      }

      animFrameIdRef.current = requestAnimationFrame(sampleAudio);
    };
    animFrameIdRef.current = requestAnimationFrame(sampleAudio);
    return () => {
      isRunning = false;
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
    };
  }, [isLiveMicActive, mode]);

  useEffect(() => {
    return () => {
      if (speechRecRef.current) {
        try { speechRecRef.current.stop(); } catch (_) {}
      }
      if (streamRef.current) streamRef.current.getTracks().forEach((track) => track.stop());
      if (audioContextRef.current && audioContextRef.current.state !== "closed") {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  const isRecording = mode === "answering";
  const isPlayingAudio = mode === "asking";
  const isSubmitting = mode === "processing";

  return (
    <div className="min-h-screen bg-[#090A0F] text-neutral-100 flex flex-col font-sans select-none antialiased">
      {/* Playground controller */}
      <div className="z-50 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0D0F15] px-6 py-2.5">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-neutral-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Interview screen preview
          </span>
          <span className="hidden text-xs text-neutral-500 sm:inline">
            Same layout as the live interview — timer, steps, camera stage, and actions
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-neutral-400">Stage:</span>
          <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.04] p-0.5">
            {Object.entries(MODES).map(([key, cfg]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                  mode === key
                    ? key === "answering"
                      ? "bg-emerald-500 font-semibold text-black"
                      : "bg-neutral-200 font-semibold text-neutral-900"
                    : "text-neutral-400 hover:text-neutral-200"
                }`}
              >
                {cfg.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLiveMic}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
              isLiveMicActive
                ? "border-emerald-400 bg-emerald-500 font-semibold text-black shadow-sm"
                : "border-white/[0.1] bg-white/[0.06] text-neutral-200 hover:bg-white/[0.1]"
            }`}
            title="Connect physical microphone"
          >
            {isLiveMicActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            <span>{isLiveMicActive ? "Live mic on" : "Test mic"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTopicIdx((prev) => (prev + 1) % SAMPLE_QUESTIONS.length);
              setMode("thinking");
              setCandidateLiveTranscript("");
            }}
            className="cursor-pointer rounded-lg border border-white/[0.1] bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-neutral-300 transition-all hover:bg-white/[0.1]"
          >
            Next question
          </button>
        </div>
      </div>

      {/* Exact live interview studio UI */}
      <ExecutiveStudioStage
        currentQuestion={currentQ}
        elapsedTime={elapsedTime}
        interviewDuration={15}
        formatTime={formatTime}
        answer={candidateLiveTranscript}
        setAnswer={setCandidateLiveTranscript}
        selectedMode="live"
        selectedRole="Full Stack Technical Assessment"
        isRecording={isRecording}
        isSubmitting={isSubmitting}
        isPlayingAudio={isPlayingAudio}
        interviewPhase={modeConfig.interviewPhase}
        conversationPhase="questioning"
        micFrequencyBins={micFrequencyBins}
        hasRecordingDraft={false}
        onSubmitAnswer={() => setMode("processing")}
        onSkip={() => {
          setTopicIdx((prev) => (prev + 1) % SAMPLE_QUESTIONS.length);
          setMode("thinking");
          setCandidateLiveTranscript("");
        }}
        onAbandon={() => alert("End interview — same control as the live session")}
        userName="You"
        interviewer={INTERVIEWER_VOICES.shubh}
        questionSteps={{ current: currentQ.number, followUps: 0 }}
        progress={{ current: currentQ.number, total: SAMPLE_QUESTIONS.length }}
        turn={turn}
        isCameraActive={false}
        isCameraInitializing={false}
        cameraError={null}
        proctoringState={{ status: "ok", message: "Camera ready" }}
        activeAlert={null}
        isPhoneInView={false}
        onRetryCamera={() => {}}
        audioDevices={[]}
        selectedAudioDeviceId=""
        onSwitchAudioDevice={() => {}}
      />
    </div>
  );
}
