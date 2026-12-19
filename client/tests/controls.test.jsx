// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import App from '../src/App.jsx';

afterEach(() => vi.unstubAllGlobals());

const emptyDashboard = {
  services: [],
  history: [],
  recent: [],
  hours: 24,
  serviceCount: 0,
  openIncidents: 0,
  totalChecks: 0,
  unknownChecks: 0,
  conclusiveChecks: 0,
  successfulChecks: 0,
  uptime: null,
  averageMs: null,
};

it('preserves the edit draft through a list refresh and a failed PATCH, and blocks duplicate saves', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const dialogs = window.HTMLDialogElement.prototype;
  dialogs.showModal = function () {
    this.open = true;
  };
  dialogs.close = function () {
    this.open = false;
  };
  sessionStorage.setItem('opspulse.session', 'fixture');
  const service = { _id: 'abc', name: 'Catalog', url: 'https://example.test', intervalSeconds: 60 };
  const pending = Promise.withResolvers();
  const fetch = vi.fn(async (url, options) => {
    if (options.method === 'PATCH') return pending.promise;
    const data = url === '/api/services' ? [{ ...service }] : emptyDashboard;
    return { ok: true, json: async () => ({ data }) };
  });
  vi.stubGlobal('fetch', fetch);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const click = (label) =>
    act(async () =>
      [...host.querySelectorAll('button')].find((b) => b.textContent === label).click(),
    );
  try {
    await act(async () => root.render(<App />));
    await click('services');
    await click('Edit');
    const form = host.querySelector('dialog form');
    form.elements.name.value = 'Unsaved draft';
    await click('Refresh');
    expect(host.querySelector('dialog form')).toBe(form);
    expect(form.elements.name.value).toBe('Unsaved draft');
    await act(async () => {
      form.requestSubmit();
      form.requestSubmit();
    });
    expect(fetch.mock.calls.filter(([, opts]) => opts.method === 'PATCH')).toHaveLength(1);
    expect(form.querySelector('button').disabled).toBe(true);
    await act(async () =>
      pending.resolve({
        ok: false,
        status: 503,
        json: async () => ({ error: 'Update unavailable' }),
      }),
    );
    expect(form.querySelector('[role=alert]').textContent).toBe('Update unavailable');
    expect(form.elements.name.value).toBe('Unsaved draft');
    await click('Cancel');
    expect(host.querySelector('article h3').textContent).toBe('Catalog');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    sessionStorage.clear();
    delete dialogs.showModal;
    delete dialogs.close;
  }
});

