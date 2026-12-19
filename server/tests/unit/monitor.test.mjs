import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import request from 'supertest';
const require = createRequire(import.meta.url);
const mongoose = require('mongoose');
const app = require('../../src/app');
const transport = require('../../src/services/probe');
const monitor = require('../../src/services/monitor');
const { Service, Check, Incident } = require('../../src/models');
const { Resolver } = require('node:dns/promises');
const http = require('node:http');
const expectedUserAgent = 'OpsPulseBot/1.0.0 (service availability monitor)';
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it('validates all resolved addresses, pins the connection, and treats redirects as failures', async () => {
  const resolve4 = vi.spyOn(Resolver.prototype, 'resolve4').mockResolvedValue(['93.184.216.34']);
  vi.spyOn(Resolver.prototype, 'resolve6').mockResolvedValue([]);
  const get = vi.spyOn(http, 'get').mockImplementation((url, opts, callback) => {
    expect(opts.headers['User-Agent']).toBe(expectedUserAgent);
    expect(opts.autoSelectFamily).toBe(true);
    opts.lookup(url.hostname, { all: true }, (err, records) =>
      expect([err, records]).toEqual([null, [{ address: '93.184.216.34', family: 4 }]]),
    );
    opts.lookup(url.hostname, {}, (_, address) => expect(address).toBe('93.184.216.34'));
    callback({ statusCode: 302, destroy() {} });
    return new EventEmitter();
  });
  expect(await transport.probe('http://example.test')).toMatchObject({
    healthy: false,
    httpStatus: 302,
    failureReason: 'HTTP 302',
  });
  resolve4.mockResolvedValue(['93.184.216.34', '127.0.0.1']);
  expect(await transport.probe('http://example.test')).toMatchObject({
    httpStatus: null,
    failureReason: 'Destination blocked by address policy',
  });
  expect(get).toHaveBeenCalledTimes(1);
});

it('distinguishes DNS failure, TLS rejection and received HTTPS responses', async () => {
  const resolve4 = vi
    .spyOn(Resolver.prototype, 'resolve4')
    .mockRejectedValue(Object.assign(Error(), { code: 'ECONNREFUSED' }));
  vi.spyOn(Resolver.prototype, 'resolve6').mockRejectedValue(
    Object.assign(Error(), { code: 'ENODATA' }),
  );
  const get = vi.spyOn(require('node:https'), 'get');
  const target = 'https://example.test/health';
  expect(await transport.probe(target)).toMatchObject({
    healthy: null,
    httpStatus: null,
    failureReason: 'DNS lookup failed (ECONNREFUSED)',
  });
  expect(get).not.toHaveBeenCalled();
  resolve4.mockResolvedValue(['93.184.216.34']);
  get.mockImplementationOnce(() => {
    const req = new EventEmitter();
    queueMicrotask(() =>
      req.emit('error', Object.assign(Error('sensitive detail'), { code: 'CERT_HAS_EXPIRED' })),
    );
    return req;
  });
  expect(await transport.probe(target)).toMatchObject({
    healthy: null,
    httpStatus: null,
    failureReason: 'TLS handshake or certificate verification failed',
  });
  for (const status of [200, 204, 403, 503]) {
    get.mockImplementationOnce((url, options, receive) => {
      expect(url.hostname).toBe('example.test');
      expect(options.headers['User-Agent']).toBe(expectedUserAgent);
      expect(options.rejectUnauthorized).toBe(true);
      options.lookup(url.hostname, {}, (err, ip, family) =>
        expect([err, ip, family]).toEqual([null, '93.184.216.34', 4]),
      );
      receive({ statusCode: status, destroy() {} });
      return new EventEmitter();
    });
    expect(await transport.probe(target)).toMatchObject({
      httpStatus: status,
      healthy: status < 300,
      failureReason: status < 300 ? null : 'HTTP ' + status,
    });
  }
});

