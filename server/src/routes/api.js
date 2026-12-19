const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const api = require('../controllers/api');
const auth = require('../middleware/auth');
const router = Router();
const limiter = rateLimit({ windowMs: 600000, limit: 40, message: { error: 'Too many attempts' } });
router.post('/auth/register', limiter, api.authenticate(true));
router.post('/auth/login', limiter, api.authenticate(false));
router.use('/services', auth);
router.get('/dashboard', auth, api.dashboard);
router.get('/incidents', auth, api.incidents);
router.get('/services/:id/checks', api.history);
router.post(
  '/services/:id/checks',
  rateLimit({ windowMs: 60000, limit: 20, message: { error: 'Too many checks' } }),
  api.check,
);
router.route('/services').get(api.list).post(api.create);
router.route('/services/:id').get(api.get).patch(api.update).delete(api.remove);
module.exports = router;
