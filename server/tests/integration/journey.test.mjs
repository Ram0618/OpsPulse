import { afterEach, expect, it, vi } from 'vitest';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import express from 'express';
import api from '../../src/app.js';
import { fixture } from '../fixtures/journey-fixture.mjs';
import { traceBrowser } from './browser-trace.mjs';

const dist = fileURLToPath(new URL('../../../client/dist/', import.meta.url));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const browsers = process.env.OPSPULSE_TEST_BROWSER
  ? [process.env.OPSPULSE_TEST_BROWSER]
  : [
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      '/usr/bin/chromium',
      '/usr/bin/google-chrome',
    ].filter(existsSync);
const engines = ['jsdom', ...browsers];
it.each(engines)(
  'runs the built React app through Express using %s',
  async (engine) => {
    vi.stubEnv('JWT_SECRET', 'fixture-only-browser-journey-secret-12345');
    const tick = fixture();
    const html = await readFile(join(dist, 'index.html'), 'utf8');
    const driver = fileURLToPath(new URL('../fixtures/journey-driver.js', import.meta.url));
    const host = express();
    const report = Promise.withResolvers();
    let lastPath = '(no request received)';
    let stage = 'waiting for the journey driver';
    let diagnostics = '';
    const events = [];
    const requests = [];
    const keyboard = Promise.withResolvers();
    host.post('/press-escape', async (_, res) => {
      const press = await keyboard.promise;
      await press();
      res.sendStatus(204);
    });
    host.post('/stage', express.text(), (req, res) => {
      stage = req.body;
      res.sendStatus(204);
    });
    host.use((req, res, next) => {
      lastPath = req.path;
      res.on('finish', () => requests.push([req.path, res.statusCode, res.get('Content-Type')]));
      next();
    });
    host.get('/', (_, res) =>
      res.send(html.replace('</body>', '<script defer src="/driver.js"></script></body>')),
    );
    host.get('/driver.js', (_, res) => res.sendFile(driver));
    host.post('/tick', async (_, res) => {
      await tick();
      res.sendStatus(204);
    });
    host.post('/result', express.json(), (req, res) => {
      res.sendStatus(204);
      report.resolve(req.body);
    });
    host.use(express.static(dist), api);
    const profile = engine !== 'jsdom' ? await mkdtemp(join(tmpdir(), 'opspulse-journey-')) : null;
    const server = host.listen(0, '127.0.0.1');
    let child, exited, deadline, dom;
    try {
      await once(server, 'listening');
      const url = 'http://127.0.0.1:' + server.address().port;
      const outcomes = [report.promise];
      if (profile) {
        const page = await fetch(url);
        const document = await page.text();
        expect(page.headers.get('content-type')).toMatch(/text\/html/);
        const assets = [...document.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
        expect(assets).toContain('/driver.js');
        expect(assets.some((path) => path.startsWith('/assets/') && path.endsWith('.js'))).toBe(
          true,
        );
        for (const path of assets) {
          const asset = await fetch(new URL(path, url));
          expect(asset.status).toBe(200);
          expect(asset.headers.get('content-type')).toMatch(
            path.endsWith('.css') ? /text\/css/ : /javascript/,
          );
          expect((await asset.text()).length).toBeGreaterThan(0);
        }
        requests.length = 0;
        lastPath = '(no browser request)';
        child = spawn(
          engine,
          [
            '--headless=new',
            engine.includes('chrome.exe') ? '--window-size=420,840' : '--window-size=1280,900',
            '--disable-gpu',
            '--no-first-run',
            '--no-default-browser-check',
            '--disable-background-networking',
            '--remote-debugging-port=0',
            '--remote-debugging-address=127.0.0.1',
            '--user-data-dir=' + profile,
            url,
          ],
          { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true },
        );
        let attached = false;
        child.stderr.on('data', (chunk) => {
          diagnostics = (diagnostics + chunk).slice(-4000);
          const endpoint = diagnostics.match(
            /DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[\w-]+)\s/,
          );
          if (endpoint && !attached) {
            attached = true;
            traceBrowser(endpoint[1], events)
              .then(keyboard.resolve)
              .catch((err) => events.push(err.message));
          }
        });
        exited = once(child, 'exit');
        outcomes.push(exited.then(([code]) => ({ error: 'Browser exit ' + code })));
      } else {
        const { JSDOM } = createRequire(new URL('../../../client/package.json', import.meta.url))(
          'jsdom',
        );
        dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
        dom.window.fetch = (path, options) => fetch(new URL(path, url), options);
        dom.window.AbortController = AbortController;
        dom.window.HTMLDialogElement.prototype.showModal = function () {
          this.open = true;
        };
        dom.window.HTMLDialogElement.prototype.close = function () {
          this.open = false;
        };
        dom.window.ResizeObserver = class {
          observe() {}
          disconnect() {}
          unobserve() {}
        };
        const bundle = dom.window.document.querySelector('script[type=module]').src;
        dom.window.eval(await (await fetch(bundle)).text());
        dom.window.eval(await readFile(driver, 'utf8'));
      }
      const result = await Promise.race([
        ...outcomes,
        new Promise((resolve) => {
          deadline = setTimeout(
            () => resolve({ error: 'Browser journey timed out. Last path: ' + lastPath }),
            30000,
          );
        }),
      ]);
      expect(result, JSON.stringify({ stage, requests, events, diagnostics })).toEqual({
        success: true,
      });
      expect(
        requests.filter(([path, status]) => path.startsWith('/api/') && status >= 400),
      ).toEqual([]);
      expect(events.filter((e) => typeof e === 'string' && e !== 'attached to renderer')).toEqual(
        [],
      );
    } finally {
      clearTimeout(deadline);
      dom?.window.close();
      if (child && child.exitCode === null && child.signalCode === null) child.kill();
      if (exited) await exited.catch(() => {});
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      if (profile)
        await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
    }
  },
  45000,
);
