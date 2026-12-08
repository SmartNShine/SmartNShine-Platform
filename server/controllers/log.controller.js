import { isIP } from "node:net";
import logger from "../utils/logger.js";

const MONGO_ID = /^[a-f0-9]{24}$/i;
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/**
 * Log Controller
 * Ingests client-side browser telemetry & exposes admin log queries
 */

/**
 * Receive client-side error or telemetry event
 * POST /api/logs/client
 */
export const ingestClientLog = async (req, res) => {
  try {
    const { level = "INFO", tag = "CLIENT", message = "", meta = {} } = req.body || {};

    const { sessionId, clientTimestamp, lineno, colno, details, error } = meta ?? {};
    if (!message && !details && !error) {
      return res.status(400).json({ success: false, error: "Log message required" });
    }

    const clientIp = req.ip || req.socket.remoteAddress;
    const userId = req.user?.userId || req.user?._id?.toString() || meta?.userId;

    // Browser-supplied metadata can contain raw credentials or payment objects.
    logger.client(level, tag, message || "Browser log event", {
      ...(typeof sessionId === "string" && MONGO_ID.test(sessionId) && { sessionId }),
      ...(typeof clientTimestamp === "string" && ISO_TIMESTAMP.test(clientTimestamp) && { clientTimestamp }),
      ...(Number.isSafeInteger(lineno) && lineno >= 0 && { lineno }),
      ...(Number.isSafeInteger(colno) && colno >= 0 && { colno }),
      ...(isIP(clientIp) && { clientIp }),
      ...(typeof userId === "string" && MONGO_ID.test(userId) && { userId }),
    });

    return res.status(200).json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
};

/**
 * Fetch logs for Admin Dashboard and AI Agent diagnostics
 * GET /api/admin/logs
 */
export const getSystemLogs = async (req, res) => {
  try {
    const { level, sessionId, limit = 100, stream = "memory" } = req.query;

    const parsedLimit = Math.min(500, Math.max(1, parseInt(limit, 10) || 100));

    const logs = logger.getRecentLogs({
      level,
      sessionId,
      limit: parsedLimit,
      stream,
    });

    return res.status(200).json({
      success: true,
      count: logs.length,
      stream,
      data: logs,
    });
  } catch (err) {
    logger.error("Failed to query system logs", err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

/**
 * Clear logs (Admin only)
 * DELETE /api/admin/logs
 */
export const clearSystemLogs = async (req, res) => {
  try {
    const cleared = logger.clearLogs();
    logger.info("System logs cleared by admin", { adminId: req.user?.userId || req.user?._id });
    return res.status(200).json({ success: cleared });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
};
