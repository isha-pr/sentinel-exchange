import { Router } from "express";
import { registerHospital, listHospitals, getHospital } from "../controllers/hospitalController.js";
import { authLimiter, standardLimiter } from "../middleware/rateLimiter.js";

const router = Router();

router.post("/", authLimiter, registerHospital);
router.get("/", standardLimiter, listHospitals);
router.get("/:id", standardLimiter, getHospital);

export default router;
