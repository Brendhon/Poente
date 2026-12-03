import { Link } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { buttonVariants } from '@/shared/ui';

export function NotFoundPage() {
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <title>Página não encontrada · Poente</title>
      <p className="text-sm font-medium text-accent-text">404</p>
      <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary md:text-3xl">
        Página não encontrada
      </h1>
      <p className="max-w-md text-sm leading-relaxed text-text-secondary">
        O endereço acessado não existe ou foi movido.
      </p>
      <Link to={ROUTES.home} className={buttonVariants({ variant: 'primary', className: 'mt-2' })}>
        Voltar ao início
      </Link>
    </section>
  );
}
