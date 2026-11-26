import { LogOut } from 'lucide-react';
import { Suspense, useState, type ReactNode } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { useAuth } from '@/shared/session';
import { Button, Skeleton } from '@/shared/ui';

export interface AppLayoutProps {
  headerActions?: ReactNode;
}

function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AppLayout({ headerActions }: AppLayoutProps) {
  const { user, signOut } = useAuth();
  const [failedPictureUrl, setFailedPictureUrl] = useState<string | null>(null);

  const showAvatarImage = Boolean(user?.pictureUrl) && failedPictureUrl !== user?.pictureUrl;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--color-accent-solid)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-[var(--color-accent-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-text)] focus:ring-offset-2 focus:ring-offset-[var(--color-bg-canvas)]"
      >
        Pular para o conteúdo principal
      </a>

      <header className="sticky top-0 z-10 border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/85 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 md:px-6 lg:px-8">
          <Link
            to={ROUTES.home}
            className="inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-text)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg-surface)]"
          >
            <img src="/logo.svg" alt="" className="h-9 w-9 rounded-lg object-contain" />
            <span className="font-display text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
              Poente
            </span>
          </Link>

          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {headerActions}

            {user && (
              <>
                <div
                  className="flex min-w-0 items-center gap-2.5"
                  title={`${user.name} (${user.email})`}
                >
                  {showAvatarImage && user.pictureUrl ? (
                    <img
                      src={user.pictureUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={() => setFailedPictureUrl(user.pictureUrl)}
                      className="h-8 w-8 shrink-0 rounded-full border border-[var(--color-border-strong)] object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-xs font-semibold text-[var(--color-accent-text)]"
                    >
                      {getUserInitials(user.name)}
                    </span>
                  )}
                  <div className="hidden min-w-0 flex-col sm:flex">
                    <span className="max-w-[180px] truncate text-sm font-medium leading-tight text-[var(--color-text-primary)]">
                      {user.name}
                    </span>
                    <span className="max-w-[180px] truncate text-xs leading-tight text-[var(--color-text-secondary)]">
                      {user.email}
                    </span>
                  </div>
                  <span className="max-w-[96px] truncate text-sm font-medium text-[var(--color-text-primary)] sm:hidden">
                    {user.name}
                  </span>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={signOut}
                  aria-label="Sair da conta"
                  leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
                >
                  <span>Sair</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-7xl flex-1 scroll-mt-16 flex-col px-4 py-6 focus:outline-none md:px-6 md:py-8 lg:px-8"
      >
        <Suspense
          fallback={
            <div className="space-y-4 py-2" aria-busy="true" aria-label="Carregando página">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-40 w-full rounded-xl" />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
