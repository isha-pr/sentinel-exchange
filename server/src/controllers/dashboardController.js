import Signal from "../models/Signal.js";
import Match from "../models/Match.js";
import Transfer from "../models/Transfer.js";
import Hospital from "../models/Hospital.js";
import AuditLog from "../models/AuditLog.js";
import { verifyChain } from "../services/auditService.js";

export async function getDashboardSummary(req, res) {
  try {
    const [openShortages, openSurplus, pendingMatches, completedTransfers, totalHospitals] = await Promise.all([
      Signal.countDocuments({ type: "shortage", status: { $in: ["open", "matched"] } }),
      Signal.countDocuments({ type: "surplus", status: { $in: ["open", "matched"] } }),
      Match.countDocuments({ status: { $in: ["proposed", "pharmacist_review"] } }),
      Transfer.countDocuments(),
      Hospital.countDocuments({ active: true }),
    ]);

    const transfers = await Transfer.find().lean();
    const unitsRedirected = transfers.reduce((sum, t) => sum + t.quantity, 0);

    const criticalShortages = await Signal.find({
      type: "shortage",
      status: { $in: ["open", "matched"] },
      urgencyLabel: "critical",
    })
      .populate("hospital", "name")
      .sort({ urgencyScore: -1 })
      .limit(10);

    const anomalousMatches = await Match.find({ anomalyScore: { $gt: 0 } })
      .populate("hospitalA", "name")
      .populate("hospitalB", "name")
      .sort({ anomalyScore: -1 })
      .limit(10);

    res.json({
      summary: {
        openShortages,
        openSurplus,
        pendingMatches,
        completedTransfers,
        totalHospitals,
        unitsRedirected,
      },
      criticalShortages,
      anomalousMatches,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function getAuditTrail(req, res) {
  try {
    const { entityType, entityId, limit = 100 } = req.query;
    const filter = {};
    if (entityType) filter.entityType = entityType;
    if (entityId) filter.entityId = entityId;

    const entries = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(Number(limit));
    const chainStatus = await verifyChain();

    res.json({ entries, chainStatus });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
