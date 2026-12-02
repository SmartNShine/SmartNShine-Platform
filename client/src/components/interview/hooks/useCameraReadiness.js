import { useEffect, useRef, useState } from "react";
import { getFaceLandmarker } from "@/lib/vision/visionModels";
import {
  faceCenterFromLandmarks,
  isBlackFrame,
  isFaceFramed,
} from "@/lib/vision/frameQuality";

const SAMPLE_MS = 200;
const STABLE_MS = 900;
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
  /** True when lighting + single face are all good (framing is soft). */
  pass: false,
};

/**
 * Live camera readiness for MonitoringCheckStep.
 * Reuses the shared MediaPipe FaceLandmarker; does not start object detection.
 */
export function useCameraReadiness({ videoRef, enabled = true }) {
  const [state, setState] = useState(INITIAL);
  const landmarkerRef = useRef(null);
  const canvasRef = useRef(null);
  const stableRef = useRef({ key: "", since: 0 });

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
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return undefined;

    let frameId = 0;
    let lastSampleAt = 0;
    let lastVideoTime = -1;
    let cancelled = false;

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

      if (!cameraReady || video.currentTime === lastVideoTime) return;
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
      try {
        const results = landmarker.detectForVideo(canvas, now);
        const faces = results.faceLandmarks || [];
        faceCount = faces.length;
        const center = faceCenterFromLandmarks(faces);
        framedOk = faceCount === 1 ? isFaceFramed(center) : faceCount === 0;
      } catch {
        return;
      }

      publish({ isBlack: black, faceCount, framedOk });
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
      stableRef.current = { key: "", since: 0 };
    };
  }, [enabled, videoRef]);

  return state;
}

export default useCameraReadiness;
