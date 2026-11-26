import { Link } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';

export function NotFoundPage() {
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <p className="text-sm font-medium text-royal-purple">404</p>
      <h1 className="text-2xl font-semibold text-parchment-white">Página não encontrada</h1>
      <p className="max-w-md text-sm text-mist-gray">
        O endereço acessado não existe ou foi movido.
      </p>
      <Link
        to={ROUTES.home}
        className="mt-2 rounded-lg bg-royal-purple px-4 py-2 text-sm font-medium text-parchment-white transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-royal-purple focus:ring-offset-2 focus:ring-offset-midnight-blue"
      >
        Voltar ao início
      </Link>
    </section>
  );
}
