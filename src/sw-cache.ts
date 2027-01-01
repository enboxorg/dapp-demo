/**
 * Return a clean copy of a redirected Response so hosts with Pretty URLs
 * (such as Cloudflare Pages redirecting `/index.html` -> `/`) never cache or
 * serve a `redirected: true` response to a navigate request, which browsers
 * abort with `net::ERR_FAILED` per the Fetch specification.
 */
export async function stripRedirect(response: Response): Promise<Response> {
  if (!response.redirected) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  return new Response(await response.arrayBuffer(), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Fetch and cache every production app-shell asset without storing redirected
 * responses, rejecting on any non-OK status to preserve `cache.addAll`
 * install-failure semantics.
 */
export async function precacheShell(
  cache: Pick<Cache, 'put'>,
  urls: readonly string[],
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  await Promise.all(
    urls.map(async (url) => {
      const response = await fetchImpl(new Request(url, { cache: 'reload' }));
      if (!response.ok) {
        throw new Error(`Failed to precache ${url}: ${response.status} ${response.statusText}`);
      }
      await cache.put(url, await stripRedirect(response));
    }),
  );
}

/**
 * Resolve an app-shell entry from cache (falling back to network) and
 * defensively strip `redirected` on navigate responses.
 */
export async function matchShellResponse(
  cache: Pick<Cache, 'match'>,
  target: string,
  request: Request,
  isNavigate: boolean,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const response = (await cache.match(target)) ?? (await fetchImpl(request));
  return isNavigate ? stripRedirect(response) : response;
}
