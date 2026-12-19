export type Status = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
export type Customer = { id: string; name: string; email: string; phone: string | null; createdAt: string; updatedAt: string };
export type Agent = { id: string; name: string; email: string; createdAt: string; updatedAt: string };
export type Ticket = {
  id: string; subject: string; description: string; status: Status; customerId: string; agentId: string | null;
  customer: Customer; agent: Agent | null; createdAt: string; updatedAt: string;
};
export type Dashboard = { totalCustomers: number; totalTickets: number; openTickets: number; inProgressTickets: number; resolvedTickets: number };
export type TicketPage = { items: Ticket[]; page: number; limit: number; total: number; totalPages: number };

const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? `Request failed (${response.status})`);
  return data as T;
}

export const statusLabels: Record<Status, string> = { OPEN: 'Open', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved' };
export const formatDate = (date: string) => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(date));
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('');
export const shortId = (id: string) => `#${id.slice(-6).toUpperCase()}`;
