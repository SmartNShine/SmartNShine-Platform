import { useCallback, useEffect, useRef, useState } from "react";
import { getFaceLandmarker } from "@/lib/vision/visionModels";
import { CandidateContinuity, faceDescriptor } from "../proctoring/temporalEvidence";
import {
  faceCenterFromLandmarks,
  isBlackFrame,
  isFaceFramed,
} from "@/lib/vision/frameQuality";

const SAMPLE_MS = 200;
const STABLE_MS = 900;
const MAX_FRAME_AGE_MS = 1000;
const ANALYSIS_W = 160;
const ANALYSIS_H = 120;

const INITIAL = {
  status: "pending", // pending | ready | unavailable
  faceCount: null,
  lightingOk: false,
  faceOk: false,
  aloneOk: false,
  framedOk: true,
  isBlack: false,
  continuityReady: false,
  /** True when lighting + single face are all good (framing is soft). */
  pass: false,
};

/**
 * Live camera readiness for MonitoringCheckStep.
 * Reuses the shared MediaPipe FaceLandmarker; does not start object detection.
 */
export function useCameraReadiness({ videoRef, cameraStream, enabled = true, requireContinuity = false }) {
  const [state, setState] = useState(INITIAL);
  const landmarkerRef = useRef(null);
  const canvasRef = useRef(null);
  const stableRef = useRef({ key: "", since: 0 });
  const baselineRef = useRef(null);

  const getContinuityBaseline = useCallback(() => {
    const captured = baselineRef.current;
    const track = videoRef.current?.srcObject?.getVideoTracks?.()[0];
    if (!captured || captured.track !== track || track.readyState !== "live" ||
        track.muted || !track.enabled || performance.now() - captured.at > MAX_FRAME_AGE_MS) return null;
    return captured.baseline;
  }, [videoRef]);

  useEffect(() => {
    if (!enabled) {
      setState(INITIAL);
      return undefined;
    }

    let cancelled = false;
    landmarkerRef.current = null;

    getFaceLandmarker()
      .then((landmarker) => {
        if (!cancelled) landmarkerRef.current = landmarker;
      })
      .catch((error) => {
        console.warn("Camera readiness: FaceLandmarker unavailable:", error.message);
        if (!cancelled) {
          setState({
            ...INITIAL,
            status: "unavailable",
            pass: false,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, cameraStream]);

  useEffect(() => {
    if (!enabled) return undefined;

    let frameId = 0;
    let lastSampleAt = 0;
    let lastVideoTime = -1;
    let lastUsableAt = 0;
    let cancelled = false;
    let calibration = new CandidateContinuity();
    let activeTrack;
    baselineRef.current = null;
    setState(INITIAL);

    const publish = (sample) => {
      const key = [
        sample.isBlack ? "black" : "lit",
        sample.faceCount,
        sample.framedOk ? "framed" : "off",
      ].join(":");
      const now = performance.now();
      if (stableRef.current.key !== key) {
        stableRef.current = { key, since: now };
      }
      if (now - stableRef.current.since < STABLE_MS) return;

      const lightingOk = !sample.isBlack;
      // Face = at least one person visible; alone = not more than one.
      const faceOk = sample.faceCount >= 1;
      const aloneOk = sample.faceCount === 1;
      const pass = lightingOk && aloneOk;

      setState((previous) => {
        if (
          previous.status === "ready" &&
          previous.faceCount === sample.faceCount &&
          previous.lightingOk === lightingOk &&
          previous.faceOk === faceOk &&
          previous.aloneOk === aloneOk &&
          previous.framedOk === sample.framedOk &&
          previous.isBlack === sample.isBlack &&
          previous.continuityReady === sample.continuityReady &&
          previous.pass === pass
        ) {
          return previous;
        }
        return {
          status: "ready",
          faceCount: sample.faceCount,
          lightingOk,
          faceOk,
          aloneOk,
          framedOk: sample.framedOk,
          isBlack: sample.isBlack,
          continuityReady: sample.continuityReady,
          pass,
        };
      });
    };

    const tick = () => {
      if (cancelled) return;
      frameId = requestAnimationFrame(tick);

      const now = performance.now();
      if (now - lastSampleAt < SAMPLE_MS) return;
      lastSampleAt = now;

      const video = videoRef?.current;
      const track = video?.srcObject?.getVideoTracks?.()[0];
      const cameraReady =
        video &&
        video.readyState >= 2 &&
        !video.paused &&
        !video.ended &&
        track?.readyState === "live" &&
        track.enabled &&
        !track.muted;

      if (track !== activeTrack) {
        activeTrack = track;
        calibration = new CandidateContinuity();
        baselineRef.current = null;
        stableRef.current = { key: "", since: now };
        lastVideoTime = -1;
        lastUsableAt = 0;
        setState((previous) => previous.status === "unavailable" ? previous : INITIAL);
      }
      if (!cameraReady || video.currentTime === lastVideoTime) {
        if (baselineRef.current && now - lastUsableAt > MAX_FRAME_AGE_MS) {
          baselineRef.current = null;
          calibration = new CandidateContinuity();
          setState((previous) => ({ ...previous, continuityReady: false }));
        }
        return;
      }
      lastVideoTime = video.currentTime;

      if (!canvasRef.current) {
        canvasRef.current = document.createElement("canvas");
        canvasRef.current.width = ANALYSIS_W;
        canvasRef.current.height = ANALYSIS_H;
      }
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, ANALYSIS_W, ANALYSIS_H);
      const imageData = ctx.getImageData(0, 0, ANALYSIS_W, ANALYSIS_H);
      const black = isBlackFrame(imageData);

      const landmarker = landmarkerRef.current;
      if (!landmarker) return;

      let faceCount = 0;
      let framedOk = true;
      let descriptor = null;
      try {
        const results = landmarker.detectForVideo(canvas, now);
        const faces = results.faceLandmarks || [];
        faceCount = faces.length;
        const center = faceCenterFromLandmarks(faces);
        framedOk = faceCount === 1 ? isFaceFramed(center) : faceCount === 0;
        if (requireContinuity && faceCount === 1 && framedOk && !black) {
          descriptor = faceDescriptor(faces[0]);
        }
      } catch {
        if (requireContinuity) {
          baselineRef.current = null;
          calibration = new CandidateContinuity();
          setState((previous) => previous.continuityReady ? { ...previous, continuityReady: false } : previous);
        }
        return;
      }

      if (requireContinuity) {
        if (descriptor && now - lastUsableAt <= MAX_FRAME_AGE_MS) {
          const comparison = calibration.observe(descriptor, now);
          if (comparison.changed) calibration = new CandidateContinuity();
        } else {
          calibration = new CandidateContinuity();
          if (descriptor) calibration.observe(descriptor, now);
        }
        if (descriptor) lastUsableAt = now;
        baselineRef.current = descriptor && calibration.baseline
          ? { track, at: now, baseline: calibration.baseline }
          : null;
      }
      publish({ isBlack: black, faceCount, framedOk, continuityReady: Boolean(baselineRef.current) });
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
      stableRef.current = { key: "", since: 0 };
      baselineRef.current = null;
    };
  }, [enabled, videoRef, cameraStream, requireContinuity]);

  return { ...state, getContinuityBaseline };
}

export default useCameraReadiness;
