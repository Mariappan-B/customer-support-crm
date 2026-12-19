import { vi } from 'vitest';

export function mockJson(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (data === undefined ? '' : JSON.stringify(data)),
  } as unknown as Response;
}

export type RecordedCall = {
  method: string;
  path: string;
  search: string;
  headers: Record<string, string>;
  body: any;
};

export type MockRoute = (call: RecordedCall) => Response | undefined | Promise<Response | undefined>;

export function installFetch(routes: MockRoute[]) {
  const calls: RecordedCall[] = [];
  const fetchMock = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), 'http://localhost');
    const headers: Record<string, string> = {};
    new Headers(init.headers as HeadersInit | undefined).forEach((value, key) => { headers[key] = value; });
    const body = typeof init.body === 'string' && init.body ? JSON.parse(init.body) : undefined;
    const call: RecordedCall = {
      method: (init.method ?? 'GET').toUpperCase(),
      path: url.pathname,
      search: url.search,
      headers,
      body,
    };
    calls.push(call);
    for (const route of routes) {
      const response = await route(call);
      if (response) return response;
    }
    return mockJson({ error: 'Not mocked', code: 'NOT_MOCKED' }, 404);
  };
  vi.stubGlobal('fetch', vi.fn(fetchMock));
  return { calls, fetchMock };
}

export function sessionUser(overrides: Record<string, unknown> = {}) {
  const now = '2026-12-01T10:00:00.000Z';
  return {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Jordan Agent',
    email: 'jordan@example.com',
    role: 'USER',
    status: 'ACTIVE',
    agentId: null,
    agent: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}
