import { useCallback, useEffect, useRef, useState } from "react";
import { getFaceLandmarker } from "@/lib/vision/visionModels";
import { CandidateContinuity, faceDescriptor, faceGeometryStatus } from "../proctoring/temporalEvidence";
import {
  faceCenterFromLandmarks,
  faceAnalysisSize,
  isBlackFrame,
  isFaceFramed,
} from "@/lib/vision/frameQuality";

const SAMPLE_MS = 200;
const STABLE_MS = 900;
const MAX_FRAME_AGE_MS = 1000;

const INITIAL = {
  status: "pending", // pending | ready | unavailable
  faceCount: null,
  lightingOk: false,
  faceOk: false,
  aloneOk: false,
  framedOk: true,
  isBlack: false,
  continuityReady: false,
  continuityStatus: "waiting",
  /** True when lighting + single face are all good (framing is soft). */
  pass: false,
};

/**
 * Live camera readiness for MonitoringCheckStep.
 * Reuses the shared MediaPipe FaceLandmarker; does not start object detection.
 */
export function useCameraReadiness({ videoRef, cameraStream, enabled = true, requireContinuity = false }) {
  const [state, setState] = useState(INITIAL);
  const [checkAttempt, setCheckAttempt] = useState(0);
  const landmarkerRef = useRef(null);
  const canvasRef = useRef(null);
  const stableRef = useRef({ key: "", since: 0 });
  const baselineRef = useRef(null);
  const recheckFace = useCallback(() => {
    baselineRef.current = null;
    setState(INITIAL);
    setCheckAttempt((attempt) => attempt + 1);
  }, []);

  const getContinuityBaseline = useCallback(() => {
    const captured = baselineRef.current;
    const track = videoRef.current?.srcObject?.getVideoTracks?.()[0];
    if (!captured || captured.track !== track || track?.readyState !== "live" ||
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
  }, [enabled, cameraStream, checkAttempt]);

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
          previous.continuityStatus === sample.continuityStatus &&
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
          continuityStatus: sample.continuityStatus,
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
          setState((previous) => previous.continuityReady || previous.continuityStatus !== "waiting"
            ? { ...previous, continuityReady: false, continuityStatus: "waiting" }
            : previous);
        }
        return;
      }
      lastVideoTime = video.currentTime;

      if (!canvasRef.current) {
        canvasRef.current = document.createElement("canvas");
      }
      const canvas = canvasRef.current;
      const size = faceAnalysisSize(video);
      if (canvas.width !== size.width || canvas.height !== size.height) {
        canvas.width = size.width;
        canvas.height = size.height;
      }
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const black = isBlackFrame(imageData);

      const landmarker = landmarkerRef.current;
      if (!landmarker) return;

      let faceCount = 0;
      let framedOk = true;
      let descriptor = null;
      let geometryStatus = "waiting";
      try {
        const results = landmarker.detectForVideo(canvas, now);
        const faces = results.faceLandmarks || [];
        faceCount = faces.length;
        const center = faceCenterFromLandmarks(faces);
        framedOk = faceCount === 1 ? isFaceFramed(center) : faceCount === 0;
        if (requireContinuity && faceCount === 1 && !black) {
          geometryStatus = faceGeometryStatus(faces[0], canvas.width / canvas.height);
          descriptor = faceDescriptor(faces[0], canvas.width / canvas.height);
        }
      } catch {
        if (requireContinuity) {
          baselineRef.current = null;
          setState((previous) => previous.continuityReady || previous.continuityStatus !== "waiting"
            ? { ...previous, continuityReady: false, continuityStatus: "waiting" }
            : previous);
        }
        return;
      }

      if (requireContinuity) {
        if (descriptor) {
          const comparison = calibration.observe(descriptor, now);
          if (comparison.changed) {
            baselineRef.current = null;
            geometryStatus = "recheck";
          } else if (calibration.baseline) {
            baselineRef.current = { track, at: now, baseline: calibration.baseline };
          }
          lastUsableAt = now;
        } else if (faceCount !== 1 || black || now - lastUsableAt > MAX_FRAME_AGE_MS) {
          baselineRef.current = null;
        }
      }
      const continuityReady = Boolean(baselineRef.current && now - baselineRef.current.at <= MAX_FRAME_AGE_MS);
      const continuityStatus = continuityReady ? "ready" : geometryStatus === "recheck" ? "recheck" : descriptor ? "calibrating" : geometryStatus;
      publish({ isBlack: black, faceCount, framedOk, continuityReady, continuityStatus });
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
      stableRef.current = { key: "", since: 0 };
      baselineRef.current = null;
    };
  }, [enabled, videoRef, cameraStream, requireContinuity, checkAttempt]);

  return { ...state, getContinuityBaseline, recheckFace };
}

export default useCameraReadiness;
