import express from "express";
import * as promo from "../controllers/adminPromo.controller.js";

/** Base path: /api/admin/campaigns. admin.routes.js applies the admin check and rate limit. */
const router = express.Router();

router.get("/", promo.list);
router.post("/", promo.create);
router.get("/:id", promo.detail);
router.patch("/:id", promo.update);
router.post("/:id/status", promo.changeStatus);

router.post("/:id/shared-link", promo.sharedLink);
router.get("/:id/invitations", promo.invitations);
router.post("/:id/invitations", promo.invite);
router.delete("/:id/invitations/:invitationId", promo.removeInvitation);

router.get("/:id/redemptions", promo.redemptions);
router.get("/:id/redemptions/export", promo.exportRedemptions);
router.post("/:id/redemptions/:redemptionId/extend", promo.extendAccess);
router.post("/:id/redemptions/:redemptionId/revoke", promo.removeAccess);
router.post("/:id/revoke-access", promo.removeAllAccess);

export default router;
