import crypto from "node:crypto";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import jwt from "jsonwebtoken";
import {hasInterviewTrafficLimiter} from "./interview.middleware.js";

/**
 * Rate Limiter Middleware
 * Protects API endpoints from abuse, brute force attacks, and excessive usage
 */

const AUTH_WINDOW_MS = 15 * 60 * 1000;

function createAuthLimiter(options, error) {
  return rateLimit({
    windowMs: AUTH_WINDOW_MS,
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
    handler: (req, res) => {
      console.warn(`⚠️  Auth rate limit exceeded for IP: ${req.ip} on ${req.path}`);
      res.status(429).json({
        error,
        message: error, // The college portal reads `message`
        retryAfter: "15 minutes",
        type: "AUTH_RATE_LIMIT_EXCEEDED",
      });
    },
    ...options,
  });
}

const SIGN_IN_ERROR = "Too many failed sign-in attempts. Please try again after 15 minutes.";
// Only wrong credentials count, so a full computer lab can sign in from one address.
const countOnlyWrongCredentials = {
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 401,
};

/**
 * Sign-in Rate Limiters
 * Applied to: /api/auth/login, /api/tpo/auth/login
 * Purpose: Stop password guessing against one account (10) and across many accounts (50)
 * from one IP. A whole college can share an IP, so the wider limit is looser.
 */
export const loginLimiter = [
  createAuthLimiter({limit: 50, ...countOnlyWrongCredentials}, SIGN_IN_ERROR),
  createAuthLimiter({
    limit: 10,
    ...countOnlyWrongCredentials,
    keyGenerator: (req) => {
      const email = String(req.body?.email ?? "").trim().toLowerCase();
      const emailHash = crypto.createHash("sha256").update(email).digest("hex");
      return `${ipKeyGenerator(req.ip)}|${emailHash}`;
    },
  }, SIGN_IN_ERROR),
];

/** Password changes in the college portal: ten tries for each officer, so a borrowed login can't guess it. */
export const tpoPasswordLimiter = createAuthLimiter(
  {limit: 10, keyGenerator: (req) => String(req.user.userId)},
  "Too many tries. Please wait 15 minutes and try again."
);

/**
 * Registration Rate Limiter
 * Applied to: /api/auth/register
 * Purpose: Prevent bulk fake accounts while letting a class sign up together
 */
export const registerLimiter = createAuthLimiter(
  {limit: 100},
  "Too many sign-ups from this network. Please try again after 15 minutes."
);

/**
 * Password Reset Rate Limiter
 * Applied to: /api/auth/forgot-password, /api/auth/reset-password
 * Purpose: Prevent reset-email spam and reset-token guessing
 */
export const passwordResetLimiter = createAuthLimiter(
  {limit: 20},
  "Too many password reset attempts. Please try again after 15 minutes."
);

/**
 * AI Operations Rate Limiter (Per User)
 * Applied to: AI-powered endpoints (enhance, generate-summary, categorize-skills, etc.)
 * Purpose: Prevent API abuse and control costs (OpenAI API is paid)
 */
export const aiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20, // Limit each authenticated user to 20 AI requests per hour
  message: {
    error: "AI usage quota exceeded. You can make 20 AI requests per hour.",
    retryAfter: "1 hour",
  },
  standardHeaders: true,
  legacyHeaders: false,
  // Use user ID as key instead of IP for authenticated routes
  keyGenerator: (req) => {
    const userId = req.user?.userId || req.user?._id;
    return userId ? `user_${userId}` : ipKeyGenerator(req.ip);
  },
  handler: (req, res) => {
    const userId = req.user?.userId || req.user?._id || "unknown";
    console.warn(
      `⚠️  AI rate limit exceeded for user: ${userId} on ${req.path}`
    );
    res.status(429).json({
      error:
        "AI usage quota exceeded. You can make 20 AI-powered requests per hour. Please try again later.",
      retryAfter: "1 hour",
      type: "AI_RATE_LIMIT_EXCEEDED",
      limit: 20,
      window: "1 hour",
    });
  },
  skip: (req) => {
    // Skip rate limiting for admin users (optional)
    return req.user?.role === "admin";
  },
});

/**
 * File Upload Rate Limiter
 * Applied to: /api/resume/upload, /api/ats/analyze-resume (with file upload)
 * Purpose: Prevent upload spam and server resource abuse
 */
export const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 file uploads per 15 minutes
  message: {
    error: "Too many file uploads. Please try again after 15 minutes.",
    retryAfter: "15 minutes",
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const userId = req.user?.userId || req.user?._id;
    return userId ? `user_${userId}_upload` : ipKeyGenerator(req.ip);
  },
  handler: (req, res) => {
    const identifier = req.user?.userId || req.user?._id || req.ip;
    console.warn(
      `⚠️  Upload rate limit exceeded for: ${identifier} on ${req.path}`
    );
    res.status(429).json({
      error:
        "Too many file uploads. You can upload 10 files per 15 minutes. Please try again later.",
      retryAfter: "15 minutes",
      type: "UPLOAD_RATE_LIMIT_EXCEEDED",
      limit: 10,
      window: "15 minutes",
    });
  },
});

/** The free resume check, open to everyone. A whole computer lab can share one address. */
export const resumeCheckLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many checks from this network. Please try again in 15 minutes." },
});

/**
 * General API Rate Limiter
 * Applied to: All /api/* routes (global protection)
 * Purpose: Protect against DoS attacks and general API abuse
 *
 * Signed-in people are counted by account. Only visitors without a valid token are
 * counted by IP, because a college or mobile network puts many people behind one.
 */
