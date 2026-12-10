import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { buttonVariants } from '@/shared/ui';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <title>{t('notFound.documentTitle')}</title>
      <p className="text-sm font-medium text-accent-text">404</p>
      <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary md:text-3xl">
        {t('notFound.title')}
      </h1>
      <p className="max-w-md text-sm leading-relaxed text-text-secondary">
        {t('notFound.description')}
      </p>
      <Link to={ROUTES.home} className={buttonVariants({ variant: 'primary', className: 'mt-2' })}>
        {t('notFound.home')}
      </Link>
    </section>
  );
}
