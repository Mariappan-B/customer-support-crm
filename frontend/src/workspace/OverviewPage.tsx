import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, ArrowRight, Clock3, Headphones, Inbox, UserCog } from 'lucide-react';
import { api, type Agent, type Dashboard, type Ticket, type TicketPage } from '../api';
import { useAuth } from '../auth/AuthContext';
import {
  Avatar, Breakdown, DashboardMetrics, Metric, TicketDetail, TicketTable,
} from './shared';
import { useWorkspace } from './WorkspaceLayout';

function TeamPanel({ agents, navigate }: { agents: Agent[]; navigate: () => void }) {
  return (
    <section className="panel team-panel">
      <div className="panel-heading"><div><h2>Support team</h2><p>{agents.length} agents in workspace</p></div></div>
      <div className="team-list">{agents.slice(0, 3).map((agent, index) => (
        <div className="team-person" key={agent.id}>
          <Avatar name={agent.name} index={index} large/>
          <div><strong>{agent.name}</strong><span>{agent.email}</span></div>
        </div>
      ))}</div>
      <button className="text-action" onClick={navigate}>View agents <ArrowRight size={15}/></button>
    </section>
  );
}

export function OverviewPage() {
  const { user } = useAuth();
  const { refreshKey, notify } = useWorkspace();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'ADMIN';
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [recent, setRecent] = useState<Ticket[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Ticket | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    (async () => {
      const [d, tickets, agentList] = await Promise.all([
        api<Dashboard>('/dashboard'),
        api<TicketPage>('/tickets?limit=6'),
        isAdmin ? api<Agent[]>('/agents') : Promise.resolve<Agent[]>([]),
      ]);
      if (!active) return;
      setDashboard(d);
      setRecent(tickets.items);
      setAgents(agentList);
    })()
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Unable to load workspace.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshKey, isAdmin]);

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span/> SUPPORT OPERATIONS</div>
          <h1>Support overview</h1>
          <p>A live view of your customer support operations.</p>
        </div>
        <button className="primary" onClick={() => navigate('/tickets', { state: { openNew: true } })} disabled={!dashboard}>
          <Inbox size={18}/> New ticket
        </button>
      </div>
      {error && (
        <div className="error-banner" role="alert"><span>Unable to load workspace. {error}</span></div>
      )}
      {loading && !dashboard && <div className="loading"><span className="spin-loader"/> Loading workspace…</div>}
      {dashboard && (
        <>
          <DashboardMetrics data={dashboard}/>
          {isAdmin && (
            <div className="metrics admin-metrics">
              <Metric label="Support agents" value={dashboard.totalAgents ?? 0} icon={Headphones} tone="blue"/>
              <Metric label="User accounts" value={dashboard.totalUsers ?? 0} icon={UserCog} tone="violet"/>
              <Metric label="Pending approvals" value={dashboard.pendingAccounts ?? 0} icon={Clock3} tone="amber"/>
            </div>
          )}
          <div className="overview-grid">
            <section className="panel recent">
              <div className="panel-heading">
                <div><h2>Recent tickets</h2><p>Latest support requests</p></div>
                <button className="small-button" onClick={() => navigate('/tickets')}>View all <ArrowRight size={15}/></button>
              </div>
              <TicketTable tickets={recent} onOpen={setSelected} compact/>
              <div className="panel-footer"><Activity size={15}/> Select a ticket to view its details</div>
            </section>
            <div className="side-panels">
              <Breakdown data={dashboard}/>
              {isAdmin && <TeamPanel agents={agents} navigate={() => navigate('/agents')}/>}
            </div>
          </div>
        </>
      )}
      {selected && (
        <TicketDetail
          ticket={selected}
          agents={agents}
          isAdmin={Boolean(isAdmin)}
          close={() => setSelected(null)}
          saved={() => { setSelected(null); notify('Ticket updated'); }}
        />
      )}
    </>
  );
}
