// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

import { matchShellResponse, precacheShell, stripRedirect } from '../src/sw-cache.js';

function makeRedirectedResponse(body: string, init: ResponseInit = {}): Response {
  const response = new Response(body, {
    status: 200,
    statusText: 'OK',
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'content-encoding': 'br',
      'content-length': '12',
      'x-test': 'kept',
      ...init.headers,
    },
    ...init,
  });
  Object.defineProperty(response, 'redirected', { value: true });
  return response;
}

describe('service worker shell cache helpers', () => {
  it('strips redirected=true and stale encoding/length headers while preserving status, headers, and body', async () => {
    const redirected = makeRedirectedResponse('<!doctype html><h1>Enbox Tasks</h1>');
    expect(redirected.redirected).toBe(true);

    const clean = await stripRedirect(redirected);
    expect(clean.redirected).toBe(false);
    expect(clean.status).toBe(200);
    expect(clean.statusText).toBe('OK');
    expect(clean.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(clean.headers.get('content-encoding')).toBeNull();
    expect(clean.headers.get('content-length')).toBeNull();
    expect(clean.headers.get('x-test')).toBe('kept');
    expect(await clean.text()).toBe('<!doctype html><h1>Enbox Tasks</h1>');
  });

  it('returns non-redirected responses untouched', async () => {
    const original = new Response('console.log(1);', {
      status: 200,
      headers: { 'content-type': 'application/javascript' },
    });
    const result = await stripRedirect(original);
    expect(result).toBe(original);
  });

  it('precaches redirected shell files as clean non-redirected entries with cache=reload', async () => {
    const stored = new Map<string, Response>();
    const cache: Pick<Cache, 'put'> = {
      put: async (request, response) => {
        const key = typeof request === 'string'
          ? request
          : request instanceof URL
            ? request.href
            : request.url;
        stored.set(key, response);
      },
    };
    const seenRequests: Request[] = [];
    const fetchMock: typeof fetch = vi.fn(async (input) => {
      const request = input instanceof Request ? input : new Request(input);
      seenRequests.push(request);
      if (request.url.endsWith('/index.html')) {
        return makeRedirectedResponse('<html>shell</html>');
      }
      return new Response('body{}', {
        status: 200,
        headers: { 'content-type': 'text/css' },
      });
    });

    await precacheShell(
      cache,
      ['https://demo-dapp.enbox.id/index.html', 'https://demo-dapp.enbox.id/assets/app.css'],
      fetchMock,
    );

    expect(seenRequests.every((req) => req.cache === 'reload')).toBe(true);
    const cachedIndex = stored.get('https://demo-dapp.enbox.id/index.html');
    expect(cachedIndex).toBeDefined();
    expect(cachedIndex?.redirected).toBe(false);
    expect(cachedIndex?.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(await cachedIndex?.text()).toBe('<html>shell</html>');

    const cachedCss = stored.get('https://demo-dapp.enbox.id/assets/app.css');
    expect(cachedCss?.redirected).toBe(false);
    expect(await cachedCss?.text()).toBe('body{}');
  });

  it('rejects install cleanly without caching when any shell asset returns non-OK', async () => {
    const put = vi.fn(async () => {});
    const fetchMock: typeof fetch = vi.fn(async () => new Response('missing', { status: 404, statusText: 'Not Found' }));

    await expect(
      precacheShell({ put }, ['https://demo-dapp.enbox.id/index.html'], fetchMock),
    ).rejects.toThrow(/Failed to precache .*404 Not Found/);
    expect(put).not.toHaveBeenCalled();
  });

  it('defensively strips redirected=true when serving navigate responses from cache', async () => {
    const staleRedirected = makeRedirectedResponse('<html>cached</html>');
    const cache: Pick<Cache, 'match'> = {
      match: async () => staleRedirected,
    };

    const served = await matchShellResponse(
      cache,
      'https://demo-dapp.enbox.id/index.html',
      new Request('https://demo-dapp.enbox.id/'),
      true,
      vi.fn(),
    );

    expect(served.redirected).toBe(false);
    expect(await served.text()).toBe('<html>cached</html>');
  });
});
