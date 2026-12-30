import express from "express";
import {isOAuthConfigured} from "../config/passport.config.js";
import {
  register,
  login,
  getCurrentUser,
  forgotPassword,
  resetPassword,
} from "../controllers/auth.controller.js";
import {
  collectOAuthSession,
  oauthCallback,
  startOAuth,
} from "../controllers/oauth.controller.js";
import {authenticateToken} from "../middleware/auth.middleware.js";
import {loginLimiter, passwordResetLimiter, registerLimiter} from "../middleware/rateLimiter.middleware.js";
import {
  validateRegister,
  validateLogin,
} from "../middleware/validation.middleware.js";

const router = express.Router();

// OAuth configuration status endpoint
router.get("/oauth-status", (req, res) => {
  res.json({
    google: isOAuthConfigured("google"),
    github: isOAuthConfigured("github"),
  });
});

// Public routes with rate limiting and validation for security
router.post("/register", registerLimiter, validateRegister, register);
router.post("/login", loginLimiter, validateLogin, login);

// Password reset routes (public with rate limiting)
router.post("/forgot-password", passwordResetLimiter, forgotPassword);
router.post("/reset-password", passwordResetLimiter, resetPassword);

// Google and GitHub sign-in
for (const provider of ["google", "github"]) {
  router.get(`/${provider}`, startOAuth(provider));
  router.get(`/${provider}/callback`, oauthCallback(provider));
}
router.post("/oauth/session", collectOAuthSession);

// Protected routes
router.get("/me", authenticateToken, getCurrentUser);

export default router;
