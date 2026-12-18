import React, { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowRight, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  CircleDot, Clock3, Headphones, Inbox, LayoutDashboard, LifeBuoy, ListFilter, LoaderCircle,
  Plus, RefreshCw, Search, Ticket as TicketIcon, UsersRound, X,
  type LucideIcon,
} from 'lucide-react';
import { api, formatDate, initials, shortId, statusLabels, type Agent, type Customer, type Dashboard, type Status, type Ticket, type TicketPage } from './api';
import './styles.css';

type View = 'Overview' | 'Customers' | 'Tickets' | 'Agents';
type Dialog = { type: 'customer'; customer?: Customer } | { type: 'ticket' } | { type: 'detail'; ticket: Ticket } | null;
const navigation: { label: View; icon: LucideIcon }[] = [
  { label: 'Overview', icon: LayoutDashboard }, { label: 'Customers', icon: UsersRound },
  { label: 'Tickets', icon: TicketIcon }, { label: 'Agents', icon: Headphones },
];
const statuses: Status[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];

function BrandMark() {
  return <svg viewBox="0 0 40 40" aria-hidden="true" className="brand-mark"><path d="M7 10.5 20 4l13 6.5v8L20 25 7 18.5z" fill="#ffb37e"/><path d="m7 22 13 6.5L33 22v7.5L20 36 7 29.5z" fill="#ff815c"/><path d="m13 13.5 7-3.5 7 3.5-7 3.5z" fill="#17263b"/></svg>;
}

function Avatar({ name, index = 0, large = false }: { name: string; index?: number; large?: boolean }) {
  return <span className={`avatar avatar-${index % 5}${large ? ' avatar-large' : ''}`}>{initials(name)}</span>;
}

function StatusBadge({ status }: { status: Status }) {
  return <span className={`status status-${status.toLowerCase()}`}><span className="status-dot" />{statusLabels[status]}</span>;
}

function Sidebar({ view, navigate, connected }: { view: View; navigate: (view: View) => void; connected: boolean }) {
  return <aside className="sidebar">
    <div className="brand"><BrandMark /><div><strong>Relay</strong><span>Support workspace</span></div></div>
    <div className="nav-caption">WORKSPACE</div>
    <nav aria-label="Main navigation">{navigation.map(({ label, icon: Icon }) =>
      <button key={label} className={`nav-item ${view === label ? 'active' : ''}`} onClick={() => navigate(label)} aria-current={view === label ? 'page' : undefined}>
        <Icon size={19} strokeWidth={1.8}/><span>{label}</span>{view === label && <span className="active-indicator"/>}
      </button>)}</nav>
    <div className="sidebar-bottom"><div className="workspace-icon"><LifeBuoy size={21}/></div><div><strong>Support workspace</strong><span><i className={connected ? 'online' : 'offline'}/>{connected ? 'API connected' : 'API unavailable'}</span></div></div>
  </aside>;
}

function Metric({ label, value, icon: Icon, tone }: { label: string; value: number; icon: LucideIcon; tone: string }) {
  return <div className="metric"><div className={`metric-icon ${tone}`}><Icon size={21} strokeWidth={1.8}/></div><div className="metric-value">{value.toLocaleString()}</div><div className="metric-label">{label}</div></div>;
}

function TicketTable({ tickets, onOpen, compact = false }: { tickets: Ticket[]; onOpen: (ticket: Ticket) => void; compact?: boolean }) {
  if (!tickets.length) return <div className="empty"><Inbox size={25}/><span>No tickets found.</span></div>;
  return <div className="table-scroll"><table><thead><tr><th>Ticket</th><th>Customer</th><th>Status</th>{!compact && <th>Created</th>}</tr></thead>
    <tbody>{tickets.map((ticket, index) => <tr key={ticket.id} className="click-row" onClick={() => onOpen(ticket)}>
      <td><button className="ticket-link" onClick={event => { event.stopPropagation(); onOpen(ticket); }}>{ticket.subject}</button><span className="row-sub">{shortId(ticket.id)}</span></td>
      <td><div className="person"><Avatar name={ticket.customer.name} index={index}/><span>{ticket.customer.name}</span></div></td>
      <td><StatusBadge status={ticket.status}/></td>{!compact && <td className="muted">{formatDate(ticket.createdAt)}</td>}
    </tr>)}</tbody></table></div>;
}

