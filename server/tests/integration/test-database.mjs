import mongoose from 'mongoose';
import models from '../../src/models/index.js';

const database = 'opspulse_test';

function validateTestUri(uri) {
  const parsed = URL.parse(uri);
  if (
    !parsed ||
    !['mongodb+srv:', 'mongodb:'].includes(parsed.protocol) ||
    parsed.pathname !== '/' + database ||
    !parsed.username ||
    !parsed.password ||
    parsed.hash ||
    [...parsed.searchParams].some(
      ([key, value]) =>
        !['appName', 'retryWrites', 'w', 'authSource'].includes(key) ||
        (key === 'authSource' && value !== 'admin'),
    )
  ) {
    throw Error('Use a password-authenticated URI for /opspulse_test with standard Atlas options.');
  }
}

function safeName(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : '<unavailable>';
}

function verifyTestAccess(dbName, authInfo) {
  const roles = authInfo?.authenticatedUserRoles;
  const users = authInfo?.authenticatedUsers;
  const roleCount = Array.isArray(roles) ? roles.length : null;
  const userCount = Array.isArray(users) ? users.length : null;
  if (
    dbName !== database ||
    userCount !== 1 ||
    roleCount !== 1 ||
    roles[0]?.role !== 'readWrite' ||
    roles[0]?.db !== database
  ) {
    const diagnostic = {
      database: safeName(dbName),
      roleCount,
      roles: Array.isArray(roles)
        ? roles.map((r) => ({ role: safeName(r?.role), db: safeName(r?.db) }))
        : null,
      userCount,
    };
    throw Error(
      'The integration user must have exactly readWrite on opspulse_test. ' +
        JSON.stringify(diagnostic),
    );
  }
}

export async function connectTestDatabase(uri) {
  validateTestUri(uri);
  let client;
  try {
    client = new mongoose.mongo.MongoClient(uri, {
      dbName: database,
      authSource: 'admin',
      serverSelectionTimeoutMS: 8000,
    });
    await client.connect();
  } catch {
    await client?.close();
    throw Error(
      'Test connection failed. Check the test URI, credentials and Atlas network access.',
    );
  }
  try {
    const db = client.db();
    if (db.databaseName !== database) throw Error('Unexpected integration database.');
    const { authInfo } = await db.command({ connectionStatus: 1 });
    verifyTestAccess(db.databaseName, authInfo);
    mongoose.connection.setClient(client);
    await Promise.all(Object.values(models).map((model) => model.init()));
  } catch (error) {
    await client.close();
    throw error;
  }
}

export async function cleanTestUsers(users) {
  if (!users.length) return;
  if (mongoose.connection.name !== database)
    throw Error('Unexpected database during fixture cleanup.');
  await mongoose.connection.transaction(async (session) => {
    for (const { _id, email, services } of users) {
      const identity = { _id, email };
      if (!(await models.User.exists(identity).session(session)))
        throw Error('Test user identity changed.');
      const ids = { $in: services };
      await models.Check.deleteMany({ owner: _id, service: ids }, { session });
      await models.Incident.deleteMany({ owner: _id, service: ids }, { session });
      await models.Service.deleteMany({ owner: _id, _id: ids }, { session });
      await models.User.deleteOne(identity, { session });
    }
  });
}
