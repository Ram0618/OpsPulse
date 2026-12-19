const { Router } = require('express');

const health = Router();
health.get('/', (_request, response) => response.json({ data: { status: 'ok' } }));

module.exports = health;
