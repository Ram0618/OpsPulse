import { createRequire } from 'node:module';
import request from 'supertest';
import { vi, afterEach, it, expect } from 'vitest';
const require = createRequire(import.meta.url);
const app = require('../../src/app');
const incidents = require('../../src/services/incidents');
const { httpHealth } = require('../../src/services/observation');
const { Incident, Service, Check } = require('../../src/models');
const owner = '123456789012345678901234';
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
function get(path) {
  vi.stubEnv('JWT_SECRET', 'a'.repeat(40));
  const token = require('jsonwebtoken').sign({}, process.env.JWT_SECRET, { subject: owner });
  return request(app)
    .get('/api/' + path)
    .set('Authorization', 'Bearer ' + token);
}

it.each([
  {
    name: 'consecutive failures and recoveries',
    statuses: [null, 503, null, 404, 200, null, 200],
    expected: [{ openedAt: new Date(1), failureReason: 'HTTP 503', resolvedAt: new Date(4) }],
  },
  {
    name: '2xx boundaries',
    statuses: [199, null, 300, 200, 503, 299],
    expected: [
      { openedAt: new Date(0), failureReason: 'HTTP 199', resolvedAt: new Date(3) },
      { openedAt: new Date(4), failureReason: 'HTTP 503', resolvedAt: new Date(5) },
    ],
  },
])('applies incident classification for $name', async ({ statuses, expected }) => {
  const rows = [];
  const ref = { owner, service: 'fixture' };
  const write = vi
    .spyOn(Incident, 'updateOne')
    .mockImplementation(async (filter, update, options) => {
      expect(filter).toEqual({ ...ref, resolvedAt: null });
      const row = rows.find((r) => !r.resolvedAt);
      if (row && update.$set) Object.assign(row, update.$set);
      if (!row && options.upsert) rows.push({ ...update.$setOnInsert });
    });
  for (const [index, status] of statuses.entries()) {
    const before = write.mock.calls.length;
    const healthy = httpHealth(status);
    await incidents.transition(
      ref,
      healthy,
      new Date(index),
      {},
      healthy === false ? 'HTTP ' + status : null,
    );
    if (status === null) expect(write).toHaveBeenCalledTimes(before);
  }
  expect(rows).toEqual(expected);
});

it('scopes dashboard totals and history to the owner and 24-hour window', async () => {
  const services = vi.spyOn(Service, 'aggregate').mockResolvedValue([
    { _id: '1', latest: null },
    { _id: '2', latest: null },
  ]);
  vi.spyOn(Incident, 'countDocuments').mockResolvedValue(1);
  const aggregate = vi.spyOn(Check, 'aggregate').mockResolvedValue([]);
  const history = {
    sort: () => history,
    limit: () => history,
    populate: () => history,
    lean: async () => [],
  };
  vi.spyOn(Check, 'find').mockReturnValue(history);
  vi.spyOn(Incident, 'find').mockReturnValue(history);
  const res = await get('dashboard').expect(200);
  expect(res.body.data).toMatchObject({
    hours: 24,
    averageMs: null,
    recent: [],
    serviceCount: 2,
    openIncidents: 1,
    uptime: null,
    history: [],
  });
  expect(String(services.mock.calls[0][0][0].$match.owner)).toBe(owner);
  await get('dashboard?hours=23').expect(400);
  const filter = aggregate.mock.calls[0][0][0].$match;
  expect(String(filter.owner)).toBe(owner);
  expect(filter.checkedAt.$lte - filter.checkedAt.$gte).toBe(86400000);
});

