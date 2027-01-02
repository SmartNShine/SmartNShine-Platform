import React, { useState } from "react";
import { ScreenFrameImage, ScreenFrameStrip } from "./ScreenFrames";
import { ShieldCheck, ShieldAlert, Smartphone, Eye, Users, AlertTriangle, Monitor, ExternalLink, CameraOff, Clock, MonitorSmartphone, X } from "lucide-react";

export const IntegrityTimeline = ({ proctoringAudit, videoRecordingUrl, onSeekVideo, sessionId }) => {
  // Camera snapshot URL (string) or a screen frame ({ frameId, timestampSeconds }).
  const [selectedSnapshot, setSelectedSnapshot] = useState(null);
  const [selectedScreenFrame, setSelectedScreenFrame] = useState(null);

  if (!proctoringAudit) return null;

  const {
    integrityScore = 100,
    flagCounts = {},
    verdict = "VERIFIED_CLEAN",
    events = [],
    screenShare,
  } = proctoringAudit;

  const isClean = verdict === "VERIFIED_CLEAN";
  const isReview = verdict === "REVIEW_RECOMMENDED";
  const cameraSnapshots = events.filter((event) => event.snapshotUrl);

  const getEventIcon = (type) => {
    switch (type) {
      case "PHONE_DETECTED":
        return <Smartphone className="w-4 h-4 text-rose-400" />;
      case "GAZE_DEVIATION":
        return <Eye className="w-4 h-4 text-brand-400" />;
      case "MULTIPLE_FACES":
        return <Users className="w-4 h-4 text-rose-400" />;
      case "FACE_ABSENT":
        return <AlertTriangle className="w-4 h-4 text-brand-400" />;
      case "IDENTITY_SWITCH":
        return <ShieldAlert className="w-4 h-4 text-brand-400" />;
      case "CONTINUITY_UNVERIFIED":
        return <CameraOff className="w-4 h-4 text-brand-400" />;
      case "TAB_SWITCH":
      case "WINDOW_BLUR":
      case "PASTE_ATTEMPT":
      case "COPY_ATTEMPT":
      case "FULLSCREEN_EXIT":
      case "WINDOW_RESIZE":
      case "MULTI_SESSION":
      case "SCREEN_SHARE_UNAVAILABLE":
      case "SCREEN_SHARE_PARTIAL":
      case "SCREEN_SHARE_STOPPED":
        return <Monitor className="w-4 h-4 text-blue-400" />;
      case "MULTI_SCREEN":
        return <MonitorSmartphone className="w-4 h-4 text-brand-400" />;
      case "VIRTUAL_DEVICE":
        return <CameraOff className="w-4 h-4 text-rose-400" />;
      case "DOUBLE_SCREEN_SHARE":
        return <MonitorSmartphone className="w-4 h-4 text-rose-400" />;
      case "OTHER_APP_VISIBLE":
        return <Monitor className="w-4 h-4 text-brand-400" />;
      case "TIMING_ANOMALY":
        return <Clock className="w-4 h-4 text-brand-400" />;
      default:
        return <AlertTriangle className="w-4 h-4 text-neutral-400" />;
    }
  };

  const formatSeconds = (sec) => {
    const mins = Math.floor(sec / 60);
    const remainder = sec % 60;
    return `${mins}:${remainder.toString().padStart(2, "0")}`;
  };

  return (
    <div className="w-full rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-white/10 p-4 sm:p-5">
      {/* Top Header: Trust Score & Verdict */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-white/10">
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center ${
              isClean
                ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                : isReview
                ? "bg-stone-100 text-stone-700 border border-stone-200 dark:text-zinc-200 dark:bg-white/[0.06] dark:border-white/10"
                : "bg-rose-500/10 text-rose-500 border border-rose-500/20"
            }`}
          >
            {isClean ? <ShieldCheck className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-base font-semibold text-stone-900 dark:text-white">
              Integrity audit
            </h3>
            <p className="text-xs text-stone-500 dark:text-neutral-400">
              Monitoring activity and evidence
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="text-xl tabular-nums font-semibold text-stone-900 dark:text-white">{integrityScore}%</span>
            <span className="block text-[11px] text-stone-500 dark:text-neutral-400 uppercase tracking-wider font-semibold">
              Integrity Score
            </span>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold ${
              isClean
                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                : isReview
                ? "bg-stone-100 text-stone-700 border border-stone-200 dark:text-zinc-200 dark:bg-white/[0.06] dark:border-white/10"
                : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
            }`}
          >
            {isClean ? "Verified Clean" : isReview ? "Review Recommended" : "Suspicious Activity"}
          </span>
        </div>
      </div>

      {/* Flag Metric Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-y-3 py-3">
        <div className="px-3 py-1 border-l border-zinc-200 dark:border-white/10">
          <span className="text-[11px] text-stone-500 dark:text-neutral-400">Phone Detected</span>
          <span className="block text-base font-semibold tabular-nums text-stone-900 dark:text-white mt-0.5">
            {flagCounts.phone || 0}
          </span>
        </div>
        <div className="px-3 py-1 border-l border-zinc-200 dark:border-white/10">
          <span className="text-[11px] text-stone-500 dark:text-neutral-400">Looking Away</span>
          <span className="block text-base font-semibold tabular-nums text-stone-900 dark:text-white mt-0.5">
            {flagCounts.gaze || 0}
          </span>
        </div>
        <div className="px-3 py-1 border-l border-zinc-200 dark:border-white/10">
          <span className="text-[11px] text-stone-500 dark:text-neutral-400">Multiple Faces</span>
          <span className="block text-base font-semibold tabular-nums text-stone-900 dark:text-white mt-0.5">
            {flagCounts.multipleFaces || 0}
          </span>
        </div>
        <div className="px-3 py-1 border-l border-zinc-200 dark:border-white/10">
          <span className="text-[11px] text-stone-500 dark:text-neutral-400">Candidate Absent</span>
          <span className="block text-base font-semibold tabular-nums text-stone-900 dark:text-white mt-0.5">
            {flagCounts.absent || 0}
          </span>
        </div>
        <div className="px-3 py-1 border-l border-zinc-200 dark:border-white/10">
          <span className="text-[11px] text-stone-500 dark:text-neutral-400">Tab Switches</span>
          <span className="block text-base font-semibold tabular-nums text-stone-900 dark:text-white mt-0.5">
            {flagCounts.tabSwitch || 0}
          </span>
        </div>
      </div>

      {(sessionId && (cameraSnapshots.length > 0 || screenShare)) && (
        <section className="space-y-3 border-t border-zinc-200 pt-3 dark:border-white/10" aria-label="Captured interview evidence">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h4 className="text-sm font-semibold text-stone-900 dark:text-white">Captured evidence</h4>
            <p className="text-xs text-stone-500 dark:text-neutral-400">
              {cameraSnapshots.length} camera snapshot{cameraSnapshots.length === 1 ? "" : "s"} · {screenShare?.frames?.length || 0} screen screenshot{screenShare?.frames?.length === 1 ? "" : "s"}
            </p>
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            {cameraSnapshots.length > 0 && (
              <div className="shrink-0 sm:max-w-[360px]">
                <h5 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-neutral-400">Camera snapshots</h5>
                <ul className="flex max-h-56 flex-wrap gap-2 overflow-y-auto p-0.5" aria-label="Camera snapshots">
                  {cameraSnapshots.map((event, index) => (
                    <li key={event._id || `${event.snapshotUrl}-${index}`}>
                      <button type="button" onClick={() => setSelectedSnapshot(event)}
                        className="block w-24 sm:w-28 overflow-hidden rounded-md border border-zinc-200 text-left hover:border-zinc-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 dark:border-white/10 dark:bg-zinc-950 dark:hover:border-white/40">
                        <ScreenFrameImage sessionId={sessionId} snapshotUrl={event.snapshotUrl} className="aspect-video w-full"
                          alt={`Camera snapshot at ${formatSeconds(event.timestampSeconds || 0)}`} />
                        <span title={event.details || event.eventType} className="block truncate px-1.5 py-1 text-[10px] tabular-nums text-stone-700 dark:text-neutral-300">
                          {formatSeconds(event.timestampSeconds || 0)} · {event.eventType.replaceAll("_", " ").toLowerCase()}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {screenShare && <ScreenFrameStrip sessionId={sessionId} screenShare={screenShare}
              onSelect={(frame) => setSelectedScreenFrame({ frameId: frame.id, timestampSeconds: frame.timestampSeconds })} />}
          </div>
        </section>
      )}

      {/* Recorded Video Player preview if videoRecordingUrl exists */}
      {videoRecordingUrl && (
        <div className="my-4 p-4 rounded-xl bg-stone-100 dark:bg-black/40 border border-stone-200 dark:border-white/[0.06]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-stone-700 dark:text-neutral-300">
              Session Video Recording (Replay & Audit)
            </span>
            <a
              href={videoRecordingUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[11px] text-blue-500 hover:text-blue-400 flex items-center gap-1"
            >
              <span>Open in new tab</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <video
            controls
            src={videoRecordingUrl}
            className="w-full max-h-64 rounded-lg bg-black object-contain border border-white/10"
          />
        </div>
      )}

      {/* Event Timeline */}
      <div className="mt-4">
        <h4 className="text-xs font-semibold text-stone-700 dark:text-neutral-300 mb-3">
          Chronological Integrity Timeline ({events.length} {events.length === 1 ? "flag" : "flags"})
        </h4>

        {events.length === 0 ? (
          <div className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-center">
            <p className="flex items-center justify-center gap-2 text-xs text-emerald-400 font-medium">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              No proctoring infractions detected. The candidate maintained unbroken focus throughout the entire session.
            </p>
          </div>
        ) : (
          <div className="max-h-64 divide-y divide-zinc-200 overflow-y-auto rounded-lg border border-zinc-200 dark:divide-white/10 dark:border-white/10">
            {events.map((ev, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-zinc-950 text-xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-lg bg-black/20 dark:bg-black/40 flex items-center justify-center">
                    {getEventIcon(ev.eventType)}
                  </div>
                  <div>
                    <span className="font-semibold text-stone-900 dark:text-white">
                      {ev.details || ev.eventType}
                    </span>
                    <span className="block text-[10px] text-stone-500 dark:text-neutral-400">
                      Timestamp: {formatSeconds(ev.timestampSeconds)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {ev.meta?.screenFrameId && sessionId && (
                    <button
                      onClick={() => setSelectedScreenFrame({ frameId: ev.meta.screenFrameId, timestampSeconds: ev.timestampSeconds })}
                      className="px-2 py-1 rounded-md bg-stone-100 hover:bg-stone-200 text-stone-700 dark:text-zinc-200 text-[10px] font-medium border border-stone-200 transition-colors dark:bg-white/[0.06] dark:border-white/10 dark:hover:bg-white/10"
                    >
                      View screen
                    </button>
                  )}
                  {ev.snapshotUrl && (
                    <button
                      onClick={() => setSelectedSnapshot(ev)}
                      className="px-2 py-1 rounded-md bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 text-[10px] font-medium border border-blue-500/20 transition-colors"
                    >
                      View Snapshot
                    </button>
                  )}
                  {videoRecordingUrl && onSeekVideo && (
                    <button
                      onClick={() => onSeekVideo(ev.timestampSeconds)}
                      className="px-2 py-1 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-[10px] font-medium border border-white/10 transition-colors"
                    >
                      Jump to {formatSeconds(ev.timestampSeconds)}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Screen frame modal */}
      {selectedScreenFrame && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedScreenFrame(null)}
        >
          <div
            className="max-w-4xl w-full rounded-2xl bg-zinc-950 border border-white/15 p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3 gap-3">
              <span className="text-xs font-semibold text-white">
                Shared screen at {formatSeconds(selectedScreenFrame.timestampSeconds || 0)}
              </span>
              <div className="flex items-center gap-2">
                {videoRecordingUrl && onSeekVideo && (
                  <button
                    onClick={() => onSeekVideo(selectedScreenFrame.timestampSeconds)}
                    className="px-2 py-1 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-[10px] font-medium border border-white/10"
                  >
                    Jump to {formatSeconds(selectedScreenFrame.timestampSeconds || 0)}
                  </button>
                )}
                <button onClick={() => setSelectedScreenFrame(null)} aria-label="Close screen screenshot" className="text-neutral-400 hover:text-white">
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <ScreenFrameImage
              eager
              sessionId={sessionId}
              frameId={selectedScreenFrame.frameId}
              className="w-full aspect-video rounded-xl border border-white/10"
            />
          </div>
        </div>
      )}

      {/* Snapshot Modal */}
      {selectedSnapshot && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedSnapshot(null)}
        >
          <div
            className="max-w-md w-full rounded-2xl bg-zinc-950 border border-white/15 p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-white">Camera snapshot at {formatSeconds(selectedSnapshot.timestampSeconds || 0)}</span>
              <button
                onClick={() => setSelectedSnapshot(null)}
                aria-label="Close camera snapshot"
                className="text-neutral-400 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <ScreenFrameImage
              eager
              sessionId={sessionId}
              snapshotUrl={selectedSnapshot.snapshotUrl}
              alt="Infraction Evidence"
              className="w-full aspect-video rounded-xl border border-white/10"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default IntegrityTimeline;
