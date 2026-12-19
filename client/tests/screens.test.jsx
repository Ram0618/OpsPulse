import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi, afterEach } from 'vitest';
import Services from '../src/pages/Services.jsx';
import Dashboard from '../src/pages/Dashboard.jsx';
import Incidents from '../src/pages/Incidents.jsx';
import { apiClient } from '../src/services/api.js';

afterEach(() => vi.unstubAllGlobals());
it('shows an empty service list and accessible service inputs', () => {
  const html = renderToStaticMarkup(<Services services={[]} />);
  expect(html).toContain('No services yet');
  expect(html).toContain('Service URL<input');
});
it('distinguishes no observations from zero uptime', () => {
  const render = (uptime) =>
    renderToStaticMarkup(
      <Dashboard data={{ serviceCount: 1, openIncidents: 0, uptime, history: [] }} />,
    );
  expect(render(null)).toContain('No conclusive checks');
  expect(render(0)).toContain('0.0%');
});
it('shows an open incident and search controls', () => {
  const html = renderToStaticMarkup(
    <Incidents
      data={{ page: 1, items: [{ _id: '1', serviceName: 'Catalog', openedAt: 1 }] }}
      query=""
    />,
  );
  expect(html).toContain('Catalog');
  expect(html).toContain('Apply filters');
});
it('displays diagnostic results without inventing a reason for legacy checks', () => {
  const history = [
    { service: { name: 'Catalog' }, checkedAt: 1, latencyMs: 404, httpStatus: 200 },
    { checkedAt: 2, latencyMs: 379, failureReason: 'DNS lookup failed' },
    { checkedAt: 3, latencyMs: 604, httpStatus: null },
  ];
  const html = renderToStaticMarkup(<Dashboard data={{ history }} />);
  for (const label of ['Catalog', 'HTTP 200', 'DNS lookup failed', 'No recorded status or reason'])
    expect(html).toContain(label);
});
it('sends bearer credentials and handles expiry', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(
      new Response(JSON.stringify({ error: 'Sign in required' }), { status: 401 }),
    );
  vi.stubGlobal('fetch', fetch);
  const expired = vi.fn();
  await expect(apiClient('fixture', expired)('/services')).rejects.toThrow('Sign in required');
  expect(expired).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer fixture');
});

it('keeps an unobserved service pending and failed duration out of successful responses', () => {
  const services = [
    { _id: 'a', name: 'New endpoint', latest: null, uptime: null },
    {
      _id: 'b',
      name: 'Existing endpoint',
      latest: { healthy: null, latencyMs: 379, failureReason: 'DNS lookup failed' },
      uptime: null,
    },
  ];
  const html = renderToStaticMarkup(<Services services={services} />);
  for (const label of [
    'Pending',
    'badge unknown">Unknown',
    'No conclusive checks',
    'Check duration',
    '379 ms',
    'DNS lookup failed',
  ]) {
    expect(html).toContain(label);
  }
});
