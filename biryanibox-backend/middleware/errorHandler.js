// Central error handler. The datastore is Postgres via Prisma, so the mapping
// below speaks Prisma codes — the old Mongoose branches (CastError, 11000,
// ValidationError) could never fire again (audit A-08).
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

  res.status(statusCode).json({
    success: false,
    message,
  });
};

module.exports = errorHandler;
