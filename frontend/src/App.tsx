import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import {
  AcceptInvitePage, LoginPage, PendingPage, SignupPage, UnauthorizedPage,
} from './auth/AuthPages';
import { RequireAuth, RequireGuest, RequirePending, RequireRole } from './auth/guards';
import { AgentsPage } from './workspace/AgentsPage';
import { CustomersPage } from './workspace/CustomersPage';
import { OverviewPage } from './workspace/OverviewPage';
import { ProfilePage } from './workspace/ProfilePage';
import { TicketsPage } from './workspace/TicketsPage';
import { UserManagementPage } from './workspace/UserManagementPage';
import { WorkspaceLayout } from './workspace/WorkspaceLayout';

function HomeRoute() {
  const location = useLocation();
  const hashParams = new URLSearchParams(location.search);
  const outerParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const hasInviteToken = hashParams.has('invite') || hashParams.has('token') || Boolean(outerParams?.has('invite'));
  if (hasInviteToken) return <AcceptInvitePage/>;
  return <Navigate to="/dashboard" replace/>;
}

export function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<RequireGuest><LoginPage/></RequireGuest>}/>
          <Route path="/signup" element={<RequireGuest><SignupPage/></RequireGuest>}/>
          <Route path="/pending" element={<RequirePending><PendingPage/></RequirePending>}/>
          <Route path="/accept-invite" element={<AcceptInvitePage/>}/>
          <Route path="/unauthorized" element={<UnauthorizedPage/>}/>
          <Route path="/" element={<HomeRoute/>}/>
          <Route element={<RequireAuth/>}>
            <Route element={<WorkspaceLayout/>}>
              <Route path="/dashboard" element={<OverviewPage/>}/>
              <Route path="/customers" element={<CustomersPage/>}/>
              <Route path="/tickets" element={<TicketsPage/>}/>
              <Route path="/agents" element={<RequireRole role="ADMIN"><AgentsPage/></RequireRole>}/>
              <Route path="/users" element={<RequireRole role="ADMIN"><UserManagementPage/></RequireRole>}/>
              <Route path="/profile" element={<ProfilePage/>}/>
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace/>}/>
        </Routes>
      </AuthProvider>
    </HashRouter>
  );
}
