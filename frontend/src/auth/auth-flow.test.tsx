import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { installFetch, mockJson, sessionUser } from '../test/helpers';

function unauthenticated() {
  return mockJson({ error: 'Authentication required', code: 'UNAUTHENTICATED' }, 401);
}

describe('authentication UI', () => {
  beforeEach(() => {
    window.location.hash = '#/login';
  });

  afterEach(() => {
    window.location.hash = '';
  });

  it('renders the split-screen branding, validates empty login, toggles password visibility and signs in', async () => {
    const user = userEvent.setup();
    let loggedOut = false;
    const userRecord = sessionUser({ name: 'Jordan Agent', role: 'USER', status: 'ACTIVE' });
    const { calls } = installFetch([
      call => {
        if (call.path === '/api/auth/me') return unauthenticated();
        if (call.path === '/api/auth/login' && call.method === 'POST') {
          return mockJson({ user: userRecord, csrfToken: 'csrf-login-token' });
        }
        if (call.path === '/api/auth/logout') {
          loggedOut = true;
          return mockJson({ success: true });
        }
        if (call.path === '/api/health') return mockJson({ status: 'ok' });
        if (call.path === '/api/dashboard') {
          return mockJson({
            totalCustomers: 3, totalTickets: 4, openTickets: 1, inProgressTickets: 1, resolvedTickets: 2,
          });
        }
        if (call.path === '/api/tickets') {
          return mockJson({ items: [], page: 1, limit: 6, total: 0, totalPages: 0 });
        }
        return undefined;
      },
    ]);

    render(<App/>);

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getByText('Support, made simple.')).toBeInTheDocument();
    expect(screen.getByText('One workspace for better customer relationships.')).toBeInTheDocument();
    expect(screen.getByText('Relay', { selector: '.auth-brand-name' })).toBeInTheDocument();
    expect(screen.queryByText('Forgot password?')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '#/signup');

    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: /show password/i }));
    expect(password).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: /hide password/i }));
    expect(password).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByText('Email address is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(calls.some(call => call.path === '/api/auth/login')).toBe(false);

    await user.type(screen.getByLabelText('Email address'), 'JORDAN@example.com');
    await user.type(password, 'SecurePass123');
    await user.click(screen.getByRole('checkbox', { name: /remember me/i }));
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByRole('heading', { name: 'Support overview' })).toBeInTheDocument();
    const loginCall = calls.find(call => call.path === '/api/auth/login');
    expect(loginCall).toBeTruthy();
    expect(loginCall?.body).toEqual({ email: 'jordan@example.com', password: 'SecurePass123', rememberMe: true });
    expect(loginCall?.headers['x-csrf-token']).toBeUndefined();

    // Role-aware navigation and account details for a regular user.
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(nav).getByRole('link', { name: 'Overview' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Customers' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Tickets' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Profile' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Agents' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Jordan Agent').length).toBeGreaterThan(0);
    expect(screen.getByText('Agent', { selector: '.role-badge' })).toBeInTheDocument();
    expect(screen.getByText('Active', { selector: '.account-badge' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /sign out/i }));
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(loggedOut).toBe(true);
    const logoutCall = calls.find(call => call.path === '/api/auth/logout');
    expect(logoutCall?.headers['x-csrf-token']).toBe('csrf-login-token');
    expect(window.location.hash).toBe('#/login');
  });

  it('validates signup fields and shows the pending approval screen after registering', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/signup';
    const pendingUser = sessionUser({
      name: 'New Agent', email: 'new.agent@example.com', role: 'USER', status: 'PENDING',
    });
    const { calls } = installFetch([
      call => {
        if (call.path === '/api/auth/me') return unauthenticated();
        if (call.path === '/api/auth/register') return mockJson({ user: pendingUser, csrfToken: 'csrf-register' }, 201);
        if (call.path === '/api/auth/logout') return mockJson({ success: true });
        return undefined;
      },
    ]);

    render(<App/>);
    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '#/login');

    await user.type(screen.getByLabelText('Full name'), 'New Agent');
    await user.type(screen.getByLabelText('Email address'), 'new.agent@example.com');
    await user.type(screen.getByLabelText(/^Password$/), 'SecurePass123');
    await user.type(screen.getByLabelText('Confirm password'), 'DifferentPass123');
    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument();
    expect(calls.some(call => call.path === '/api/auth/register')).toBe(false);

    await user.clear(screen.getByLabelText('Confirm password'));
    await user.type(screen.getByLabelText('Confirm password'), 'SecurePass123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('heading', { name: 'Account pending approval' })).toBeInTheDocument();
    expect(screen.getAllByText('new.agent@example.com').length).toBeGreaterThan(0);
    expect(screen.getByText(/Administrator|administrator/)).toBeInTheDocument();
    expect(await screen.findByText(/Account created successfully/)).toBeInTheDocument();
    expect(window.location.hash).toBe('#/pending');
    const registerCall = calls.find(call => call.path === '/api/auth/register');
    expect(registerCall?.body).toEqual({
      name: 'New Agent', email: 'new.agent@example.com', password: 'SecurePass123',
    });
    expect(registerCall?.body.role).toBeUndefined();
    expect(registerCall?.body.status).toBeUndefined();
  });

  it('accepts an invitation token from the link and activates the account', async () => {
    const user = userEvent.setup();
    window.location.hash = '#/accept-invite?token=invite-token-1234567890abcdef';
    const { calls } = installFetch([
      call => {
        if (call.path === '/api/auth/me') return unauthenticated();
        if (call.path === '/api/auth/accept-invite') {
          return mockJson({ message: 'Invitation accepted. You can now sign in.', email: 'invited@example.com' });
        }
        return undefined;
      },
    ]);

    render(<App/>);
    expect(await screen.findByRole('heading', { name: 'Set your password' })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Password$/), 'InvitePass123');
    await user.type(screen.getByLabelText('Confirm password'), 'InvitePass123');
    await user.click(screen.getByRole('button', { name: /activate account/i }));

    expect(await screen.findByRole('heading', { name: "You're all set" })).toBeInTheDocument();
    expect(screen.getByText('invited@example.com')).toBeInTheDocument();
    const acceptCall = calls.find(call => call.path === '/api/auth/accept-invite');
    expect(acceptCall?.body).toEqual({ token: 'invite-token-1234567890abcdef', password: 'InvitePass123' });
    expect(acceptCall?.headers['x-csrf-token']).toBeUndefined();
  });
});
