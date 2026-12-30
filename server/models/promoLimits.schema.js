import mongoose from "mongoose";
import { PROMO_LIMIT_FIELDS } from "../config/plans.js";

/** Per-feature caps of a college promotion. A missing or null cap keeps the plan's own limit. */
export const promoLimitsSchema = new mongoose.Schema(
  Object.fromEntries(Object.keys(PROMO_LIMIT_FIELDS).map((key) => [key, { type: Number, min: 0, default: null }])),
  { _id: false },
);
