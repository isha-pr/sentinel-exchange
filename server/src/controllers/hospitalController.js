import Hospital from "../models/Hospital.js";
import { logAudit } from "../services/auditService.js";
import { generateApiKey, generateWebhookSecret, hashSecret, encryptWebhookSecret } from "../services/securityService.js";

export async function registerHospital(req, res) {
  try {
    const { name, networkId, location, contactEmail, pharmacistName } = req.body;

    if (!name || !networkId || !location?.lat || !location?.lng || !contactEmail || !pharmacistName) {
      return res.status(400).json({ error: "Missing required fields: name, networkId, location.lat, location.lng, contactEmail, pharmacistName" });
    }

    const { raw: rawApiKey, prefix: apiKeyPrefix } = generateApiKey();
    const apiKeyHash = await hashSecret(rawApiKey);

    const rawWebhookSecret = generateWebhookSecret();
    const webhookSecretEncrypted = encryptWebhookSecret(rawWebhookSecret);

    const hospital = await Hospital.create({
      name,
      networkId,
      location,
      contactEmail,
      pharmacistName,
      apiKeyHash,
      apiKeyPrefix,
      webhookSecretEncrypted,
    });

    await logAudit({
      action: "hospital_registered",
      entityType: "Hospital",
      entityId: hospital._id,
      actor: contactEmail,
      details: { name, networkId },
    });

    const hospitalSafe = hospital.toObject();
    delete hospitalSafe.apiKeyHash;
    delete hospitalSafe.webhookSecretEncrypted;

    // SECURITY: the raw API key and webhook secret are returned exactly once,
    // here, at registration. They are never stored in plaintext and cannot be
    // retrieved again — only rotated via a future "regenerate" endpoint.
    res.status(201).json({
      hospital: hospitalSafe,
      apiKey: rawApiKey,
      webhookSecret: rawWebhookSecret,
      warning: "Store these securely now. Neither can be retrieved again — only rotated.",
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function listHospitals(req, res) {
  try {
    const { networkId } = req.query;
    const filter = networkId ? { networkId } : {};
    const hospitals = await Hospital.find(filter).select("-apiKeyHash -webhookSecretEncrypted");
    res.json({ hospitals });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function getHospital(req, res) {
  try {
    const hospital = await Hospital.findById(req.params.id).select("-apiKeyHash -webhookSecretEncrypted");
    if (!hospital) return res.status(404).json({ error: "Hospital not found" });
    res.json({ hospital });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
