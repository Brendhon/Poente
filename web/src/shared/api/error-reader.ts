import axios from 'axios';

export interface ParsedApiError {
  kind: 'api' | 'network' | 'unknown';
  status?: number;
  code?: string;
  details?: Record<string, unknown>;
}

interface RawApiErrorBody {
  code?: unknown;
  details?: unknown;
}

/** Extracts HTTP status, machine code, and structured details; backend prose `message` is never parsed or shown. */
export function readApiError(error: unknown): ParsedApiError {
  if (!axios.isAxiosError(error)) {
    return { kind: 'unknown' };
  }

  if (!error.response) {
    return { kind: 'network' };
  }

  const body = error.response.data as RawApiErrorBody | undefined;
  const code = typeof body?.code === 'string' && body.code.trim() !== '' ? body.code : undefined;
  const details =
    body?.details !== null && typeof body?.details === 'object' && !Array.isArray(body?.details)
      ? (body.details as Record<string, unknown>)
      : undefined;

  return {
    kind: 'api',
    status: error.response.status,
    code,
    ...(details ? { details } : {}),
  };
}
