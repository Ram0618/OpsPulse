import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import request from 'supertest';
const require = createRequire(import.meta.url);
const mongoose = require('mongoose');
const app = require('../../src/app');
const transport = require('../../src/services/probe');
const { normalizeCheck } = require('../../src/services/observation');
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

it('checks probe and history classification for DNS failure, TLS rejection and HTTPS responses', async () => {
  const resolve4 = vi
    .spyOn(Resolver.prototype, 'resolve4')
    .mockRejectedValue(Object.assign(Error(), { code: 'ECONNREFUSED' }));
  vi.spyOn(Resolver.prototype, 'resolve6').mockRejectedValue(
    Object.assign(Error(), { code: 'ENODATA' }),
  );
  const get = vi.spyOn(require('node:https'), 'get');
  const target = 'https://example.test/health';
  const dnsFailure = await transport.probe(target);
  expect(dnsFailure).toMatchObject({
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
  const noResponse = await transport.probe(target);
  expect(noResponse).toMatchObject({
    healthy: null,
    httpStatus: null,
    failureReason: 'TLS handshake or certificate verification failed',
  });
  expect(normalizeCheck({ ...noResponse, healthy: false })).toEqual(noResponse);
  // Feed 199 directly to the response callback to exercise the classifier's lower bound.
  for (const [status, healthy] of [
    [199, false],
    [200, true],
    [204, true],
    [299, true],
    [300, false],
    [403, false],
    [503, false],
  ]) {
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
    const observation = await transport.probe(target);
    expect(observation).toMatchObject({
      httpStatus: status,
      healthy,
      failureReason: healthy ? null : 'HTTP ' + status,
    });
    expect(normalizeCheck({ ...observation, healthy: !healthy })).toEqual(observation);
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

function mockConnectedHttp() {
  return vi.spyOn(http, 'get').mockImplementation((_url, { signal }) => {
    const req = new EventEmitter();
    signal.addEventListener('abort', () => req.emit('error', Error('aborted')), { once: true });
    queueMicrotask(() => {
      const socket = new EventEmitter();
      req.emit('socket', socket);
      socket.emit('connect');
    });
    return req;
  });
}

it.each(['stall', 'arrive at 4999 ms'])(
  'shares one deadline across DNS and HTTP when headers %s',
  async (headers) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    try {
      vi.spyOn(Resolver.prototype, 'resolve4').mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve(['93.184.216.34']), 3000)),
      );
      vi.spyOn(Resolver.prototype, 'resolve6').mockResolvedValue([]);
      const get = mockConnectedHttp();
      const settled = vi.fn();
      const pending = transport.probe('http://example.test').then(settled);
      await vi.advanceTimersByTimeAsync(2999);
      expect(get).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(get).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1999);
      expect(settled).not.toHaveBeenCalled();
      if (headers === 'stall') {
        await vi.advanceTimersByTimeAsync(1);
        expect(settled).toHaveBeenCalledWith({
          healthy: null,
          httpStatus: null,
          latencyMs: 5000,
          failureReason: 'Check deadline exceeded during HTTP response headers',
        });
      } else {
        const [, , receive] = get.mock.calls[0];
        receive({ statusCode: 200, destroy() {} });
        await pending;
        expect(settled).toHaveBeenCalledWith({
          healthy: true,
          httpStatus: 200,
          latencyMs: 4999,
          failureReason: null,
        });
      }
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  },
);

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

it('reuses all four manual check slots after the header deadline', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
  const get = mockConnectedHttp();
  const work = [];
  const ids = ['catalog', 'billing', 'search', 'accounts'];
  function start(id) {
    const check = monitor.manual('owner', id);
    work.push(check);
    return check;
  }
  try {
    vi.spyOn(Service, 'findOneAndUpdate').mockImplementation(async ({ _id, owner }) => ({
      _id,
      owner,
      url: 'http://93.184.216.34/' + _id,
      intervalSeconds: 60,
    }));
    vi.spyOn(Service, 'updateOne').mockResolvedValue({ modifiedCount: 1 });
    vi.spyOn(mongoose.connection, 'transaction').mockImplementation((work) => work({}));
    const insert = vi.spyOn(Check, 'create').mockImplementation(async (rows) => rows);
    const incident = vi.spyOn(Incident, 'updateOne').mockResolvedValue({});

    const first = Promise.allSettled(ids.map(start));
    await vi.advanceTimersByTimeAsync(0);
    expect(get).toHaveBeenCalledTimes(4);
    await expect(start('overflow')).rejects.toMatchObject({
      status: 429,
      message: 'Check capacity reached',
    });
    await vi.advanceTimersByTimeAsync(5000);
    const unknown = {
      healthy: null,
      httpStatus: null,
      latencyMs: 5000,
      failureReason: 'Check deadline exceeded during HTTP response headers',
    };
    expect(await first).toMatchObject(
      ids.map((service) => ({
        status: 'fulfilled',
        value: { service, ...unknown },
      })),
    );
    expect(insert).toHaveBeenCalledTimes(4);
    const written = insert.mock.calls.map(([[row]]) => row);
    expect(written).toEqual(
      expect.arrayContaining(
        ids.map((service) => expect.objectContaining({ service, ...unknown })),
      ),
    );
    expect(incident).not.toHaveBeenCalled();

    const second = Promise.allSettled(ids.map(start));
    await vi.advanceTimersByTimeAsync(0);
    expect(get).toHaveBeenCalledTimes(8);
    for (const [, , receive] of get.mock.calls.slice(4)) {
      receive({ statusCode: 200, destroy() {} });
    }
    expect(await second).toMatchObject(
      ids.map((service) => ({
        status: 'fulfilled',
        value: { service, httpStatus: 200, healthy: true },
      })),
    );
  } finally {
    // Release outstanding requests even if an admission or timeout assertion failed.
    await vi.advanceTimersByTimeAsync(0);
    for (const [, , receive] of get.mock.calls) receive({ statusCode: 200, destroy() {} });
    await Promise.allSettled(work);
    vi.restoreAllMocks();
    vi.useRealTimers();
  }
});
