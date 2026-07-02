import mongoose from "mongoose";

const transferSchema = new mongoose.Schema(
  {
    match: { type: mongoose.Schema.Types.ObjectId, ref: "Match", required: true },
    fromHospital: { type: mongoose.Schema.Types.ObjectId, ref: "Hospital", required: true },
    toHospital: { type: mongoose.Schema.Types.ObjectId, ref: "Hospital", required: true },
    medicineName: { type: String, required: true },
    quantity: { type: Number, required: true },
    lotNumber: { type: String, required: true },
    expiryDate: { type: Date, required: true },
    verifiedByPharmacist: { type: String, required: true },
    verifiedAt: { type: Date, required: true },
    transferReference: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);

export default mongoose.model("Transfer", transferSchema);
