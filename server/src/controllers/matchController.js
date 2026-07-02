import { v4 as uuidv4 } from "uuid";
import Match from "../models/Match.js";
import Signal from "../models/Signal.js";
import Transfer from "../models/Transfer.js";
import Hospital from "../models/Hospital.js";
import { logAudit } from "../services/auditService.js";

export async function listMatches(req, res) {
  try {
    const { status, hospitalId } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (hospitalId) filter.$or = [{ hospitalA: hospitalId }, { hospitalB: hospitalId }];

    const matches = await Match.find(filter)
      .populate("shortageSignal")
      .populate("surplusSignal")
      .populate("hospitalA", "name location")
      .populate("hospitalB", "name location")
      .sort({ score: -1, createdAt: -1 });

    res.json({ matches });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function getMatch(req, res) {
  try {
    const match = await Match.findById(req.params.id)
      .populate("shortageSignal")
      .populate("surplusSignal")
      .populate("hospitalA")
      .populate("hospitalB");
    if (!match) return res.status(404).json({ error: "Match not found" });
    res.json({ match });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// Pharmacist independently confirms lot number + expiry before a transfer is allowed
export async function verifyMatch(req, res) {
  try {
    const { pharmacistName, confirmedLotNumber, confirmedExpiryDate } = req.body;
    if (!pharmacistName || !confirmedLotNumber || !confirmedExpiryDate) {
      return res.status(400).json({ error: "pharmacistName, confirmedLotNumber, and confirmedExpiryDate are required" });
    }

    const match = await Match.findById(req.params.id).populate("surplusSignal");
    if (!match) return res.status(404).json({ error: "Match not found" });
    if (match.status !== "proposed") {
      return res.status(409).json({ error: `Match is already in status '${match.status}', cannot verify` });
    }

    const surplus = match.surplusSignal;
    const lotMatches = surplus.lotNumber === confirmedLotNumber;
    const expiryMatches = surplus.expiryDate
      ? new Date(surplus.expiryDate).toDateString() === new Date(confirmedExpiryDate).toDateString()
      : true;

    if (!lotMatches || !expiryMatches) {
      match.status = "rejected";
      await match.save();
      await logAudit({
        action: "match_rejected_verification_mismatch",
        entityType: "Match",
        entityId: match._id,
        actor: pharmacistName,
        details: { lotMatches, expiryMatches },
      });
      return res.status(409).json({
        error: "Lot number or expiry date does not match the signal record. Match rejected for safety.",
        lotMatches,
        expiryMatches,
      });
    }

    match.status = "verified";
    await match.save();

    await logAudit({
      action: "match_verified",
      entityType: "Match",
      entityId: match._id,
      actor: pharmacistName,
      details: { confirmedLotNumber, confirmedExpiryDate },
    });

    res.json({ match, message: "Match verified. Ready for transfer execution." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function rejectMatch(req, res) {
  try {
    const { pharmacistName, reason } = req.body;
    const match = await Match.findById(req.params.id);
    if (!match) return res.status(404).json({ error: "Match not found" });

    match.status = "rejected";
    await match.save();

    await logAudit({
      action: "match_rejected_by_pharmacist",
      entityType: "Match",
      entityId: match._id,
      actor: pharmacistName || "unknown",
      details: { reason: reason || "not specified" },
    });

    res.json({ match });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function executeTransfer(req, res) {
  try {
    const { pharmacistName } = req.body;
    const match = await Match.findById(req.params.id)
      .populate("surplusSignal")
      .populate("shortageSignal")
      .populate("hospitalA")
      .populate("hospitalB");

    if (!match) return res.status(404).json({ error: "Match not found" });
    if (match.status !== "verified") {
      return res.status(409).json({ error: "Match must be verified before transfer execution" });
    }

    const transferReference = `TXN-${uuidv4().split("-")[0].toUpperCase()}`;

    const transfer = await Transfer.create({
      match: match._id,
      fromHospital: match.hospitalB._id, // surplus hospital sends
      toHospital: match.hospitalA._id, // shortage hospital receives
      medicineName: match.surplusSignal.medicineName,
      quantity: Math.min(match.surplusSignal.quantity, match.shortageSignal.quantity),
      lotNumber: match.surplusSignal.lotNumber,
      expiryDate: match.surplusSignal.expiryDate,
      verifiedByPharmacist: pharmacistName || match.hospitalB.pharmacistName,
      verifiedAt: new Date(),
      transferReference,
    });

    match.status = "transferred";
    await match.save();

    await Signal.findByIdAndUpdate(match.shortageSignal._id, { status: "fulfilled" });
    await Signal.findByIdAndUpdate(match.surplusSignal._id, { status: "fulfilled" });

    await logAudit({
      action: "transfer_executed",
      entityType: "Transfer",
      entityId: transfer._id,
      actor: pharmacistName || match.hospitalB.pharmacistName,
      details: { transferReference, quantity: transfer.quantity, medicineName: transfer.medicineName },
    });

    res.status(201).json({ transfer, message: "Transfer executed and recorded in audit trail." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
