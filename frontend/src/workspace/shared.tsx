import { useState, type FormEvent } from 'react';
import {
  ArrowRight, CheckCircle2, CircleDot, Clock3, Inbox, UsersRound,
  type LucideIcon,
} from 'lucide-react';
import {
  api, formatDate, initials, shortId, statusLabels,
  type Agent, type Customer, type Dashboard, type Status, type Ticket,
} from '../api';
import { DialogFrame } from '../components/DialogFrame';

export const statuses: Status[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];

export function Avatar({ name, index = 0, large = false }: { name: string; index?: number; large?: boolean }) {
  return <span className={`avatar avatar-${index % 5}${large ? ' avatar-large' : ''}`}>{initials(name)}</span>;
}

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`status status-${status.toLowerCase()}`}><span className="status-dot"/>{statusLabels[status]}</span>;
}

export function Metric({ label, value, icon: Icon, tone }: { label: string; value: number; icon: LucideIcon; tone: string }) {
  return (
    <div className="metric">
      <div className={`metric-icon ${tone}`}><Icon size={21} strokeWidth={1.8}/></div>
      <div className="metric-value">{value.toLocaleString()}</div>
      <div className="metric-label">{label}</div>
    </div>
  );
}

export function TicketTable({ tickets, onOpen, compact = false }: { tickets: Ticket[]; onOpen: (ticket: Ticket) => void; compact?: boolean }) {
  if (!tickets.length) return <div className="empty"><Inbox size={25}/><span>No tickets found.</span></div>;
  return (
    <div className="table-scroll">
      <table>
        <thead><tr><th>Ticket</th><th>Customer</th><th>Status</th>{!compact && <th>Created</th>}</tr></thead>
        <tbody>{tickets.map((ticket, index) => (
          <tr key={ticket.id} className="click-row" onClick={() => onOpen(ticket)}>
            <td data-label="">
              <button className="ticket-link" onClick={event => { event.stopPropagation(); onOpen(ticket); }}>{ticket.subject}</button>
              <span className="row-sub">{shortId(ticket.id)}</span>
            </td>
            <td data-label="Customer"><div className="person"><Avatar name={ticket.customer.name} index={index}/><span>{ticket.customer.name}</span></div></td>
            <td data-label="Status"><StatusBadge status={ticket.status}/></td>
            {!compact && <td data-label="Created" className="muted">{formatDate(ticket.createdAt)}</td>}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function Breakdown({ data }: { data: Dashboard }) {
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
  return (
    <section className="panel breakdown">
      <div className="panel-heading"><div><h2>Ticket breakdown</h2><p>By current status</p></div></div>
      <div className="donut" style={{ background: data.totalTickets ? `conic-gradient(${segments.join(', ')})` : '#e8edf1' }}>
        <div><strong>{data.totalTickets}</strong><span>Total tickets</span></div>
      </div>
      <div className="legend">{entries.map(entry => (
        <div key={entry.label}><span><i style={{ background: entry.color }}/>{entry.label}</span><strong>{entry.value}</strong></div>
      ))}</div>
    </section>
  );
}

export function DashboardMetrics({ data }: { data: Dashboard }) {
  return (
    <div className="metrics">
      <Metric label="Total customers" value={data.totalCustomers} icon={UsersRound} tone="blue"/>
      <Metric label="Total tickets" value={data.totalTickets} icon={Inbox} tone="violet"/>
      <Metric label="Open tickets" value={data.openTickets} icon={CircleDot} tone="coral"/>
      <Metric label="In progress" value={data.inProgressTickets} icon={Clock3} tone="amber"/>
      <Metric label="Resolved" value={data.resolvedTickets} icon={CheckCircle2} tone="green"/>
    </div>
  );
}

export function CustomerForm({ customer, close, saved }: { customer?: Customer; close: () => void; saved: () => void }) {
  const [name, setName] = useState(customer?.name ?? '');
  const [email, setEmail] = useState(customer?.email ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api<Customer>(customer ? `/customers/${customer.id}` : '/customers', customer ? 'PATCH' : 'POST', {
        name,
        email,
        phone: phone.trim() || null,
      });
      saved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <DialogFrame title={customer ? 'Edit customer' : 'New customer'} subtitle="Manage customer contact details." close={close}>
      <form onSubmit={submit}>
        <label>Name<input required maxLength={150} value={name} onChange={event => setName(event.target.value)} placeholder="Customer name" autoFocus/></label>
        <label>Email<input required type="email" maxLength={254} value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com"/></label>
        <label>Phone <span className="optional">Optional</span><input maxLength={40} value={phone} onChange={event => setPhone(event.target.value)} placeholder="Phone number"/></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="secondary" onClick={close}>Cancel</button>
          <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save customer'}</button>
        </div>
      </form>
    </DialogFrame>
  );
}

export function TicketForm({
  customers, agents, isAdmin, close, saved,
}: { customers: Customer[]; agents: Agent[]; isAdmin: boolean; close: () => void; saved: () => void }) {
  const [customerId, setCustomerId] = useState('');
  const [agentId, setAgentId] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api<Ticket>('/tickets', 'POST', {
        customerId,
        subject,
        description,
        ...(isAdmin && agentId ? { agentId } : {}),
      });
      saved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <DialogFrame title="New ticket" subtitle="Create a support request for a customer." close={close}>
      <form onSubmit={submit}>
        <label>Customer<select required value={customerId} onChange={event => setCustomerId(event.target.value)}>
          <option value="">Select a customer</option>
          {customers.map(customer => <option key={customer.id} value={customer.id}>{customer.name} · {customer.email}</option>)}
        </select></label>
        <label>Subject<input required maxLength={200} value={subject} onChange={event => setSubject(event.target.value)} placeholder="Briefly describe the issue"/></label>
        <label>Description<textarea required maxLength={10000} rows={4} value={description} onChange={event => setDescription(event.target.value)} placeholder="Add details about the request"/></label>
        {isAdmin && (
          <label>Agent <span className="optional">Optional</span>
            <select value={agentId} onChange={event => setAgentId(event.target.value)}>
              <option value="">Unassigned</option>
              {agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
            </select>
          </label>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="secondary" onClick={close}>Cancel</button>
          <button className="primary" disabled={busy || !customers.length}>{busy ? 'Creating…' : 'Create ticket'}</button>
        </div>
      </form>
    </DialogFrame>
  );
}

export function TicketDetail({
  ticket, agents, isAdmin, close, saved,
}: { ticket: Ticket; agents: Agent[]; isAdmin: boolean; close: () => void; saved: () => void }) {
  const [status, setStatus] = useState(ticket.status);
  const [agentId, setAgentId] = useState(ticket.agentId ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (status !== ticket.status) await api<Ticket>(`/tickets/${ticket.id}/status`, 'PATCH', { status });
      if (isAdmin && (agentId || null) !== ticket.agentId) {
        await api<Ticket>(`/tickets/${ticket.id}/assignment`, 'PATCH', { agentId: agentId || null });
      }
      saved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <DialogFrame title={ticket.subject} subtitle={`${shortId(ticket.id)} · ${formatDate(ticket.createdAt)}`} close={close}>
      <form onSubmit={submit}>
        <div className="detail-block"><span>Customer</span><strong>{ticket.customer.name}</strong></div>
        <div className="detail-block"><span>Description</span><p>{ticket.description}</p></div>
        <label>Status
          <select value={status} onChange={event => setStatus(event.target.value as Status)}>
            {statuses.map(value => <option key={value} value={value}>{statusLabels[value]}</option>)}
          </select>
        </label>
        {isAdmin ? (
          <label>Assigned agent
            <select value={agentId} onChange={event => setAgentId(event.target.value)}>
              <option value="">Unassigned</option>
              {agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
            </select>
          </label>
        ) : (
          <div className="detail-block"><span>Assigned agent</span><strong>{ticket.agent ? ticket.agent.name : 'Unassigned'}</strong></div>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="secondary" onClick={close}>Close</button>
          <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </DialogFrame>
  );
}

export function ViewAllButton({ onClick }: { onClick: () => void }) {
  return <button className="small-button" onClick={onClick}>View all <ArrowRight size={15}/></button>;
}
