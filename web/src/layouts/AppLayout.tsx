import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ChevronDown, LogOut, Settings } from 'lucide-react';
import { Suspense, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { needsOnboarding, useUserProfileQuery } from '@/features/profile';
import { ROUTES } from '@/shared/routes/routes';
import { useAuth } from '@/shared/session';
import { Skeleton } from '@/shared/ui';

export interface AppLayoutProps {
  headerActions?: ReactNode;
}

const accountMenuItemClass =
  'flex min-h-11 cursor-pointer select-none items-center gap-2 rounded-md px-3 text-sm text-text-primary outline-none data-highlighted:bg-bg-elevated data-highlighted:ring-2 data-highlighted:ring-inset data-highlighted:ring-accent-text';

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
  const { t } = useTranslation();
  const { user, signOut } = useAuth();
  const location = useLocation();
  const [failedPictureUrl, setFailedPictureUrl] = useState<string | null>(null);

  const profileQuery = useUserProfileQuery(Boolean(user));
  const showAvatarImage = Boolean(user?.pictureUrl) && failedPictureUrl !== user?.pictureUrl;

  const isOnOnboardingPage = location.pathname === ROUTES.onboarding;
  const isOnProfilePage =
    location.pathname === ROUTES.profile || location.pathname.startsWith(`${ROUTES.profile}/`);

  if (
    user &&
    !isOnOnboardingPage &&
    !isOnProfilePage &&
    profileQuery.isSuccess &&
    needsOnboarding(profileQuery.data)
  ) {
    const currentPath = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={ROUTES.onboarding} state={{ from: currentPath }} replace />;
  }

  const isCheckingFirstAccess = Boolean(
    user && !isOnOnboardingPage && !isOnProfilePage && profileQuery.isLoading,
  );

  return (
    <div className="flex min-h-screen flex-col bg-bg-canvas text-text-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent-solid focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-accent-foreground focus:outline-none focus:ring-2 focus:ring-accent-text focus:ring-offset-2 focus:ring-offset-bg-canvas"
      >
        {t('shell.skipToMain')}
      </a>

      <header className="sticky top-0 z-10 border-b border-border-subtle bg-bg-surface/85 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 md:px-6 lg:px-8">
          <Link
            to={ROUTES.home}
            className="inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface"
          >
            <img src="/logo.svg" alt="" className="h-9 w-9 rounded-lg object-contain" />
            <span className="font-display text-xl font-semibold tracking-tight text-text-primary">
              Poente
            </span>
          </Link>

          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {headerActions}

            {user && (
              <DropdownMenu.Root modal={false}>
                <DropdownMenu.Trigger
                  aria-label={t('shell.accountMenu', { name: user.name })}
                  className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 py-1 hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface data-[state=open]:bg-bg-elevated"
                >
                  {showAvatarImage && user.pictureUrl ? (
                    <img
                      src={user.pictureUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={() => setFailedPictureUrl(user.pictureUrl)}
                      className="h-8 w-8 shrink-0 rounded-full border border-border-strong object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      data-initials={getUserInitials(user.name)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-text-primary before:content-[attr(data-initials)]"
                    />
                  )}
                  <span className="hidden min-w-0 max-w-[180px] truncate text-sm font-medium sm:block">
                    {user.name}
                  </span>
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-text-secondary"
                    aria-hidden="true"
                  />
                </DropdownMenu.Trigger>

                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={8}
                    collisionPadding={8}
                    className="z-20 w-64 max-w-[var(--radix-dropdown-menu-content-available-width)] rounded-lg border border-border-subtle bg-bg-surface p-1 shadow-lg"
                  >
                    <DropdownMenu.Label className="px-3 py-2">
                      <div className="break-words text-sm font-medium text-text-primary">
                        {user.name}
                      </div>
                      <div className="break-all text-xs text-text-secondary">{user.email}</div>
                    </DropdownMenu.Label>
                    <DropdownMenu.Separator className="my-1 h-px bg-border-subtle" />
                    <DropdownMenu.Item asChild className={accountMenuItemClass}>
                      <Link to={ROUTES.profile} aria-current={isOnProfilePage ? 'page' : undefined}>
                        <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {t('shell.profile')}
                      </Link>
                    </DropdownMenu.Item>
                    <DropdownMenu.Item className={accountMenuItemClass} onSelect={signOut}>
                      <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {t('shell.signOut')}
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            )}
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-7xl flex-1 scroll-mt-16 flex-col px-4 py-6 focus:outline-none md:px-6 md:py-8 lg:px-8"
      >
        {isCheckingFirstAccess ? (
          <div className="space-y-4 py-2" aria-busy="true" aria-label={t('shell.loadingProfile')}>
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="space-y-4 py-2" aria-busy="true" aria-label={t('shell.loadingPage')}>
                <Skeleton className="h-8 w-48" />
                <Skeleton className="h-40 w-full rounded-xl" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        )}
      </main>
    </div>
  );
}
