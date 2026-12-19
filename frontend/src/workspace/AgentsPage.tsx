import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { api, accountStatusLabels, formatDate, type Agent } from '../api';
import { Avatar } from './shared';
import { useWorkspace } from './WorkspaceLayout';

export function AgentsPage() {
  const { refreshKey } = useWorkspace();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api<Agent[]>('/agents')
      .then(result => { if (active) setAgents(result); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Unable to load agents.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshKey]);

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span/> SUPPORT TEAM</div>
          <h1>Support agents</h1>
          <p>People who handle requests in this workspace and their linked accounts.</p>
        </div>
      </div>
      <section className="panel list-panel">
        <div className="list-heading">
          <div><h2>Agent directory</h2><p>{agents.length} support agents</p></div>
        </div>
        {error ? <div className="error-banner" role="alert">{error}</div>
          : loading && !agents.length ? <div className="loading"><LoaderCircle size={20} className="spin"/> Loading agents…</div>
          : agents.length ? (
            <div className="table-scroll">
              <table>
                <thead><tr><th>Agent</th><th>Email</th><th>Linked account</th><th>Account status</th><th>Added</th></tr></thead>
                <tbody>{agents.map((agent, index) => (
                  <tr key={agent.id}>
                    <td data-label=""><div className="person"><Avatar name={agent.name} index={index}/><strong>{agent.name}</strong></div></td>
                    <td data-label="Email">{agent.email}</td>
                    <td data-label="Linked account">
                      {agent.user ? (
                        <div>
                          <strong className="linked-name">{agent.user.name}</strong>
                          <span className="row-sub">{agent.user.email}</span>
                        </div>
                      ) : <span className="muted">Not linked</span>}
                    </td>
                    <td data-label="Account status">
                      {agent.user
                        ? <span className={`account-badge account-${agent.user.status.toLowerCase()}`}>{accountStatusLabels[agent.user.status]}</span>
                        : <span className="muted">—</span>}
                    </td>
                    <td data-label="Added" className="muted">{formatDate(agent.createdAt)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <div className="empty">No agents available.</div>}
      </section>
    </>
  );
}
