import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  API_HEALTH_RETRY_DELAY_MS,
  API_WAKEUP_DELAY_MS,
  API_WAKEUP_TIMEOUT_MS,
  checkApiHealth,
  type ApiReadinessStatus,
} from '@/shared/api/api-readiness';

export interface ApiReadinessContextValue {
  status: ApiReadinessStatus;
  retry: () => void;
  waitUntilReady: () => Promise<boolean>;
  notifyPossiblySleeping: () => Promise<boolean>;
}

const DEFAULT_CONTEXT: ApiReadinessContextValue = {
  status: 'ready',
  retry: () => {},
  waitUntilReady: () => Promise.resolve(true),
  notifyPossiblySleeping: () => Promise.resolve(false),
};

const ApiReadinessContext = createContext<ApiReadinessContextValue>(DEFAULT_CONTEXT);

export interface ApiReadinessProviderProps {
  children: ReactNode;
}

export function ApiReadinessProvider({ children }: ApiReadinessProviderProps) {
  const [status, setStatus] = useState<ApiReadinessStatus>('checking');
  const statusRef = useRef<ApiReadinessStatus>('checking');
  const waitersRef = useRef<Array<(ready: boolean) => void>>([]);
  const activeRunRef = useRef(0);
  const mountedRef = useRef(true);
  const controllerRef = useRef<AbortController | null>(null);
  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deadlineTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateStatus = useCallback((next: ApiReadinessStatus) => {
    statusRef.current = next;
    if (mountedRef.current) {
      setStatus(next);
    }
  }, []);

  const resolveWaiters = useCallback((ready: boolean) => {
    const waiters = waitersRef.current;
    waitersRef.current = [];
    for (const resolve of waiters) {
      resolve(ready);
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (delayTimerRef.current !== null) {
      clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    if (deadlineTimerRef.current !== null) {
      clearTimeout(deadlineTimerRef.current);
      deadlineTimerRef.current = null;
    }
    if (retryTimerRef.current !== null) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const abortActiveAttempt = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
  }, []);

  const startProbe = useCallback(
    (initialStatus: 'checking' | 'waking') => {
      const runId = ++activeRunRef.current;
      clearTimers();
      abortActiveAttempt();
      updateStatus(initialStatus);

      const deadlineAt = Date.now() + API_WAKEUP_TIMEOUT_MS;

      if (initialStatus === 'checking') {
        delayTimerRef.current = setTimeout(() => {
          if (activeRunRef.current !== runId || !mountedRef.current) {
            return;
          }
          if (statusRef.current === 'checking') {
            updateStatus('waking');
          }
        }, API_WAKEUP_DELAY_MS);
      }

      deadlineTimerRef.current = setTimeout(() => {
        if (activeRunRef.current !== runId || !mountedRef.current) {
          return;
        }
        clearTimers();
        abortActiveAttempt();
        updateStatus('unavailable');
        resolveWaiters(false);
      }, API_WAKEUP_TIMEOUT_MS);

      const attempt = () => {
        if (activeRunRef.current !== runId || !mountedRef.current) {
          return;
        }
        const controller = new AbortController();
        controllerRef.current = controller;

        void checkApiHealth(controller.signal)
          .then((healthy) => {
            if (
              activeRunRef.current !== runId ||
              controller.signal.aborted ||
              !mountedRef.current
            ) {
              return;
            }
            if (healthy) {
              clearTimers();
              controllerRef.current = null;
              updateStatus('ready');
              resolveWaiters(true);
              return;
            }
            scheduleRetry();
          })
          .catch(() => {
            if (
              activeRunRef.current !== runId ||
              controller.signal.aborted ||
              !mountedRef.current
            ) {
              return;
            }
            scheduleRetry();
          });
      };

      const scheduleRetry = () => {
        if (activeRunRef.current !== runId || !mountedRef.current) {
          return;
        }
        const remainingMs = deadlineAt - Date.now();
        if (remainingMs <= 0) {
          return;
        }
        const waitMs = Math.min(API_HEALTH_RETRY_DELAY_MS, remainingMs);
        retryTimerRef.current = setTimeout(() => {
          retryTimerRef.current = null;
          attempt();
        }, waitMs);
      };

      attempt();
    },
    [abortActiveAttempt, clearTimers, resolveWaiters, updateStatus],
  );

  useEffect(() => {
    mountedRef.current = true;
    startProbe('checking');

    return () => {
      mountedRef.current = false;
      activeRunRef.current += 1;
      clearTimers();
      abortActiveAttempt();
      resolveWaiters(false);
    };
  }, [abortActiveAttempt, clearTimers, resolveWaiters, startProbe]);

  const waitUntilReady = useCallback((): Promise<boolean> => {
    if (statusRef.current === 'ready') {
      return Promise.resolve(true);
    }
    if (statusRef.current === 'unavailable') {
      return Promise.resolve(false);
    }
    return new Promise<boolean>((resolve) => {
      waitersRef.current.push(resolve);
    });
  }, []);

  const retry = useCallback(() => {
    startProbe('waking');
  }, [startProbe]);

  const notifyPossiblySleeping = useCallback((): Promise<boolean> => {
    if (statusRef.current === 'checking' || statusRef.current === 'waking') {
      return waitUntilReady();
    }
    startProbe(statusRef.current === 'ready' ? 'checking' : 'waking');
    return waitUntilReady();
  }, [startProbe, waitUntilReady]);

  return (
    <ApiReadinessContext.Provider
      value={{
        status,
        retry,
        waitUntilReady,
        notifyPossiblySleeping,
      }}
    >
      {children}
    </ApiReadinessContext.Provider>
  );
}

export function useApiReadiness(): ApiReadinessContextValue {
  return useContext(ApiReadinessContext);
}
