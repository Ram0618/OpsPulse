const { Types } = require('mongoose');
const serviceReports = require('./services');
const { Check, Incident } = require('../models');
const { classifyChecks, normalizeCheck } = require('./observation');

async function dashboard(owner, now = new Date(), hours = 24) {
  const range = {
    owner: new Types.ObjectId(owner),
    checkedAt: { $gte: new Date(+now - hours * 3600000), $lte: now },
  };
  const [services, openIncidents, summary, history, recent] = await Promise.all([
    serviceReports.list(owner, range.checkedAt.$gte, now),
    Incident.countDocuments({ owner, resolvedAt: null }),
    Check.aggregate([
      { $match: range },
      classifyChecks,
      {
        $group: {
          _id: null,
          totalChecks: { $sum: 1 },
          unknownChecks: { $sum: { $cond: [{ $eq: ['$healthy', null] }, 1, 0] } },
          successfulChecks: { $sum: { $cond: ['$healthy', 1, 0] } },
          averageMs: { $avg: { $cond: ['$healthy', '$latencyMs', null] } },
        },
      },
    ]),
    Check.find(range, 'service url checkedAt latencyMs healthy httpStatus failureReason')
      .sort({ checkedAt: -1, _id: -1 })
      .limit(100)
      .populate({ path: 'service', select: 'name', match: { owner } })
      .lean(),
    Incident.find({ owner }, 'service openedAt resolvedAt closureReason failureReason')
      .sort({ openedAt: -1, _id: -1 })
      .limit(5)
      .populate({ path: 'service', select: 'name', match: { owner } })
      .lean(),
  ]);
  const {
    totalChecks = 0,
    unknownChecks = 0,
    successfulChecks = 0,
    averageMs = null,
  } = summary[0] || {};
  const conclusiveChecks = totalChecks - unknownChecks;
  const uptime = conclusiveChecks ? (100 * successfulChecks) / conclusiveChecks : null;
  return {
    serviceCount: services.length,
    services,
    recent,
    hours,
    averageMs,
    openIncidents,
    totalChecks,
    unknownChecks,
    conclusiveChecks,
    successfulChecks,
    uptime,
    history: history.reverse().map(normalizeCheck),
  };
}

module.exports = { dashboard };
