// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { Component, Suspense, type ReactNode } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessionStorageKeys } from '@/shared/storage/keys';
import { lazyWithRetry } from './lazy-with-retry';

class TestErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return <div>Erro ao carregar</div>;
    }
    return this.props.children;
  }
}

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('lazyWithRetry', () => {
  it('renders loaded component and clears any prior retry flag', async () => {
    window.sessionStorage.setItem(sessionStorageKeys.lazyRetry, '1');
    const LazyComponent = lazyWithRetry(async () => ({
      default: () => <div>Componente Carregado</div>,
    }));

    render(
      <Suspense fallback={<div>Carregando</div>}>
        <LazyComponent />
      </Suspense>,
    );

    await waitFor(() => {
      expect(screen.getByText('Componente Carregado')).toBeInTheDocument();
    });
    expect(window.sessionStorage.getItem(sessionStorageKeys.lazyRetry)).toBeNull();
  });

  it('reloads once on first chunk failure when storage persists the retry flag', async () => {
    const onReload = vi.fn();
    const LazyComponent = lazyWithRetry(async () => {
      throw new Error('ChunkLoadError');
    }, onReload);

    render(
      <Suspense fallback={<div>Carregando</div>}>
        <LazyComponent />
      </Suspense>,
    );

    await waitFor(() => {
      expect(onReload).toHaveBeenCalledTimes(1);
    });
    expect(window.sessionStorage.getItem(sessionStorageKeys.lazyRetry)).toBe('1');
  });

  it('surfaces error without reloading when retry flag is already set', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onReload = vi.fn();
    window.sessionStorage.setItem(sessionStorageKeys.lazyRetry, '1');

    const LazyComponent = lazyWithRetry(async () => {
      throw new Error('PersistentChunkError');
    }, onReload);

    render(
      <TestErrorBoundary>
        <Suspense fallback={<div>Carregando</div>}>
          <LazyComponent />
        </Suspense>
      </TestErrorBoundary>,
    );

    await waitFor(() => {
      expect(screen.getByText('Erro ao carregar')).toBeInTheDocument();
    });
    expect(onReload).not.toHaveBeenCalled();
  });

  it('surfaces error without reloading when sessionStorage blocks writes', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    const onReload = vi.fn();

    const LazyComponent = lazyWithRetry(async () => {
      throw new Error('BlockedStorageError');
    }, onReload);

    render(
      <TestErrorBoundary>
        <Suspense fallback={<div>Carregando</div>}>
          <LazyComponent />
        </Suspense>
      </TestErrorBoundary>,
    );

    await waitFor(() => {
      expect(screen.getByText('Erro ao carregar')).toBeInTheDocument();
    });
    expect(onReload).not.toHaveBeenCalled();
  });
});
