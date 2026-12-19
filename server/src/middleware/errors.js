module.exports = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === 11000) return res.status(409).json({ error: 'Record already exists' });
  if (error.name === 'ZodError' || error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid request' });
  }
  const status = error.status || 500;
  res.status(status).json({ error: status >= 500 ? 'Internal server error' : error.message });
};
