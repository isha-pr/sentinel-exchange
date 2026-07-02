import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { connectDB } from "./config/db.js";

import hospitalRoutes from "./routes/hospitalRoutes.js";
import signalRoutes from "./routes/signalRoutes.js";
import matchRoutes from "./routes/matchRoutes.js";
import stockRoutes from "./routes/stockRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import webhookRoutes from "./routes/webhookRoutes.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: "256kb" })); // SECURITY: caps request body size network-wide

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "Sentinel Exchange API" });
});

app.use("/api/hospitals", hospitalRoutes);
app.use("/api/signals", signalRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/stock", stockRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/webhooks", webhookRoutes);

app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// SECURITY: generic error responses only — never leak stack traces, internal
// file paths, or implementation details that help an attacker map the system
// (OWASP 2025 "Mishandling of Exceptional Conditions").
app.use((err, req, res, next) => {
  console.error("[unhandled error]", err);
  res.status(500).json({ error: "Internal server error" });
});

async function start() {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`Sentinel Exchange API running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
}

start();
