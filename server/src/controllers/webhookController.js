import StockSnapshot from "../models/StockSnapshot.js";
import { verifyHmacSignature, decryptWebhookSecret } from "../services/securityService.js";
import { logAudit } from "../services/auditService.js";

/**
 * Receives an automated stock-level push from a hospital's own inventory
 * system (simulating an HL7 FHIR-style integration). Every request must:
 *   1. Identify the hospital via X-API-Key (hashed, verified — see auth middleware)
 *   2. Carry a valid X-Webhook-Signature header: HMAC-SHA256 of the raw
 *      request body, signed with that hospital's webhook secret
 *
 * Without a valid signature, the push is rejected outright — this is what
 * prevents a stolen or guessed webhook URL from being used to inject fake
 * stock data and manipulate the matching engine with spoofed signals.
 */
export async function receiveStockPush(req, res) {
  try {
    const signature = req.header("X-Webhook-Signature");
    if (!signature) {
      return res.status(401).json({ error: "Missing X-Webhook-Signature header" });
    }

    // req.hospital is attached by the requireApiKey middleware, which has
    // already verified the X-API-Key header before this handler runs.
    const hospital = req.hospital;

    let rawWebhookSecret;
    try {
      rawWebhookSecret = decryptWebhookSecret(hospital.webhookSecretEncrypted);
    } catch (decryptErr) {
      // Decryption failure here indicates either data corruption or a master
      // key mismatch (e.g. after a key rotation) — fail closed, never fall
      // back to accepting an unsigned or partially-verified request.
      return res.status(500).json({ error: "Webhook verification unavailable for this hospital" });
    }

    const isValid = verifyHmacSignature(req.body, signature, rawWebhookSecret);
    if (!isValid) {
      await logAudit({
        action: "webhook_signature_rejected",
        entityType: "Hospital",
        entityId: hospital._id,
        actor: `webhook:${hospital.name}`,
        details: { reason: "HMAC signature mismatch" },
      });
      return res.status(401).json({ error: "Invalid webhook signature" });
    }

    const { medicineName, unitsOnHand, unitsConsumed, date } = req.body;

    if (!medicineName || unitsOnHand == null || unitsConsumed == null) {
      return res.status(400).json({ error: "medicineName, unitsOnHand, and unitsConsumed are required" });
    }

    // Schema-level sanity bounds — defense in depth against malformed or
    // adversarial automated pushes, same principle as the urgency-notes cap.
    if (unitsOnHand < 0 || unitsOnHand > 10_000_000 || unitsConsumed < 0 || unitsConsumed > 10_000_000) {
      return res.status(400).json({ error: "Stock values out of accepted range" });
    }

    const snapshot = await StockSnapshot.create({
      hospital: hospital._id,
      medicineName: String(medicineName).slice(0, 200),
      date: date ? new Date(date) : new Date(),
      unitsOnHand,
      unitsConsumed,
    });

    await logAudit({
      action: "stock_push_received",
      entityType: "StockSnapshot",
      entityId: snapshot._id,
      actor: `webhook:${hospital.name}`,
      details: { medicineName, unitsOnHand, signatureVerified: true },
    });

    res.status(201).json({ received: true, snapshotId: snapshot._id });
  } catch (err) {
    res.status(500).json({ error: "Webhook processing failed" });
  }
}
