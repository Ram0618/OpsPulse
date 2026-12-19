import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import app from '../../src/app.js';
import models from '../../src/models/index.js';

const { User, Service } = models;
const credentials = { email: 'tester@example.test', password: 'test-password' };

beforeEach(() => vi.stubEnv('JWT_SECRET', 'a'.repeat(40)));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it('hashes passwords, signs in and handles duplicates and wrong passwords', async () => {
  let stored;
  vi.spyOn(User, 'create').mockImplementation(async (user) => {
    if (stored) throw Object.assign(Error(), { code: 11000 });
    stored = { ...user, _id: new Types.ObjectId() };
    return stored;
  });
  vi.spyOn(User, 'findOne').mockImplementation(() => ({ select: async () => stored }));
  const post = (route, body) =>
    request(app)
      .post('/api/auth/' + route)
      .send(body);
  await post('register', credentials).expect(201);
  expect(stored.passwordHash).not.toBe(credentials.password);
  await post('register', credentials).expect(409);
  await post('login', { ...credentials, password: 'wrong-password' }).expect(401);
  const login = await post('login', credentials).expect(200);
  expect(login.body.data.token).toBeTruthy();
});

it('checks the authenticated owner for service access and rejects invalid writes', async () => {
  const owner = new Types.ObjectId();
  const stranger = new Types.ObjectId();
  const id = new Types.ObjectId().toString();
  vi.spyOn(User, 'create')
    .mockResolvedValueOnce({ _id: owner })
    .mockResolvedValueOnce({ _id: stranger });
  const register = async (email) =>
    (
      await request(app)
        .post('/api/auth/register')
        .send({ ...credentials, email })
        .expect(201)
    ).body.data.token;
  const token = await register(credentials.email);
  const other = await register('other@example.test');
  const fields = { name: 'Status', url: 'https://example.com' };
  const create = vi
    .spyOn(Service, 'create')
    .mockImplementation(async (doc) => ({ ...doc, _id: id }));
  const path = '/api/services';
  await request(app).get(path).expect(401);
  await request(app)
    .post(path)
    .set('Authorization', 'Bearer ' + token)
    .send({ ...fields, url: 'https://user:fixture@example.test' })
    .expect(400);
  await request(app)
    .post(path)
    .set('Authorization', 'Bearer ' + token)
    .send({ ...fields, owner: stranger })
    .expect(400);
  await request(app)
    .post(path)
    .set('Authorization', 'Bearer ' + token)
    .send(fields)
    .expect(201);
  expect(create).toHaveBeenCalledWith({ ...fields, owner: owner.toString() });
  const find = vi
    .spyOn(Service, 'findOne')
    .mockImplementation(async (filter) =>
      filter.owner === owner.toString() && filter._id === id ? fields : null,
    );
  await request(app)
    .get(path + '/' + id)
    .set('Authorization', 'Bearer ' + token)
    .expect(200);
  await request(app)
    .get(path + '/' + id)
    .set('Authorization', 'Bearer ' + other)
    .expect(404);
  await request(app)
    .get(path + '/' + id + '/checks')
    .set('Authorization', 'Bearer ' + other)
    .expect(404);
  await request(app)
    .get(path + '/' + id + '/checks?page=0')
    .set('Authorization', 'Bearer ' + token)
    .expect(400);
  expect(find).toHaveBeenLastCalledWith({ _id: id, owner: stranger.toString() });
  vi.spyOn(Service, 'findOneAndUpdate').mockResolvedValue(null);
  await request(app)
    .patch(path + '/' + id)
    .set('Authorization', 'Bearer ' + other)
    .send({ name: 'New' })
    .expect(404);
  expect(Service.findOneAndUpdate.mock.calls[0][0]).toEqual({
    _id: id,
    owner: stranger.toString(),
  });
  expect(Service.findOneAndUpdate.mock.calls[0][2]).toEqual({
    returnDocument: 'after',
    runValidators: true,
  });
  const before = Date.now();
  Service.findOneAndUpdate.mockResolvedValueOnce(fields);
  await request(app)
    .patch(path + '/' + id)
    .set('Authorization', 'Bearer ' + token)
    .send({ intervalSeconds: 120 })
    .expect(200);
  const scheduled = Service.findOneAndUpdate.mock.lastCall[1].$set;
  expect(scheduled.intervalSeconds).toBe(120);
  expect(+scheduled.nextDue).toBeGreaterThanOrEqual(before + 120000);
  expect(+scheduled.nextDue).toBeLessThanOrEqual(Date.now() + 120000);
  const session = {};
  vi.spyOn(mongoose.connection, 'transaction').mockImplementation((callback) => callback(session));
  const closeIncident = vi.spyOn(models.Incident, 'updateOne').mockResolvedValue({});
  const replaceUrl = (identity) =>
    request(app)
      .patch(path + '/' + id)
      .set('Authorization', 'Bearer ' + identity)
      .send({ url: 'https://replacement.example.test' });
  await request(app)
    .patch(path + '/' + id)
    .set('Authorization', 'Bearer ' + token)
    .send({ url: 'ftp://example.test' })
    .expect(400);
  await replaceUrl(other).expect(404);
  expect(closeIncident).not.toHaveBeenCalled();
  Service.findOneAndUpdate.mockResolvedValueOnce(fields);
  await replaceUrl(token).expect(200);
  expect(closeIncident).toHaveBeenCalledWith(
    { owner: owner.toString(), service: id, resolvedAt: null },
    { $set: { resolvedAt: expect.any(Date), closureReason: 'Endpoint changed' } },
    { session },
  );
  expect(Service.findOneAndUpdate.mock.lastCall[1]).toMatchObject({
    $inc: { endpointRevision: 1 },
    $set: { nextDue: expect.any(Date) },
  });
  const remove = vi
    .spyOn(Service, 'findOneAndDelete')
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(fields);
  const checks = vi.spyOn(models.Check, 'deleteMany').mockResolvedValue({});
  const incidents = vi.spyOn(models.Incident, 'deleteMany').mockResolvedValue({});
  await request(app)
    .delete(path + '/' + id)
    .set('Authorization', 'Bearer ' + other)
    .expect(404);
  expect(remove).toHaveBeenCalledWith({ owner: stranger.toString(), _id: id }, { session });
  expect(checks).not.toHaveBeenCalled();
  expect(incidents).not.toHaveBeenCalled();
  await request(app)
    .delete(path + '/' + id)
    .set('Authorization', 'Bearer ' + token)
    .expect(204);
  expect(checks).toHaveBeenCalledWith({ owner: owner.toString(), service: id }, { session });
  expect(incidents).toHaveBeenCalledWith({ owner: owner.toString(), service: id }, { session });
  await request(app)
    .get(path + '/bad-id')
    .set('Authorization', 'Bearer ' + token)
    .expect(400);
});
