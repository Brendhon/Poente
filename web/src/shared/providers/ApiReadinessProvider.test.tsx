// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  API_HEALTH_RETRY_DELAY_MS,
  API_WAKEUP_DELAY_MS,
  API_WAKEUP_TIMEOUT_MS,
  isApiWakeupError,
} from '@/shared/api/api-readiness';
import { apiClient } from '@/shared/api/http-client';
import { ApiWakeupOverlay } from '@/shared/ui';
import { ApiReadinessProvider, useApiReadiness } from './ApiReadinessProvider';

const originalAdapter = apiClient.defaults.adapter;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  apiClient.defaults.adapter = originalAdapter;
});

function ReadinessProbe({ onWaitResult }: { onWaitResult?: (ready: boolean) => void }) {
  const { status, notifyPossiblySleeping, waitUntilReady } = useApiReadiness();
  return (
    <div>
      <span data-testid="readiness-status">{status}</span>
      <button type="button" onClick={() => void notifyPossiblySleeping()}>
        Simular sono
      </button>
      <button
        type="button"
        onClick={() => {
          void waitUntilReady().then((ready) => onWaitResult?.(ready));
        }}
      >
        Aguardar
      </button>
    </div>
  );
}

describe('isApiWakeupError', () => {
  it('classifies network errors and 502/503/504 as wakeup errors, and rejects other errors', () => {
    const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
    const makeHttpError = (status: number) =>
      new AxiosError(
        'err',
        'ERR_BAD_RESPONSE',
        config,
        {},
        {
          status,
          statusText: '',
          headers: new AxiosHeaders(),
          config,
          data: {},
        },
      );

    expect(isApiWakeupError(new AxiosError('Network Error', 'ERR_NETWORK', config))).toBe(true);
    expect(isApiWakeupError(makeHttpError(502))).toBe(true);
    expect(isApiWakeupError(makeHttpError(503))).toBe(true);
    expect(isApiWakeupError(makeHttpError(504))).toBe(true);
    expect(isApiWakeupError(makeHttpError(400))).toBe(false);
    expect(isApiWakeupError(makeHttpError(401))).toBe(false);
    expect(isApiWakeupError(makeHttpError(500))).toBe(false);
    expect(isApiWakeupError(new Error('other'))).toBe(false);
  });
});

describe('ApiReadinessProvider & ApiWakeupOverlay', () => {
  it('becomes ready immediately without showing the overlay when /actuator/health responds fast', async () => {
    vi.useFakeTimers();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
      data: { status: 'UP' },
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    });

    render(
      <ApiReadinessProvider>
        <ReadinessProbe />
        <ApiWakeupOverlay />
      </ApiReadinessProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByTestId('readiness-status')).toHaveTextContent('ready');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows modal dialog after 2s, rotates friendly phrases, resolves waitUntilReady, and recovers on 200', async () => {
    vi.useFakeTimers();
    let healthCalls = 0;
    const onWaitResult = vi.fn();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      healthCalls += 1;
      if (healthCalls < 5) {
        throw new AxiosError('Network Error', 'ERR_NETWORK', config);
      }
      return {
        data: { status: 'UP' },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    render(
      <ApiReadinessProvider>
        <ReadinessProbe onWaitResult={onWaitResult} />
        <ApiWakeupOverlay />
      </ApiReadinessProvider>,
    );

    expect(screen.getByTestId('readiness-status')).toHaveTextContent('checking');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Aguardar' }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(API_WAKEUP_DELAY_MS);
    });

    expect(screen.getByTestId('readiness-status')).toHaveTextContent('waking');
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('heading', { name: 'Acordando o Poente…' })).toBeInTheDocument();
    expect(
      screen.getByText(/Para manter o Poente gratuito, nosso servidor tira um cochilo/),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Passando um café para o servidor abrir os olhos…'),
    ).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_500);
    });
    expect(
      screen.getByText('Desdobrando os mapas e tirando a poeira da bússola…'),
    ).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(API_HEALTH_RETRY_DELAY_MS * 3);
    });

    expect(screen.getByTestId('readiness-status')).toHaveTextContent('ready');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onWaitResult).toHaveBeenCalledWith(true);
  });

  it('shows unavailable state, resolves waitUntilReady(false) after 60s, and recovers on manual retry', async () => {
    vi.useFakeTimers();
    let shouldSucceed = false;
    const onWaitResult = vi.fn();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (!shouldSucceed) {
        throw new AxiosError('Network Error', 'ERR_NETWORK', config);
      }
      return {
        data: { status: 'UP' },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    render(
      <ApiReadinessProvider>
        <ReadinessProbe onWaitResult={onWaitResult} />
        <ApiWakeupOverlay />
      </ApiReadinessProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Aguardar' }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(API_WAKEUP_TIMEOUT_MS);
    });

    expect(screen.getByTestId('readiness-status')).toHaveTextContent('unavailable');
    expect(
      screen.getByRole('heading', { name: 'O Poente dormiu pesado hoje' }),
    ).toBeInTheDocument();
    expect(onWaitResult).toHaveBeenCalledWith(false);

    shouldSucceed = true;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar acordar de novo' }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByTestId('readiness-status')).toHaveTextContent('ready');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('resolves pending waitUntilReady calls with false on unmount', async () => {
    vi.useFakeTimers();
    const onWaitResult = vi.fn();

    apiClient.defaults.adapter = () => new Promise(() => {});

    const view = render(
      <ApiReadinessProvider>
        <ReadinessProbe onWaitResult={onWaitResult} />
      </ApiReadinessProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Aguardar' }));
    view.unmount();

    await act(async () => {
      await Promise.resolve();
    });

    expect(onWaitResult).toHaveBeenCalledWith(false);
  });

  it('re-enters waking state when notifyPossiblySleeping is called after ready', async () => {
    vi.useFakeTimers();
    let sleepMode = false;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (sleepMode) {
        throw new AxiosError(
          'Service Unavailable',
          'ERR_BAD_RESPONSE',
          config,
          {},
          {
            status: 503,
            statusText: 'Service Unavailable',
            headers: new AxiosHeaders(),
            config,
            data: {},
          },
        );
      }
      return {
        data: { status: 'UP' },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    render(
      <ApiReadinessProvider>
        <ReadinessProbe />
        <ApiWakeupOverlay />
      </ApiReadinessProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId('readiness-status')).toHaveTextContent('ready');

    sleepMode = true;
    fireEvent.click(screen.getByRole('button', { name: 'Simular sono' }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(API_WAKEUP_DELAY_MS);
    });

    expect(screen.getByTestId('readiness-status')).toHaveTextContent('waking');
    expect(screen.getByRole('heading', { name: 'Acordando o Poente…' })).toBeInTheDocument();

    sleepMode = false;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(API_HEALTH_RETRY_DELAY_MS);
    });

    expect(screen.getByTestId('readiness-status')).toHaveTextContent('ready');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
