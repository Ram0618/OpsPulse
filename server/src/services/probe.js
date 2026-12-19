const { Resolver } = require('node:dns/promises');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const ipaddr = require('ipaddr.js');
const { httpHealth } = require('./observation');

function publicAddress(value) {
  const ip = ipaddr.parse(value);
  if (ip.range() !== 'unicast') return false;
  if (ip.kind() === 'ipv4') return !ip.match(ipaddr.parse('192.88.99.0'), 24);
  return (
    ip.match(ipaddr.parse('2000::'), 3) &&
    !['2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20'].some((range) =>
      ip.match(ipaddr.parseCIDR(range)),
    )
  );
}

async function resolveFamily(promise) {
  try {
    return await promise;
  } catch (error) {
    if (error.code === 'ENODATA') return [];
    throw error;
  }
}

async function probe(rawUrl) {
  const start = performance.now();
  const resolver = new Resolver();
  const abort = new AbortController();
  const timer = setTimeout(() => {
    abort.abort();
    resolver.cancel();
  }, 5000);
  let httpStatus = null;
  let phase = 'DNS lookup';
  let failureReason = 'Invalid monitoring URL';
  try {
    const url = new URL(rawUrl);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
      throw Error('Invalid target');
    const host = url.hostname.replace(/^\[|\]$/g, '');
    failureReason = 'DNS lookup failed';
    const addresses = net.isIP(host)
      ? [host]
      : (
          await Promise.all([
            resolveFamily(resolver.resolve4(host)),
            resolveFamily(resolver.resolve6(host)),
          ])
        ).flat();
    if (!addresses.length) {
      failureReason = 'DNS returned no addresses';
      throw Error();
    }
    failureReason = 'Destination blocked by address policy';
    if (!addresses.every(publicAddress)) throw Error();
    const pinned = addresses.map((address) => ({ address, family: net.isIP(address) }));
    const transport = url.protocol === 'https:' ? https : http;
    phase = 'TCP connection';
    failureReason = 'Connection failed before HTTP response';
    httpStatus = await new Promise((resolve, reject) => {
      const req = transport.get(
        url,
        {
          headers: { 'User-Agent': 'OpsPulseBot/1.0.0 (service availability monitor)' },
          agent: false,
          signal: abort.signal,
          maxHeaderSize: 16384,
          autoSelectFamily: true,
          rejectUnauthorized: true,
          lookup: (_host, options, callback) => {
            const candidates = options.family
              ? pinned.filter((item) => item.family === options.family)
              : pinned;
            const entry = candidates[0];
            if (!entry) return callback(Object.assign(new Error(), { code: 'ENOTFOUND' }));
            if (options.all) return callback(null, candidates);
            callback(null, entry.address, entry.family);
          },
        },
        (response) => {
          resolve(response.statusCode);
          response.destroy();
        },
      );
      req.once('socket', (socket) => {
        socket.once('connect', () => {
          phase = socket.encrypted ? 'TLS handshake' : 'HTTP response headers';
        });
        socket.once('secureConnect', () => {
          phase = 'HTTP response headers';
        });
      });
      req.on('error', reject);
    });
    failureReason = httpHealth(httpStatus) ? null : 'HTTP ' + httpStatus;
  } catch (error) {
    if (abort.signal.aborted) failureReason = 'Check deadline exceeded during ' + phase;
    else if (
      /^(ERR_TLS_|ERR_SSL_|CERT_|UNABLE_TO_VERIFY_|UNABLE_TO_GET_ISSUER|DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT_IN_CHAIN)/.test(
        error.code,
      )
    ) {
      failureReason = 'TLS handshake or certificate verification failed';
    } else if (
      [
        'ENOTFOUND',
        'ECONNREFUSED',
        'ECONNRESET',
        'ETIMEOUT',
        'ETIMEDOUT',
        'ENETUNREACH',
        'EHOSTUNREACH',
        'ESERVFAIL',
        'EAI_AGAIN',
        'EACCES',
        'EPERM',
      ].includes(error.code)
    ) {
      failureReason += ' (' + error.code + ')';
    }
  } finally {
    clearTimeout(timer);
    resolver.cancel();
  }
  return {
    httpStatus,
    healthy: httpHealth(httpStatus),
    failureReason,
    latencyMs: Math.round(performance.now() - start),
  };
}
module.exports = { probe, publicAddress };
