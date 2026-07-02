import rateLimit from "express-rate-limit";

/**
 * General-purpose limiter for most endpoints: 100 requests per 15 minutes
 * per IP. Generous enough for normal hospital usage, tight enough to blunt
 * basic flooding/scraping attempts.
 */
export const standardLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please slow down and try again shortly." },
});

/**
 * Stricter limiter for signal reporting specifically. Without this, the
 * matching engine itself becomes an attack surface: someone could flood it
 * with fabricated shortage signals to manipulate urgency rankings, crowd out
 * genuine signals, or run up compute costs against the AI scoring pipeline.
 */
export const signalReportLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Signal reporting rate limit exceeded. Maximum 10 signals per minute per IP." },
});

/**
 * Strict limiter on registration and authentication-adjacent endpoints,
 * where the cost of abuse (fake hospital accounts, credential brute-forcing)
 * is highest relative to legitimate traffic volume.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many registration/auth attempts. Please try again later." },
});
