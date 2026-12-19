const express = require('express');
const health = require('./routes/health');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
app.use('/api/health', health);
app.use('/api', require('./routes/api'));
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(require('node:path').join(__dirname, '../public')));
}
app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
app.use(require('./middleware/errors'));
module.exports = app;
