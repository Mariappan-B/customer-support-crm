// Same-origin serverless proxy from the Vercel frontend to the Railway API.
// Cookies, CSRF headers, Origin and client IP information are forwarded so
// server-side sessions and CSRF/origin checks work behind the proxy.
export default {
  async fetch(request) {
    if (!process.env.BACKEND_URL) {
      return Response.json({ error: 'Backend is not configured' }, { status: 503 });
    }
    try {
      const incoming = new URL(request.url);
      const target = new URL(process.env.BACKEND_URL);
      target.pathname = incoming.pathname;
      target.search = incoming.search;

      const headers = new Headers();
      for (const name of [
        'content-type', 'accept', 'cookie', 'x-csrf-token', 'origin', 'referer',
        'user-agent', 'x-forwarded-for', 'x-real-ip',
      ]) {
        const value = request.headers.get(name);
        if (value) headers.set(name, value);
      }
      // Make sure the API sees a forwarded host matching this deployment so
      // same-origin requests remain distinguishable from cross-origin ones.
      const host = request.headers.get('host');
      if (host) headers.set('x-forwarded-host', host);
      if (!headers.has('x-forwarded-for')) {
        const clientIp = request.headers.get('x-real-ip') || request.headers.get('x-vercel-forwarded-for');
        if (clientIp) headers.set('x-forwarded-for', clientIp.split(',')[0].trim());
      }

      const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
      const upstream = await fetch(target, { method: request.method, headers, body, redirect: 'manual' });

      const responseHeaders = new Headers();
      for (const name of ['content-type', 'cache-control', 'retry-after', 'x-ratelimit-limit', 'x-ratelimit-remaining', 'x-ratelimit-reset']) {
        const value = upstream.headers.get(name);
        if (value) responseHeaders.set(name, value);
      }
      const setCookies = typeof upstream.headers.getSetCookie === 'function'
        ? upstream.headers.getSetCookie()
        : [];
      if (setCookies.length) {
        for (const cookie of setCookies) responseHeaders.append('set-cookie', cookie);
      } else {
        const singleCookie = upstream.headers.get('set-cookie');
        if (singleCookie) responseHeaders.append('set-cookie', singleCookie);
      }
      return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
    } catch {
      return Response.json({ error: 'Backend unavailable' }, { status: 502 });
    }
  },
};
