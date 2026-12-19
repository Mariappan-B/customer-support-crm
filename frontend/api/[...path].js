// Forward the workspace's API requests to the Railway service.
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
      const contentType = request.headers.get('content-type');
      if (contentType) headers.set('content-type', contentType);
      const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
      const upstream = await fetch(target, { method: request.method, headers, body });
      const responseHeaders = new Headers();
      const responseType = upstream.headers.get('content-type');
      if (responseType) responseHeaders.set('content-type', responseType);
      return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
    } catch {
      return Response.json({ error: 'Backend unavailable' }, { status: 502 });
    }
  },
};
