import Signal from "../models/Signal.js";
import Hospital from "../models/Hospital.js";
import StockSnapshot from "../models/StockSnapshot.js";
import Match from "../models/Match.js";
import { scoreUrgencyFromText } from "../services/urgencyNLP.js";
import { forecastStockout } from "../services/forecastingService.js";
import { findBestMatches } from "../services/matchingEngine.js";
import { detectAnomalies } from "../services/anomalyDetection.js";
import { logAudit } from "../services/auditService.js";

export async function reportSignal(req, res) {
  try {
    const { hospitalId, type, medicineName, quantity, unit, lotNumber, expiryDate, notes } = req.body;

    if (!hospitalId || !type || !medicineName || !quantity) {
      return res.status(400).json({ error: "Missing required fields: hospitalId, type, medicineName, quantity" });
    }
    if (!["shortage", "surplus"].includes(type)) {
      return res.status(400).json({ error: "type must be 'shortage' or 'surplus'" });
    }

    const hospital = await Hospital.findById(hospitalId);
    if (!hospital) return res.status(404).json({ error: "Hospital not found" });

    // ---- AI Feature 1: NLP urgency scoring ----
    const urgency = scoreUrgencyFromText(notes || "");

    const signal = await Signal.create({
      hospital: hospitalId,
      type,
      medicineName,
      quantity,
      unit: unit || "units",
      lotNumber,
      expiryDate,
      notes: notes || "",
      urgencyScore: urgency.score,
      urgencyLabel: urgency.label,
      urgencyKeywords: urgency.matchedKeywords,
    });

    // ---- AI Feature 2: Forecasting (only meaningful for shortage signals) ----
    if (type === "shortage") {
      const history = await StockSnapshot.find({ hospital: hospitalId, medicineName })
        .sort({ date: 1 })
        .limit(60);

      if (history.length >= 3) {
        const forecast = forecastStockout(history);
        signal.predictedStockoutDays = forecast.predictedStockoutDays;
        signal.forecastConfidence = forecast.confidence;
        await signal.save();
      }
    }

    await logAudit({
      action: `signal_reported_${type}`,
      entityType: "Signal",
      entityId: signal._id,
      actor: hospital.pharmacistName,
      details: { medicineName, quantity, urgencyLabel: urgency.label },
    });

    // If this is a shortage, immediately search for compatible surplus matches
    let matches = [];
    if (type === "shortage") {
      matches = await runMatchingForShortage(signal, hospital);
    }

    res.status(201).json({ signal, urgency, matches });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

async function runMatchingForShortage(shortageSignal, shortageHospital) {
  const surplusSignals = await Signal.find({
    type: "surplus",
    status: "open",
    medicineName: shortageSignal.medicineName,
  }).populate("hospital");

  const candidates = surplusSignals
    .filter((s) => String(s.hospital._id) !== String(shortageHospital._id))
    .map((s) => ({ surplus: s, hospitalLoc: s.hospital.location }));

  const ranked = findBestMatches(shortageSignal, shortageHospital.location, candidates);

  const created = [];
  for (const result of ranked.slice(0, 5)) {
    // ---- AI Feature 3: Anomaly detection on each proposed match ----
    const allQuantities = surplusSignals.map((s) => s.quantity);
    const avg = allQuantities.reduce((a, b) => a + b, 0) / (allQuantities.length || 1);
    const variance = allQuantities.reduce((a, b) => a + (b - avg) ** 2, 0) / (allQuantities.length || 1);
    const stdDev = Math.sqrt(variance);

    const recentBetweenPair = await Match.find({
      $or: [
        { hospitalA: shortageHospital._id, hospitalB: result.surplus.hospital._id },
        { hospitalA: result.surplus.hospital._id, hospitalB: shortageHospital._id },
      ],
    }).lean();

    const anomalies = detectAnomalies({
      match: { quantity: result.surplus.quantity, expiryDate: result.surplus.expiryDate },
      recentMatchesBetweenSameHospitals: recentBetweenPair,
      networkAverageQuantity: avg,
      networkStdDevQuantity: stdDev,
    });

    const match = await Match.create({
      shortageSignal: shortageSignal._id,
      surplusSignal: result.surplus._id,
      hospitalA: shortageHospital._id,
      hospitalB: result.surplus.hospital._id,
      score: result.score,
      scoreBreakdown: result.breakdown,
      distanceKm: result.distanceKm,
      anomalyFlags: anomalies.flags,
      anomalyScore: anomalies.anomalyScore,
    });

    await logAudit({
      action: "match_proposed",
      entityType: "Match",
      entityId: match._id,
      actor: "sentinel_engine",
      details: { score: result.score, distanceKm: result.distanceKm },
    });

    created.push(match);
  }

  if (created.length > 0) {
    shortageSignal.status = "matched";
    await shortageSignal.save();
  }

  return created;
}

export async function listSignals(req, res) {
  try {
    const { type, status, medicineName, hospitalId } = req.query;
    const filter = {};
    if (type) filter.type = type;
    if (status) filter.status = status;
    if (medicineName) filter.medicineName = new RegExp(medicineName, "i");
    if (hospitalId) filter.hospital = hospitalId;

    const signals = await Signal.find(filter).populate("hospital", "name location").sort({ createdAt: -1 });
    res.json({ signals });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
