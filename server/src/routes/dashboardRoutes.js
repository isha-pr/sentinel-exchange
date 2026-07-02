import { Router } from "express";
import { getDashboardSummary, getAuditTrail } from "../controllers/dashboardController.js";

const router = Router();

router.get("/summary", getDashboardSummary);
router.get("/audit", getAuditTrail);

export default router;