it('rejects nonpublic IP literals before constructing outbound requests', async () => {
  const get = vi.spyOn(http, 'get');
  for (const host of [
    '127.0.0.1',
    '10.0.0.1',
    '169.254.1.1',
    '192.0.2.1',
    '[::1]',
    '[fc00::1]',
    '[fe80::1]',
    '[2001:db8::1]',
  ]) {
    expect(await transport.probe('http://' + host)).toMatchObject({
      healthy: null,
      httpStatus: null,
      failureReason: 'Destination blocked by address policy',
    });
  }
  expect(get).not.toHaveBeenCalled();
});

it('ends an unresponsive request at the deadline', async () => {
  vi.useFakeTimers();
  try {
    vi.spyOn(http, 'get').mockImplementation((_url, opts) => {
      const req = new EventEmitter();
      opts.signal.addEventListener('abort', () => req.emit('error', Error('aborted')));
      return req;
    });
    const pending = transport.probe('http://93.184.216.34');
    await vi.advanceTimersByTimeAsync(5000);
    expect(await pending).toMatchObject({
      healthy: null,
      httpStatus: null,
      failureReason: 'Check deadline exceeded during TCP connection',
    });
  } finally {
    vi.useRealTimers();
  }
});

it('runs the manual route and scheduler tick through claims, checks and fenced writes', async () => {
  vi.stubEnv('JWT_SECRET', 'x'.repeat(40));
  const owner = new mongoose.Types.ObjectId().toString();
  const id = new mongoose.Types.ObjectId().toString();
  const token = require('jsonwebtoken').sign({}, process.env.JWT_SECRET, { subject: owner });
  const service = { _id: id, owner, intervalSeconds: 60, url: 'https://192.0.2.1/status' };
  const claim = vi.spyOn(Service, 'findOneAndUpdate').mockResolvedValue(null);
  claim.mockResolvedValueOnce(service);
  vi.spyOn(Service, 'exists').mockResolvedValue(true);
  const update = vi
    .spyOn(Service, 'updateOne')
    .mockImplementation(async (_filter, _update, options) => {
      if (!options?.session) throw Error('Fallback cleanup unavailable');
      return { modifiedCount: 1 };
    });
  vi.spyOn(mongoose.connection, 'transaction').mockImplementation((fn) => fn({}));
  const failure = { healthy: false, httpStatus: 503, latencyMs: 22, failureReason: 'HTTP 503' };
  const recovery = { healthy: true, httpStatus: 200, latencyMs: 12 };
  const probe = vi
    .spyOn(transport, 'probe')
    .mockResolvedValueOnce(failure)
    .mockResolvedValueOnce(failure)
    .mockResolvedValue(recovery);
  const insert = vi.spyOn(Check, 'create').mockImplementation(async (rows) => rows);
  vi.spyOn(Incident, 'updateOne').mockResolvedValue({});
  const run = () =>
    request(app)
      .post('/api/services/' + id + '/checks')
      .set('Authorization', 'Bearer ' + token);
  expect((await run().expect(201)).body.data).toMatchObject(failure);
  expect(update).toHaveBeenCalledTimes(1);
  expect(claim.mock.calls[0][0]).toMatchObject({ _id: id, owner });
  expect(update.mock.calls[0][0]).toMatchObject({ intervalSeconds: 60 });
  expect(claim.mock.calls[0][2]).toEqual({ returnDocument: 'after', sort: { nextDue: 1 } });
  await run().expect(409);
  claim.mockResolvedValueOnce(service);
  expect((await run().expect(201)).body.data).toMatchObject(failure);
  claim.mockResolvedValueOnce(service);
  await monitor.tick();
  expect(insert).toHaveBeenCalledTimes(3);
  expect(insert.mock.lastCall[0][0]).toMatchObject(recovery);
  expect(probe).toHaveBeenCalledTimes(3);
  expect(claim.mock.calls[3][0].nextDue.$lte).toBeInstanceOf(Date);
  update.mockResolvedValueOnce({ modifiedCount: 0 });
  claim.mockResolvedValueOnce(service);
  await run().expect(409);
  expect(insert).toHaveBeenCalledTimes(3);
  claim.mockClear();
  await monitor.tick({ owner, _id: id });
  expect(claim).toHaveBeenCalledTimes(4);
  for (const [filter] of claim.mock.calls)
    expect(filter).toMatchObject({ owner, _id: id, nextDue: { $lte: expect.any(Date) } });
});

