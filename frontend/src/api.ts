export type Status = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
export type Role = 'ADMIN' | 'USER';
export type AccountStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'DISABLED';

export type Customer = { id: string; name: string; email: string; phone: string | null; createdAt: string; updatedAt: string };
export type AgentUserSummary = { id: string; name: string; email: string; role: Role; status: AccountStatus };
export type Agent = {
  id: string; name: string; email: string; createdAt: string; updatedAt: string;
  user?: AgentUserSummary | null;
};
export type User = {
  id: string; name: string; email: string; role: Role; status: AccountStatus;
  agentId: string | null; agent: Agent | null; createdAt: string; updatedAt: string;
};
export type AdminUser = User & { invitePending: boolean; inviteExpiresAt: string | null };
export type UserPage = { items: AdminUser[]; page: number; limit: number; total: number; totalPages: number };
export type Ticket = {
  id: string; subject: string; description: string; status: Status; customerId: string; agentId: string | null;
  customer: Customer; agent: Agent | null; createdAt: string; updatedAt: string;
};
export type Dashboard = {
  totalCustomers: number; totalTickets: number; openTickets: number; inProgressTickets: number; resolvedTickets: number;
  totalAgents?: number; totalUsers?: number; pendingAccounts?: number;
};
export type TicketPage = { items: Ticket[]; page: number; limit: number; total: number; totalPages: number };
export type AuthResponse = { user: User; csrfToken: string; message?: string };
export type InviteResponse = { user: AdminUser; inviteToken: string; inviteExpiresAt: string; invitePath: string };

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  for (const part of document.cookie.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) {
      try {
        return decodeURIComponent(part.slice(separator + 1).trim());
      } catch {
        return part.slice(separator + 1).trim();
      }
    }
  }
  return null;
}

// CSRF tokens live only in memory (with a readable companion cookie for
// refresh restoration) and are never written to localStorage.
let csrfToken: string | null = null;

export function rememberCsrfToken(token?: string | null): void {
  if (token === undefined) {
    csrfToken = readCookie('relay_csrf') ?? '';
  } else {
    csrfToken = token ?? '';
  }
}

function currentCsrfToken(): string {
  return csrfToken || readCookie('relay_csrf') || '';
}

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (UNSAFE_METHODS.has(method.toUpperCase())) {
    const token = currentCsrfToken();
    if (token) headers['X-CSRF-Token'] = token;
  }
  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data: any = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    const detail = Array.isArray(data?.details) && typeof data.details[0]?.message === 'string'
      ? data.details[0].message as string
      : null;
    const message = detail
      ? `${data?.error ?? 'Validation failed'}: ${detail}`
      : (data?.error ?? `Request failed (${response.status})`);
    const error = new ApiError(response.status, message, data?.code, data?.details);
    if (response.status === 401 && path !== '/auth/login' && path !== '/auth/register' && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('relay:unauthorized'));
    }
    throw error;
  }
  return data as T;
}

export const statusLabels: Record<Status, string> = { OPEN: 'Open', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved' };
export const accountStatusLabels: Record<AccountStatus, string> = {
  PENDING: 'Pending', ACTIVE: 'Active', REJECTED: 'Rejected', DISABLED: 'Disabled',
};
export const roleLabels: Record<Role, string> = { ADMIN: 'Admin', USER: 'Agent' };
export const formatDate = (date: string) => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(date));
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('');
export const shortId = (id: string) => `#${id.slice(-6).toUpperCase()}`;
