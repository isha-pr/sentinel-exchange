import Hospital from "../models/Hospital.js";
import { verifySecret } from "../services/securityService.js";

/**
 * Verifies the X-API-Key header against the requesting hospital's stored hash.
 * Looks up by the non-secret prefix first (fast indexed lookup), then does a
 * constant-time bcrypt comparison against the full key — never a direct
 * string match against a stored secret.
 *
 * Attaches req.hospital on success so downstream handlers can enforce that a
 * hospital can only act on its own data (see tenant isolation in route handlers).
 */
export async function requireApiKey(req, res, next) {
  try {
    const rawKey = req.header("X-API-Key");
    if (!rawKey || !rawKey.startsWith("sntl_")) {
      return res.status(401).json({ error: "Missing or malformed X-API-Key header" });
    }

    const prefix = rawKey.slice(0, 17);
    const hospital = await Hospital.findOne({ apiKeyPrefix: prefix, active: true });

    if (!hospital) {
      return res.status(401).json({ error: "Invalid API key" });
    }

    const valid = await verifySecret(rawKey, hospital.apiKeyHash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid API key" });
    }

    req.hospital = hospital;
    next();
  } catch (err) {
    res.status(500).json({ error: "Authentication check failed" });
  }
}

/**
 * Enforces that the authenticated hospital matches the hospitalId referenced
 * in the request body/params — prevents Broken Object Level Authorization
 * (BOLA), OWASP API Security's #1 risk: a valid hospital's credentials being
 * used to act on or read another hospital's data by simply changing an ID.
 */
export function requireOwnHospital(getHospitalId) {
  return (req, res, next) => {
    const targetId = getHospitalId(req);
    if (String(req.hospital._id) !== String(targetId)) {
      return res.status(403).json({ error: "Not authorized to act on behalf of this hospital" });
    }
    next();
  };
}
