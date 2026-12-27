import { create } from 'zustand';
import type { AuthTokens, UserPublic } from '@codelens/shared-types';
import { ApiClientError, apiRequest } from '@/lib/api';

const STORAGE_KEY = 'codelens_auth_session';

interface StoredSession {
  accessToken: string;
  refreshToken: string;
}

function readStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

function writeStoredSession(session: StoredSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export interface AuthResponsePayload {
  user: UserPublic;
  tokens: AuthTokens;
  emailDispatch?: {
    delivered: boolean;
    mode: string;
    previewToken?: string;
  };
}

interface AuthState {
  user: UserPublic | null;
  accessToken: string | null;
  refreshToken: string | null;
  isBootstrapping: boolean;
  lastVerificationPreviewToken: string | null;
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<UserPublic>;
  register: (name: string, email: string, password: string) => Promise<AuthResponsePayload>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<string | null>;
  setTokensAndLoadUser: (accessToken: string, refreshToken: string) => Promise<UserPublic>;
  updateProfile: (payload: {
    name?: string;
    bio?: string;
    preferredLanguage?: 'en' | 'ta';
    themePreference?: 'light' | 'dark' | 'system';
  }) => Promise<UserPublic>;
  setUser: (user: UserPublic) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  isBootstrapping: true,
  lastVerificationPreviewToken: null,

  bootstrap: async () => {
    const stored = readStoredSession();
    if (!stored?.accessToken) {
      set({ isBootstrapping: false });
      return;
    }

    set({ accessToken: stored.accessToken, refreshToken: stored.refreshToken });
    try {
      const data = await apiRequest<{ user: UserPublic }>('/users/me', {
        accessToken: stored.accessToken,
      });
      set({ user: data.user, isBootstrapping: false });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401 && stored.refreshToken) {
        const refreshed = await get().refreshSession();
        if (refreshed) {
          set({ isBootstrapping: false });
          return;
        }
      }
      writeStoredSession(null);
      set({ user: null, accessToken: null, refreshToken: null, isBootstrapping: false });
    }
  },

  login: async (email, password) => {
    const data = await apiRequest<AuthResponsePayload>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    writeStoredSession({
      accessToken: data.tokens.accessToken,
      refreshToken: data.tokens.refreshToken,
    });
    set({
      user: data.user,
      accessToken: data.tokens.accessToken,
      refreshToken: data.tokens.refreshToken,
      lastVerificationPreviewToken: null,
    });
    return data.user;
  },

  register: async (name, email, password) => {
    const data = await apiRequest<AuthResponsePayload>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    writeStoredSession({
      accessToken: data.tokens.accessToken,
      refreshToken: data.tokens.refreshToken,
    });
    set({
      user: data.user,
      accessToken: data.tokens.accessToken,
      refreshToken: data.tokens.refreshToken,
      lastVerificationPreviewToken: data.emailDispatch?.previewToken ?? null,
    });
    return data;
  },

  logout: async () => {
    const refreshToken = get().refreshToken;
    try {
      await apiRequest<{ loggedOut: boolean }>('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // Clear local session regardless of network failure
    }
    writeStoredSession(null);
    set({
      user: null,
      accessToken: null,
      refreshToken: null,
      lastVerificationPreviewToken: null,
    });
  },

  refreshSession: async () => {
    const refreshToken = get().refreshToken;
    if (!refreshToken) return null;
    try {
      const data = await apiRequest<AuthResponsePayload>('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
      writeStoredSession({
        accessToken: data.tokens.accessToken,
        refreshToken: data.tokens.refreshToken,
      });
      set({
        user: data.user,
        accessToken: data.tokens.accessToken,
        refreshToken: data.tokens.refreshToken,
      });
      return data.tokens.accessToken;
    } catch {
      writeStoredSession(null);
      set({ user: null, accessToken: null, refreshToken: null });
      return null;
    }
  },

  setTokensAndLoadUser: async (accessToken, refreshToken) => {
    writeStoredSession({ accessToken, refreshToken });
    const data = await apiRequest<{ user: UserPublic }>('/users/me', {
      accessToken,
    });
    set({ user: data.user, accessToken, refreshToken });
    return data.user;
  },

  updateProfile: async (payload) => {
    const token = get().accessToken;
    const data = await apiRequest<{ user: UserPublic }>('/users/me', {
      method: 'PATCH',
      accessToken: token,
      body: JSON.stringify(payload),
    });
    set({ user: data.user });
    return data.user;
  },

  setUser: (user) => set({ user }),
}));
