import { Router } from "express";
import { reportSignal, listSignals } from "../controllers/signalController.js";
import { signalReportLimiter, standardLimiter } from "../middleware/rateLimiter.js";

const router = Router();

router.post("/", signalReportLimiter, reportSignal);
router.get("/", standardLimiter, listSignals);

export default router;
