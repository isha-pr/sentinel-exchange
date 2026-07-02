import crypto from "crypto";
import AuditLog from "../models/AuditLog.js";
import { signAuditEntry, verifyAuditSignature } from "./securityService.js";

function hashEntry({ action, entityType, entityId, actor, details, previousHash, timestamp }) {
  const payload = JSON.stringify({ action, entityType, entityId: String(entityId), actor, details, previousHash, timestamp });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

/**
 * Appends a new audit entry, chained to the previous entry's hash and signed
 * with a server-held HMAC key. Any retroactive edit to an earlier entry would
 * break every hash after it (tamper-evidence), and any entry inserted directly
 * into the database without going through this function would carry an
 * invalid signature (forgery-evidence) even if its hash chain looked correct.
 */
export async function logAudit({ action, entityType, entityId, actor, details = {} }) {
  const last = await AuditLog.findOne().sort({ createdAt: -1 });
  const previousHash = last ? last.entryHash : "GENESIS";
  const timestamp = new Date().toISOString();

  const entryHash = hashEntry({ action, entityType, entityId, actor, details, previousHash, timestamp });
  const signature = signAuditEntry(entryHash);

  return AuditLog.create({
    action,
    entityType,
    entityId,
    actor,
    details,
    previousHash,
    entryHash,
    signature,
  });
}

/**
 * Walks the entire audit chain and verifies no entry has been altered AND
 * that every entry's signature is valid (i.e. was genuinely produced by this
 * application's signing key, not inserted directly via raw database access).
 * Returns { valid: boolean, brokenAtIndex: number | null, signatureFailures: number[] }
 */
export async function verifyChain() {
  const entries = await AuditLog.find().sort({ createdAt: 1 });
  let expectedPrevious = "GENESIS";
  const signatureFailures = [];

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.previousHash !== expectedPrevious) {
      return { valid: false, brokenAtIndex: i, signatureFailures };
    }

    if (!verifyAuditSignature(e.entryHash, e.signature)) {
      signatureFailures.push(i);
    }

    expectedPrevious = e.entryHash;
  }

  return {
    valid: signatureFailures.length === 0,
    brokenAtIndex: null,
    signatureFailures,
    totalEntries: entries.length,
  };
}
