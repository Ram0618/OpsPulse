import { createRequire } from 'node:module';
import { vi } from 'vitest';
const require = createRequire(import.meta.url);
const db = require('mongoose');
const { User, Service, Incident, Check } = require('../../src/models');
const monitor = require('../../src/services/monitor');
const transport = require('../../src/services/probe');

export function fixture() {
  let record, incident;
  const checks = [];
  let user;
  vi.spyOn(User, 'create').mockImplementation(
    async (fields) => (user = { ...fields, _id: new db.Types.ObjectId() }),
  );
  vi.spyOn(User, 'findOne').mockImplementation(({ email }) => ({
    select: async () => (email === user?.email ? user : null),
  }));
  vi.spyOn(Service, 'create').mockImplementation(
    async (fields) =>
      (record = { intervalSeconds: 60, ...fields, _id: String(new db.Types.ObjectId()) }),
  );
  vi.spyOn(Service, 'aggregate').mockImplementation(async () =>
    record
      ? [
          {
            ...record,
            latest:
              checks.findLast(
                (check) => check.endpointRevision === (record.endpointRevision ?? 0),
              ) || null,
          },
        ]
      : [],
  );
  vi.spyOn(Service, 'findOne').mockImplementation(async () => record);
  vi.spyOn(Incident, 'find').mockImplementation(() => {
    const query = {
      sort: () => query,
      limit: () => query,
      populate: () => query,
      lean: async () => (incident ? [incident] : []),
    };
    return query;
  });
  vi.spyOn(Service, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
    if (
      !record ||
      (filter.nextDue && record.nextDue > new Date()) ||
      (filter.$or && record.leaseToken)
    )
      return null;
    Object.assign(record, update.$set);
    if (update.$inc?.endpointRevision) record.endpointRevision = (record.endpointRevision ?? 0) + 1;
    return record;
  });
  vi.spyOn(Service, 'updateOne').mockImplementation(async (filter, update) => {
    if (!record || filter.leaseToken !== record.leaseToken) return { modifiedCount: 0 };
    Object.assign(record, update.$set);
    delete record.leaseToken;
    return { modifiedCount: 1 };
  });
  vi.spyOn(Service, 'findOneAndDelete').mockImplementation(async () => {
    const original = record;
    record = null;
    return original;
  });
  vi.spyOn(db.connection, 'transaction').mockImplementation((fn) => fn({}));
  vi.spyOn(Check, 'create').mockImplementation(async (docs) => {
    const rows = docs.map((doc) => ({ ...doc, _id: String(new db.Types.ObjectId()) }));
    checks.push(...rows);
    return rows;
  });
  vi.spyOn(Incident, 'updateOne').mockImplementation(async (_, update) => {
    if (update.$setOnInsert && !incident) incident = { _id: 'incident', ...update.$setOnInsert };
    if (incident && !incident.resolvedAt && update.$set) Object.assign(incident, update.$set);
  });
  vi.spyOn(Incident, 'aggregate').mockImplementation(async (pipeline) => {
    const status = pipeline[0].$match.resolvedAt;
    if (
      !incident ||
      (status === null && incident.resolvedAt) ||
      (status?.$ne === null && !incident.resolvedAt)
    )
      return [];
    return [{ ...incident, serviceName: record.name }];
  });
  vi.spyOn(Incident, 'countDocuments').mockImplementation(async () =>
    Number(Boolean(incident && !incident.resolvedAt)),
  );
  vi.spyOn(Service, 'countDocuments').mockImplementation(async () => Number(Boolean(record)));
  vi.spyOn(Check, 'aggregate').mockImplementation(async (pipeline) => {
    if (!checks.length) return [];
    const successes = checks.filter((c) => c.healthy);
    const conclusive = checks.filter((c) => c.healthy != null);
    const groupedByService = pipeline.at(-1).$group._id?.service === '$service';
    return [
      {
        _id: groupedByService ? { service: record._id, revision: 0 } : null,
        uptime: conclusive.length ? (100 * successes.length) / conclusive.length : null,
        totalChecks: checks.length,
        unknownChecks: checks.length - conclusive.length,
        successfulChecks: successes.length,
        averageMs: successes.length
          ? successes.reduce((sum, c) => sum + c.latencyMs, 0) / successes.length
          : null,
      },
    ];
  });
  vi.spyOn(Check, 'find').mockImplementation(() => {
    const query = {
      sort: () => query,
      skip: () => query,
      limit: () => query,
      populate: () => query,
      lean: async () => [...checks].reverse(),
    };
    return query;
  });
  vi.spyOn(Check, 'deleteMany').mockImplementation(async () => {
    checks.length = 0;
  });
  vi.spyOn(Incident, 'deleteMany').mockImplementation(async () => {
    incident = null;
  });
  const failed = { healthy: false, httpStatus: 503, failureReason: 'HTTP 503', latencyMs: 18 };
  vi.spyOn(transport, 'probe')
    .mockResolvedValueOnce({
      healthy: null,
      httpStatus: null,
      failureReason: 'DNS lookup failed',
      latencyMs: 5,
    })
    .mockResolvedValueOnce(failed)
    .mockResolvedValueOnce(failed)
    .mockResolvedValue({ healthy: true, httpStatus: 200, latencyMs: 12 });
  return async () => {
    record.nextDue = new Date(0);
    await monitor.tick();
  };
}