it('registers, renders owned services, submits a manual check and signs out', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const service = { _id: 'abc', name: 'Catalog', url: 'https://example.com', intervalSeconds: 60 };
  const log = [];
  let firstCheck = true;
  vi.stubGlobal('fetch', async (url, options) => {
    log.push({ url, options });
    if (url.endsWith('/checks') && firstCheck) {
      firstCheck = false;
      return new Response('truncated', { status: 201 });
    }
    const fixtures = {
      '/api/auth/register': { token: 'fixture' },
      '/api/dashboard': emptyDashboard,
      '/api/services': [service],
      '/api/services/abc/checks': { _id: 'check', healthy: true },
    };
    return { ok: true, status: 200, json: async () => ({ data: fixtures[url] }) };
  });
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const click = async (text) => {
    const button = [...host.querySelectorAll('button')].find((node) => node.textContent === text);
    expect(button).toBeDefined();
    await act(async () => button.click());
  };
  try {
    await act(async () => root.render(<App />));
    await click('Create account');
    host.querySelector('[name=email]').value = 'reader@example.test';
    host.querySelector('[name=password]').value = 'fixture-password';
    await click('Register');
    expect(sessionStorage.getItem('opspulse.session')).toBe('fixture');
    await act(async () => root.render(<App key="reloaded" />));
    await click('services');
    expect(host.textContent).toContain('Catalog');
    await click('Check now');
    expect(host.textContent).not.toContain('Check completed.');
    expect(host.querySelector('[role=alert]')?.textContent).toMatch(/invalid response/i);
    expect(log.at(-1).options.method).toBe('POST');
    await click('Check now');
    expect(host.textContent).toContain('Check completed.');
    expect(host.querySelector('[role=alert]')).toBeNull();
    expect(log).toContainEqual(
      expect.objectContaining({
        url: '/api/services/abc/checks',
        options: expect.objectContaining({ method: 'POST' }),
      }),
    );
    await click('Sign out');
    expect(sessionStorage.getItem('opspulse.session')).toBeNull();
    expect(host.querySelector('h2').textContent).toBe('Sign in');
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it('retries a failed dashboard read and pages through check history and filtered incidents', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  sessionStorage.setItem('opspulse.session', 'fixture');
  const service = { _id: 'abc', name: 'Catalog', url: 'https://example.test', intervalSeconds: 60 };
  const requests = [];
  vi.stubGlobal('fetch', async (path) => {
    requests.push(path);
    if (requests.length === 1)
      return { ok: false, status: 503, json: async () => ({ error: 'Read unavailable' }) };
    if (requests.length === 2) return new Response('<html>Unavailable</html>', { status: 200 });
    const url = new URL(path, 'https://fixture.invalid');
    const page = Number(url.searchParams.get('page') || 1);
    let data = emptyDashboard;
    if (url.pathname === '/api/services') data = [service];
    if (url.pathname.endsWith('/checks') || url.pathname.endsWith('/incidents'))
      data = { service, page, items: [], hasMore: page === 1 };
    return { ok: true, json: async () => ({ data }) };
  });
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const click = (label) =>
    act(async () =>
      [...host.querySelectorAll('button')]
        .find((b) => b.textContent === label && !b.disabled)
        .click(),
    );
  try {
    await act(async () => root.render(<App />));
    expect(host.querySelector('[role=alert]').textContent).toContain('Read unavailable');
    await click('Retry');
    expect(host.querySelector('[role=alert]')?.textContent).toMatch(/invalid response/i);
    expect(host.textContent).not.toContain('Loading.');
    await click('Retry');
    expect(host.querySelector('h2').textContent).toBe('Dashboard');
    expect(host.querySelector('[role=alert]')).toBeNull();
    await click('services');
    await click('Details');
    await click('Next');
    expect(requests.at(-1)).toBe('/api/services/abc/checks?page=2');
    await click('Previous');
    expect(requests.at(-1)).toBe('/api/services/abc/checks?page=1');
    await click('incidents');
    for (const [name, value] of Object.entries({
      search: 'Catalog',
      status: 'resolved',
      from: '2026-12-01',
      to: '2026-12-19',
    })) {
      host.querySelector('[name="' + name + '"]').value = value;
    }
    await click('Apply filters');
    await click('Next');
    const filtered = '/api/incidents?search=Catalog&status=resolved&from=2026-12-01&to=2026-12-19';
    expect(requests.at(-1)).toBe(filtered + '&page=2');
    await click('Previous');
    expect(requests.at(-1)).toBe(filtered + '&page=1');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    sessionStorage.clear();
  }
});

it('allows a slow dashboard read to finish before polling and cancels it on navigation', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  sessionStorage.setItem('opspulse.session', 'fixture');
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  const fetch = vi
    .fn()
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise)
    .mockResolvedValue({ ok: true, json: async () => ({ data: [] }) });
  vi.stubGlobal('fetch', fetch);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<App />));
    await act(async () => vi.advanceTimersByTimeAsync(31000));
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(async () =>
      first.resolve({ ok: true, json: async () => ({ data: emptyDashboard }) }),
    );
    await act(async () => vi.advanceTimersByTimeAsync(30000));
    expect(fetch).toHaveBeenCalledTimes(2);
    const signal = fetch.mock.calls[1][1].signal;
    await act(async () =>
      [...host.querySelectorAll('nav button')].find((b) => b.textContent === 'services').click(),
    );
    expect(signal.aborted).toBe(true);
    await act(async () =>
      second.resolve({ ok: true, json: async () => ({ data: emptyDashboard }) }),
    );
    expect(host.querySelector('main h2').textContent).toBe('Services');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    sessionStorage.clear();
    vi.useRealTimers();
  }
});

it('retries a failed incident list and pages through the active filters', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  sessionStorage.setItem('opspulse.session', 'fixture');
  let unavailable = true;
  const fetch = vi.fn(async (path) => {
    const url = new URL(path, 'https://fixture.example');
    if (url.pathname === '/api/dashboard') return Response.json({ data: emptyDashboard });
    if (url.pathname === '/api/incidents' && unavailable) {
      unavailable = false;
      return { ok: false, json: async () => ({ error: 'List unavailable' }) };
    }
    const page = Number(url.searchParams.get('page') || 1);
    return { ok: true, json: async () => ({ data: { page, items: [], hasMore: page === 1 } }) };
  });
  vi.stubGlobal('fetch', fetch);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const button = (name) => [...host.querySelectorAll('button')].find((b) => b.textContent === name);
  const click = (name) => act(async () => button(name).click());
  try {
    await act(async () => root.render(<App />));
    await click('incidents');
    expect(host.querySelector('[role=alert]').textContent).toContain('List unavailable');
    await click('Retry');
    host.querySelector('[name=search]').value = 'Catalog';
    await click('Apply filters');
    expect(button('Previous').disabled).toBe(true);
    await click('Next');
    expect(fetch.mock.lastCall[0]).toBe('/api/incidents?search=Catalog&page=2');
    expect(button('Next').disabled).toBe(true);
    await click('Previous');
    expect(fetch.mock.lastCall[0]).toBe('/api/incidents?search=Catalog&page=1');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    sessionStorage.clear();
  }
});
