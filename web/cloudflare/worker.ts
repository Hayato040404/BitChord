/**
 * BitChord's phone-only deployment: the web player and its relay in one
 * Cloudflare Worker.
 *
 * The static build (../app/dist) is served by Workers Static Assets. Requests
 * to /api/* go to the Worker first, where the same relay that runs on a
 * Raspberry Pi or Cloudflare Pages (../shared/src/relay.ts) answers /api/yt,
 * /api/media and /api/lyrics from the Worker's own egress. One origin means no
 * CORS, no extension, no PC and no tunnel: a phone opens the deployment URL
 * and plays.
 *
 * `relayBaseUrl` must be empty in the build (`VITE_RELAY_BASE_URL=`), so the
 * app calls /api/* on this same origin instead of a separate relay.
 */
import { handleRelay } from '../shared/src/relay';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

/**
 * The Render static build that holds the three files too large for a Workers
 * preview account's 5 MiB limit (`beat_this` 23 MB, ONNX runtime wasm 14 MB,
 * `vocals` 9 MB).  On a normal account the full build can be served from the
 * Worker itself and this proxy is unused.  A build with
 * `VITE_HEAVY_ASSET_BASE=/heavy/` sends those three same-origin and the Worker
 * forwards them here, so the browser needs no CORS from Render.
 */
const HEAVY_ASSET_ORIGIN = 'https://bitchord-web-hayato.onrender.com';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/health') {
      return new Response('ok', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    if (pathname === '/api/yt' || pathname === '/api/media' || pathname === '/api/lyrics') {
      return handleRelay(request);
    }
    if (pathname.startsWith('/heavy/')) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
      }
      const headers = new Headers();
      for (const name of ['range', 'if-none-match', 'if-modified-since', 'accept']) {
        const value = request.headers.get(name);
        if (value) headers.set(name, value);
      }
      const upstream = await fetch(`${HEAVY_ASSET_ORIGIN}${pathname.slice('/heavy'.length)}`, {
        method: request.method,
        headers,
        redirect: 'follow',
      });
      const responseHeaders = new Headers(upstream.headers);
      // A Workers response to the page is same-origin; Render sends none of
      // these, and an HTML error page must not be cached as a model.
      responseHeaders.delete('content-security-policy');
      responseHeaders.delete('content-encoding');
      if (!upstream.ok) responseHeaders.set('cache-control', 'no-store');
      return new Response(request.method === 'HEAD' ? null : upstream.body, {
        status: upstream.status,
        headers: responseHeaders,
      });
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