const SIGNED_IN_API_LIMIT = 600;
const ANONYMOUS_API_LIMIT = 1000;

function verifiedUserId(req) {
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;
  try {
    // Verified, not just decoded: otherwise made-up IDs would each get a fresh budget.
    return jwt.verify(token, process.env.JWT_SECRET).userId || null;
  } catch {
    return null;
  }
}

const generalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: (req) => (req.rateLimitUserId ? SIGNED_IN_API_LIMIT : ANONYMOUS_API_LIMIT),
  keyGenerator: (req) => {
    req.rateLimitUserId = verifiedUserId(req);
    return req.rateLimitUserId ? `user_${req.rateLimitUserId}` : ipKeyGenerator(req.ip);
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res, _next, options) => {
    const identifier = req.rateLimitUserId ? `user ${req.rateLimitUserId}` : `IP ${req.ip}`;
    console.warn(`⚠️  General API rate limit exceeded for ${identifier} on ${req.path}`);
    res.status(429).json({
      error: "Too many requests. Please try again after 15 minutes.",
      retryAfter: "15 minutes",
      type: "API_RATE_LIMIT_EXCEEDED",
      limit: req.rateLimit?.limit ?? options.limit,
      window: "15 minutes",
    });
  },
  skip: (req) => req.path === "/health",
});

const interviewAuthFailureLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 401 && res.statusCode !== 403,
  message: { error: "Too many failed interview requests from this IP. Please try again later." },
  standardHeaders: false,
  legacyHeaders: false,
});

export function apiLimiter(req, res, next) {
  const hasBearerToken = /^Bearer \S+$/i.test(req.headers.authorization || "");
  const limiter = hasBearerToken && hasInterviewTrafficLimiter(req)
    ? interviewAuthFailureLimiter
    : generalApiLimiter;
  return limiter(req, res, next);
}

/**
 * Contact Form Rate Limiter
 * Applied to: /api/contact/* routes
 * Purpose: Prevent contact form spam
 */
export const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // 3 per hour for each signed-in user, or each IP when signed out
  keyGenerator: (req) =>
    req.user?.userId ? `user_${req.user.userId}_contact` : ipKeyGenerator(req.ip),
  message: {
    error: "Too many contact form submissions. Please try again after 1 hour.",
    retryAfter: "1 hour",
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    console.warn(
      `⚠️  Contact form rate limit exceeded for IP: ${req.ip} on ${req.path}`
    );
    res.status(429).json({
      error:
        "Too many contact form submissions. You can submit 3 messages per hour. Please try again later.",
      retryAfter: "1 hour",
      type: "CONTACT_RATE_LIMIT_EXCEEDED",
      limit: 3,
      window: "1 hour",
    });
  },
});

/**
 * Feedback Rate Limiter
 * Applied to: /api/feedback/* routes
 * Purpose: Prevent feedback spam
 */
export const feedbackLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // Limit each user to 5 feedback submissions per hour
  message: {
    error: "Too many feedback submissions. Please try again after 1 hour.",
    retryAfter: "1 hour",
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    if (req.user && req.user.userId) {
      return `user_${req.user.userId}_feedback`;
    }
    return ipKeyGenerator(req.ip);
  },
  handler: (req, res) => {
    const identifier = req.user?.userId || req.ip;
    console.warn(
      `⚠️  Feedback rate limit exceeded for: ${identifier} on ${req.path}`
    );
    res.status(429).json({
      error:
        "Too many feedback submissions. You can submit 5 feedback messages per hour. Please try again later.",
      retryAfter: "1 hour",
      type: "FEEDBACK_RATE_LIMIT_EXCEEDED",
      limit: 5,
      window: "1 hour",
    });
  },
});

/**
 * Admin Operations Rate Limiter
 * Applied to: /api/admin/* routes
 * Purpose: Protect admin endpoints from abuse (even from admins)
 */
export const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // Higher limit for admin operations
  message: {
    error: "Too many admin operations. Please try again after 15 minutes.",
    retryAfter: "15 minutes",
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Use user ID if available, otherwise the IP
    if (req.user?.userId) {
      return `user_${req.user.userId}_admin`;
    }
    return ipKeyGenerator(req.ip);
  },
  handler: (req, res) => {
    const userId = req.user?.userId || "unknown";
    console.warn(
      `⚠️  Admin rate limit exceeded for user: ${userId} on ${req.path}`
    );
    res.status(429).json({
      error: "Too many admin operations. Please try again after 15 minutes.",
      retryAfter: "15 minutes",
      type: "ADMIN_RATE_LIMIT_EXCEEDED",
    });
  },
});

/**
 * Public Portfolio Analytics Rate Limiter
 * Applied to: /api/portfolio/public/:slug tracking POST routes
 * Purpose: Prevent anonymous view/click counter spam without affecting page reads
 */
export const portfolioAnalyticsLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: process.env.NODE_ENV === "development" ? 120 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    console.warn(
      `⚠️  Portfolio analytics rate limit exceeded for IP: ${req.ip} on ${req.path}`
    );
    res.status(429).json({
      error: "Too many portfolio analytics events. Please try again shortly.",
      retryAfter: "1 minute",
      type: "PORTFOLIO_ANALYTICS_RATE_LIMIT_EXCEEDED",
      limit: process.env.NODE_ENV === "development" ? 120 : 60,
      window: "1 minute",
    });
  },
});

// Export all rate limiters
export default {
  loginLimiter,
  registerLimiter,
  passwordResetLimiter,
  aiLimiter,
  uploadLimiter,
  apiLimiter,
  contactLimiter,
  feedbackLimiter,
  adminLimiter,
  portfolioAnalyticsLimiter,
};