it.each(['succeeds', 'fails'])(
  'releases capacity and keeps the commit error when lease cleanup %s',
  async (cleanup) => {
    const service = {
      _id: 'service',
      owner: 'owner',
      intervalSeconds: 60,
      url: 'https://example.test',
    };
    const claim = vi
      .spyOn(Service, 'findOneAndUpdate')
      .mockResolvedValue(null)
      .mockResolvedValueOnce(service);
    vi.spyOn(transport, 'probe').mockResolvedValue({
      healthy: true,
      httpStatus: 200,
      latencyMs: 1,
    });
    const session = {};
    const commitError = Error('Commit failed');
    vi.spyOn(mongoose.connection, 'transaction').mockImplementation(async (work) => {
      await work(session);
      throw commitError;
    });
    vi.spyOn(Check, 'create').mockImplementation(async (rows) => rows);
    vi.spyOn(Incident, 'updateOne').mockResolvedValue({});
    const update = vi.spyOn(Service, 'updateOne').mockResolvedValueOnce({ modifiedCount: 1 });
    if (cleanup === 'fails') update.mockRejectedValueOnce(Error('Cleanup unavailable'));
    else update.mockResolvedValueOnce({ modifiedCount: 1 });

    await expect(monitor.manual(service.owner, service._id)).rejects.toBe(commitError);
    const { leaseToken } = claim.mock.calls[0][1].$set;
    expect(leaseToken).toEqual(expect.any(String));
    expect(update).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenNthCalledWith(
      2,
      { _id: service._id, leaseToken },
      { $unset: { leaseToken: 1, leaseUntil: 1 } },
    );

    claim.mockClear();
    await monitor.tick();
    expect(claim).toHaveBeenCalledTimes(4);
  },
);

it('preserves both validated families for Node and honors single-family lookups', async () => {
  vi.spyOn(Resolver.prototype, 'resolve4').mockResolvedValue(['93.184.216.34']);
  vi.spyOn(Resolver.prototype, 'resolve6').mockResolvedValue(['2606:4700:4700::1111']);
  vi.spyOn(http, 'get').mockImplementation((url, options, receive) => {
    options.lookup(url.hostname, { all: true }, (err, rows) => {
      expect(err).toBeNull();
      expect(rows).toEqual([
        { address: '93.184.216.34', family: 4 },
        { address: '2606:4700:4700::1111', family: 6 },
      ]);
    });
    options.lookup(url.hostname, { family: 6 }, (err, address, family) =>
      expect([err, address, family]).toEqual([null, '2606:4700:4700::1111', 6]),
    );
    options.lookup(url.hostname, { family: 6, all: true }, (err, rows) =>
      expect([err, rows]).toEqual([null, [{ address: '2606:4700:4700::1111', family: 6 }]]),
    );
    receive({ statusCode: 200, destroy() {} });
    return new EventEmitter();
  });
  expect(await transport.probe('http://example.test')).toMatchObject({
    healthy: true,
    httpStatus: 200,
  });
});

it('shares capacity between a scheduler tick and a manual HTTP check, then releases it', async () => {
  const claims = Promise.withResolvers();
  vi.spyOn(Service, 'findOneAndUpdate').mockReturnValue(claims.promise);
  vi.spyOn(Service, 'exists').mockResolvedValue(false);
  vi.stubEnv('JWT_SECRET', 'x'.repeat(40));
  const owner = new mongoose.Types.ObjectId().toString();
  const token = require('jsonwebtoken').sign({}, process.env.JWT_SECRET, { subject: owner });
  const check = () =>
    request(app)
      .post('/api/services/' + owner + '/checks')
      .set('Authorization', 'Bearer ' + token);
  const scheduled = monitor.tick();
  try {
    await check().expect(429, { error: 'Check capacity reached' });
    expect(Service.findOneAndUpdate).toHaveBeenCalledTimes(4);
  } finally {
    claims.resolve(null);
    await scheduled;
  }
  await check().expect(404, { error: 'Service not found' });
});
