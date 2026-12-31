import React, { useEffect, useRef, useState } from "react";
import { Monitor } from "lucide-react";
import { fetchCameraSnapshot, fetchScreenFrame } from "@/api/interview.api";

// Screen-share frames are private: each image is fetched with the auth header
// (blob URL), only once it scrolls into view, and released on unmount.

const REASON_LABELS = {
  periodic: "Periodic",
  tab_hidden: "Left the tab",
  window_blur: "Left the window",
  share_resumed: "Share resumed",
  initial: "Start check",
  recheck: "Recheck",
};

const formatSeconds = (sec = 0) => `${Math.floor(sec / 60)}:${String(Math.round(sec) % 60).padStart(2, "0")}`;

export const ScreenFrameImage = ({ sessionId, frameId, snapshotUrl, alt = "Shared screen", className = "", eager = false }) => {
  const holderRef = useRef(null);
  const [visible, setVisible] = useState(eager);
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (visible || !holderRef.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setVisible(true);
    }, { rootMargin: "200px" });
    observer.observe(holderRef.current);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible || !sessionId || (!frameId && !snapshotUrl)) return undefined;
    let objectUrl = null;
    let cancelled = false;
    setFailed(false);
    setUrl(null);
    (snapshotUrl ? fetchCameraSnapshot(sessionId, snapshotUrl) : fetchScreenFrame(sessionId, frameId))
      .then((created) => {
        objectUrl = created;
        if (cancelled) URL.revokeObjectURL(created);
        else setUrl(created);
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [visible, sessionId, frameId, snapshotUrl]);

  return (
    <div ref={holderRef} className={`relative overflow-hidden bg-black/40 ${className}`}>
      {url ? (
        <img src={url} alt={alt} className="h-full w-full object-contain" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-[10px] text-neutral-500">
          {failed ? "Image unavailable or expired" : "Loading image…"}
        </span>
      )}
    </div>
  );
};

/** Filmstrip of every screen frame, in interview order. */
export const ScreenFrameStrip = ({ sessionId, screenShare, onSelect }) => {
  const frames = screenShare?.frames || [];
  const statusLabel = {
    monitor: "entire screen",
    unknown: "screen (type not reported by the browser)",
    window: "a single window",
    browser: "a browser tab",
    declined: "not shared (declined)",
    unavailable: "not shared (not available)",
    off: "not shared",
  }[screenShare?.status] || "not shared";
  const offSec = Math.round((screenShare?.stoppedMsTotal || 0) / 1000);

  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-neutral-400 flex items-center gap-1.5">
          <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
          Screen screenshots
        </h4>
        <span className="text-[11px] text-stone-500 dark:text-neutral-400">
          Shared: {statusLabel}
          {offSec > 0 && ` · off for ${formatSeconds(offSec)} in total`}
          {` · ${frames.length} image${frames.length === 1 ? "" : "s"}`}
        </span>
      </div>
      {frames.length === 0 ? (
        <p className="text-xs text-stone-500 dark:text-neutral-400">No screen images were captured.</p>
      ) : (
        <ul className="flex max-h-56 flex-wrap gap-2 overflow-y-auto p-0.5" aria-label="Screen images">
          {frames.map((frame) => (
            <li key={frame.id} className="shrink-0">
              <button
                type="button"
                onClick={() => onSelect?.(frame)}
                className="block w-24 sm:w-28 rounded-md border border-zinc-200 dark:border-white/10 dark:bg-zinc-950 overflow-hidden text-left hover:border-zinc-400 dark:hover:border-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400"
              >
                <ScreenFrameImage sessionId={sessionId} frameId={frame.id} className="aspect-video w-full" alt={`Screen at ${formatSeconds(frame.timestampSeconds)}`} />
                <span title={`${formatSeconds(frame.timestampSeconds)} · ${REASON_LABELS[frame.reason] || frame.reason}`} className={`block truncate px-1.5 py-1 text-[10px] tabular-nums ${frame.reason === "periodic" ? "text-stone-500 dark:text-neutral-400" : "text-brand-600 dark:text-brand-300 font-medium"}`}>
                  {formatSeconds(frame.timestampSeconds)} · {REASON_LABELS[frame.reason] || frame.reason}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ScreenFrameStrip;
