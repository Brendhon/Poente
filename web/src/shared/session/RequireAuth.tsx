import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, Skeleton, StateFeedback } from '@/shared/ui';
import { useAuth } from './AuthProvider';
import { buildLoginPath } from './redirect';

export function RequireAuth() {
  const { t } = useTranslation(['auth', 'common']);
  const { status, bootstrapError, retryBootstrap, signOut } = useAuth();
  const location = useLocation();

  if (bootstrapError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg-canvas px-4 py-8">
        <StateFeedback
          variant="error"
          title={t('sessionError.title')}
          description={t('sessionError.description')}
          className="w-full max-w-md"
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button variant="primary" onClick={retryBootstrap}>
                {t('common:actions.retry')}
              </Button>
              <Button variant="ghost" onClick={signOut}>
                {t('sessionError.signIn')}
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  if (status === 'loading') {
    return (
      <div
        role="status"
        aria-label={t('checkingSession')}
        className="flex min-h-screen flex-col bg-bg-canvas"
      >
        <div className="border-b border-border-subtle bg-bg-surface/85">
          <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 md:px-6 lg:px-8">
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-9 w-36" />
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 md:px-6 lg:px-8">
          <Skeleton className="h-7 w-48 rounded-full" />
          <Skeleton className="h-10 w-full max-w-lg" />
          <div className="grid gap-4 md:grid-cols-3">
            <Skeleton className="h-36 w-full rounded-xl" />
            <Skeleton className="h-36 w-full rounded-xl" />
            <Skeleton className="h-36 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    const requestedPath = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={buildLoginPath(requestedPath)} replace />;
  }

  return <Outlet />;
}
