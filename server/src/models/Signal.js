import mongoose from "mongoose";

const signalSchema = new mongoose.Schema(
  {
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    type: { type: String, enum: ["shortage", "surplus"], required: true, index: true },
    medicineName: { type: String, required: true, trim: true, maxlength: 200, index: true },
    quantity: { type: Number, required: true, min: 1, max: 1000000 },
    unit: { type: String, required: true, default: "units", maxlength: 30 },
    lotNumber: { type: String, maxlength: 100 },
    expiryDate: { type: Date },
    // SECURITY: schema-level cap as defense-in-depth alongside the
    // application-level sanitization in urgencyNLP.js — even a caller that
    // bypasses the controller (e.g. a direct script against the DB layer in
    // a future internal tool) cannot persist an oversized or control-character
    // laden notes field that the NLP scorer would otherwise process.
    notes: { type: String, default: "", maxlength: 500, trim: true },

    // ---- AI: NLP urgency scoring (derived from `notes` free text) ----
    urgencyScore: { type: Number, min: 0, max: 10, default: null },
    urgencyLabel: { type: String, enum: ["routine", "elevated", "critical"], default: null },
    urgencyKeywords: [{ type: String }],

    // ---- AI: forecasting (derived from StockSnapshot history, shortage signals only) ----
    predictedStockoutDays: { type: Number, default: null },
    forecastConfidence: { type: String, enum: ["low", "medium", "high"], default: null },

    status: {
      type: String,
      enum: ["open", "matched", "fulfilled", "expired", "cancelled"],
      default: "open",
      index: true,
    },
  },
  { timestamps: true }
);

signalSchema.index({ medicineName: 1, type: 1, status: 1 });

export default mongoose.model("Signal", signalSchema);
