import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check, Copy, LoaderCircle, Search, UserPlus,
} from 'lucide-react';
import {
  api, accountStatusLabels, formatDate, initials, roleLabels,
  type AccountStatus, type AdminUser, type Agent, type InviteResponse, type Role, type UserPage,
} from '../api';
import { useAuth } from '../auth/AuthContext';
import { validateEmail, validateName } from '../auth/validation';
import { DialogFrame } from '../components/DialogFrame';

function AccountBadge({ status }: { status: AccountStatus }) {
  return <span className={`account-badge account-${status.toLowerCase()}`}>{accountStatusLabels[status]}</span>;
}

function InviteDialog({ agents, close, onInvited }: { agents: Agent[]; close: () => void; onInvited: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [agentId, setAgentId] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<InviteResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const unlinkedAgents = useMemo(() => agents.filter(agent => !agent.user), [agents]);
  const inviteUrl = result ? `${window.location.origin}${result.invitePath}` : '';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    const nextErrors = { name: validateName(name) ?? undefined, email: validateEmail(email) ?? undefined };
    setErrors(nextErrors);
    if (nextErrors.name || nextErrors.email) return;
    setBusy(true);
    try {
      const data = await api<InviteResponse>('/users/invite', 'POST', {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        ...(agentId ? { agentId } : {}),
      });
      setResult(data);
      onInvited();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create the invitation.');
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (result) {
    return (
      <DialogFrame title="Invitation created" subtitle={`One-time link for ${result.user.email}`} close={close}>
        <div className="invite-result">
          <div className="auth-alert success" role="status"><Check size={17}/><span>Share this link securely with the agent so they can set their own password.</span></div>
          <div className="field">
            <label htmlFor="invite-link">Invitation link</label>
            <div className="copy-row">
              <input id="invite-link" readOnly value={inviteUrl} onFocus={event => event.currentTarget.select()}/>
              <button type="button" className="secondary" onClick={() => void copyLink()}>
                <Copy size={15}/> {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
          <p className="field-hint">This link is shown once and expires on {formatDate(result.inviteExpiresAt)}.</p>
          <div className="form-actions"><button type="button" className="primary" onClick={close}>Done</button></div>
        </div>
      </DialogFrame>
    );
  }

  return (
    <DialogFrame title="Invite an agent" subtitle="Create an account linked to an existing agent without sharing an initial password." close={close}>
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="invite-name">Full name</label>
          <input id="invite-name" value={name} maxLength={150} disabled={busy} placeholder="Agent's full name" aria-invalid={errors.name ? true : undefined} onChange={event => { setName(event.target.value); if (errors.name) setErrors(previous => ({ ...previous, name: undefined })); }}/>
          {errors.name && <p className="field-error" role="alert">{errors.name}</p>}
        </div>
        <div className="field">
          <label htmlFor="invite-email">Email address</label>
          <input id="invite-email" type="email" value={email} maxLength={254} disabled={busy} placeholder="agent@company.com" aria-invalid={errors.email ? true : undefined} onChange={event => { setEmail(event.target.value); if (errors.email) setErrors(previous => ({ ...previous, email: undefined })); }}/>
          {errors.email && <p className="field-error" role="alert">{errors.email}</p>}
        </div>
        <div className="field">
          <label htmlFor="invite-agent">Existing agent <span className="optional">Optional</span></label>
          <select id="invite-agent" value={agentId} disabled={busy} onChange={event => setAgentId(event.target.value)}>
            <option value="">Link later</option>
            {unlinkedAgents.map(agent => <option key={agent.id} value={agent.id}>{agent.name} · {agent.email}</option>)}
          </select>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="secondary" onClick={close} disabled={busy}>Cancel</button>
          <button type="submit" className="primary" disabled={busy}>{busy ? 'Creating invite…' : 'Create invitation'}</button>
        </div>
      </form>
    </DialogFrame>
  );
}

function UserDetailDialog({ user, close }: { user: AdminUser; close: () => void }) {
  return (
    <DialogFrame title={user.name} subtitle={user.email} close={close}>
      <dl className="detail-list">
        <div><dt>Name</dt><dd>{user.name}</dd></div>
        <div><dt>Email</dt><dd>{user.email}</dd></div>
        <div><dt>Role</dt><dd>{roleLabels[user.role]} ({user.role})</dd></div>
        <div><dt>Status</dt><dd><AccountBadge status={user.status}/></dd></div>
        <div><dt>Linked agent</dt><dd>{user.agent ? `${user.agent.name} · ${user.agent.email}` : 'Not linked'}</dd></div>
        <div><dt>Invitation</dt><dd>{user.invitePending ? `Pending until ${user.inviteExpiresAt ? formatDate(user.inviteExpiresAt) : 'expiry'}` : 'None'}</dd></div>
        <div><dt>Created</dt><dd>{formatDate(user.createdAt)}</dd></div>
        <div><dt>Updated</dt><dd>{formatDate(user.updatedAt)}</dd></div>
      </dl>
      <div className="form-actions"><button type="button" className="primary" onClick={close}>Close</button></div>
    </DialogFrame>
  );
}

export function UserManagementPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [detailUser, setDetailUser] = useState<AdminUser | null>(null);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      const query = new URLSearchParams({ limit: '100' });
      if (search.trim()) query.set('search', search.trim());
      Promise.all([api<UserPage>(`/users?${query}`), api<Agent[]>('/agents')])
        .then(([page, agentList]) => {
          if (!active) return;
          setUsers(page.items);
          setTotal(page.total);
          setAgents(agentList);
        })
        .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Unable to load users.'); })
        .finally(() => { if (active) setLoading(false); });
    }, search ? 200 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search, revision]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function runAction(id: string, action: () => Promise<unknown>, message: string) {
    setBusyId(id);
    setActionError('');
    setNotice('');
    try {
      await action();
      setNotice(message);
      setDetailUser(null);
      setRevision(value => value + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'The action could not be completed.');
    } finally {
      setBusyId(null);
    }
  }

  const updateStatus = (target: AdminUser, status: 'ACTIVE' | 'REJECTED' | 'DISABLED', message: string) =>
    runAction(target.id, () => api(`/users/${target.id}/status`, 'PATCH', { status }), message);
  const updateRole = (target: AdminUser, role: Role) =>
    runAction(target.id, () => api(`/users/${target.id}/role`, 'PATCH', { role }), 'Account role updated.');
  const updateAgent = (target: AdminUser, agentId: string) =>
    runAction(target.id, () => api(`/users/${target.id}/agent`, 'PATCH', { agentId: agentId || null }), 'Agent link updated.');

  return (
    <section className="panel list-panel users-panel">
      <div className="list-heading">
        <div><h2>User accounts</h2><p>{total} account{total === 1 ? '' : 's'} in the workspace</p></div>
        <div className="users-toolbar">
          <div className="search-box">
            <Search size={17}/>
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search name or email"
              aria-label="Search user accounts"
            />
          </div>
          <button className="primary" type="button" onClick={() => setInviteOpen(true)}><UserPlus size={17}/> Invite agent</button>
        </div>
      </div>

      {actionError && <div className="error-banner inline-banner" role="alert"><span>{actionError}</span><button type="button" onClick={() => setActionError('')}>Dismiss</button></div>}
      {notice && <div className="success-banner" role="status"><Check size={16}/>{notice}</div>}

      {error ? <div className="error-banner">{error}</div>
        : loading && !users.length ? <div className="loading"><LoaderCircle size={20} className="spin"/> Loading accounts…</div>
        : !users.length ? <div className="empty">No user accounts found.</div>
        : <div className="table-scroll"><table>
          <thead><tr><th>Account</th><th>Role</th><th>Status</th><th>Linked agent</th><th>Actions</th></tr></thead>
          <tbody>{users.map((account, index) => {
            const isSelf = account.id === currentUser?.id;
            const busy = busyId === account.id;
            const availableAgents = agents.filter(agent => !agent.user || agent.user.id === account.id);
            return <tr key={account.id}>
              <td data-label="">
                <div className="person">
                  <span className={`avatar avatar-${index % 5}`}>{initials(account.name)}</span>
                  <div><strong>{account.name}</strong>{isSelf && <span className="self-tag">You</span>}<span className="row-sub">{account.email}</span></div>
                </div>
              </td>
              <td data-label="Role">
                <select
                  className="table-select"
                  aria-label={`Role for ${account.name}`}
                  value={account.role}
                  disabled={busy || isSelf || account.status !== 'ACTIVE'}
                  title={isSelf ? 'You cannot change your own role' : undefined}
                  onChange={event => void updateRole(account, event.target.value as Role)}
                >
                  <option value="USER">Agent (USER)</option>
                  <option value="ADMIN">Admin (ADMIN)</option>
                </select>
              </td>
              <td data-label="Status">
                <AccountBadge status={account.status}/>
                {account.invitePending && <span className="invite-note">Invite pending</span>}
              </td>
              <td data-label="Linked agent">
                <select
                  className="table-select"
                  aria-label={`Agent link for ${account.name}`}
                  value={account.agentId ?? ''}
                  disabled={busy || account.role !== 'USER'}
                  title={account.role !== 'USER' ? 'Only agent accounts can be linked to an agent' : undefined}
                  onChange={event => void updateAgent(account, event.target.value)}
                >
                  <option value="">Not linked</option>
                  {availableAgents.map(agent => <option key={agent.id} value={agent.id}>{agent.name} · {agent.email}</option>)}
                </select>
              </td>
              <td data-label="Actions">
                <div className="row-actions">
                  {account.status === 'PENDING' && <>
                    <button type="button" className="small-button primary-small" disabled={busy} onClick={() => void updateStatus(account, 'ACTIVE', 'Account approved.')}>Approve</button>
                    <button type="button" className="small-button danger" disabled={busy} onClick={() => void updateStatus(account, 'REJECTED', 'Account rejected.')}>Reject</button>
                  </>}
                  {account.status === 'ACTIVE' && <button type="button" className="small-button danger" disabled={busy || isSelf} title={isSelf ? 'You cannot deactivate your own account' : undefined} onClick={() => void updateStatus(account, 'DISABLED', 'Account deactivated.')}>Deactivate</button>}
                  {(account.status === 'REJECTED' || account.status === 'DISABLED') && <button type="button" className="small-button" disabled={busy} onClick={() => void updateStatus(account, 'ACTIVE', 'Account activated.')}>Activate</button>}
                  <button type="button" className="small-button" onClick={() => setDetailUser(account)}>Details</button>
                </div>
              </td>
            </tr>;
          })}</tbody>
        </table></div>}

      {inviteOpen && <InviteDialog agents={agents} close={() => setInviteOpen(false)} onInvited={() => setRevision(value => value + 1)}/>}
      {detailUser && <UserDetailDialog user={detailUser} close={() => setDetailUser(null)}/>}
    </section>
  );
}
