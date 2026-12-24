import logger from "../utils/logger.js";
import Institution from "../models/Institution.model.js";
import TPO from "../models/TPO.model.js";
import User from "../models/User.model.js";
import { sendCampusTrialReminderEmail } from "./email.service.js";
import { createAdminNotification } from "./adminNotification.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const REMIND_AT_DAYS_LEFT = [3, 1];
// Only send the "trial ended" email shortly after the end, never for old trials.
const ENDED_NOTICE_WINDOW_DAYS = 3;
const indiaDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" });

/**
 * Which reminder is due for a trial today, if any.
 * daysLeft counts today: 1 on the trial's last day, 0 once it has ended.
 */
export function dueTrialReminder(plan, now = new Date()) {
  if (plan?.paymentStatus !== "trial" || plan.status !== "active") return null;
  const today = indiaDate.format(now);
  const daysLeft = Math.round((Date.parse(plan.endDate) - Date.parse(today)) / DAY_MS) + 1;
  if (REMIND_AT_DAYS_LEFT.includes(daysLeft)) {
    return { key: `${plan.endDate}:${daysLeft}d`, daysLeft };
  }
  if (daysLeft <= 0 && daysLeft > -ENDED_NOTICE_WINDOW_DAYS) {
    return { key: `${plan.endDate}:ended`, daysLeft: 0 };
  }
  return null;
}

async function campusRecipients(institution) {
  const [officers, legacyOfficers] = await Promise.all([
    TPO.find({ institutionId: institution._id, status: { $ne: "disabled" } }).select("email").lean(),
    User.find({ institutionId: institution._id, role: "tpo", status: { $ne: "disabled" } }).select("email").lean(),
  ]);
  const emails = [institution.contactEmail, ...officers.map((o) => o.email), ...legacyOfficers.map((o) => o.email)];
  return [...new Set(emails.filter(Boolean).map((email) => email.toLowerCase()))];
}

/** Send every due trial reminder once. Safe to run on several servers at once. */
export async function runTrialReminders(now = new Date()) {
  const trials = await Institution.find({
    status: "active",
    "campusSubscription.paymentStatus": "trial",
    "campusSubscription.status": "active",
  }).select("name contactEmail campusSubscription trialRemindersSent").lean();

  let sent = 0;
  for (const institution of trials) {
    const due = dueTrialReminder(institution.campusSubscription, now);
    if (!due || institution.trialRemindersSent?.includes(due.key)) continue;

    // Claim the reminder first, so two servers never both send it.
    const claim = await Institution.updateOne(
      { _id: institution._id, trialRemindersSent: { $ne: due.key } },
      { $addToSet: { trialRemindersSent: due.key } },
    );
    if (claim.modifiedCount !== 1) continue;

    const recipients = await campusRecipients(institution);
    const { endDate } = institution.campusSubscription;
    const delivered = recipients.length > 0 && await sendCampusTrialReminderEmail({
      to: recipients.join(", "),
      institutionName: institution.name,
      endDate,
      daysLeft: due.daysLeft,
    });
    if (!delivered) {
      // Release the claim so the next run retries (for example after an SMTP outage).
      await Institution.updateOne({ _id: institution._id }, { $pull: { trialRemindersSent: due.key } });
      logger.error("Campus trial reminder not delivered; will retry", null,
        { institutionId: String(institution._id), reminder: due.key, recipients: recipients.length }, "CAMPUS");
      continue;
    }
    sent += 1;

    await createAdminNotification({
      type: "system",
      severity: due.daysLeft === 0 ? "warning" : "info",
      title: due.daysLeft === 0
        ? `Campus trial ended: ${institution.name}`
        : `Campus trial ends in ${due.daysLeft} ${due.daysLeft === 1 ? "day" : "days"}: ${institution.name}`,
      message: `Trial end date ${endDate} (IST). Reminder emailed to ${recipients.length} campus contact(s). Extend or convert it from Admin → Institutions.`,
      targetType: "system",
      targetId: institution._id,
      actionUrl: "/admin/institutions",
      metadata: { institutionId: institution._id, endDate, reminder: due.key },
    });
  }
  return { checked: trials.length, sent };
}

export function startTrialReminderJob({ intervalMs = 6 * 60 * 60 * 1000 } = {}) {
  const run = () => runTrialReminders().catch((error) => {
    logger.error("Campus trial reminder run failed", error, {}, "CAMPUS");
  });
  setTimeout(run, 60 * 1000).unref();
  setInterval(run, intervalMs).unref();
}
