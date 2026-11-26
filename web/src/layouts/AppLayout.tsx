import type { ReactNode } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { Badge } from '@/shared/ui';

export interface AppLayoutProps {
  headerActions?: ReactNode;
}

export function AppLayout({ headerActions }: AppLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--color-accent-solid)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-white focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-text)] focus:ring-offset-2 focus:ring-offset-[var(--color-bg-canvas)]"
      >
        Pular para o conteúdo principal
      </a>

      <header className="sticky top-0 z-10 border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/85 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 md:px-6 lg:px-8">
          <Link
            to={ROUTES.home}
            className="inline-flex min-h-11 items-center gap-3 rounded-lg pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-text)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg-surface)]"
          >
            <img src="/logo.png" alt="" className="h-9 w-9 rounded-lg object-contain" />
            <span className="text-lg font-semibold tracking-tight text-[var(--color-text-primary)]">
              Afora
            </span>
          </Link>

          <div className="flex items-center gap-3">
            {headerActions ?? <Badge variant="accent">Base inicial</Badge>}
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-7xl flex-1 scroll-mt-16 flex-col px-4 py-6 focus:outline-none md:px-6 md:py-8 lg:px-8"
      >
        <Outlet />
      </main>
    </div>
  );
}
