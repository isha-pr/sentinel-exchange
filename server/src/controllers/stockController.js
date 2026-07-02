import StockSnapshot from "../models/StockSnapshot.js";
import { forecastStockout } from "../services/forecastingService.js";

export async function recordSnapshot(req, res) {
  try {
    const { hospitalId, medicineName, date, unitsOnHand, unitsConsumed } = req.body;
    if (!hospitalId || !medicineName || !date || unitsOnHand == null || unitsConsumed == null) {
      return res.status(400).json({ error: "hospitalId, medicineName, date, unitsOnHand, unitsConsumed are required" });
    }

    const snapshot = await StockSnapshot.create({
      hospital: hospitalId,
      medicineName,
      date,
      unitsOnHand,
      unitsConsumed,
    });

    res.status(201).json({ snapshot });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

export async function getForecast(req, res) {
  try {
    const { hospitalId, medicineName } = req.query;
    if (!hospitalId || !medicineName) {
      return res.status(400).json({ error: "hospitalId and medicineName query params are required" });
    }

    const history = await StockSnapshot.find({ hospital: hospitalId, medicineName })
      .sort({ date: 1 })
      .limit(60);

    if (history.length < 3) {
      return res.json({ forecast: null, message: "Not enough history yet — need at least 3 stock snapshots." });
    }

    const forecast = forecastStockout(history);
    res.json({ forecast, historyPoints: history.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