function Breakdown({ data }: { data: Dashboard }) {
  const entries = [
    { label: 'Open', value: data.openTickets, color: '#f08b5f' },
    { label: 'In progress', value: data.inProgressTickets, color: '#e4b54e' },
    { label: 'Resolved', value: data.resolvedTickets, color: '#50a995' },
  ];
  let position = 0;
  const segments = entries.map(entry => {
    const start = position;
    position += data.totalTickets ? entry.value / data.totalTickets * 100 : 0;
    return `${entry.color} ${start}% ${position}%`;
  });
  return <section className="panel breakdown"><div className="panel-heading"><div><h2>Ticket breakdown</h2><p>By current status</p></div></div>
    <div className="donut" style={{ background: data.totalTickets ? `conic-gradient(${segments.join(', ')})` : '#e8edf1' }}><div><strong>{data.totalTickets}</strong><span>Total tickets</span></div></div>
    <div className="legend">{entries.map(entry => <div key={entry.label}><span><i style={{ background: entry.color }}/>{entry.label}</span><strong>{entry.value}</strong></div>)}</div>
  </section>;
}

function TeamPanel({ agents, navigate }: { agents: Agent[]; navigate: () => void }) {
  return <section className="panel team-panel"><div className="panel-heading"><div><h2>Support team</h2><p>{agents.length} agents in workspace</p></div></div>
    <div className="team-list">{agents.slice(0, 3).map((agent, index) => <div className="team-person" key={agent.id}><Avatar name={agent.name} index={index} large/><div><strong>{agent.name}</strong><span>{agent.email}</span></div></div>)}</div>
    <button className="text-action" onClick={navigate}>View agents <ArrowRight size={15}/></button>
  </section>;
}

function Overview({ dashboard, tickets, agents, navigate, openTicket }: { dashboard: Dashboard; tickets: Ticket[]; agents: Agent[]; navigate: (view: View) => void; openTicket: (ticket: Ticket) => void }) {
  return <><div className="metrics">
    <Metric label="Total customers" value={dashboard.totalCustomers} icon={UsersRound} tone="blue"/>
    <Metric label="Total tickets" value={dashboard.totalTickets} icon={TicketIcon} tone="violet"/>
    <Metric label="Open tickets" value={dashboard.openTickets} icon={CircleDot} tone="coral"/>
    <Metric label="In progress" value={dashboard.inProgressTickets} icon={Clock3} tone="amber"/>
    <Metric label="Resolved" value={dashboard.resolvedTickets} icon={CheckCircle2} tone="green"/>
  </div><div className="overview-grid"><section className="panel recent"><div className="panel-heading"><div><h2>Recent tickets</h2><p>Latest support requests</p></div><button className="small-button" onClick={() => navigate('Tickets')}>View all <ArrowRight size={15}/></button></div>
    <TicketTable tickets={tickets} onOpen={openTicket} compact/>
    <div className="panel-footer"><Activity size={15}/> Select a ticket to view its details</div>
  </section><div className="side-panels"><Breakdown data={dashboard}/><TeamPanel agents={agents} navigate={() => navigate('Agents')}/></div></div></>;
}

function DialogFrame({ title, subtitle, close, children }: { title: string; subtitle: string; close: () => void; children: ReactNode }) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [close]);
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}><section className="modal" role="dialog" aria-modal="true" aria-label={title}>
    <div className="modal-heading"><div><h2>{title}</h2><p>{subtitle}</p></div><button className="icon-button" onClick={close} aria-label="Close dialog"><X size={20}/></button></div>{children}
  </section></div>;
}

