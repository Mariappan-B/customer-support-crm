import { useState, type FormEvent } from 'react';
import { CheckCircle2, LoaderCircle } from 'lucide-react';
import { accountStatusLabels, formatDate, initials, roleLabels } from '../api';
import { useAuth } from '../auth/AuthContext';
import { validatePasswordChange } from '../auth/validation';
import { PasswordField } from '../components/PasswordField';

export function ProfilePage() {
  const { user, changePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{ currentPassword?: string; newPassword?: string; confirmPassword?: string }>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  if (!user) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');
    const nextErrors = validatePasswordChange({ currentPassword, newPassword, confirmPassword });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setBusy(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Password updated successfully. Other sessions have been signed out.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update your password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span/> ACCOUNT SETTINGS</div>
          <h1>Profile</h1>
          <p>Review your account details and keep your password up to date.</p>
        </div>
      </div>
      <div className="profile-grid">
      <section className="panel profile-card">
        <div className="panel-heading"><div><h2>Account profile</h2><p>Your Relay account and access details</p></div></div>
        <div className="profile-body">
          <div className="profile-identity">
            <span className="avatar avatar-0 avatar-large profile-avatar">{initials(user.name)}</span>
            <div>
              <strong>{user.name}</strong>
              <span>{user.email}</span>
            </div>
          </div>
          <div className="profile-badges">
            <span className={`role-badge role-${user.role.toLowerCase()}`}>{roleLabels[user.role]} · {user.role}</span>
            <span className={`account-badge account-${user.status.toLowerCase()}`}>{accountStatusLabels[user.status]}</span>
          </div>
          <dl className="detail-list">
            <div><dt>Full name</dt><dd>{user.name}</dd></div>
            <div><dt>Email address</dt><dd>{user.email}</dd></div>
            <div><dt>Role</dt><dd>{roleLabels[user.role]} ({user.role})</dd></div>
            <div><dt>Account status</dt><dd>{accountStatusLabels[user.status]}</dd></div>
            <div>
              <dt>Linked agent</dt>
              <dd>{user.agent ? `${user.agent.name} · ${user.agent.email}` : user.role === 'USER' ? 'No agent record linked yet' : 'Not applicable for administrators'}</dd>
            </div>
            <div><dt>Member since</dt><dd>{formatDate(user.createdAt)}</dd></div>
          </dl>
        </div>
      </section>

      <section className="panel profile-card">
        <div className="panel-heading"><div><h2>Change password</h2><p>Choose a new password for your account</p></div></div>
        <div className="profile-body">
          {notice && <div className="success-banner" role="status"><CheckCircle2 size={16}/>{notice}</div>}
          {error && <div className="error-banner" role="alert"><span>{error}</span></div>}
          <form className="auth-form profile-form" onSubmit={submit} noValidate>
            <PasswordField
              id="profile-current-password"
              label="Current password"
              autoComplete="current-password"
              value={currentPassword}
              disabled={busy}
              error={errors.currentPassword}
              onChange={event => {
                setCurrentPassword(event.target.value);
                if (errors.currentPassword) setErrors(previous => ({ ...previous, currentPassword: undefined }));
              }}
            />
            <PasswordField
              id="profile-new-password"
              label="New password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={newPassword}
              disabled={busy}
              error={errors.newPassword}
              onChange={event => {
                setNewPassword(event.target.value);
                if (errors.newPassword) setErrors(previous => ({ ...previous, newPassword: undefined }));
              }}
            />
            <PasswordField
              id="profile-confirm-password"
              label="Confirm new password"
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              value={confirmPassword}
              disabled={busy}
              error={errors.confirmPassword}
              onChange={event => {
                setConfirmPassword(event.target.value);
                if (errors.confirmPassword) setErrors(previous => ({ ...previous, confirmPassword: undefined }));
              }}
            />
            <p className="field-hint">Use at least 8 characters, including a letter and a number. Changing your password signs out all other sessions.</p>
            <div className="form-actions">
              <button type="submit" className="primary" disabled={busy}>
                {busy ? <><LoaderCircle className="spin" size={16}/> Updating…</> : 'Update password'}
              </button>
            </div>
          </form>
        </div>
      </section>
      </div>
    </>
  );
}
