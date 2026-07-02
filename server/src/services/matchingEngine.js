/**
 * Sentinel Matching Engine.
 *
 * Scores compatibility between a shortage signal and a surplus signal across
 * four weighted dimensions, exactly as described in the deck's "four-layer
 * architecture" slide. Every component is independently inspectable
 * (scoreBreakdown) so a pharmacist reviewing a proposed match can see *why*
 * the engine ranked it the way it did — this matters for clinical trust.
 */

const WEIGHTS = {
  medicineMatch: 0.30,
  expiryWindow: 0.20,
  distance: 0.20,
  urgency: 0.20,
  quantityFit: 0.10,
};

const EARTH_RADIUS_KM = 6371;

function haversineDistanceKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * @param {object} shortage - Signal document (type: 'shortage')
 * @param {object} surplus - Signal document (type: 'surplus')
 * @param {object} shortageHospitalLoc - {lat, lng}
 * @param {object} surplusHospitalLoc - {lat, lng}
 * @returns {{ score: number, breakdown: object, distanceKm: number } | null} null if not viable
 */
export function scoreMatch(shortage, surplus, shortageHospitalLoc, surplusHospitalLoc) {
  // Hard filter: medicine name must match (case-insensitive)
  if (shortage.medicineName.trim().toLowerCase() !== surplus.medicineName.trim().toLowerCase()) {
    return null;
  }

  // Hard filter: surplus must not already be expired
  if (surplus.expiryDate && new Date(surplus.expiryDate) <= new Date()) {
    return null;
  }

  const medicineMatch = 100; // exact match required to reach this point

  // Expiry window score: surplus expiring sooner but still viable scores HIGHER
  // (use it before it's wasted), but anything under 48h is penalized for transfer-logistics risk
  let expiryWindowScore = 50;
  if (surplus.expiryDate) {
    const daysToExpiry = (new Date(surplus.expiryDate) - Date.now()) / (1000 * 60 * 60 * 24);
    if (daysToExpiry < 2) expiryWindowScore = 30;
    else if (daysToExpiry <= 14) expiryWindowScore = 100;
    else if (daysToExpiry <= 45) expiryWindowScore = 75;
    else expiryWindowScore = 50;
  }

  const distanceKm = haversineDistanceKm(shortageHospitalLoc, surplusHospitalLoc);
  // Distance score decays smoothly; 0km = 100, 100km = ~37, 200km+ approaches 0
  const distanceScore = Math.max(0, 100 * Math.exp(-distanceKm / 80));

  // Urgency score comes directly from the NLP urgency scorer (0-10 -> 0-100)
  const urgencyScore = ((shortage.urgencyScore ?? 5) / 10) * 100;

  // Quantity fit: how well surplus quantity covers the shortage need
  const ratio = surplus.quantity / shortage.quantity;
  let quantityFitScore;
  if (ratio < 0.5) quantityFitScore = 40; // covers less than half the need
  else if (ratio < 1) quantityFitScore = 75; // partial but substantial
  else if (ratio <= 2) quantityFitScore = 100; // covers fully without excessive waste
  else quantityFitScore = 60; // far more surplus than needed

  const score =
    medicineMatch * WEIGHTS.medicineMatch +
    expiryWindowScore * WEIGHTS.expiryWindow +
    distanceScore * WEIGHTS.distance +
    urgencyScore * WEIGHTS.urgency +
    quantityFitScore * WEIGHTS.quantityFit;

  return {
    score: Number(score.toFixed(1)),
    breakdown: {
      medicineMatch,
      expiryWindowScore,
      distanceScore: Number(distanceScore.toFixed(1)),
      urgencyScore: Number(urgencyScore.toFixed(1)),
      quantityFitScore,
    },
    distanceKm: Number(distanceKm.toFixed(1)),
  };
}

/**
 * Given one shortage signal and a list of candidate surplus signals (with their
 * hospital locations attached), returns all viable matches ranked best-first.
 */
export function findBestMatches(shortage, shortageHospitalLoc, surplusCandidates) {
  const results = [];

  for (const { surplus, hospitalLoc } of surplusCandidates) {
    const result = scoreMatch(shortage, surplus, shortageHospitalLoc, hospitalLoc);
    if (result) {
      results.push({ surplus, ...result });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}
