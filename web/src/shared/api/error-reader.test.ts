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

  it('extracts structured details object when present and ignores non-object details', () => {
    const withDetails = new AxiosError(
      'Conflict',
      'ERR_BAD_REQUEST',
      undefined,
      {},
      {
        status: 409,
        statusText: 'Conflict',
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
        data: {
          error: 'Conflict',
          code: 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES',
          message: 'internal prose',
          details: { affectedActivitiesCount: 2 },
        },
      },
    );

    expect(readApiError(withDetails)).toEqual({
      kind: 'api',
      status: 409,
      code: 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES',
      details: { affectedActivitiesCount: 2 },
    });

    const withArrayDetails = new AxiosError(
      'Bad Request',
      'ERR_BAD_REQUEST',
      undefined,
      {},
      {
        status: 400,
        statusText: 'Bad Request',
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
        data: {
          error: 'Bad Request',
          code: 'VALIDATION_ERROR',
          details: ['ignored'],
        },
      },
    );

    expect(readApiError(withArrayDetails)).toEqual({
      kind: 'api',
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('classifies request with no response as network error', () => {
    const err = new AxiosError('Network Error', 'ERR_NETWORK');
    expect(readApiError(err)).toEqual({ kind: 'network' });
  });

  it('classifies non-axios errors as unknown', () => {
    expect(readApiError(new Error('boom'))).toEqual({ kind: 'unknown' });
  });
});
