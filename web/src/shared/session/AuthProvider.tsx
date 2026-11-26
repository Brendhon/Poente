import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { readApiError } from '@/shared/api/error-reader';
import { apiClient, setUnauthorizedHandler } from '@/shared/api/http-client';
import { localStorageKeys } from '@/shared/storage/keys';
import {
  clearAuthSession,
  getAccessToken,
  getCachedUser,
  saveAuthSession,
  setCachedUser,
} from './auth-session';
import type { AuthSession, AuthStatus, AuthUser } from './auth-types';

interface AuthUserDto {
  id: string;
  email: string;
  name: string;
  pictureUrl?: string | null;
}

interface GoogleIdentityHandle {
  accounts?: {
    id?: {
      disableAutoSelect?: () => void;
    };
  };
}

function mapAuthUser(dto: AuthUserDto): AuthUser {
  return {
    id: dto.id,
    email: dto.email,
    name: dto.name,
    pictureUrl: dto.pictureUrl ?? null,
  };
}

async function fetchCurrentUser(signal?: AbortSignal): Promise<AuthUser> {
  const { data } = await apiClient.get<AuthUserDto>('/auth/me', { signal });
  return mapAuthUser(data);
}

function tryDisableGoogleAutoSelect(): void {
  if (typeof window === 'undefined') {
    return;
  }
  const google = (window as Window & { google?: GoogleIdentityHandle }).google;
  google?.accounts?.id?.disableAutoSelect?.();
}

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  bootstrapError: boolean;
  retryBootstrap: () => void;
  signInWithSession: (session: AuthSession) => void;
  refreshUser: () => Promise<AuthUser>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>(() =>
    getAccessToken() ? 'loading' : 'unauthenticated',
  );
  const [user, setUser] = useState<AuthUser | null>(() =>
    getAccessToken() ? getCachedUser() : null,
  );
  const [bootstrapError, setBootstrapError] = useState(false);
  const [bootstrapAttempt, setBootstrapAttempt] = useState(0);

  // Monotonic token to discard stale /auth/me responses after signOut, signIn, or account switch.
  const sessionVersionRef = useRef(0);
  const activeBootstrapControllerRef = useRef<AbortController | null>(null);

  const clearSessionState = useCallback(() => {
    sessionVersionRef.current += 1;
    activeBootstrapControllerRef.current?.abort();
    activeBootstrapControllerRef.current = null;
    clearAuthSession();
    queryClient.clear();
    setUser(null);
    setBootstrapError(false);
    setStatus('unauthenticated');
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(clearSessionState);
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [clearSessionState]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setStatus('unauthenticated');
      setUser(null);
      setBootstrapError(false);
      return;
    }

    const version = ++sessionVersionRef.current;
    const controller = new AbortController();
    activeBootstrapControllerRef.current = controller;
    setStatus('loading');
    setBootstrapError(false);

    fetchCurrentUser(controller.signal)
      .then((freshUser) => {
        if (controller.signal.aborted || sessionVersionRef.current !== version) {
          return;
        }
        setCachedUser(freshUser);
        setUser(freshUser);
        setStatus('authenticated');
        setBootstrapError(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || sessionVersionRef.current !== version) {
          return;
        }
        const parsed = readApiError(error);
        if (parsed.kind === 'api' && parsed.status === 401) {
          clearSessionState();
          return;
        }
        setBootstrapError(true);
      });

    return () => {
      controller.abort();
      if (activeBootstrapControllerRef.current === controller) {
        activeBootstrapControllerRef.current = null;
      }
    };
  }, [bootstrapAttempt, clearSessionState]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === null) {
        clearSessionState();
        return;
      }

      if (event.key !== localStorageKeys.accessToken) {
        return;
      }

      if (!event.newValue) {
        clearSessionState();
        return;
      }

      queryClient.clear();
      setBootstrapAttempt((current) => current + 1);
    };

    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [clearSessionState, queryClient]);

  const signInWithSession = useCallback(
    (session: AuthSession) => {
      sessionVersionRef.current += 1;
      activeBootstrapControllerRef.current?.abort();
      activeBootstrapControllerRef.current = null;
      const normalizedUser = mapAuthUser(session.user);
      queryClient.clear();
      saveAuthSession(session.accessToken, normalizedUser);
      setUser(normalizedUser);
      setBootstrapError(false);
      setStatus('authenticated');
    },
    [queryClient],
  );

  const refreshUser = useCallback(async (): Promise<AuthUser> => {
    const version = sessionVersionRef.current;
    const freshUser = await fetchCurrentUser();
    if (sessionVersionRef.current === version) {
      setCachedUser(freshUser);
      setUser(freshUser);
      setStatus('authenticated');
      setBootstrapError(false);
    }
    return freshUser;
  }, []);

  const signOut = useCallback(() => {
    tryDisableGoogleAutoSelect();
    clearSessionState();
  }, [clearSessionState]);

  const retryBootstrap = useCallback(() => {
    setBootstrapAttempt((current) => current + 1);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        status,
        user,
        bootstrapError,
        retryBootstrap,
        signInWithSession,
        refreshUser,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}
