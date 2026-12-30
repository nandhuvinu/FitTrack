import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setAuthToken } from '../services/api';

export type UserRole = 'admin' | 'trainer' | 'member';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  gender: string;
  date_of_birth: string;
  address: string;
  emergency_contact: string;
  fitness_goal: string;
  target_weight_kg: number | null;
  avatar_url: string;
  qr_token: string | null;
  assigned_trainer_id: string | null;
  is_active: number;
  created_at: string;
}

export interface IntegrationFlags {
  database: { mode: string; mongodbConfigured: boolean };
  emailConfigured: boolean;
  cloudinaryConfigured: boolean;
  adminEnvConfigured: boolean;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  adminExists: boolean;
  integrations: IntegrationFlags | null;
  refreshSession: () => Promise<void>;
  refreshBootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    gender?: string;
    fitnessGoal?: string;
  }) => Promise<UserProfile>;
  setupAdmin: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [adminExists, setAdminExists] = useState(true);
  const [integrations, setIntegrations] = useState<IntegrationFlags | null>(null);

  const refreshBootstrap = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/bootstrap-status');
      setAdminExists(Boolean(data.adminExists));
      setIntegrations(data.integrations || null);
    } catch {
      // Leave current state untouched if network unavailable
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      if (data.integrations) setIntegrations(data.integrations);
    } catch {
      setUser(null);
      setAuthToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
    refreshSession();
  }, [refreshBootstrap, refreshSession]);

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await api.post('/auth/login', { email, password });
    setAuthToken(data.token);
    setUser(data.user);
    return data.user as UserProfile;
  }, []);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      phone?: string;
      gender?: string;
      fitnessGoal?: string;
    }) => {
      const { data } = await api.post('/auth/register', payload);
      setAuthToken(data.token);
      setUser(data.user);
      return data.user as UserProfile;
    },
    []
  );

  const setupAdmin = useCallback(
    async (payload: { name: string; email: string; password: string; phone?: string }) => {
      const { data } = await api.post('/auth/setup-admin', payload);
      setAuthToken(data.token);
      setUser(data.user);
      setAdminExists(true);
      return data.user as UserProfile;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setAuthToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        adminExists,
        integrations,
        refreshSession,
        refreshBootstrap,
        login,
        register,
        setupAdmin,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
