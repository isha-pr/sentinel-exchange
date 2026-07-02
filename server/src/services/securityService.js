/**
 * SECURITY NOTE on the distinction between API keys and webhook secrets:
 *
 * API keys are verified by comparison only (does the caller know the secret?)
 * — bcrypt's one-way hash is correct and sufficient for that.
 *
 * Webhook secrets must additionally be used to COMPUTE an HMAC signature on
 * our side to compare against the caller's signature — this requires the raw
 * secret, which a one-way hash cannot provide. The correct primitive here is
 * reversible authenticated encryption (AES-256-GCM) with a server-held master
 * key, not bcrypt. This mirrors how real platforms (Stripe, GitHub webhooks)
 * handle this distinction: signing secrets are encrypted at rest, not hashed.
 */
import crypto from "crypto";
import bcrypt from "bcryptjs";

const BCRYPT_ROUNDS = 12;
const ENCRYPTION_ALGO = "aes-256-gcm";

// In production this comes from a secrets manager (AWS Secrets Manager, Doppler,
// etc.), never a plain .env file — flagged explicitly in the security roadmap.
const MASTER_KEY = crypto.createHash("sha256").update(process.env.WEBHOOK_MASTER_KEY || "dev-only-insecure-master-key").digest();

/**
 * Generates a new API key. Format: sntl_<32 random hex chars>
 * The prefix (first 12 chars after sntl_) is stored in plaintext for fast
 * lookup; the full key is only ever stored as a bcrypt hash.
 */
export function generateApiKey() {
  const raw = `sntl_${crypto.randomBytes(24).toString("hex")}`;
  const prefix = raw.slice(0, 17); // "sntl_" + first 12 hex chars
  return { raw, prefix };
}

export async function hashSecret(rawSecret) {
  return bcrypt.hash(rawSecret, BCRYPT_ROUNDS);
}

export async function verifySecret(rawSecret, hash) {
  return bcrypt.compare(rawSecret, hash);
}

/**
 * Generates a webhook secret used to HMAC-sign inbound FHIR stock-update pushes.
 * Shown once at integration setup time in raw form; stored thereafter as
 * AES-256-GCM ciphertext (reversible, unlike the bcrypt hash used for API keys)
 * because verifying an inbound HMAC signature requires recomputing the HMAC
 * with the raw secret on our side.
 */
export function generateWebhookSecret() {
  return crypto.randomBytes(32).toString("hex");
}

export function encryptWebhookSecret(rawSecret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ENCRYPTION_ALGO, MASTER_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(rawSecret, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // Store iv + authTag + ciphertext together, all hex-encoded
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptWebhookSecret(encryptedPayload) {
  const [ivHex, authTagHex, encryptedHex] = encryptedPayload.split(":");
  const decipher = crypto.createDecipheriv(ENCRYPTION_ALGO, MASTER_KEY, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(encryptedHex, "hex")), decipher.final()]);
  return decrypted.toString("utf8");
}

/**
 * Computes an HMAC-SHA256 signature for a webhook payload, the same way the
 * hospital's integration system is expected to sign its outbound push.
 */
export function computeHmacSignature(payload, secret) {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  return crypto.createHmac("sha256", secret).update(body).digest("hex");
}

/**
 * Verifies an inbound webhook signature using a timing-safe comparison,
 * preventing timing-attack-based signature guessing.
 */
export function verifyHmacSignature(payload, signature, secret) {
  const expected = computeHmacSignature(payload, secret);
  const expectedBuf = Buffer.from(expected, "hex");
  const providedBuf = Buffer.from(signature || "", "hex");

  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Signs an audit log entry with a server-held HMAC key, so the entry's
 * authenticity can be verified even against direct-database-write tampering
 * that bypasses the application layer entirely (the hash chain alone only
 * proves entries weren't edited after the fact, not that they were genuinely
 * created by the application).
 */
const AUDIT_SIGNING_KEY = process.env.AUDIT_SIGNING_KEY || "dev-only-insecure-key-replace-in-production";

export function signAuditEntry(entryHash) {
  return crypto.createHmac("sha256", AUDIT_SIGNING_KEY).update(entryHash).digest("hex");
}

export function verifyAuditSignature(entryHash, signature) {
  const expected = signAuditEntry(entryHash);
  const expectedBuf = Buffer.from(expected, "hex");
  const providedBuf = Buffer.from(signature || "", "hex");
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