function CustomerForm({ customer, close, saved }: { customer?: Customer; close: () => void; saved: () => void }) {
  const [name, setName] = useState(customer?.name ?? '');
  const [email, setEmail] = useState(customer?.email ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try { await api(customer ? `/customers/${customer.id}` : '/customers', customer ? 'PATCH' : 'POST', { name, email, phone: phone.trim() || null }); saved(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <DialogFrame title={customer ? 'Edit customer' : 'New customer'} subtitle="Manage customer contact details." close={close}><form onSubmit={submit}>
    <label>Name<input required maxLength={150} value={name} onChange={e => setName(e.target.value)} placeholder="Customer name" autoFocus/></label>
    <label>Email<input required type="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com"/></label>
    <label>Phone <span className="optional">Optional</span><input maxLength={40} value={phone} onChange={e => setPhone(e.target.value)} placeholder="Phone number"/></label>
    {error && <p className="form-error">{error}</p>}<div className="form-actions"><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save customer'}</button></div>
  </form></DialogFrame>;
}

function TicketForm({ customers, agents, close, saved }: { customers: Customer[]; agents: Agent[]; close: () => void; saved: () => void }) {
  const [customerId, setCustomerId] = useState('');
  const [agentId, setAgentId] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try { await api('/tickets', 'POST', { customerId, subject, description, ...(agentId ? { agentId } : {}) }); saved(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <DialogFrame title="New ticket" subtitle="Create a support request for a customer." close={close}><form onSubmit={submit}>
    <label>Customer<select required value={customerId} onChange={e => setCustomerId(e.target.value)}><option value="">Select a customer</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name} · {c.email}</option>)}</select></label>
    <label>Subject<input required maxLength={200} value={subject} onChange={e => setSubject(e.target.value)} placeholder="Briefly describe the issue"/></label>
    <label>Description<textarea required maxLength={10000} rows={4} value={description} onChange={e => setDescription(e.target.value)} placeholder="Add details about the request"/></label>
    <label>Agent <span className="optional">Optional</span><select value={agentId} onChange={e => setAgentId(e.target.value)}><option value="">Unassigned</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
    {error && <p className="form-error">{error}</p>}<div className="form-actions"><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary" disabled={busy || !customers.length}>{busy ? 'Creating…' : 'Create ticket'}</button></div>
  </form></DialogFrame>;
}

function TicketDetail({ ticket, agents, close, saved }: { ticket: Ticket; agents: Agent[]; close: () => void; saved: () => void }) {
  const [status, setStatus] = useState(ticket.status);
  const [agentId, setAgentId] = useState(ticket.agentId ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (status !== ticket.status) await api(`/tickets/${ticket.id}/status`, 'PATCH', { status });
      if ((agentId || null) !== ticket.agentId) await api(`/tickets/${ticket.id}/assignment`, 'PATCH', { agentId: agentId || null });
      saved();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <DialogFrame title={ticket.subject} subtitle={`${shortId(ticket.id)} · ${formatDate(ticket.createdAt)}`} close={close}><form onSubmit={submit}>
    <div className="detail-block"><span>Customer</span><strong>{ticket.customer.name}</strong></div><div className="detail-block"><span>Description</span><p>{ticket.description}</p></div>
    <label>Status<select value={status} onChange={e => setStatus(e.target.value as Status)}>{statuses.map(s => <option key={s} value={s}>{statusLabels[s]}</option>)}</select></label>
    <label>Assigned agent<select value={agentId} onChange={e => setAgentId(e.target.value)}><option value="">Unassigned</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
    {error && <p className="form-error">{error}</p>}<div className="form-actions"><button type="button" className="secondary" onClick={close}>Close</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
  </form></DialogFrame>;
}

function App() {
  const [view, setView] = useState<View>('Overview');
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [recent, setRecent] = useState<Ticket[]>([]);
  const [ticketPage, setTicketPage] = useState<TicketPage | null>(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<Status | ''>('');
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pageError, setPageError] = useState('');
  const [pageLoading, setPageLoading] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api<Dashboard>('/dashboard'), api<Customer[]>('/customers'), api<Agent[]>('/agents'), api<TicketPage>('/tickets?limit=6'),
    ]).then(([d, c, a, t]) => {
      if (!active) return;
      setDashboard(d); setCustomers(c); setAgents(a); setRecent(t.items); setError('');
    }).catch(err => { if (active) setError(err.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    if (view !== 'Tickets') return;
    let active = true;
    setPageLoading(true); setPageError('');
    const query = new URLSearchParams({ page: String(page), limit: '10' });
    if (filter) query.set('status', filter);
    api<TicketPage>(`/tickets?${query}`).then(result => { if (active) setTicketPage(result); })
      .catch(err => { if (active) setPageError(err.message); })
      .finally(() => { if (active) setPageLoading(false); });
    return () => { active = false; };
  }, [view, page, filter, revision]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function navigate(next: View) { setView(next); setSearch(''); if (next === 'Tickets') { setPage(1); setFilter(''); } }
  function saved(message: string) { setDialog(null); setNotice(message); setRevision(n => n + 1); }
  const openTicket = (ticket: Ticket) => setDialog({ type: 'detail', ticket });
  const visibleCustomers = customers.filter(c => `${c.name} ${c.email}`.toLowerCase().includes(search.toLowerCase().trim()));
  const subtitles: Record<View, string> = {
    Overview: 'A live view of your customer support operations.',
    Customers: 'Browse and manage customer contact information.',
    Tickets: 'Review, assign and update support requests.',
    Agents: 'People who handle requests in this workspace.',
  };
  const titles: Record<View, string> = { Overview: 'Support overview', Customers: 'Customers', Tickets: 'Support tickets', Agents: 'Support agents' };
  return <div className="app-shell"><Sidebar view={view} navigate={navigate} connected={!!dashboard && !error}/>
    <div className="workspace"><header className="topbar"><div className="breadcrumb"><span>Workspace</span><ChevronRight size={15}/><strong>{view}</strong></div>
      <div className="topbar-right"><span className="workspace-tag"><Headphones size={16}/> Support workspace</span><button className="icon-button refresh" onClick={() => setRevision(n => n + 1)} aria-label="Refresh workspace" title="Refresh workspace"><RefreshCw size={17} className={loading ? 'spin' : ''}/></button></div>
    </header>
    <main className="content"><div className="page-heading"><div><div className="eyebrow"><span/> SUPPORT OPERATIONS</div><h1>{titles[view]}</h1><p>{subtitles[view]}</p></div>
      {(view === 'Overview' || view === 'Tickets') && <button className="primary" onClick={() => setDialog({ type: 'ticket' })} disabled={!dashboard}><Plus size={18}/> New ticket</button>}
      {view === 'Customers' && <button className="primary" onClick={() => setDialog({ type: 'customer' })}><Plus size={18}/> New customer</button>}
    </div>
    {error && <div className="error-banner"><span>Unable to load workspace. {error}</span><button onClick={() => setRevision(n => n + 1)}>Retry</button></div>}
    {loading && !dashboard && <div className="loading"><LoaderCircle className="spin" size={22}/> Loading workspace…</div>}
    {dashboard && view === 'Overview' && <Overview dashboard={dashboard} tickets={recent} agents={agents} navigate={navigate} openTicket={openTicket}/>}
    {dashboard && view === 'Customers' && <section className="panel list-panel"><div className="list-heading"><div><h2>Customer directory</h2><p>{visibleCustomers.length} customers</p></div>
      <div className="search-box"><Search size={17}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search customers" aria-label="Search customers"/></div></div>
      {visibleCustomers.length ? <div className="table-scroll"><table><thead><tr><th>Customer</th><th>Email</th><th>Phone</th><th>Created</th><th/></tr></thead><tbody>
        {visibleCustomers.map((c, i) => <tr key={c.id}><td><div className="person"><Avatar name={c.name} index={i}/><strong>{c.name}</strong></div></td><td>{c.email}</td><td className="muted">{c.phone ?? '—'}</td><td className="muted">{formatDate(c.createdAt)}</td><td><button className="small-button" onClick={() => setDialog({ type: 'customer', customer: c })}>Edit</button></td></tr>)}
      </tbody></table></div> : <div className="empty"><UsersRound size={25}/> No customers found.</div>}
    </section>}
    {dashboard && view === 'Tickets' && <section className="panel list-panel"><div className="list-heading"><div><h2>Ticket queue</h2><p>{ticketPage?.total ?? 0} matching tickets</p></div>
      <div className="filter-box"><ListFilter size={17}/><select aria-label="Filter ticket status" value={filter} onChange={e => { setFilter(e.target.value as Status | ''); setPage(1); }}><option value="">All statuses</option>{statuses.map(s => <option key={s} value={s}>{statusLabels[s]}</option>)}</select><ChevronDown size={15}/></div>
    </div>
      {pageError ? <div className="error-banner">{pageError}</div> : pageLoading ? <div className="loading"><LoaderCircle size={20} className="spin"/> Loading tickets…</div> : <TicketTable tickets={ticketPage?.items ?? []} onOpen={openTicket}/>}
      <div className="pagination"><span>Page {page} of {Math.max(1, ticketPage?.totalPages ?? 1)}</span><div><button className="icon-button" aria-label="Previous page" disabled={page <= 1 || pageLoading} onClick={() => setPage(n => n - 1)}><ChevronLeft size={18}/></button><button className="icon-button" aria-label="Next page" disabled={page >= (ticketPage?.totalPages ?? 1) || pageLoading} onClick={() => setPage(n => n + 1)}><ChevronRight size={18}/></button></div></div>
    </section>}
    {dashboard && view === 'Agents' && <section className="panel list-panel"><div className="list-heading"><div><h2>Agent directory</h2><p>{agents.length} support agents</p></div></div>
      {agents.length ? <div className="table-scroll"><table><thead><tr><th>Agent</th><th>Email</th><th>Added</th></tr></thead><tbody>{agents.map((a, i) => <tr key={a.id}><td><div className="person"><Avatar name={a.name} index={i}/><strong>{a.name}</strong></div></td><td>{a.email}</td><td className="muted">{formatDate(a.createdAt)}</td></tr>)}</tbody></table></div> : <div className="empty">No agents available.</div>}
    </section>}
    </main><footer className="workspace-footer"><span>Relay workspace</span><span>Customer Support CRM</span></footer></div>
    {dialog?.type === 'customer' && <CustomerForm customer={dialog.customer} close={() => setDialog(null)} saved={() => saved('Customer saved')}/>}
    {dialog?.type === 'ticket' && <TicketForm customers={customers} agents={agents} close={() => setDialog(null)} saved={() => saved('Ticket created')}/>}
    {dialog?.type === 'detail' && <TicketDetail ticket={dialog.ticket} agents={agents} close={() => setDialog(null)} saved={() => saved('Ticket updated')}/>}
    {notice && <div className="toast" role="status"><Check size={17}/>{notice}</div>}
  </div>;
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
