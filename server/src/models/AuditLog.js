import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true },
    actor: { type: String, required: true },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },

    // Tamper-evident hash chain: each entry hashes its own content + the previous entry's hash
    previousHash: { type: String, required: true },
    entryHash: { type: String, required: true },

    // SECURITY: HMAC signature over entryHash, signed with a server-held key.
    // The hash chain alone proves entries weren't edited after creation; this
    // signature additionally proves the entry was genuinely created by the
    // application, not inserted directly into the database by someone with
    // raw DB access who recomputed a valid-looking chain.
    signature: { type: String, required: true },
  },
  { timestamps: true }
);

// Audit logs are append-only - block updates and deletes at the schema level
auditLogSchema.pre(["updateOne", "findOneAndUpdate", "deleteOne", "findOneAndDelete"], function (next) {
  next(new Error("AuditLog entries are append-only and cannot be modified or deleted"));
});

export default mongoose.model("AuditLog", auditLogSchema);
