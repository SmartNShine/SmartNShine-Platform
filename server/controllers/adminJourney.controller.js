import { userJourney } from "../services/userJourney.service.js";
import logger from "../utils/logger.js";

const PERIODS = { 30: 30, 90: 90, all: null };

/** GET /api/admin/journey?days=30|90|all */
export async function getUserJourney(req, res) {
  const { days = "30" } = req.query;
  if (typeof days !== "string" || !Object.hasOwn(PERIODS, days)) {
    return res.status(400).json({ success: false, message: "Choose 30 days, 90 days or all time." });
  }
  try {
    res.json({ success: true, data: await userJourney(PERIODS[days]) });
  } catch (error) {
    logger.error("User journey error", error, {}, "ADMIN");
    res.status(500).json({ success: false, message: "Couldn't load these numbers. Please try again." });
  }
}
