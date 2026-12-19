if (require.main === module) require('dotenv').config({ quiet: true });
const { once } = require('node:events');
const mongoose = require('mongoose');
const connectDatabase = require('./config/database');
const app = require('./app');

class StartupError extends Error {}

async function start() {
  const configuredPort = process.env.PORT ?? '3001';
  const port = Number(configuredPort);
  if (!/^\d+$/.test(configuredPort) || port > 65535)
    throw new StartupError('PORT must be an integer from 0 to 65535.');
  if (!process.env.MONGO_URI)
    throw new StartupError('Set MONGO_URI to the application database URI.');
  if (Buffer.byteLength(process.env.JWT_SECRET || '') < 32)
    throw new StartupError('Set JWT_SECRET to at least 32 bytes.');
  try {
    await connectDatabase(process.env.MONGO_URI);
  } catch (err) {
    if (err.code === 18)
      throw new StartupError('MongoDB authentication failed. Check database credentials.');
    if (err.code === 11000)
      throw new StartupError('MongoDB index initialization found duplicate records.');
    throw new StartupError(
      'MongoDB initialization failed. Check the URI, network access and index permissions.',
    );
  }
  let server, stop;
  let stage = 'HTTP listener';
  try {
    server = app.listen(port);
    await once(server, 'listening');
    stage = 'monitoring scheduler';
    stop = require('./services/monitor').startScheduler();
  } catch (err) {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    throw new StartupError(
      err.code === 'EADDRINUSE' ? 'PORT is already in use.' : 'Could not start the ' + stage + '.',
    );
  }
  console.info(
    'OpsPulse API listening on port %d. MongoDB is ready and monitoring is scheduled.',
    server.address().port,
  );
  let stopping = false;
  async function shutdown() {
    if (stopping) return;
    stopping = true;
    const closed = new Promise((resolve) => server.close(resolve));
    await Promise.all([stop(), closed]);
    await mongoose.disconnect();
  }
  return { server, shutdown };
}

if (require.main === module) {
  start()
    .then(({ shutdown }) => {
      process.once('SIGTERM', shutdown);
      process.once('SIGINT', shutdown);
    })
    .catch((error) => {
      console.error(
        'OpsPulse startup failed.',
        error instanceof StartupError ? error.message : 'Unexpected initialization error.',
      );
      process.exitCode = 1;
    });
}

module.exports = start;
