import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import { readApiError } from './error-reader';

describe('readApiError', () => {
  it('extracts status and code from an API response', () => {
    const err = new AxiosError(
      'Request failed',
      'ERR_BAD_REQUEST',
      undefined,
      {},
      {
        status: 401,
        statusText: 'Unauthorized',
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
        data: { error: 'Unauthorized', code: 'UNAUTHORIZED', message: 'internal prose' },
      },
    );

    expect(readApiError(err)).toEqual({ kind: 'api', status: 401, code: 'UNAUTHORIZED' });
  });

  it('classifies request with no response as network error', () => {
    const err = new AxiosError('Network Error', 'ERR_NETWORK');
    expect(readApiError(err)).toEqual({ kind: 'network' });
  });

  it('classifies non-axios errors as unknown', () => {
    expect(readApiError(new Error('boom'))).toEqual({ kind: 'unknown' });
  });
});
