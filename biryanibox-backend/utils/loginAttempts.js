// Failed-login budget per email address.
//
// Lockout state lives in sharedState so every API instance enforces the same
// budget: eight wrong passwords inside fifteen minutes lock the account for
// fifteen minutes, whichever replica the attempts landed on. See
// utils/attemptLimiter.js for the degraded (process-local) behaviour when the
// shared store is unreachable.
//
// All three functions are async.
const { createAttemptLimiter } = require('./attemptLimiter');

module.exports = createAttemptLimiter({
  name: 'login',
  maxFailures: 8,
  lockMs: 15 * 60 * 1000,
  windowMs: 15 * 60 * 1000,
});
