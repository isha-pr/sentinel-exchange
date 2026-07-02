import { Router } from "express";
import { recordSnapshot, getForecast } from "../controllers/stockController.js";

const router = Router();

router.post("/", recordSnapshot);
router.get("/forecast", getForecast);

export default router;
