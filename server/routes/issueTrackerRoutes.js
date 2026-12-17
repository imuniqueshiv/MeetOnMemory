import express from "express";
import {
  getConfig,
  updateConfig,
  getSyncStatus,
  getWebhookDeliveries,
  disconnect,
  triggerSync,
} from "../controllers/issueTrackerController.js";
import userAuth from "../middleware/userAuth.js";

const router = express.Router();

// Apply auth middleware to all routes
router.use(userAuth);

router.get("/:provider/config", getConfig);
router.get("/:provider/sync-status", getSyncStatus);
router.get("/:provider/webhook-deliveries", getWebhookDeliveries);
router.post("/:provider/config", updateConfig);
router.post("/:provider/sync", triggerSync);
router.delete("/:provider/disconnect", disconnect);

export default router;
