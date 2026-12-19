import { afterEach, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import models from '../../src/models/index.js';
import { cleanTestUsers, connectTestDatabase } from '../integration/test-database.mjs';

afterEach(() => {
  vi.restoreAllMocks();
});

const uri = 'mongodb+srv://fixture:fixture@cluster.example.test/opspulse_test';
const role = { role: 'readWrite', db: 'opspulse_test' };

it('rejects an incorrect database and authentication source before connecting', async () => {
  const connect = vi.spyOn(mongoose.mongo.MongoClient.prototype, 'connect');
  for (const target of [
    uri.replace('/opspulse_test', '/opspulse'),
    uri + '?authSource=opspulse',
    uri + '?dbName=other',
  ]) {
    await expect(connectTestDatabase(target)).rejects.toThrow('Use a password-authenticated URI');
  }
  expect(connect).not.toHaveBeenCalled();
});

it('verifies the actual test role before allowing model initialization', async () => {
  const prototype = mongoose.mongo.MongoClient.prototype;
  vi.spyOn(prototype, 'connect').mockResolvedValue();
  const close = vi.spyOn(prototype, 'close').mockResolvedValue();
  const command = vi.fn();
  vi.spyOn(prototype, 'db').mockReturnValue({ databaseName: 'opspulse_test', command });
  const attach = vi.spyOn(mongoose.connection, 'setClient').mockImplementation(() => {});
  for (const model of Object.values(models)) vi.spyOn(model, 'init').mockResolvedValue();
  const authenticatedUsers = [{ user: 'fixture-identity', db: 'admin' }];
  for (const roles of [
    [],
    [{ ...role, db: 'opspulse' }],
    [role, { role: 'readAnyDatabase', db: 'admin' }],
  ]) {
    command.mockResolvedValue({
      ok: 1,
      authInfo: { authenticatedUsers, authenticatedUserRoles: roles },
    });
    const failure = await connectTestDatabase(uri).catch((error) => error.message);
    expect(failure).toContain('exactly readWrite on opspulse_test');
    expect(failure).toContain(
      JSON.stringify({
        database: 'opspulse_test',
        roleCount: roles.length,
        roles,
        userCount: 1,
      }),
    );
    expect(failure).not.toContain('fixture-identity');
  }
  expect(close).toHaveBeenCalledTimes(3);
  command.mockResolvedValue({ ok: 1 });
  await expect(connectTestDatabase(uri)).rejects.toThrow(
    '"roleCount":null,"roles":null,"userCount":null',
  );
  command.mockResolvedValue({
    ok: 1,
    authInfo: { authenticatedUsers: [], authenticatedUserRoles: [role] },
  });
  await expect(connectTestDatabase(uri)).rejects.toThrow('"userCount":0');
  expect(attach).not.toHaveBeenCalled();
  expect(models.User.init).not.toHaveBeenCalled();
  command.mockResolvedValue({
    ok: 1,
    authInfo: { authenticatedUsers, authenticatedUserRoles: [role] },
  });
  await connectTestDatabase(uri);
  expect(command).toHaveBeenCalledWith({ connectionStatus: 1 });
  expect(attach).toHaveBeenCalledOnce();
  for (const model of Object.values(models)) expect(model.init).toHaveBeenCalledOnce();
});

it('limits teardown to the acknowledged user and recorded services even after partial setup', async ({
  onTestFinished,
}) => {
  const user = {
    _id: new mongoose.Types.ObjectId(),
    email: 'fixture@example.test',
    services: [new mongoose.Types.ObjectId()],
  };
  const session = {};
  const transaction = vi
    .spyOn(mongoose.connection, 'transaction')
    .mockImplementation((work) => work(session));
  const identity = { _id: user._id, email: user.email };
  const lookup = vi.spyOn(models.User, 'exists').mockReturnValue({ session: async () => identity });
  const remove = vi.spyOn(models.User, 'deleteOne').mockResolvedValue({});
  for (const model of [models.Check, models.Incident, models.Service])
    vi.spyOn(model, 'deleteMany').mockResolvedValue({});
  await cleanTestUsers([]);
  await expect(cleanTestUsers([user])).rejects.toThrow('Unexpected database');
  expect(transaction).not.toHaveBeenCalled();
  mongoose.connection.name = 'opspulse_test';
  onTestFinished(() => {
    delete mongoose.connection.name;
  });
  await cleanTestUsers([user]);
  expect(lookup).toHaveBeenCalledWith(identity);
  for (const model of [models.Check, models.Incident]) {
    expect(model.deleteMany).toHaveBeenCalledWith(
      { owner: user._id, service: { $in: user.services } },
      { session },
    );
  }
  expect(models.Service.deleteMany).toHaveBeenCalledWith(
    { owner: user._id, _id: { $in: user.services } },
    { session },
  );
  expect(remove).toHaveBeenCalledWith(identity, { session });
  lookup.mockReturnValue({ session: async () => null });
  await expect(cleanTestUsers([user])).rejects.toThrow('Test user identity changed');
  expect(remove).toHaveBeenCalledOnce();
});
