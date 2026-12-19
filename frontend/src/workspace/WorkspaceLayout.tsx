import { createContext, useCallback, useContext, useEffect, useRef, useState, type RefObject } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Check, ChevronRight, Headphones, LayoutDashboard, LifeBuoy, LogOut, Menu, RefreshCw,
  Ticket as TicketIcon, UserCog, UserRound, UsersRound, X, type LucideIcon,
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

type SidebarProps = { items: NavItem[]; connected: boolean; open: boolean; onNavigate: () => void; sidebarRef: RefObject<HTMLElement | null> };

function Sidebar({ items, connected, open, onNavigate, sidebarRef }: SidebarProps) {
  return (
    <aside id="workspace-sidebar" ref={sidebarRef} className={`sidebar${open ? ' open' : ''}`}>
      <div className="brand"><BrandMark/><div><strong>Relay</strong><span>Support workspace</span></div></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav aria-label="Main navigation">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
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
  const [navOpen, setNavOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const wasNavOpen = useRef(false);

  const refresh = useCallback(() => setRefreshKey(value => value + 1), []);
  const notify = useCallback((message: string) => setNotice(message), []);
  const closeNav = useCallback(() => setNavOpen(false), []);

  useEffect(() => {
    setNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (navOpen) {
      wasNavOpen.current = true;
      const frame = window.requestAnimationFrame(() => {
        sidebarRef.current?.querySelector<HTMLElement>('nav a')?.focus();
      });
      return () => window.cancelAnimationFrame(frame);
    }
    if (wasNavOpen.current) {
      wasNavOpen.current = false;
      if (window.innerWidth <= 850) menuButtonRef.current?.focus();
    }
  }, [navOpen]);

  useEffect(() => {
    if (!navOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNavOpen(false);
    };
    const handleResize = () => {
      if (window.innerWidth > 850) setNavOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
    };
  }, [navOpen]);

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
        <Sidebar items={items} connected={connected} open={navOpen} onNavigate={closeNav} sidebarRef={sidebarRef}/>
        {navOpen && <div className="nav-backdrop" aria-hidden="true" onClick={closeNav}/>}
        <div className="workspace">
          <header className="topbar">
            <div className="topbar-left">
              <button
                ref={menuButtonRef}
                type="button"
                className="icon-button menu-button"
                onClick={() => setNavOpen(value => !value)}
                aria-label={navOpen ? 'Close navigation' : 'Open navigation'}
                aria-controls="workspace-sidebar"
                aria-expanded={navOpen}
                title={navOpen ? 'Close navigation' : 'Open navigation'}
              >
                {navOpen ? <X size={19}/> : <Menu size={19}/>}
              </button>
              <div className="breadcrumb"><span>Workspace</span><ChevronRight size={15}/><strong>{title}</strong></div>
            </div>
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
              <button className="secondary signout-button" onClick={() => void signOut()} disabled={signingOut} aria-label="Sign out" title="Sign out">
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
