import { Link, Outlet } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';

export function AppLayout() {
  return (
    <div className="min-h-screen bg-midnight-blue text-parchment-white flex flex-col">
      <header className="border-b border-slate-dark bg-slate-dark/60 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            to={ROUTES.home}
            className="flex items-center gap-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-royal-purple"
          >
            <img src="/logo.png" alt="Afora" className="h-9 w-9 rounded-lg object-contain" />
            <span className="text-lg font-semibold tracking-tight text-parchment-white">Afora</span>
          </Link>
          <span className="rounded-full border border-royal-purple/40 bg-royal-purple/15 px-3 py-1 text-xs font-medium text-parchment-white">
            Base inicial
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
