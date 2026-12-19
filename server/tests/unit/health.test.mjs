import { expect, it } from 'vitest';
import request from 'supertest';
import app from '../../src/app.js';

it('reports API health', async () => {
  const response = await request(app).get('/api/health').expect(200);
  expect(response.body).toEqual({ data: { status: 'ok' } });
});
