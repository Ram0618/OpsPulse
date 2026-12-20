import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import auth from '../../src/services/auth.js';
import { cleanTestUsers, connectTestDatabase } from './test-database.mjs';
import models from '../../src/models/index.js';
import app from '../../src/app.js';
// Spy on the same CommonJS export that the running monitor calls.
const require = createRequire(import.meta.url);
const transport = require('../../src/services/probe');
const monitor = require('../../src/services/monitor');

const uri = process.env.OPSPULSE_TEST_MONGO_URI;
const runId = randomUUID();
const users = [];
async function register(label) {
  const email = label + '-' + runId + '@example.test';
  const response = await request(app)
    .post('/api/auth/register')
    .send({ email, password: randomUUID() })
    .expect(201);
  const token = response.body.data.token;
  const user = { email, _id: auth.verify(token), services: [] };
  users.push(user);
  return { user, authorization: 'Bearer ' + token };
}

describe.skipIf(!uri)('isolated records in opspulse_test', () => {
  beforeAll(async () => {
    vi.stubEnv('JWT_SECRET', randomUUID());
    await connectTestDatabase(uri);
    console.info('Atlas integration run %s', runId);
  }, 30000);
  afterAll(async () => {
    try {
      await cleanTestUsers(users);
    } finally {
      await mongoose.disconnect();
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    }
  }, 30000);
  it('creates native indexes and enforces ownership throughout CRUD and cleanup', async () => {
    for (const model of Object.values(models)) {
      const actual = await model.collection.indexes();
      for (const [key, options] of model.schema.indexes()) {
        expect(actual).toEqual(
          expect.arrayContaining([expect.objectContaining({ key, ...options })]),
        );
      }
    }
    const { user: primaryUser, authorization: owner } = await register('owner');
    const { user: controlUser, authorization: other } = await register('other');
    const base = '/api/services';
    const created = await request(app)
      .post(base)
      .set('Authorization', owner)
      .send({ name: 'Example-' + runId, url: 'https://192.0.2.1/status' })
      .expect(201);
    const record = created.body.data;
    primaryUser.services.push(record._id);
    const path = base + '/' + record._id;
    await request(app).get(path).set('Authorization', other).expect(404);
    await request(app).patch(path).set('Authorization', other).send({ name: 'Other' }).expect(404);
    await request(app).delete(path).set('Authorization', other).expect(404);
    expect(
      (await request(app).get(base).set('Authorization', other).expect(200)).body.data,
    ).toEqual([]);
    await request(app)
      .patch(path)
      .set('Authorization', owner)
      .send({ name: 'Updated' })
      .expect(200);
    expect(
      (await request(app).get(path).set('Authorization', owner).expect(200)).body.data.name,
    ).toBe('Updated');
    const ref = { owner: record.owner, service: record._id };
    const probe = vi.spyOn(transport, 'probe').mockResolvedValue({
      healthy: false,
      httpStatus: 503,
      failureReason: 'HTTP 503',
      latencyMs: 22,
    });
    const failure = await request(app)
      .post(path + '/checks')
      .set('Authorization', owner)
      .expect(201);
    expect(failure.body.data).toMatchObject({
      healthy: false,
      httpStatus: 503,
      failureReason: 'HTTP 503',
    });
    await request(app)
      .post(path + '/checks')
      .set('Authorization', owner)
      .expect(201);
    expect(await models.Incident.countDocuments(ref)).toBe(1);
    await expect(models.Incident.create({ ...ref, openedAt: new Date() })).rejects.toMatchObject({
      code: 11000,
    });
    probe.mockResolvedValue({ healthy: true, httpStatus: 200, failureReason: null, latencyMs: 20 });
    const scope = { _id: record._id, owner: record.owner };
    const unrelated = await request(app)
      .post(base)
      .set('Authorization', other)
      .send({ name: 'Control-' + runId, url: 'https://example.test' })
      .expect(201);
    controlUser.services.push(unrelated.body.data._id);
    await models.Service.updateOne(scope, { $set: { nextDue: new Date(0) } });
    await monitor.tick(scope);
    expect(probe).toHaveBeenCalledTimes(3);
    const control = unrelated.body.data;
    expect(await models.Check.countDocuments({ service: control._id, owner: control.owner })).toBe(
      0,
    );
    await request(app)
      .delete(base + '/' + control._id)
      .set('Authorization', other)
      .expect(204);
    expect(await models.Incident.findOne(ref)).toMatchObject({
      failureReason: 'HTTP 503',
      resolvedAt: expect.any(Date),
    });
    const dashboard = await request(app)
      .get('/api/dashboard')
      .set('Authorization', owner)
      .expect(200);
    expect(dashboard.body.data).toMatchObject({
      openIncidents: 0,
      totalChecks: 3,
      successfulChecks: 1,
      averageMs: 20,
    });
    expect(dashboard.body.data.uptime).toBeCloseTo(100 / 3);
    expect(dashboard.body.data.services[0].uptime).toBeCloseTo(100 / 3);
    await request(app)
      .get(path + '/checks')
      .set('Authorization', other)
      .expect(404);
    const history = await request(app)
      .get(path + '/checks')
      .set('Authorization', owner)
      .expect(200);
    expect(history.body.data.items).toHaveLength(3);
    expect(dashboard.body.data.history).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          service: expect.objectContaining({ name: 'Updated' }),
          httpStatus: 200,
        }),
      ]),
    );
    await request(app)
      .post(path + '/checks')
      .set('Authorization', other)
      .expect(404);
    expect(
      (await request(app).get('/api/incidents').set('Authorization', other).expect(200)).body.data
        .items,
    ).toEqual([]);
    expect(
      (await request(app).get('/api/dashboard').set('Authorization', other).expect(200)).body.data,
    ).toMatchObject({ serviceCount: 0, openIncidents: 0, uptime: null, history: [] });
    probe.mockResolvedValue({
      healthy: false,
      httpStatus: 503,
      failureReason: 'HTTP 503',
      latencyMs: 22,
    });
    await request(app)
      .post(path + '/checks')
      .set('Authorization', owner)
      .expect(201);
    const replacement = 'https://192.0.2.2/status';
    await request(app)
      .patch(path)
      .set('Authorization', owner)
      .send({ url: replacement, intervalSeconds: 120 })
      .expect(200);
    const list = await request(app).get(base).set('Authorization', owner).expect(200);
    expect(list.body.data[0]).toMatchObject({
      url: replacement,
      intervalSeconds: 120,
      latest: null,
      uptime: null,
    });
    expect(
      await models.Incident.findOne({ ...ref, closureReason: 'Endpoint changed' }),
    ).toMatchObject({ url: record.url, resolvedAt: expect.any(Date) });
    const previous = await request(app)
      .get(path + '/checks')
      .set('Authorization', owner)
      .expect(200);
    expect(previous.body.data.items.map((check) => check.url)).toEqual(Array(4).fill(record.url));
    // Records written before tri-state health used false for a failed DNS lookup.
    await models.Check.collection.insertOne({
      owner: new mongoose.Types.ObjectId(record.owner),
      service: new mongoose.Types.ObjectId(record._id),
      endpointRevision: 1,
      checkedAt: new Date(),
      healthy: false,
      httpStatus: null,
      latencyMs: 5000,
      failureReason: 'DNS lookup failed',
    });
    const legacy = await request(app).get(base).set('Authorization', owner).expect(200);
    expect(legacy.body.data[0]).toMatchObject({ latest: { healthy: null }, uptime: null });
    probe.mockResolvedValueOnce({
      healthy: null,
      httpStatus: null,
      failureReason: 'DNS lookup failed',
      latencyMs: 10,
    });
    const unknown = await request(app)
      .post(path + '/checks')
      .set('Authorization', owner)
      .expect(201);
    expect(unknown.body.data.healthy).toBeNull();
    expect(await models.Incident.countDocuments({ ...ref, resolvedAt: null })).toBe(0);
    const mixed = await request(app).get('/api/dashboard').set('Authorization', owner).expect(200);
    expect(mixed.body.data).toMatchObject({
      totalChecks: 6,
      unknownChecks: 2,
      conclusiveChecks: 4,
      uptime: 25,
      averageMs: 20,
    });
    const observed = await request(app)
      .get(path + '/checks')
      .set('Authorization', owner)
      .expect(200);
    expect(observed.body.data.items.slice(0, 2).map((item) => item.healthy)).toEqual([null, null]);
    probe.mockResolvedValue({ healthy: true, httpStatus: 200, failureReason: null, latencyMs: 15 });
    await request(app)
      .post(path + '/checks')
      .set('Authorization', owner)
      .expect(201);
    const current = await request(app).get(base).set('Authorization', owner).expect(200);
    expect(current.body.data[0]).toMatchObject({
      latest: { healthy: true, httpStatus: 200 },
      uptime: 100,
    });
    await request(app).delete(path).set('Authorization', owner).expect(204);
    await request(app).get(path).set('Authorization', owner).expect(404);
    expect(await models.Incident.countDocuments(ref)).toBe(0);
    expect(await models.Check.countDocuments(ref)).toBe(0);
  }, 120000);

  it('aggregates boundary observations by HTTP status in MongoDB', async () => {
    const { user, authorization } = await register('boundary');
    const service = await request(app)
      .post('/api/services')
      .set('Authorization', authorization)
      .send({ name: 'Boundary', url: 'https://example.test' })
      .expect(201);
    const id = service.body.data._id;
    user.services.push(id);
    const ref = {
      owner: new mongoose.Types.ObjectId(user._id),
      service: new mongoose.Types.ObjectId(id),
    };
    const checkedAt = new Date();
    const samples = [
      [199, true, 900],
      [200, false, 10],
      [299, false, 30],
      [300, true, 800],
      [503, true, 700],
      [null, false, 5000],
    ];
    await models.Check.collection.insertMany(
      samples.map(([httpStatus, healthy, latencyMs]) => ({
        ...ref,
        checkedAt,
        httpStatus,
        healthy,
        latencyMs,
      })),
    );
    const dashboard = await request(app)
      .get('/api/dashboard')
      .set('Authorization', authorization)
      .expect(200);
    expect(dashboard.body.data).toMatchObject({
      totalChecks: 6,
      unknownChecks: 1,
      conclusiveChecks: 5,
      successfulChecks: 2,
      uptime: 40,
      averageMs: 20,
    });
  }, 30000);
});
