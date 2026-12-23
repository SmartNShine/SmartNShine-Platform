/** Recover captured evidence from the session when a report is partial or older. */
export function getReportAudit(result, session) {
  const audit = result?.proctoringAudit;
  const summary = session?.proctoringSummary;
  const share = session?.screenShare;
  if (!audit && !summary && !share && !session?.proctoringEvents?.length) return null;

  const sessionFrames = (share?.frames || []).map((frame) => ({
    id: String(frame._id || frame.id),
    reason: frame.reason,
    timestampSeconds: frame.timestampSeconds,
  }));
  const savedShare = audit?.screenShare;
  const frames = sessionFrames.length ? sessionFrames : savedShare?.frames || [];
  return {
    ...summary,
    ...audit,
    events: session?.proctoringEvents?.length ? session.proctoringEvents : audit?.events || [],
    screenShare: session?.proctoringLevel === "proctored" && share
      ? { ...savedShare, status: share.status, required: share.required, stoppedMsTotal: share.stoppedMsTotal, frames }
      : savedShare,
  };
}
