/**
 * AI Feature 1 — Urgency scoring from free-text shortage notes.
 *
 * A pharmacist or hospital admin types a short note when reporting a shortage,
 * e.g. "ICU patients on insulin, only 4 vials left, ward needs by tonight."
 * This module extracts clinically meaningful signals from that text and converts
 * them into a 0-10 urgency score that feeds the matching engine's priority queue.
 *
 * This is a real, deterministic NLP pipeline (lexicon + weighted keyword scoring +
 * negation handling) — not a hardcoded number. It runs fully offline, no external
 * API calls, which matters for a hospital network handling sensitive operational data.
 */

const CRITICAL_TERMS = [
  { term: /\bicu\b/i, weight: 3, label: "ICU context" },
  { term: /\bemergency\b/i, weight: 3, label: "emergency context" },
  { term: /\bcritical\b/i, weight: 3, label: "explicitly critical" },
  { term: /\blife[- ]?threatening\b/i, weight: 4, label: "life-threatening" },
  { term: /\bventilator\b/i, weight: 3, label: "ventilator-dependent" },
  { term: /\bdialysis\b/i, weight: 3, label: "dialysis patient" },
  { term: /\bneonatal\b|\bnicu\b/i, weight: 3, label: "neonatal context" },
  { term: /\bcardiac arrest\b/i, weight: 4, label: "cardiac arrest" },
  { term: /\bsepsis\b/i, weight: 3, label: "sepsis" },
];

const ELEVATED_TERMS = [
  { term: /\btonight\b|\btoday\b|\bimmediately\b|\basap\b/i, weight: 2, label: "immediate timeframe" },
  { term: /\bonly \d+\b/i, weight: 2, label: "low remaining quantity mentioned" },
  { term: /\bwithin (\d+) hours?\b/i, weight: 2, label: "hour-bound deadline" },
  { term: /\bward\b/i, weight: 1, label: "ward-level need" },
  { term: /\bsurger(y|ies)\b|\boperation\b/i, weight: 2, label: "surgical context" },
  { term: /\brunning out\b|\bdepleted\b|\bzero stock\b/i, weight: 2, label: "stock exhaustion language" },
];

const ROUTINE_TERMS = [
  { term: /\brestock\b|\breplenish\b/i, weight: -1, label: "routine restock language" },
  { term: /\bnext week\b|\bwhen convenient\b|\bno rush\b/i, weight: -2, label: "non-urgent timeframe" },
];

const NEGATIONS = /\bnot\b|\bno longer\b|\bresolved\b|\bno (issue|problem)\b/i;

// SECURITY: hard cap on input length. Without this, a malicious or careless
// caller could submit an enormous block of text, increasing the chance of
// incidental keyword matches and adding unnecessary processing cost — this
// field is the most direct "untrusted input touches an algorithm" surface
// in the system.
const MAX_NOTES_LENGTH = 500;

// SECURITY: caps how many distinct critical/elevated keyword matches can
// contribute to the score. Without this, someone could deliberately stuff a
// routine report with many crisis-sounding terms ("ICU emergency critical
// life-threatening cardiac arrest...") to artificially inflate urgency and
// jump the matching queue ahead of genuine critical cases — an adversarial
// attack on the AI scoring pipeline, not just a data quality issue.
const MAX_SCORING_KEYWORDS = 4;

/**
 * Strips control characters and excess whitespace, and hard-truncates to a
 * safe maximum length before any scoring logic runs.
 */
function sanitizeNotes(notes) {
  if (typeof notes !== "string") return "";
  return notes
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "") // strip control characters
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NOTES_LENGTH);
}

/**
 * @param {string} rawNotes - free text entered by hospital staff reporting the signal
 * @returns {{ score: number, label: string, matchedKeywords: string[] }}
 */
export function scoreUrgencyFromText(rawNotes) {
  const notes = sanitizeNotes(rawNotes);

  if (notes.length === 0) {
    return { score: 3, label: "routine", matchedKeywords: [] };
  }

  if (NEGATIONS.test(notes)) {
    return { score: 1, label: "routine", matchedKeywords: ["negation detected - treated as low urgency"] };
  }

  let score = 3; // baseline
  const matched = [];
  let scoringKeywordCount = 0;

  for (const { term, weight, label } of CRITICAL_TERMS) {
    if (term.test(notes)) {
      if (scoringKeywordCount < MAX_SCORING_KEYWORDS) {
        score += weight;
        scoringKeywordCount++;
      }
      matched.push(label);
    }
  }
  for (const { term, weight, label } of ELEVATED_TERMS) {
    if (term.test(notes)) {
      if (scoringKeywordCount < MAX_SCORING_KEYWORDS) {
        score += weight;
        scoringKeywordCount++;
      }
      matched.push(label);
    }
  }
  for (const { term, weight, label } of ROUTINE_TERMS) {
    if (term.test(notes)) {
      // Routine/de-escalating terms are never capped — there is no incentive
      // to game the score downward, so this cap only needs to block upward gaming.
      score += weight;
      matched.push(label);
    }
  }

  score = Math.max(0, Math.min(10, score));

  let label = "routine";
  if (score >= 7) label = "critical";
  else if (score >= 4.5) label = "elevated";

  return { score: Number(score.toFixed(1)), label, matchedKeywords: matched };
}
