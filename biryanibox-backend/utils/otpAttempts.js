// Failed-OTP budget per email address (audit A-02).
//
// A 6-digit code has only 1,000,000 possibilities, so the verify routes need a
// cap or the code can be guessed. Counts live in sharedState so the cap holds
// across every API instance — five wrong codes inside fifteen minutes lock the
// address for fifteen minutes. See utils/attemptLimiter.js for the degraded
// process-local behaviour when the shared store is unreachable.
//
// All three functions are async.
const { createAttemptLimiter } = require('./attemptLimiter');

module.exports = createAttemptLimiter({
  name: 'otp',
  maxFailures: 5,
  lockMs: 15 * 60 * 1000,
  windowMs: 15 * 60 * 1000,
});
