import { expect, it } from 'vitest';
import { Types } from 'mongoose';
import models from '../../src/models/index.js';

it('normalizes email and declares the unique user index', () => {
  const user = new models.User({ email: ' A@Example.test ', passwordHash: 'fixture' });
  expect(user.email).toBe('a@example.test');
  expect(models.User.schema.indexes()).toContainEqual([{ email: 1 }, { unique: true }]);
});

it('requires ownership and enforces minimum service intervals and nonnegative latency', async () => {
  const owner = new Types.ObjectId();
  const service = new models.Service({ owner, name: 'A', url: 'https://example.com' });
  await expect(service.validate()).resolves.toBeUndefined();
  service.intervalSeconds = 1;
  await expect(service.validate()).rejects.toHaveProperty('errors.intervalSeconds');
  const check = new models.Check({ latencyMs: -1 });
  await expect(check.validate()).rejects.toMatchObject({
    errors: { owner: expect.anything(), service: expect.anything(), latencyMs: expect.anything() },
  });
});

it('declares due, ownership history and single-open-incident indexes', () => {
  expect(models.Service.schema.indexes().map(([key]) => key)).toEqual(
    expect.arrayContaining([
      { nextDue: 1, leaseUntil: 1 },
      { owner: 1, createdAt: -1 },
    ]),
  );
  expect(models.Check.schema.indexes()[0][0]).toEqual({ owner: 1, service: 1, checkedAt: -1 });
  expect(models.Incident.schema.indexes()).toContainEqual([
    { service: 1 },
    { unique: true, partialFilterExpression: { resolvedAt: null } },
  ]);
  expect(models.Incident.schema.indexes().map(([key]) => key)).toContainEqual({
    owner: 1,
    service: 1,
    openedAt: -1,
  });
});
