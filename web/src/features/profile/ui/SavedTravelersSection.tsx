import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useActiveLocale } from '@/shared/i18n';
import { ROUTES } from '@/shared/routes/routes';
import {
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  Skeleton,
  StateFeedback,
  buttonVariants,
} from '@/shared/ui';
import { removeSavedTraveler, type SavedTraveler } from '../api/saved-travelers-api';
import { savedTravelerKeys, useSavedTravelers } from '../hooks/useSavedTravelers';
import { getSavedTravelerErrorKey } from '../model/profile-errors';
import { travelerPreferencesText } from './TravelerPreferenceFields';

export function SavedTravelersSection() {
  const { t } = useTranslation(['profile', 'common']);
  const locale = useActiveLocale();
  const [page, setPage] = useState(0);
  const [removing, setRemoving] = useState<SavedTraveler | null>(null);
  const query = useSavedTravelers(page);
  const cache = useQueryClient();
  const removeTrigger = useRef<HTMLButtonElement>(null);
  const addLink = useRef<HTMLAnchorElement>(null);
  const mutation = useMutation({
    mutationFn: removeSavedTraveler,
    onSuccess: async () => {
      if (page > 0 && query.data?.items.length === 1) setPage(page - 1);
      setRemoving(null);
      await cache.invalidateQueries({ queryKey: savedTravelerKeys.all });
      addLink.current?.focus();
    },
  });

  return (
    <Card id="saved-travelers" className="scroll-mt-24">
      <CardContent className="space-y-4 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">{t('sections.saved-travelers')}</h2>
          <Link
            ref={addLink}
            className={buttonVariants({ variant: 'secondary' })}
            to={ROUTES.savedTravelerNew}
          >
            {t('savedTravelers.add')}
          </Link>
        </div>
        {query.isLoading ? (
          <div role="status" aria-label={t('savedTravelers.loading')}>
            <Skeleton className="h-24 w-full" />
          </div>
        ) : query.isError ? (
          <StateFeedback
            variant="error"
            title={t('savedTravelers.loadError')}
            actionLabel={t('common:actions.retry')}
            description={t(getSavedTravelerErrorKey(query.error, 'loadDescription'))}
            onAction={() => void query.refetch()}
          />
        ) : (
          <>
            {query.data?.self && (
              <div className="rounded-lg border border-border-subtle p-3 text-sm">
                <p className="font-medium">{t('savedTravelers.self')}</p>
                <p className="wrap-anywhere text-text-secondary">
                  {t('savedTravelers.selfDescription')}
                </p>
              </div>
            )}
            {query.data?.items.length ? (
              <ul className="divide-y divide-border-subtle">
                {query.data.items.map((person) => (
                  <li
                    key={person.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <div className="min-w-0 flex-1 basis-32 wrap-anywhere">
                      <p className="text-sm font-medium">{person.details.name}</p>
                      <p className="text-xs text-text-secondary">
                        {travelerPreferencesText(person.details, locale)}
                      </p>
                    </div>
                    <Link
                      aria-label={t('savedTravelers.editName', { name: person.details.name })}
                      className={buttonVariants({ variant: 'ghost' })}
                      to={ROUTES.savedTravelerEdit(person.id)}
                    >
                      {t('common:actions.edit')}
                    </Link>
                    <Button
                      variant="ghost"
                      aria-label={t('savedTravelers.removeName', { name: person.details.name })}
                      onClick={(event) => {
                        removeTrigger.current = event.currentTarget;
                        mutation.reset();
                        setRemoving(person);
                      }}
                    >
                      {t('common:actions.remove')}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-secondary">{t('savedTravelers.empty')}</p>
            )}
            {query.data && (page > 0 || query.data.total > query.data.size) && (
              <div className="flex gap-2">
                <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>
                  {t('common:actions.back')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={(page + 1) * query.data.size >= query.data.total}
                  onClick={() => setPage(page + 1)}
                >
                  {t('common:actions.next')}
                </Button>
              </div>
            )}
          </>
        )}
        {removing && (
          <ConfirmDialog
            open
            onOpenChange={(open) => {
              if (!open) {
                setRemoving(null);
                requestAnimationFrame(() => removeTrigger.current?.focus());
              }
            }}
            title={t('savedTravelers.removeTitle')}
            description={t('savedTravelers.removeDescription', { name: removing.details.name })}
            confirmLabel={t('savedTravelers.remove')}
            isConfirming={mutation.isPending}
            onConfirm={() => mutation.mutate(removing.id)}
          >
            {mutation.isError && (
              <p role="alert" className="mt-3 text-sm text-danger">
                {t(getSavedTravelerErrorKey(mutation.error, 'removeError'))}
              </p>
            )}
          </ConfirmDialog>
        )}
      </CardContent>
    </Card>
  );
}
