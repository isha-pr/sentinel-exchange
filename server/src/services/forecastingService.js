/**
 * AI Feature 2 — Predictive stockout forecasting.
 *
 * Given a hospital's last N days of stock snapshots for a medicine, fits a simple
 * linear regression on unitsOnHand over time and extrapolates forward to predict
 * the day the stock will hit zero. This is real least-squares regression — not a
 * lookup table — and it directly extends what the Sentinel Exchange deck calls
 * "Phase 3: ML-based predictive shortage forecasting", except it ships in the MVP.
 *
 * Why linear regression and not a heavier model: with 14-30 daily points per
 * hospital-medicine pair, a heavier model (ARIMA, LSTM) overfits noise. Linear
 * regression on recent consumption trend is the textbook-correct choice for
 * short-horizon inventory depletion forecasting, and it is fully explainable to
 * a hospital administrator (slope = average daily consumption rate).
 */

/**
 * @param {{date: Date, unitsOnHand: number}[]} snapshots - chronological stock history
 * @returns {{ predictedStockoutDays: number|null, confidence: 'low'|'medium'|'high', dailyBurnRate: number }}
 */
export function forecastStockout(snapshots) {
  if (!snapshots || snapshots.length < 3) {
    return { predictedStockoutDays: null, confidence: "low", dailyBurnRate: null, reason: "insufficient history" };
  }

  const sorted = [...snapshots].sort((a, b) => new Date(a.date) - new Date(b.date));
  const t0 = new Date(sorted[0].date).getTime();

  // x = days since first observation, y = units on hand
  const points = sorted.map((s) => ({
    x: (new Date(s.date).getTime() - t0) / (1000 * 60 * 60 * 24),
    y: s.unitsOnHand,
  }));

  const n = points.length;
  const sumX = points.reduce((acc, p) => acc + p.x, 0);
  const sumY = points.reduce((acc, p) => acc + p.y, 0);
  const sumXY = points.reduce((acc, p) => acc + p.x * p.y, 0);
  const sumXX = points.reduce((acc, p) => acc + p.x * p.x, 0);

  const denominator = n * sumXX - sumX * sumX;
  if (denominator === 0) {
    return { predictedStockoutDays: null, confidence: "low", dailyBurnRate: 0, reason: "flat history, cannot fit trend" };
  }

  const slope = (n * sumXY - sumX * sumY) / denominator; // units/day, negative = depleting
  const intercept = (sumY - slope * sumX) / n;

  const dailyBurnRate = Math.max(0, -slope);

  if (slope >= -0.01) {
    // Stock is flat or growing — no imminent stockout from trend
    return { predictedStockoutDays: null, confidence: "medium", dailyBurnRate: 0, reason: "stock stable or increasing" };
  }

  const lastX = points[points.length - 1].x;
  const lastY = points[points.length - 1].y;

  // Solve for x where y = 0, relative to the last observed day
  const daysFromLastPointToZero = lastY / dailyBurnRate;

  // Confidence based on how well the line fits (R^2) and how much history we have
  const meanY = sumY / n;
  const ssTot = points.reduce((acc, p) => acc + (p.y - meanY) ** 2, 0);
  const ssRes = points.reduce((acc, p) => acc + (p.y - (slope * p.x + intercept)) ** 2, 0);
  const rSquared = ssTot === 0 ? 0 : 1 - ssRes / ssTot;

  let confidence = "low";
  if (rSquared > 0.85 && n >= 10) confidence = "high";
  else if (rSquared > 0.6 && n >= 5) confidence = "medium";

  return {
    predictedStockoutDays: Math.max(0, Math.round(daysFromLastPointToZero)),
    confidence,
    dailyBurnRate: Number(dailyBurnRate.toFixed(2)),
    rSquared: Number(rSquared.toFixed(3)),
  };
}
