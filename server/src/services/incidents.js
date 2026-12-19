const { Types } = require('mongoose');
const { Service, Incident } = require('../models');
async function transition(ref, healthy, checkedAt, session, failureReason, url) {
  if (healthy == null) return;
  const open = { ...ref, resolvedAt: null };
  if (healthy) await Incident.updateOne(open, { $set: { resolvedAt: checkedAt } }, { session });
  else
    await Incident.updateOne(
      open,
      {
        $setOnInsert: {
          openedAt: checkedAt,
          ...(url && { url }),
          ...(failureReason && { failureReason }),
        },
      },
      { upsert: true, session },
    );
}

async function incidents(owner, { page, search, status, from, to }) {
  const match = { owner: new Types.ObjectId(owner) };
  if (status) match.resolvedAt = status === 'open' ? null : { $ne: null };
  if (from || to) {
    match.openedAt = {};
    if (from) match.openedAt.$gte = new Date(from);
    if (to) match.openedAt.$lt = new Date(Date.parse(to) + 86400000);
  }
  const pipeline = [
    { $match: match },
    { $sort: { openedAt: -1, _id: -1 } },
    {
      $lookup: {
        from: Service.collection.name,
        localField: 'service',
        foreignField: '_id',
        pipeline: [{ $match: { owner: match.owner } }, { $project: { name: 1 } }],
        as: 'target',
      },
    },
    { $unwind: '$target' },
  ];
  if (search)
    pipeline.push({
      $match: {
        $expr: {
          $gte: [
            { $indexOfCP: [{ $toLower: '$target.name' }, { $literal: search.toLowerCase() }] },
            0,
          ],
        },
      },
    });
  pipeline.push(
    { $skip: (page - 1) * 20 },
    { $limit: 21 },
    {
      $project: {
        serviceName: '$target.name',
        openedAt: 1,
        resolvedAt: 1,
        url: 1,
        closureReason: 1,
        failureReason: 1,
      },
    },
  );
  const rows = await Incident.aggregate(pipeline);
  return { items: rows.slice(0, 20), hasMore: rows.length > 20, page };
}
module.exports = { transition, list: incidents };
