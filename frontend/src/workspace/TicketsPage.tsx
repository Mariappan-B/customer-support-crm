import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronRight, ListFilter, LoaderCircle, Plus } from 'lucide-react';
import {
  api, statusLabels, type Agent, type Customer, type Status, type Ticket, type TicketPage,
} from '../api';
import { useAuth } from '../auth/AuthContext';
import { TicketDetail, TicketForm, TicketTable, statuses } from './shared';
import { useWorkspace } from './WorkspaceLayout';

type DialogState = { type: 'new' } | { type: 'detail'; ticket: Ticket } | null;

export function TicketsPage() {
  const { user } = useAuth();
  const { refreshKey, notify } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'ADMIN';
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [ticketPage, setTicketPage] = useState<TicketPage | null>(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<Status | ''>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<DialogState>(
    (location.state as { openNew?: boolean } | null)?.openNew ? { type: 'new' } : null,
  );
  const [revision, setRevision] = useState(0);

  // Clear the one-time navigation state used by "New ticket" from the overview.
  useEffect(() => {
    if ((location.state as { openNew?: boolean } | null)?.openNew) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api<Customer[]>('/customers'),
      isAdmin ? api<Agent[]>('/agents') : Promise.resolve<Agent[]>([]),
    ]).then(([customerList, agentList]) => {
      if (!active) return;
      setCustomers(customerList);
      setAgents(agentList);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [refreshKey, isAdmin]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ page: String(page), limit: '10' });
    if (filter) query.set('status', filter);
    api<TicketPage>(`/tickets?${query}`)
      .then(result => { if (active) setTicketPage(result); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Unable to load tickets.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, filter, refreshKey, revision]);

  const totalPages = Math.max(1, ticketPage?.totalPages ?? 1);

  function saved(message: string) {
    setDialog(null);
    notify(message);
    setRevision(value => value + 1);
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span/> SUPPORT QUEUE</div>
          <h1>Support tickets</h1>
          <p>Review {isAdmin ? ', assign ' : ''}and update support requests.</p>
        </div>
        <button className="primary" onClick={() => setDialog({ type: 'new' })} disabled={!customers.length}>
          <Plus size={18}/> New ticket
        </button>
      </div>
      <section className="panel list-panel">
        <div className="list-heading">
          <div><h2>Ticket queue</h2><p>{ticketPage?.total ?? 0} matching tickets</p></div>
          <div className="filter-box">
            <ListFilter size={17}/>
            <select
              aria-label="Filter ticket status"
              value={filter}
              onChange={event => { setFilter(event.target.value as Status | ''); setPage(1); }}
            >
              <option value="">All statuses</option>
              {statuses.map(value => <option key={value} value={value}>{statusLabels[value]}</option>)}
            </select>
            <ChevronDown size={15}/>
          </div>
        </div>
        {error ? <div className="error-banner" role="alert">{error}</div>
          : loading && !ticketPage ? <div className="loading"><LoaderCircle size={20} className="spin"/> Loading tickets…</div>
          : <TicketTable tickets={ticketPage?.items ?? []} onOpen={ticket => setDialog({ type: 'detail', ticket })}/>}
        <div className="pagination">
          <span>Page {page} of {totalPages}</span>
          <div>
            <button className="icon-button" aria-label="Previous page" disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)}><ChevronLeft size={18}/></button>
            <button className="icon-button" aria-label="Next page" disabled={page >= totalPages || loading} onClick={() => setPage(value => value + 1)}><ChevronRight size={18}/></button>
          </div>
        </div>
      </section>
      {dialog?.type === 'new' && (
        <TicketForm
          customers={customers}
          agents={agents}
          isAdmin={Boolean(isAdmin)}
          close={() => setDialog(null)}
          saved={() => saved('Ticket created')}
        />
      )}
      {dialog?.type === 'detail' && (
        <TicketDetail
          ticket={dialog.ticket}
          agents={agents}
          isAdmin={Boolean(isAdmin)}
          close={() => setDialog(null)}
          saved={() => saved('Ticket updated')}
        />
      )}
    </>
  );
}
