import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest, clearCsrfToken, initializeApiSession } from '../services/api';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (name: string) => Promise<void>;
  updatePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    initializeApiSession()
      .then(({ user: nextUser }) => {
        if (active) setUser(nextUser);
      })
      .catch((sessionError: unknown) => {
        if (active) setError(sessionError instanceof Error ? sessionError.message : 'Could not restore your sign-in session.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => setUser(null);
    window.addEventListener('clarity:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('clarity:unauthorized', handleUnauthorized);
  }, []);

  async function login(email: string, password: string) {
    const result = await apiRequest<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setUser(result.user);
    setError(null);
  }

  async function register(name: string, email: string, password: string) {
    const result = await apiRequest<{ user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: { name, email, password },
    });
    setUser(result.user);
    setError(null);
  }

  async function logout() {
    await apiRequest<{ success: true }>('/api/auth/logout', { method: 'POST' });
    clearCsrfToken();
    setUser(null);
  }

  async function updateProfile(name: string) {
    const result = await apiRequest<{ user: AuthUser }>('/api/auth/profile', {
      method: 'PUT',
      body: { name },
    });
    setUser(result.user);
  }

  async function updatePassword(currentPassword: string, newPassword: string) {
    await apiRequest<{ success: true }>('/api/auth/password', {
      method: 'PUT',
      body: { currentPassword, newPassword },
    });
  }

  const value: AuthContextValue = {
    user,
    loading,
    error,
    login,
    register,
    logout,
    updateProfile,
    updatePassword,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
