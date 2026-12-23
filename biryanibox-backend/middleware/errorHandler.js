// Central error handler. The datastore is Postgres via Prisma, so the mapping
// below speaks Prisma codes — the old Mongoose branches (CastError, 11000,
// ValidationError) could never fire again (audit A-08).
const { captureError } = require('../services/monitoring');

const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Server Error';

  if (err.code === 'P2002') {
    // Unique constraint. `meta.target` is the column list (or the index name).
    const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : err.meta?.target;
    statusCode = 409;
    message = target ? `${target} already exists` : 'That record already exists';
  } else if (err.code === 'P2025') {
    statusCode = 404;
    message = 'Resource not found';
  } else if (err.code === 'P2003') {
    // Foreign key violated — the row being referenced does not exist.
    statusCode = 400;
    message = 'A referenced record does not exist';
  }

  // A streamed response cannot be rewritten; hand it back to Express.
  if (res.headersSent) return next(err);

  // 5xx messages can carry database or vendor detail — log the real error and
  // send the client a neutral line (pre-launch checklist: error messages must
  // not expose sensitive information). 4xx messages are deliberate validation
  // copy and stay as written.
  if (statusCode >= 500) {
    console.error(`[Error] ${req.method} ${req.originalUrl}:`, err);
    captureError(err, { method: req.method, path: req.originalUrl, status: statusCode });
  }

  res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 ? 'Something went wrong on our side. Please try again.' : message,
  });
};

module.exports = errorHandler;
