// Vercel Node.js serverless proxy to the Railway CRM API.

export default async function handler(req, res) {
  const backendUrl = process.env.BACKEND_URL;

  if (!backendUrl) {
    return res.status(503).json({ error: 'Backend is not configured' });
  }

  try {
    const incoming = new URL(req.url, `https://${req.headers.host}`);
    const target = new URL(backendUrl);

    target.pathname = incoming.pathname;
    target.search = incoming.search;

    const headers = new Headers();

    for (const name of [
      'content-type',
      'accept',
      'cookie',
      'x-csrf-token',
      'origin',
      'referer',
      'user-agent',
      'x-forwarded-for',
      'x-real-ip',
    ]) {
      const value = req.headers[name];
      if (typeof value === 'string') {
        headers.set(name, value);
      }
    }

    if (req.headers.host) {
      headers.set('x-forwarded-host', req.headers.host);
    }

    const body =
      ['GET', 'HEAD'].includes(req.method)
        ? undefined
        : req.body == null
          ? undefined
          : Buffer.isBuffer(req.body) || typeof req.body === 'string'
            ? req.body
            : JSON.stringify(req.body);

    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body,
      redirect: 'manual',
    });

    res.status(upstream.status);

    for (const name of [
      'content-type',
      'cache-control',
      'retry-after',
      'x-ratelimit-limit',
      'x-ratelimit-remaining',
      'x-ratelimit-reset',
    ]) {
      const value = upstream.headers.get(name);
      if (value) res.setHeader(name, value);
    }

    const cookies = upstream.headers.getSetCookie?.() ?? [];
    if (cookies.length) {
      res.setHeader('set-cookie', cookies);
    }

    const responseBody = Buffer.from(await upstream.arrayBuffer());
    return res.send(responseBody);
  } catch (error) {
    console.error('CRM API proxy error:', error);
    return res.status(502).json({ error: 'Backend unavailable' });
  }
}
