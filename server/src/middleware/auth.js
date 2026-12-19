const { verify } = require('../services/auth');
module.exports = (req, res, next) => {
  req.owner = verify(/^Bearer (\S+)$/.exec(req.get('authorization') || '')?.[1]);
  next();
};
