import mongoose from "mongoose";

const hospitalSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    networkId: { type: String, required: true, index: true },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
      city: { type: String, required: true },
    },
    contactEmail: { type: String, required: true },
    pharmacistName: { type: String, required: true },

    // SECURITY: the raw API key is never stored. Only its bcrypt hash is persisted,
    // mirroring how passwords should be stored. The raw key is shown to the hospital
    // exactly once, at registration, and cannot be retrieved again (only rotated).
    apiKeyHash: { type: String, required: true },
    apiKeyPrefix: { type: String, required: true, index: true }, // short, non-secret prefix for fast lookup

    // SECURITY: per-hospital secret used to verify HMAC signatures on inbound
    // FHIR webhook pushes. Stored as AES-256-GCM ciphertext (reversible), not
    // a bcrypt hash — verifying an inbound HMAC requires recomputing it with
    // the raw secret on our side, which a one-way hash cannot support.
    webhookSecretEncrypted: { type: String, required: true },

    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model("Hospital", hospitalSchema);
