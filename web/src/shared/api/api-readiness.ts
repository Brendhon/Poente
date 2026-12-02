import { readApiError } from './error-reader';
import { apiClient } from './http-client';

export type ApiReadinessStatus = 'checking' | 'waking' | 'ready' | 'unavailable';

export const API_WAKEUP_DELAY_MS = 2_000;
export const API_HEALTH_ATTEMPT_TIMEOUT_MS = 12_000;
export const API_HEALTH_RETRY_DELAY_MS = 2_000;
export const API_WAKEUP_TIMEOUT_MS = 60_000;

/** Network errors and gateway/unavailable responses indicate the API may be cold-starting. */
export function isApiWakeupError(error: unknown): boolean {
  const parsed = readApiError(error);
  if (parsed.kind === 'network') {
    return true;
  }
  return (
    parsed.kind === 'api' &&
    (parsed.status === 502 || parsed.status === 503 || parsed.status === 504)
  );
}

export async function checkApiHealth(signal?: AbortSignal): Promise<boolean> {
  const response = await apiClient.get('/actuator/health', {
    signal,
    timeout: API_HEALTH_ATTEMPT_TIMEOUT_MS,
  });
  return response.status >= 200 && response.status < 300;
}
