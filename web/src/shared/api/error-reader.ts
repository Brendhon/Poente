import axios from 'axios';

export interface ParsedApiError {
  kind: 'api' | 'network' | 'unknown';
  status?: number;
  code?: string;
}

interface RawApiErrorBody {
  code?: unknown;
}

/** Extracts HTTP status and machine code only; backend prose `message` is never parsed or shown. */
export function readApiError(error: unknown): ParsedApiError {
  if (!axios.isAxiosError(error)) {
    return { kind: 'unknown' };
  }

  if (!error.response) {
    return { kind: 'network' };
  }

  const body = error.response.data as RawApiErrorBody | undefined;
  const code = typeof body?.code === 'string' && body.code.trim() !== '' ? body.code : undefined;

  return {
    kind: 'api',
    status: error.response.status,
    code,
  };
}
