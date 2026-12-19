import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { installFetch, mockJson, sessionUser } from '../test/helpers';

afterEach(() => {
  window.location.hash = '';
});

const adminUser = sessionUser({
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  name: 'Avery Admin',
  email: 'admin@example.com',
  role: 'ADMIN',
  status: 'ACTIVE',
});

const pendingUser = {
  ...sessionUser({
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    name: 'Priya Pending',
    email: 'priya@example.com',
    role: 'USER',
    status: 'PENDING',
  }),
  invitePending: false,
  inviteExpiresAt: null,
};

describe('role-protected routes and admin user management', () => {
  it('redirects regular users away from admin-only pages to the unauthorized screen', async () => {
    window.location.hash = '#/users';
    const regularUser = sessionUser({ role: 'USER', status: 'ACTIVE' });
    installFetch([
      call => {
        if (call.path === '/api/auth/me') return mockJson({ user: regularUser });
        if (call.path === '/api/health') return mockJson({ status: 'ok' });
        if (call.path === '/api/users') return mockJson({ error: 'Forbidden', code: 'FORBIDDEN' }, 403);
        return undefined;
      },
    ]);

    render(<App/>);
    expect(await screen.findByRole('heading', { name: "You don't have access to that page" })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/unauthorized');
    expect(screen.getByRole('link', { name: /back to dashboard/i })).toHaveAttribute('href', '#/dashboard');
  });

  it('returns unauthenticated users to login and redirects administrators to the originally requested page', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/tickets';
    let signedIn = false;
    const { calls } = installFetch([
      call => {
        if (call.path === '/api/auth/me') {
          return signedIn ? mockJson({ user: adminUser }) : mockJson({ error: 'Authentication required', code: 'UNAUTHENTICATED' }, 401);
        }
        if (call.path === '/api/auth/login') {
          signedIn = true;
          return mockJson({ user: adminUser, csrfToken: 'csrf-admin' });
        }
        if (call.path === '/api/health') return mockJson({ status: 'ok' });
        if (call.path === '/api/customers') return mockJson([]);
        if (call.path === '/api/agents') return mockJson([]);
        if (call.path === '/api/tickets') {
          return mockJson({ items: [], page: 1, limit: 10, total: 0, totalPages: 0 });
        }
        return undefined;
      },
    ]);

    render(<App/>);
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/login');

    await user.type(screen.getByLabelText('Email address'), adminUser.email);
    await user.type(screen.getByLabelText('Password'), 'SecurePass123');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByRole('heading', { name: 'Support tickets' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/tickets');
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(nav).getByRole('link', { name: 'Users' })).toHaveAttribute('href', '#/users');
    expect(within(nav).getByRole('link', { name: 'Agents' })).toHaveAttribute('href', '#/agents');
    expect(screen.getByText('Admin', { selector: '.role-badge' })).toBeInTheDocument();
    expect(calls.some(call => call.path === '/api/auth/login')).toBe(true);
  });

  it('lets administrators approve pending accounts with a CSRF-protected PATCH request', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/users';
    document.cookie = 'relay_csrf=csrf-admin; path=/';
    let status = 'PENDING';
    const currentPending = () => ({ ...pendingUser, status });
    const { calls } = installFetch([
      call => {
        if (call.path === '/api/auth/me') return mockJson({ user: adminUser });
        if (call.path === '/api/health') return mockJson({ status: 'ok' });
        if (call.path === '/api/agents') return mockJson([]);
        if (call.path === '/api/users' && call.method === 'GET') {
          return mockJson({
            items: [currentPending(), { ...adminUser, invitePending: false, inviteExpiresAt: null }],
            page: 1, limit: 100, total: 2, totalPages: 1,
          });
        }
        if (call.path === `/api/users/${pendingUser.id}/status` && call.method === 'PATCH') {
          status = call.body.status;
          return mockJson(currentPending());
        }
        return undefined;
      },
    ]);

    render(<App/>);
    expect(await screen.findByRole('heading', { name: 'User accounts' })).toBeInTheDocument();
    expect(await screen.findByText('Priya Pending')).toBeInTheDocument();
    expect(screen.getByText('2 accounts in the workspace')).toBeInTheDocument();

    const row = screen.getByText('Priya Pending').closest('tr')!;
    await user.click(within(row).getByRole('button', { name: 'Approve' }));

    expect(await screen.findByText('Account approved.')).toBeInTheDocument();
    const patchCall = calls.find(call => call.method === 'PATCH');
    expect(patchCall).toBeTruthy();
    expect(patchCall?.path).toBe(`/api/users/${pendingUser.id}/status`);
    expect(patchCall?.body).toEqual({ status: 'ACTIVE' });
    expect(patchCall?.headers['x-csrf-token']).toBe('csrf-admin');

    await waitFor(() => {
      const updatedRow = screen.getByText('Priya Pending').closest('tr')!;
      expect(within(updatedRow).getByText('Active', { selector: '.account-badge' })).toBeInTheDocument();
      expect(within(updatedRow).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    });

    // Search input debounces and refetches with the search query.
    const search = screen.getByLabelText('Search user accounts');
    await user.type(search, 'priya');
    await waitFor(() => {
      expect(calls.some(call => call.path === '/api/users' && call.search.includes('search=priya'))).toBe(true);
    });
  });
});
