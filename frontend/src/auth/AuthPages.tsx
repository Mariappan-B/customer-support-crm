import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, CheckCircle2, CircleAlert, Clock3, KeyRound, LoaderCircle, LogOut, ShieldAlert,
} from 'lucide-react';
import { api, roleLabels, accountStatusLabels } from '../api';
import { BrandMark } from '../components/BrandMark';
import { PasswordField } from '../components/PasswordField';
import { useAuth } from './AuthContext';
import {
  validateInviteAcceptance, validateLoginForm, validateSignupForm,
} from './validation';

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page">
      <aside className="auth-brand-panel" aria-label="Relay">
        <div className="auth-brand-top">
          <BrandMark className="auth-brand-mark"/>
          <span className="auth-brand-name">Relay</span>
        </div>
        <div className="auth-brand-copy">
          <h1>Support, made simple.</h1>
          <p className="auth-brand-desc">One workspace for better customer relationships.</p>
        </div>
        <p className="auth-brand-foot">Relay customer support workspace</p>
      </aside>
      <main className="auth-form-panel">{children}</main>
    </div>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return <p className="field-error" id={id} role="alert">{message}</p>;
}

function FormAlert({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  return (
    <div className={`auth-alert ${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {tone === 'error' ? <CircleAlert size={17}/> : <CheckCircle2 size={17}/>}
      <span>{children}</span>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? null) as { from?: string; notice?: string } | null;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setServerError('');
    const nextErrors = validateLoginForm({ email, password });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setBusy(true);
    try {
      const user = await login({ email: email.trim().toLowerCase(), password, rememberMe });
      if (user.status === 'PENDING') {
        navigate('/pending', { replace: true });
      } else {
        const from = state?.from && state.from !== '/login' && state.from !== '/signup' ? state.from : '/dashboard';
        navigate(from, { replace: true });
      }
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Unable to sign in. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <div className="auth-card">
        <div className="eyebrow"><span/> RELAY WORKSPACE</div>
        <h2>Welcome back</h2>
        <p className="auth-subtitle">Sign in to continue to your support workspace.</p>
        {state?.notice && <FormAlert tone="success">{state.notice}</FormAlert>}
        {serverError && <FormAlert tone="error">{serverError}</FormAlert>}
        <form className="auth-form" onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              disabled={busy}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              onChange={event => {
                setEmail(event.target.value);
                if (errors.email) setErrors(previous => ({ ...previous, email: undefined }));
              }}
            />
            <FieldError id="login-email-error" message={errors.email}/>
          </div>
          <PasswordField
            id="login-password"
            label="Password"
            name="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            disabled={busy}
            error={errors.password}
            onChange={event => {
              setPassword(event.target.value);
              if (errors.password) setErrors(previous => ({ ...previous, password: undefined }));
            }}
          />
          <div className="auth-row">
            <label className="checkbox" htmlFor="remember-me">
              <input
                id="remember-me"
                name="rememberMe"
                type="checkbox"
                checked={rememberMe}
                disabled={busy}
                onChange={event => setRememberMe(event.target.checked)}
              />
              Remember me
            </label>
          </div>
          <button className="primary auth-submit" type="submit" disabled={busy}>
            {busy ? <><LoaderCircle className="spin" size={17}/> Signing in…</> : <>Sign in <ArrowRight size={17}/></>}
          </button>
        </form>
        <p className="auth-switch">New to Relay? <Link to="/signup">Create an account</Link></p>
      </div>
    </AuthShell>
  );
}

export function SignupPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string; confirmPassword?: string }>({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setServerError('');
    const nextErrors = validateSignupForm({ name, email, password, confirmPassword });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setBusy(true);
    try {
      await register({ name: name.trim(), email: email.trim().toLowerCase(), password });
      navigate('/pending', { replace: true, state: { justRegistered: true } });
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Unable to create your account. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <div className="auth-card">
        <div className="eyebrow"><span/> GET STARTED</div>
        <h2>Create your account</h2>
        <p className="auth-subtitle">Request access to the Relay workspace. An administrator will review your account before it is activated.</p>
        {serverError && <FormAlert tone="error">{serverError}</FormAlert>}
        <form className="auth-form" onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="signup-name">Full name</label>
            <input
              id="signup-name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Your full name"
              maxLength={150}
              value={name}
              disabled={busy}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? 'signup-name-error' : undefined}
              onChange={event => {
                setName(event.target.value);
                if (errors.name) setErrors(previous => ({ ...previous, name: undefined }));
              }}
            />
            <FieldError id="signup-name-error" message={errors.name}/>
          </div>
          <div className="field">
            <label htmlFor="signup-email">Email address</label>
            <input
              id="signup-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              maxLength={254}
              value={email}
              disabled={busy}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? 'signup-email-error' : undefined}
              onChange={event => {
                setEmail(event.target.value);
                if (errors.email) setErrors(previous => ({ ...previous, email: undefined }));
              }}
            />
            <FieldError id="signup-email-error" message={errors.email}/>
          </div>
          <PasswordField
            id="signup-password"
            label="Password"
            name="new-password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            disabled={busy}
            error={errors.password}
            onChange={event => {
              setPassword(event.target.value);
              if (errors.password) setErrors(previous => ({ ...previous, password: undefined }));
            }}
          />
          <p className="field-hint">Use at least 8 characters, including a letter and a number.</p>
          <PasswordField
            id="signup-confirm-password"
            label="Confirm password"
            name="confirm-password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            disabled={busy}
            error={errors.confirmPassword}
            onChange={event => {
              setConfirmPassword(event.target.value);
              if (errors.confirmPassword) setErrors(previous => ({ ...previous, confirmPassword: undefined }));
            }}
          />
          <button className="primary auth-submit" type="submit" disabled={busy}>
            {busy ? <><LoaderCircle className="spin" size={17}/> Creating account…</> : <>Create account <ArrowRight size={17}/></>}
          </button>
        </form>
        <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
      </div>
    </AuthShell>
  );
}

export function PendingPage() {
  const { user, refresh, logout, justRegistered } = useAuth();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  if (!user) return null;

  async function checkStatus() {
    setChecking(true);
    setError('');
    try {
      const updated = await refresh();
      if (updated?.status === 'ACTIVE') navigate('/dashboard', { replace: true });
    } catch {
      setError('Unable to check your account status. Please try again.');
    } finally {
      setChecking(false);
    }
  }

  async function signOut() {
    try {
      await logout();
    } finally {
      navigate('/login', { replace: true });
    }
  }

  return (
    <AuthShell>
      <div className="auth-card auth-state-card">
        <div className="state-icon pending"><Clock3 size={26}/></div>
        <div className="eyebrow"><span/> ACCOUNT STATUS</div>
        <h2>Account pending approval</h2>
        <p className="auth-subtitle">
          Hi {user.name}, your account is waiting for an administrator to approve it. You will be able to access the Relay workspace once it is activated.
        </p>
        {justRegistered && <FormAlert tone="success">Account created successfully. Your sign-in will work after approval.</FormAlert>}
        {error && <FormAlert tone="error">{error}</FormAlert>}
        <dl className="state-details">
          <div><dt>Email</dt><dd>{user.email}</dd></div>
          <div><dt>Role</dt><dd>{roleLabels[user.role]}</dd></div>
          <div><dt>Status</dt><dd>{accountStatusLabels[user.status]}</dd></div>
        </dl>
        <div className="state-actions">
          <button className="primary auth-submit" type="button" onClick={() => void checkStatus()} disabled={checking}>
            {checking ? <><LoaderCircle className="spin" size={17}/> Checking…</> : 'Check approval status'}
          </button>
          <button className="secondary auth-submit" type="button" onClick={() => void signOut()}>
            <LogOut size={16}/> Sign out
          </button>
        </div>
      </div>
    </AuthShell>
  );
}

export function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const outerParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const token = searchParams.get('token') ?? searchParams.get('invite')
    ?? outerParams?.get('invite') ?? outerParams?.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirmPassword?: string }>({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [successEmail, setSuccessEmail] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setServerError('');
    if (!token) {
      setServerError('This invitation link is missing its token. Ask an administrator for a new invite link.');
      return;
    }
    const nextErrors = validateInviteAcceptance({ password, confirmPassword });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setBusy(true);
    try {
      const data = await api<{ message: string; email: string }>('/auth/accept-invite', 'POST', { token, password });
      setSuccessMessage(data.message);
      setSuccessEmail(data.email);
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Unable to accept this invitation.');
    } finally {
      setBusy(false);
    }
  }

  if (successMessage) {
    return (
      <AuthShell>
        <div className="auth-card auth-state-card">
          <div className="state-icon success"><CheckCircle2 size={26}/></div>
          <div className="eyebrow"><span/> INVITATION ACCEPTED</div>
          <h2>You're all set</h2>
          <p className="auth-subtitle">{successMessage}</p>
          <dl className="state-details">
            <div><dt>Email</dt><dd>{successEmail}</dd></div>
            <div><dt>Status</dt><dd>Active</dd></div>
          </dl>
          <Link to="/login" className="primary auth-submit link-button">Continue to sign in <ArrowRight size={17}/></Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="auth-card">
        <div className="state-icon invite"><KeyRound size={24}/></div>
        <div className="eyebrow"><span/> AGENT INVITATION</div>
        <h2>Set your password</h2>
        <p className="auth-subtitle">You have been invited to the Relay workspace. Choose a password to activate your account.</p>
        {serverError && <FormAlert tone="error">{serverError}</FormAlert>}
        <form className="auth-form" onSubmit={submit} noValidate>
          <PasswordField
            id="invite-password"
            label="Password"
            name="new-password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            disabled={busy}
            error={errors.password}
            onChange={event => {
              setPassword(event.target.value);
              if (errors.password) setErrors(previous => ({ ...previous, password: undefined }));
            }}
          />
          <p className="field-hint">Use at least 8 characters, including a letter and a number.</p>
          <PasswordField
            id="invite-confirm-password"
            label="Confirm password"
            name="confirm-password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            disabled={busy}
            error={errors.confirmPassword}
            onChange={event => {
              setConfirmPassword(event.target.value);
              if (errors.confirmPassword) setErrors(previous => ({ ...previous, confirmPassword: undefined }));
            }}
          />
          <button className="primary auth-submit" type="submit" disabled={busy}>
            {busy ? <><LoaderCircle className="spin" size={17}/> Activating…</> : <>Activate account <ArrowRight size={17}/></>}
          </button>
        </form>
        <p className="auth-switch">Already activated? <Link to="/login">Sign in</Link></p>
      </div>
    </AuthShell>
  );
}

export function UnauthorizedPage() {
  const { user } = useAuth();
  return (
    <AuthShell>
      <div className="auth-card auth-state-card">
        <div className="state-icon denied"><ShieldAlert size={26}/></div>
        <div className="eyebrow"><span/> ACCESS RESTRICTED</div>
        <h2>You don't have access to that page</h2>
        <p className="auth-subtitle">
          Your account doesn't have permission to view this area of the workspace.
          {user ? ` You are signed in as ${user.name} (${roleLabels[user.role]}).` : ''}
        </p>
        <Link to="/dashboard" className="primary auth-submit link-button">Back to dashboard <ArrowRight size={17}/></Link>
      </div>
    </AuthShell>
  );
}
