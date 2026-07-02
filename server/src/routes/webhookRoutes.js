import { Router } from "express";
import { receiveStockPush } from "../controllers/webhookController.js";
import { requireApiKey } from "../middleware/auth.js";
import { signalReportLimiter } from "../middleware/rateLimiter.js";

const router = Router();

// SECURITY: requireApiKey verifies X-API-Key first (identifies the hospital),
// then the controller itself verifies X-Webhook-Signature (proves the push
// is genuinely from that hospital's configured integration, not just anyone
// who obtained the API key). Two independent checks for an endpoint that
// writes operational data automatically with no human in the loop.
router.post("/stock-push", requireApiKey, signalReportLimiter, receiveStockPush);

export default router;
