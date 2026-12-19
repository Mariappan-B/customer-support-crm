import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, api, rememberCsrfToken, type AuthResponse, type User } from '../api';

type LoginInput = { email: string; password: string; rememberMe: boolean };
type RegisterInput = { name: string; email: string; password: string };
type ChangePasswordInput = { currentPassword: string; newPassword: string };

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  justRegistered: boolean;
  login: (input: LoginInput) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<User | null>;
  changePassword: (input: ChangePasswordInput) => Promise<User>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [justRegistered, setJustRegistered] = useState(false);

  const refresh = useCallback(async (): Promise<User | null> => {
    try {
      const data = await api<{ user: User }>('/auth/me');
      rememberCsrfToken();
      setUser(data.user);
      setJustRegistered(false);
      return data.user;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) rememberCsrfToken(null);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const handleUnauthorized = () => {
      rememberCsrfToken(null);
      setUser(null);
      setJustRegistered(false);
    };
    window.addEventListener('relay:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('relay:unauthorized', handleUnauthorized);
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const data = await api<AuthResponse>('/auth/login', 'POST', input);
    rememberCsrfToken(data.csrfToken);
    setUser(data.user);
    setJustRegistered(false);
    return data.user;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const data = await api<AuthResponse>('/auth/register', 'POST', input);
    rememberCsrfToken(data.csrfToken);
    setUser(data.user);
    setJustRegistered(true);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api<{ success: boolean }>('/auth/logout', 'POST', {});
    } catch {
      // Even if the server session already expired, clear local auth state.
    } finally {
      rememberCsrfToken(null);
      setUser(null);
      setJustRegistered(false);
    }
  }, []);

  const changePassword = useCallback(async (input: ChangePasswordInput) => {
    const data = await api<AuthResponse>('/auth/change-password', 'POST', input);
    rememberCsrfToken(data.csrfToken);
    setUser(data.user);
    setJustRegistered(false);
    return data.user;
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user, loading, justRegistered, login, register, logout, refresh, changePassword,
  }), [user, loading, justRegistered, login, register, logout, refresh, changePassword]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