it('validates incident filters and scopes search and pagination', async () => {
  await get('incidents?from=2026-12-15&to=2026-12-14').expect(400);
  await get('incidents?page=-1').expect(400);
  const query = vi
    .spyOn(Incident, 'aggregate')
    .mockResolvedValue(Array(21).fill({ serviceName: 'Catalog' }));
  const res = await get('incidents?search=Cat&status=open&page=2&to=2026-12-15').expect(200);
  expect(res.body.data).toMatchObject({ page: 2, hasMore: true });
  expect(res.body.data.items).toHaveLength(20);
  const stages = query.mock.calls[0][0];
  expect(String(stages[0].$match.owner)).toBe(owner);
  expect(stages[0].$match).toMatchObject({
    resolvedAt: null,
    openedAt: { $lt: new Date('2026-12-16') },
  });
  expect(stages).toContainEqual({ $skip: 20 });
});

it('checks dashboard and history classification for legacy flags and HTTP boundaries', async () => {
  const record = { healthy: false, httpStatus: null, failureReason: 'DNS lookup failed' };
  function rows(items) {
    const query = {
      sort: () => query,
      skip: () => query,
      limit: () => query,
      populate: () => query,
      lean: async () => items,
    };
    return query;
  }
  const find = vi.spyOn(Check, 'find').mockReturnValue(rows([record]));
  vi.spyOn(Service, 'findOne').mockResolvedValue({ _id: owner });
  vi.spyOn(Service, 'aggregate').mockResolvedValue([]);
  vi.spyOn(Incident, 'find').mockReturnValue(rows([]));
  vi.spyOn(Incident, 'countDocuments').mockResolvedValue(0);
  let totals = {
    _id: null,
    totalChecks: 1,
    unknownChecks: 1,
    successfulChecks: 0,
    averageMs: null,
  };
  let summaryPipeline;
  vi.spyOn(Check, 'aggregate').mockImplementation(async (pipeline) => {
    if (pipeline.at(-1).$group._id !== null) return [];
    summaryPipeline = pipeline;
    return [totals];
  });
  const history = await get('services/' + owner + '/checks').expect(200);
  expect(history.body.data.items[0]).toMatchObject({
    healthy: null,
    failureReason: record.failureReason,
  });
  const dashboard = await get('dashboard').expect(200);
  expect(dashboard.body.data).toMatchObject({
    unknownChecks: 1,
    conclusiveChecks: 0,
    uptime: null,
    averageMs: null,
    history: [{ healthy: null, failureReason: record.failureReason }],
  });
  const samples = [
    { httpStatus: 199, healthy: false, latencyMs: 900 },
    { httpStatus: 200, healthy: true, latencyMs: 10 },
    { httpStatus: 299, healthy: true, latencyMs: 30 },
    { httpStatus: 300, healthy: false, latencyMs: 800 },
    { httpStatus: 503, healthy: false, latencyMs: 700 },
    { httpStatus: null, healthy: null, latencyMs: 5000 },
  ];
  find.mockReturnValue(rows(samples.map((s) => ({ ...s, healthy: !s.healthy })).reverse()));
  totals = { _id: null, totalChecks: 6, unknownChecks: 1, successfulChecks: 2, averageMs: 20 };
  const mixed = await get('dashboard').expect(200);
  expect(mixed.body.data).toMatchObject({
    totalChecks: 6,
    unknownChecks: 1,
    conclusiveChecks: 5,
    successfulChecks: 2,
    uptime: 40,
    averageMs: 20,
    history: samples,
  });
  expect(summaryPipeline).toEqual([
    { $match: expect.any(Object) },
    {
      $set: {
        healthy: {
          $cond: [
            { $isNumber: '$httpStatus' },
            { $and: [{ $gte: ['$httpStatus', 200] }, { $lt: ['$httpStatus', 300] }] },
            null,
          ],
        },
      },
    },
    {
      $group: {
        _id: null,
        totalChecks: { $sum: 1 },
        unknownChecks: { $sum: { $cond: [{ $eq: ['$healthy', null] }, 1, 0] } },
        successfulChecks: { $sum: { $cond: ['$healthy', 1, 0] } },
        averageMs: { $avg: { $cond: ['$healthy', '$latencyMs', null] } },
      },
    },
  ]);
});
