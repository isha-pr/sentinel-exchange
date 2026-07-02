import mongoose from "mongoose";

const stockSnapshotSchema = new mongoose.Schema(
  {
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    medicineName: { type: String, required: true, index: true },
    date: { type: Date, required: true },
    unitsOnHand: { type: Number, required: true, min: 0 },
    unitsConsumed: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

stockSnapshotSchema.index({ hospital: 1, medicineName: 1, date: -1 });

export default mongoose.model("StockSnapshot", stockSnapshotSchema);
