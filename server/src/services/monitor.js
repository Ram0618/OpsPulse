const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const incidents = require('./incidents');
const MAX_CONCURRENT_CHECKS = 4;
const cron = require('node-cron');
const { Service, Check } = require('../models');
const transport = require('./probe');
const error = require('../utils/httpError');

let active = 0;
let closing = false;
async function run(filter, manual) {
  if (closing || active >= MAX_CONCURRENT_CHECKS) {
    if (manual) throw error(429, 'Check capacity reached');
    return;
  }
  const token = randomUUID();
  let service;
  active++;
  try {
    const now = new Date();
    service = await Service.findOneAndUpdate(
      { ...filter, $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }] },
      { $set: { leaseToken: token, leaseUntil: new Date(+now + 30000) } },
      { returnDocument: 'after', sort: { nextDue: 1 } },
    );
    if (!service) {
      if (!manual) return;
      if (!(await Service.exists(filter))) throw error(404, 'Service not found');
      throw error(409, 'Check in progress');
    }
    const outcome = await transport.probe(service.url);
    const checkedAt = new Date();
    const ref = { owner: service.owner, service: service._id };
    return await mongoose.connection.transaction(async (session) => {
      const updated = await Service.updateOne(
        {
          _id: service._id,
          leaseToken: token,
          url: service.url,
          intervalSeconds: service.intervalSeconds,
          endpointRevision: service.endpointRevision ?? null,
          leaseUntil: { $gt: new Date() },
        },
        {
          $unset: { leaseToken: 1, leaseUntil: 1 },
          $set: { nextDue: new Date(+checkedAt + service.intervalSeconds * 1000) },
        },
        { session },
      );
      if (!updated.modifiedCount) throw error(409, 'Service changed during check');
      const [check] = await Check.create(
        [
          {
            ...ref,
            ...outcome,
            checkedAt,
            url: service.url,
            endpointRevision: service.endpointRevision ?? 0,
          },
        ],
        { session },
      );
      await incidents.transition(
        ref,
        outcome.healthy,
        checkedAt,
        session,
        outcome.failureReason,
        service.url,
      );
      return check;
    });
  } catch (err) {
    if (service) {
      try {
        await Service.updateOne(
          { _id: service._id, leaseToken: token },
          { $unset: { leaseToken: 1, leaseUntil: 1 } },
        );
      } catch {
        // The lease can expire on its own. Preserve the original check error.
      }
    }
    throw err;
  } finally {
    active--;
  }
}
const manual = (owner, id) => run({ _id: id, owner }, true);
async function tick(scope = {}) {
  const results = await Promise.allSettled(
    Array.from({ length: MAX_CONCURRENT_CHECKS }, () =>
      run({ ...scope, nextDue: { $lte: new Date() } }, false),
    ),
  );
  if (results.some((result) => result.status === 'rejected'))
    console.error('Scheduled check failed to persist');
}
function startScheduler() {
  closing = false;
  const job = cron.schedule('*/10 * * * * *', () => tick(), { noOverlap: true });
  return async () => {
    closing = true;
    await job.stop();
    while (active) await new Promise((resolve) => setTimeout(resolve, 50));
  };
}
module.exports = { manual, tick, startScheduler };
