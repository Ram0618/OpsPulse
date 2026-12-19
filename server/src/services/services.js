const mongoose = require('mongoose');
const { Service, Check, Incident } = require('../models');
const error = require('../utils/httpError');
const { classifyChecks, normalizeCheck } = require('./observation');

function found(record) {
  if (!record) throw error(404, 'Service not found');
  return record;
}

// Look up the latest observation independently of the uptime window.
exports.list = async (owner, since = new Date(Date.now() - 86400000), now = new Date()) => {
  const ownerId = new mongoose.Types.ObjectId(owner);
  const [services, samples] = await Promise.all([
    Service.aggregate([
      { $match: { owner: ownerId } },
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: Check.collection.name,
          localField: '_id',
          foreignField: 'service',
          let: { revision: { $ifNull: ['$endpointRevision', 0] } },
          pipeline: [
            {
              $match: {
                owner: ownerId,
                $expr: { $eq: [{ $ifNull: ['$endpointRevision', 0] }, '$$revision'] },
              },
            },
            { $sort: { checkedAt: -1, _id: -1 } },
            { $limit: 1 },
            classifyChecks,
            {
              $project: { checkedAt: 1, healthy: 1, httpStatus: 1, failureReason: 1, latencyMs: 1 },
            },
          ],
          as: 'observations',
        },
      },
      { $set: { latest: { $ifNull: [{ $first: '$observations' }, null] } } },
      { $unset: ['observations', 'leaseToken', 'leaseUntil'] },
    ]),
    Check.aggregate([
      { $match: { owner: ownerId, checkedAt: { $gte: since, $lte: now } } },
      classifyChecks,
      { $match: { healthy: { $ne: null } } },
      {
        $group: {
          _id: { service: '$service', revision: { $ifNull: ['$endpointRevision', 0] } },
          uptime: { $avg: { $cond: ['$healthy', 100, 0] } },
        },
      },
    ]),
  ]);
  const uptime = new Map(
    samples.map((row) => [row._id.service + '/' + row._id.revision, row.uptime]),
  );
  return services.map((service) => ({
    ...service,
    uptime: uptime.get(service._id + '/' + (service.endpointRevision ?? 0)) ?? null,
  }));
};
exports.history = async (owner, id, page) => {
  const service = await exports.get(owner, id);
  const records = await Check.find({ owner, service: id })
    .sort({ checkedAt: -1, _id: -1 })
    .skip((page - 1) * 25)
    .limit(26)
    .lean();
  return {
    service,
    items: records.slice(0, 25).map(normalizeCheck),
    hasMore: records.length > 25,
    page,
  };
};
exports.create = (owner, fields) => Service.create({ ...fields, owner });
exports.get = async (owner, id) => found(await Service.findOne({ _id: id, owner }));
exports.update = async (owner, id, fields) => {
  const changes = { ...fields };
  if (fields.intervalSeconds !== undefined) {
    changes.nextDue = new Date(Date.now() + fields.intervalSeconds * 1000);
  }
  const filter = { _id: id, owner };
  const options = { returnDocument: 'after', runValidators: true };
  if (!fields.url) return found(await Service.findOneAndUpdate(filter, { $set: changes }, options));
  return mongoose.connection.transaction(async (session) => {
    const current = found(await Service.findOne(filter, 'url', { session }));
    const update = { $set: { ...changes } };
    if (current.url !== fields.url) {
      const now = new Date();
      update.$inc = { endpointRevision: 1 };
      update.$set.nextDue = now;
      await Incident.updateOne(
        { owner, service: id, resolvedAt: null },
        { $set: { resolvedAt: now, closureReason: 'Endpoint changed' } },
        { session },
      );
    }
    return found(await Service.findOneAndUpdate(filter, update, { ...options, session }));
  });
};
exports.remove = (owner, id) =>
  mongoose.connection.transaction(async (session) => {
    found(await Service.findOneAndDelete({ _id: id, owner }, { session }));
    await Check.deleteMany({ service: id, owner }, { session });
    await Incident.deleteMany({ service: id, owner }, { session });
  });
