import { afterEach, expect, it, vi } from 'vitest';
import { apiClient } from '../src/services/api.js';

afterEach(() => vi.unstubAllGlobals());

it('returns successful JSON data and accepts a bodyless service deletion', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: [] }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  const api = apiClient();
  await expect(api('/services')).resolves.toEqual([]);
  await expect(api('/services/abc', { method: 'DELETE' })).resolves.toBeUndefined();
});

it.each([
  ['/dashboard', 'GET', '<html>'],
  ['/dashboard', 'GET', '{}'],
  ['/dashboard?hours=1', 'GET', '{"data":{}}'],
  ['/services', 'GET', '{"data":null}'],
  ['/services', 'GET', '{"data":{}}'],
  ['/services', 'POST', '{"data":{}}'],
  ['/services/abc', 'PATCH', '{"data":[]}'],
  ['/services/abc/checks', 'POST', '{}'],
  ['/services/abc/checks?page=1', 'GET', '{"data":{"items":[]}}'],
  ['/incidents', 'GET', '{"data":{"items":null}}'],
  ['/auth/login', 'POST', '{"data":{}}'],
])('rejects an invalid %s %s response (%s)', async (path, method, body) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body)));
  await expect(apiClient()(path, { method })).rejects.toThrow(/invalid response/i);
});

it.each([
  ['/dashboard', 'GET'],
  ['/services', 'POST'],
])('requires data for %s %s even on 204', async (path, method) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
  await expect(apiClient()(path, { method })).rejects.toThrow(/invalid response/i);
});

it('preserves cancellation during body reads and the fallback for unreadable HTTP errors', async () => {
  const abort = new DOMException('Request aborted', 'AbortError');
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => {
          throw abort;
        },
      })
      .mockResolvedValueOnce(new Response('Unavailable', { status: 503 })),
  );
  const api = apiClient();
  await expect(api('/dashboard')).rejects.toBe(abort);
  await expect(api('/dashboard')).rejects.toThrow('Request failed. Please try again.');
});
