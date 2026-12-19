import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Check, ChevronRight, Headphones, LayoutDashboard, LifeBuoy, LogOut, RefreshCw,
  Ticket as TicketIcon, UserCog, UserRound, UsersRound, type LucideIcon,
} from 'lucide-react';
import { api, accountStatusLabels, initials, roleLabels } from '../api';
import { useAuth } from '../auth/AuthContext';
import { BrandMark } from '../components/BrandMark';

type WorkspaceContextValue = {
  refreshKey: number;
  refresh: () => void;
  notify: (message: string) => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('useWorkspace must be used inside WorkspaceLayout');
  return context;
}

const pageTitles: Record<string, string> = {
  '/dashboard': 'Overview',
  '/customers': 'Customers',
  '/tickets': 'Support tickets',
  '/agents': 'Support agents',
  '/users': 'User accounts',
  '/profile': 'Profile',
};

type NavItem = { to: string; label: string; icon: LucideIcon };

function Sidebar({ items, connected }: { items: NavItem[]; connected: boolean }) {
  return (
    <aside className="sidebar">
      <div className="brand"><BrandMark/><div><strong>Relay</strong><span>Support workspace</span></div></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav aria-label="Main navigation">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <Icon size={19} strokeWidth={1.8}/><span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="workspace-icon"><LifeBuoy size={21}/></div>
        <div>
          <strong>Support workspace</strong>
          <span><i className={connected ? 'online' : 'offline'}/>{connected ? 'API connected' : 'API unavailable'}</span>
        </div>
      </div>
    </aside>
  );
}

export function WorkspaceLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [refreshKey, setRefreshKey] = useState(0);
  const [connected, setConnected] = useState(true);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  const refresh = useCallback(() => setRefreshKey(value => value + 1), []);
  const notify = useCallback((message: string) => setNotice(message), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api<{ status: string }>('/health')
      .then(() => { if (active) setConnected(true); })
      .catch(() => { if (active) setConnected(false); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshKey]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (!user) return null;
  const isAdmin = user.role === 'ADMIN';
  const items: NavItem[] = [
    { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/customers', label: 'Customers', icon: UsersRound },
    { to: '/tickets', label: 'Tickets', icon: TicketIcon },
    ...(isAdmin ? [
      { to: '/agents', label: 'Agents', icon: Headphones },
      { to: '/users', label: 'Users', icon: UserCog },
    ] : []),
    { to: '/profile', label: 'Profile', icon: UserRound },
  ];
  const title = pageTitles[location.pathname] ?? 'Workspace';

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
      navigate('/login', { replace: true });
    }
  }

  return (
    <WorkspaceContext.Provider value={{ refreshKey, refresh, notify }}>
      <div className="app-shell">
        <Sidebar items={items} connected={connected}/>
        <div className="workspace">
          <header className="topbar">
            <div className="breadcrumb"><span>Workspace</span><ChevronRight size={15}/><strong>{title}</strong></div>
            <div className="topbar-right">
              <div className="user-chip" aria-label="Signed in account">
                <span className="avatar avatar-0">{initials(user.name)}</span>
                <div className="user-chip-copy">
                  <strong>{user.name}</strong>
                  <span>
                    <span className={`role-badge role-${user.role.toLowerCase()}`}>{roleLabels[user.role]}</span>
                    <span className={`account-badge account-${user.status.toLowerCase()}`}>{accountStatusLabels[user.status]}</span>
                  </span>
                </div>
              </div>
              <button className="icon-button refresh" onClick={refresh} aria-label="Refresh workspace" title="Refresh workspace">
                <RefreshCw size={17} className={loading ? 'spin' : ''}/>
              </button>
              <button className="secondary signout-button" onClick={() => void signOut()} disabled={signingOut} title="Sign out">
                <LogOut size={16}/> <span>Sign out</span>
              </button>
            </div>
          </header>
          <main className="content">
            <Outlet/>
          </main>
          <footer className="workspace-footer"><span>Relay workspace</span><span>Customer Support CRM</span></footer>
        </div>
        {notice && <div className="toast" role="status"><Check size={17}/>{notice}</div>}
      </div>
    </WorkspaceContext.Provider>
  );
}
