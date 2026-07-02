import mongoose from "mongoose";

const matchSchema = new mongoose.Schema(
  {
    shortageSignal: { type: mongoose.Schema.Types.ObjectId, ref: "Signal", required: true },
    surplusSignal: { type: mongoose.Schema.Types.ObjectId, ref: "Signal", required: true },
    hospitalA: { type: mongoose.Schema.Types.ObjectId, ref: "Hospital", required: true },
    hospitalB: { type: mongoose.Schema.Types.ObjectId, ref: "Hospital", required: true },

    // Matching engine score breakdown (explainable, not a black box)
    score: { type: Number, required: true },
    scoreBreakdown: {
      medicineMatch: Number,
      expiryWindowScore: Number,
      distanceScore: Number,
      urgencyScore: Number,
      quantityFitScore: Number,
    },
    distanceKm: { type: Number, required: true },

    // ---- AI: anomaly detection ----
    anomalyFlags: [{ type: String }],
    anomalyScore: { type: Number, default: 0 },

    status: {
      type: String,
      enum: ["proposed", "pharmacist_review", "verified", "rejected", "transferred"],
      default: "proposed",
    },
  },
  { timestamps: true }
);

export default mongoose.model("Match", matchSchema);
