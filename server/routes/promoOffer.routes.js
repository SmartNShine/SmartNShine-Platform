import express from "express";
import {
  answerSharing, beginSignIn, checkCode, claim, googleCallback, sendCode, viewOffer, viewSharing,
} from "../controllers/promoOffer.controller.js";
import { authenticateToken } from "../middleware/auth.middleware.js";
import { offerCodeLimiter, offerSignInLimiter, offerViewLimiter } from "../middleware/promo.middleware.js";

/**
 * College offers, student side. Base path: /api/offers
 * Public on purpose: the invitation token and Google sign-in are the authorisation.
 * Only /sharing needs a login, because it is about a student who already claimed.
 *
 * server.js mounts this before the general API limiter, which allows 100 requests per
 * address and would stop a classroom claiming together. Every route here has its own limit.
 */
const router = express.Router();
router.use(express.json({ limit: "10kb" }), express.urlencoded({ extended: false, limit: "10kb" }));

router.get("/auth/callback", offerSignInLimiter, googleCallback);
router.post("/code/send", offerCodeLimiter, sendCode);
router.post("/code/check", offerCodeLimiter, checkCode);
router.post("/claim", offerCodeLimiter, claim);
router.get("/sharing", offerViewLimiter, authenticateToken, viewSharing);
router.post("/sharing", offerViewLimiter, authenticateToken, answerSharing);

router.post("/:slug/view", offerViewLimiter, viewOffer);
router.post("/:slug/sign-in", offerSignInLimiter, beginSignIn);

export default router;
