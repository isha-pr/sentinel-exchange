/**
 * AI Feature 3 — Anomaly detection on proposed matches.
 *
 * Flags matches that deviate from expected patterns using a rule-based statistical
 * approach (z-score thresholds + domain heuristics), the same family of technique
 * used in real fraud-detection systems before deep learning is layered on top.
 * Catches the failure modes a hospital compliance officer actually cares about:
 * unusually large transfer volumes between two hospitals, transfers very close to
 * expiry (clearing-house dumping), repeated pairing of the same two hospitals in a
 * short window (possible kickback pattern), and quantity mismatches.
 */

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * @param {object} params
 * @param {object} params.match - candidate match {quantity, expiryDate}
 * @param {object[]} params.recentMatchesBetweenSameHospitals - match history for this hospital pair
 * @param {number} params.networkAverageQuantity - avg transfer quantity across the network for this medicine
 * @param {number} params.networkStdDevQuantity - std dev of transfer quantity for this medicine
 * @returns {{ flags: string[], anomalyScore: number }}
 */
export function detectAnomalies({ match, recentMatchesBetweenSameHospitals = [], networkAverageQuantity, networkStdDevQuantity }) {
  const flags = [];
  let anomalyScore = 0;

  // 1. Quantity z-score check
  if (networkAverageQuantity && networkStdDevQuantity && networkStdDevQuantity > 0) {
    const z = (match.quantity - networkAverageQuantity) / networkStdDevQuantity;
    if (Math.abs(z) > 2.5) {
      flags.push(`Quantity is ${z > 0 ? "unusually high" : "unusually low"} (z-score ${z.toFixed(2)}) vs network average for this medicine`);
      anomalyScore += Math.min(3, Math.abs(z) - 2);
    }
  }

  // 2. Near-expiry dumping pattern
  if (match.expiryDate) {
    const daysToExpiry = (new Date(match.expiryDate).getTime() - Date.now()) / MS_PER_DAY;
    if (daysToExpiry < 3) {
      flags.push(`Medicine expires in ${Math.max(0, Math.round(daysToExpiry))} day(s) — high risk of unusable stock reaching recipient`);
      anomalyScore += 2;
    }
  }

  // 3. Repeated pairing frequency (possible preferential routing / kickback pattern)
  const thirtyDaysAgo = Date.now() - 30 * MS_PER_DAY;
  const recentCount = recentMatchesBetweenSameHospitals.filter(
    (m) => new Date(m.createdAt).getTime() > thirtyDaysAgo
  ).length;
  if (recentCount >= 5) {
    flags.push(`${recentCount} matches between this same hospital pair in the last 30 days — review for routing bias`);
    anomalyScore += 1.5;
  }

  // 4. Round-number heuristic (large suspiciously round quantities sometimes indicate fabricated entries)
  if (match.quantity >= 100 && match.quantity % 100 === 0) {
    flags.push("Quantity is a suspiciously round number for a real-time clinical exchange");
    anomalyScore += 0.5;
  }

  return { flags, anomalyScore: Number(anomalyScore.toFixed(2)) };
}
