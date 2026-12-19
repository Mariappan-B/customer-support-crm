import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { UserRole, UserStatus } from '@prisma/client';
import { app } from '../src/app';
import { db } from '../src/db';
import { hashPassword } from '../src/auth/passwords';

export async function startTestServer(): Promise<{ base: string; close: () => Promise<void> }> {
  const server: Server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    base,
    close: () => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())),
  };
}

type ApiResponse = { status: number; data: any; headers: Headers };

export class ApiClient {
  private cookies = new Map<string, string>();
  csrfToken = '';

  constructor(private readonly base: string) {}

  cookieHeader(): string {
    return [...this.cookies.entries()].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  async request(
    method: string,
    path: string,
    body?: unknown,
    options: { csrf?: boolean; headers?: Record<string, string> } = {},
  ): Promise<ApiResponse> {
    const headers: Record<string, string> = { ...options.headers };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const cookie = this.cookieHeader();
    if (cookie) headers.cookie = cookie;
    if (options.csrf !== false && this.csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      headers['x-csrf-token'] = this.csrfToken;
    }
    const response = await fetch(`${this.base}/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookies = response.headers.getSetCookie();
    for (const cookieValue of setCookies) {
      const [pair, ...attributes] = cookieValue.split(';');
      const separator = pair.indexOf('=');
      if (separator < 0) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const expired = attributes.some(attribute =>
        /max-age\s*=\s*0/i.test(attribute) || /expires\s*=\s*thu,\s*01\s+jan\s+1970/i.test(attribute));
      if (expired || !value) this.cookies.delete(name);
      else this.cookies.set(name, value);
      if (name === 'relay_csrf') {
        if (expired) this.csrfToken = '';
        else this.csrfToken = decodeURIComponent(value);
      }
    }
    const text = await response.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (data && typeof data.csrfToken === 'string') this.csrfToken = data.csrfToken;
    return { status: response.status, data, headers: response.headers };
  }

  get(path: string) { return this.request('GET', path); }
  post(path: string, body?: unknown, options?: { csrf?: boolean; headers?: Record<string, string> }) {
    return this.request('POST', path, body, options);
  }
  patch(path: string, body?: unknown, options?: { csrf?: boolean; headers?: Record<string, string> }) {
    return this.request('PATCH', path, body, options);
  }
  delete(path: string, options?: { csrf?: boolean; headers?: Record<string, string> }) {
    return this.request('DELETE', path, undefined, options);
  }
}

export async function createUser(options: {
  role?: UserRole;
  status?: UserStatus;
  email?: string;
  name?: string;
  password?: string;
  agentId?: string | null;
}) {
  const email = options.email ?? `user-${randomUUID()}@example.com`;
  const password = options.password ?? `TestPass${randomUUID().slice(0, 8)}1`;
  const user = await db.user.create({
    data: {
      name: options.name ?? 'Test User',
      email,
      passwordHash: await hashPassword(password),
      role: options.role ?? 'USER',
      status: options.status ?? 'ACTIVE',
      agentId: options.agentId ?? null,
    },
  });
  return { user, email, password };
}

export async function loginClient(base: string, email: string, password: string, rememberMe = false) {
  const client = new ApiClient(base);
  const response = await client.post('/auth/login', { email, password, rememberMe });
  if (response.status !== 200) throw new Error(`Login failed with ${response.status}: ${JSON.stringify(response.data)}`);
  return client;
}

export function newEmail(prefix: string): string {
  return `${prefix}-${randomUUID()}@example.com`;
}
