import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Button, Skeleton, StateFeedback } from '@/shared/ui';
import { useAuth } from './AuthProvider';
import { buildLoginPath } from './redirect';

export function RequireAuth() {
  const { status, bootstrapError, retryBootstrap, signOut } = useAuth();
  const location = useLocation();

  if (bootstrapError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg-canvas)] px-4 py-8">
        <StateFeedback
          variant="error"
          title="Não foi possível validar sua sessão"
          description="Verifique sua conexão com o servidor e tente novamente."
          className="w-full max-w-md"
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button variant="primary" onClick={retryBootstrap}>
                Tentar novamente
              </Button>
              <Button variant="ghost" onClick={signOut}>
                Ir para o login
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
        aria-label="Verificando sessão"
        className="flex min-h-screen flex-col bg-[var(--color-bg-canvas)]"
      >
        <div className="border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/85">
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
