import express from "express";
import { getMeetingEnergyForecast } from "../controllers/meetingEnergyController.js";
import userAuth from "../middleware/userAuth.js";
import { requirePermission } from "../middleware/rbac.js";

const router = express.Router();

// The forecast is personal: it only reads meetings the caller uploaded or is
// invited to. No path parameters are accepted, so there is no tenant id for a
// caller to swap.
router.use(userAuth);

router.get(
  "/forecast",
  requirePermission("reports", "view"),
  getMeetingEnergyForecast,
);

export default router;
