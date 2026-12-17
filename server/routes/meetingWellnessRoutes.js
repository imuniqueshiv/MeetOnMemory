import express from "express";
import { getMeetingWellnessReport } from "../controllers/meetingWellnessController.js";
import userAuth from "../middleware/userAuth.js";
import { requirePermission } from "../middleware/rbac.js";

const router = express.Router();

router.use(userAuth);

router.get("/", requirePermission("reports", "view"), getMeetingWellnessReport);

export default router;
