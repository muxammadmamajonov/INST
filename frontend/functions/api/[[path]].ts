// Cloudflare Pages Function — same-origin proxy for the API.
//
// All `https://muddato.uz/api/*` requests land here. We forward them to the
// Fly backend without the browser ever seeing a cross-origin request. That
// kills three classes of failure that produced our `ERR_NETWORK`:
//
//   1. Tracker/extension blockers that quietly drop XHRs to *.fly.dev
//   2. Safari ITP's third-party request restrictions inside Telegram WebView
//   3. CORS preflight overhead on every POST (the bot opens many WebViews
//      and the extra round-trip occasionally times out on poor connections)
//
// `_redirects` with status 200 only works for *internal* paths on Pages;
// proxying to an external origin requires a Pages Function.
//
// Note: hop-by-hop headers and length-modifying headers are stripped before
// forwarding so the response stream the Fly origin emits is preserved as-is.

// (#98) Origin is env-configurable — set `API_ORIGIN` on the Pages project so
// staging/preview can point at a different backend without a code change. The
// default keeps production working out of the box.
const DEFAULT_ORIGIN = 'https://muddato-api.fly.dev';

// (#98) Hard ceiling on the upstream fetch so a hung Fly origin can't hold a
// proxied request open until the platform kills it — return a clean 504.
const UPSTREAM_TIMEOUT_MS = 30_000;

// Headers that must NOT be forwarded across the proxy hop, per RFC 7230 §6.1.
const HOP_BY_HOP = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade',
  // Cloudflare-injected / origin-specific headers that confuse Fly's router.
  'host', 'cf-connecting-ip', 'cf-ipcountry', 'cf-ray', 'cf-visitor',
  'x-forwarded-host', 'x-forwarded-proto',
]);

function stripHopByHop(src: Headers): Headers {
  const out = new Headers();
  src.forEach((v, k) => {
    if (!HOP_BY_HOP.has(k.toLowerCase())) out.set(k, v);
  });
  return out;
}

export const onRequest: PagesFunction<{ API_ORIGIN?: string }> = async ({ request, env }) => {
  const origin = env.API_ORIGIN || DEFAULT_ORIGIN;
  const url = new URL(request.url);
  const target = `${origin}${url.pathname}${url.search}`;

  // Body is only present on methods that can carry one. For GET/HEAD we pass
  // undefined; otherwise we stream the original body straight through.
  const hasBody = !['GET', 'HEAD'].includes(request.method);

  // (#98) Abort the upstream fetch after UPSTREAM_TIMEOUT_MS so a slow/hung
  // origin surfaces as a 504 instead of hanging the request.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers: stripHopByHop(request.headers),
      body: hasBody ? request.body : undefined,
      redirect: 'manual',
      signal: controller.signal,
    });
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return new Response(
      JSON.stringify({ detail: aborted ? 'upstream_timeout' : 'upstream_unreachable' }),
      { status: 504, headers: { 'content-type': 'application/json' } },
    );
  } finally {
    clearTimeout(timer);
  }

  // Mirror the upstream response. We drop hop-by-hop headers on the way back
  // too — Fly sometimes emits `transfer-encoding: chunked` which Cloudflare
  // would otherwise refuse.
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: stripHopByHop(upstream.headers),
  });
};
