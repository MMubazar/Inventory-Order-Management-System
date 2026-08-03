'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, tokens, type SessionPayload } from './api';
import type { AuthUser, Role } from './types';

interface AuthState {
  user: AuthUser | null;
  permissions: Set<string>;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  /** Creates an account and signs it in. Resolves with the role the server assigned. */
  signUp: (name: string, email: string, password: string) => Promise<Role>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  can: (permission: string) => boolean;
  canAny: (...permissions: string[]) => boolean;
  isRole: (...roles: Role[]) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!tokens.access) {
      setUser(null);
      setPermissions(new Set());
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get<{ user: AuthUser; permissions: string[] }>('/auth/me');
      setUser(data.user);
      setPermissions(new Set(data.permissions));
    } catch {
      // The api client already clears tokens and redirects on a hard 401.
      setUser(null);
      setPermissions(new Set());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Both sign-in and sign-up return the same payload, so both land here. */
  const adopt = useCallback((data: SessionPayload) => {
    tokens.set(data.accessToken, data.refreshToken);
    setUser(data.user as unknown as AuthUser);
    setPermissions(new Set(data.permissions));
    return data.user.role as Role;
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      adopt((await api.login(email, password)).data);
    },
    [adopt]
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string) =>
      adopt((await api.signup(name, email, password)).data),
    [adopt]
  );

  const signOut = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Signing out locally matters more than the server acknowledging it.
    }
    tokens.clear();
    setUser(null);
    setPermissions(new Set());
    router.push('/login');
  }, [router]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      permissions,
      loading,
      signIn,
      signUp,
      signOut,
      refreshProfile: load,
      can: (permission) => permissions.has(permission),
      canAny: (...perms) => perms.some((p) => permissions.has(p)),
      isRole: (...roles) => Boolean(user && roles.includes(user.role)),
    }),
    [user, permissions, loading, signIn, signUp, signOut, load]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  manager: 'Manager',
  salesperson: 'Salesperson',
  warehouse_staff: 'Warehouse staff',
};
