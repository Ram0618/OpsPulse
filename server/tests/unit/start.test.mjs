import { createRequire } from 'node:module';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const start = require('../../src/start');
const mongoose = require('mongoose');
const models = require('../../src/models');
const monitor = require('../../src/services/monitor');

beforeEach(() => {
  vi.stubEnv('PORT', '0');
  vi.stubEnv('JWT_SECRET', 'x'.repeat(32));
  vi.stubEnv('MONGO_URI', 'mongodb://fixture.invalid/test');
  vi.spyOn(mongoose, 'connect').mockResolvedValue();
  vi.spyOn(mongoose, 'disconnect').mockResolvedValue();
  for (const model of Object.values(models)) vi.spyOn(model, 'init').mockResolvedValue();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it('announces the bound port after scheduling and serves health', async () => {
  const stop = vi.fn();
  vi.spyOn(monitor, 'startScheduler').mockReturnValue(stop);
  const log = vi.spyOn(console, 'info').mockImplementation(() => {});
  const { server, shutdown } = await start();
  try {
    const port = server.address().port;
    expect(log).toHaveBeenCalledWith(expect.stringContaining('listening'), port);
    expect(await (await fetch('http://localhost:' + port + '/api/health')).json()).toEqual({
      data: { status: 'ok' },
    });
    vi.stubEnv('PORT', String(port));
    await expect(start()).rejects.toThrow('PORT is already in use');
    expect(monitor.startScheduler).toHaveBeenCalledTimes(1);
  } finally {
    await shutdown();
  }
  expect(stop).toHaveBeenCalledOnce();
});

it('replaces raw driver errors with a fixed diagnostic', async () => {
  mongoose.connect.mockRejectedValue(
    Object.assign(Error('sensitive fixture detail'), { code: 18 }),
  );
  await expect(start()).rejects.toMatchObject({
    message: 'MongoDB authentication failed. Check database credentials.',
  });
});

it('rejects a whitespace port before opening the database', async () => {
  vi.stubEnv('PORT', ' ');
  await expect(start()).rejects.toThrow('PORT must be an integer');
  expect(mongoose.connect).not.toHaveBeenCalled();
});
