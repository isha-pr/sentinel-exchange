import { Router } from "express";
import { listMatches, getMatch, verifyMatch, rejectMatch, executeTransfer } from "../controllers/matchController.js";
import { standardLimiter } from "../middleware/rateLimiter.js";

const router = Router();

router.get("/", standardLimiter, listMatches);
router.get("/:id", standardLimiter, getMatch);
router.post("/:id/verify", standardLimiter, verifyMatch);
router.post("/:id/reject", standardLimiter, rejectMatch);
router.post("/:id/transfer", standardLimiter, executeTransfer);

export default router;
