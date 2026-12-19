const auth = require('../services/auth');
const monitor = require('../services/monitor');
const services = require('../services/services');
const schema = require('../validators/requests');
const { dashboard } = require('../services/dashboard');
const incidents = require('../services/incidents');
exports.check = async (req, res) =>
  res.status(201).json({
    data: await monitor.manual(req.owner, schema.id.parse(req.params.id)),
  });
exports.dashboard = async (req, res) =>
  res.json({ data: await dashboard(req.owner, new Date(), schema.period.parse(req.query).hours) });
exports.history = async (req, res) =>
  res.json({
    data: await services.history(
      req.owner,
      schema.id.parse(req.params.id),
      schema.history.parse(req.query).page,
    ),
  });
exports.incidents = async (req, res) =>
  res.json({ data: await incidents.list(req.owner, schema.incidents.parse(req.query)) });

exports.authenticate = (register) => async (req, res) => {
  const data = await auth.authenticate(schema.credentials.parse(req.body), register);
  res.status(register ? 201 : 200).json({ data });
};
exports.list = async (req, res) => res.json({ data: await services.list(req.owner) });
exports.create = async (req, res) =>
  res.status(201).json({
    data: await services.create(req.owner, schema.service.parse(req.body)),
  });
exports.get = async (req, res) =>
  res.json({ data: await services.get(req.owner, schema.id.parse(req.params.id)) });
exports.update = async (req, res) =>
  res.json({
    data: await services.update(
      req.owner,
      schema.id.parse(req.params.id),
      schema.update.parse(req.body),
    ),
  });
exports.remove = async (req, res) => {
  await services.remove(req.owner, schema.id.parse(req.params.id));
  res.sendStatus(204);
};
