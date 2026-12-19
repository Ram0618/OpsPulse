// Older checks stored false for every failure, including attempts with no HTTP response.
function httpHealth(status) {
  return typeof status === 'number' ? status >= 200 && status < 300 : null;
}

function normalizeCheck(check) {
  return { ...check, healthy: httpHealth(check.httpStatus) };
}

// Apply the same rule before aggregating historical and current observations.
const classifyChecks = {
  $set: {
    healthy: {
      $cond: [
        { $isNumber: '$httpStatus' },
        { $and: [{ $gte: ['$httpStatus', 200] }, { $lt: ['$httpStatus', 300] }] },
        null,
      ],
    },
  },
};

module.exports = { httpHealth, normalizeCheck, classifyChecks };
