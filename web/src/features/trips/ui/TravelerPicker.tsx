import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import {
  type TravelerCandidate,
  useSavedTravelers,
  travelerPreferencesText,
} from '@/features/profile';
import { readApiError } from '@/shared/api/error-reader';
import { Button, Skeleton, StateFeedback } from '@/shared/ui';
import { previewTravelerSource, type TravelerSource } from '../api/trips-api';
import { tripKeys } from '../hooks/trip-query-keys';
import { TravelerSourceList } from './TravelerSourceList';

interface Props {
  tripId?: string;
  knownKeys: ReadonlySet<string>;
  capacity: number;
  alreadyCounted: boolean;
  onPick: (people: TravelerCandidate[]) => Promise<void> | void;
  onCreate: () => void;
  onClose: () => void;
  restoreFocus: () => void;
}

export function TravelerPicker({
  tripId,
  knownKeys,
  capacity,
  alreadyCounted,
  onPick,
  onCreate,
  onClose,
  restoreFocus,
}: Props) {
  const { t } = useTranslation('trips');
  const [savedSelection, setSavedSelection] = useState<TravelerCandidate[]>([]);
  const batchSaved = Boolean(tripId) && !alreadyCounted;
  const [step, setStep] = useState<'saved' | 'sources' | 'review'>('saved');
  const [page, setPage] = useState(0);
  const [source, setSource] = useState<TravelerSource>();
  const [excluded, setExcluded] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<
    'traveler.pickerStale' | 'traveler.pickerCapacity' | 'traveler.pickerError'
  >();
  const title = useRef<HTMLHeadingElement>(null);
  const saved = useSavedTravelers(page);
  const preview = useQuery({
    queryKey: tripKeys.travelerSourcePreview(source?.id ?? ''),
    queryFn: ({ signal }) => previewTravelerSource(source?.id ?? '', signal),
    enabled: step === 'review' && Boolean(source),
  });
  const selected =
    preview.data?.filter(
      (person) => !knownKeys.has(person.personKey) && !excluded.includes(person.personKey),
    ) ?? [];

  function changeStep(next: typeof step) {
    setError(undefined);
    setStep(next);
    requestAnimationFrame(() => title.current?.focus());
  }

  async function pick(people: TravelerCandidate[]) {
    if (pending || !people.length || people.length > capacity) return;
    setPending(true);
    setError(undefined);
    try {
      await onPick(people);
      onClose();
    } catch (cause) {
      const result = readApiError(cause);
      if (
        result.kind === 'api' &&
        (result.code === 'TRAVELER_REVIEW_STALE' || result.status === 404)
      ) {
        setError('traveler.pickerStale');
        if (step === 'saved') setSavedSelection([]);
        await (step === 'review' ? preview.refetch() : saved.refetch());
      } else if (result.kind === 'api' && result.code === 'VALIDATION_ERROR') {
        setError('traveler.pickerCapacity');
      } else {
        setError('traveler.pickerError');
      }
      setPending(false);
    }
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-40 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border-strong bg-bg-surface p-5 shadow-2xl"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            title.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreFocus();
          }}
          onInteractOutside={(event) => event.preventDefault()}
        >
          <Dialog.Title ref={title} tabIndex={-1} className="font-display text-lg font-semibold">
            {step === 'review'
              ? t('traveler.review')
              : step === 'sources'
                ? t('traveler.fromAnotherTrip')
                : alreadyCounted
                  ? t('traveler.nameExisting')
                  : batchSaved
                    ? t('traveler.addTravelers')
                    : t('traveler.addPerson')}
          </Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-text-secondary">
            {step === 'review'
              ? source?.name
              : step === 'sources'
                ? t('traveler.choosePastTrip')
                : alreadyCounted
                  ? t('traveler.keepsTotal')
                  : t('traveler.chooseTravelers')}
          </Dialog.Description>
          {error && (
            <p role="alert" className="mt-3 text-sm text-danger">
              {t(error)}
            </p>
          )}
          <div className="mt-4 space-y-3">
            {step === 'saved' && (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" onClick={onCreate}>
                    {t('traveler.createPerson')}
                  </Button>
                  {!alreadyCounted && (
                    <Button type="button" variant="secondary" onClick={() => changeStep('sources')}>
                      {t('traveler.fromAnotherTrip')}
                    </Button>
                  )}
                </div>
                {saved.isLoading ? (
                  <Skeleton className="h-24 w-full" aria-label={t('traveler.loading')} />
                ) : saved.isError ? (
                  <StateFeedback
                    variant="error"
                    title={t('traveler.savedLoadError')}
                    onAction={() => void saved.refetch()}
                  />
                ) : (
                  saved.data && (
                    <>
                      <ul className="divide-y divide-border-subtle">
                        {[
                          ...(saved.data.self
                            ? [{ ...saved.data.self, label: t('traveler.me') }]
                            : []),
                          ...saved.data.items.map((person) => ({
                            details: person.details,
                            personKey: person.id,
                            reference: { travelerId: person.id },
                            label: person.details.name,
                          })),
                        ].map((person) => (
                          <li
                            key={person.personKey}
                            className="flex items-center justify-between gap-2 py-2"
                          >
                            <div className="min-w-0 flex-1 wrap-anywhere">
                              <p className="text-sm font-medium">{person.label}</p>
                              <p className="text-xs text-text-secondary">
                                {travelerPreferencesText(person.details)}
                              </p>
                            </div>
                            {knownKeys.has(person.personKey) ? (
                              <span className="text-xs text-text-secondary">
                                {t('traveler.alreadyOnTrip')}
                              </span>
                            ) : batchSaved ? (
                              <label className="flex min-h-11 items-center gap-2 px-2 text-sm">
                                <input
                                  type="checkbox"
                                  aria-label={t('traveler.selectPerson', { name: person.label })}
                                  className="size-4 accent-accent-solid"
                                  checked={savedSelection.some(
                                    (item) => item.personKey === person.personKey,
                                  )}
                                  disabled={
                                    pending ||
                                    (savedSelection.length >= capacity &&
                                      !savedSelection.some(
                                        (item) => item.personKey === person.personKey,
                                      ))
                                  }
                                  onChange={(event) => {
                                    const checked = event.target.checked;
                                    setSavedSelection((selection) =>
                                      checked
                                        ? [...selection, person]
                                        : selection.filter(
                                            (item) => item.personKey !== person.personKey,
                                          ),
                                    );
                                  }}
                                />
                                {t('action.select')}
                              </label>
                            ) : (
                              <Button
                                type="button"
                                variant="ghost"
                                aria-label={t('traveler.addNamedPerson', { name: person.label })}
                                disabled={pending}
                                onClick={() => void pick([person])}
                              >
                                {t('action.add')}
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                      {saved.data.items.length === 0 && (
                        <p className="text-sm text-text-secondary">{t('traveler.noSaved')}</p>
                      )}
                      {(page > 0 || saved.data.total > saved.data.size) && (
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={page === 0 || pending}
                            onClick={() => setPage(page - 1)}
                          >
                            {t('action.previous')}
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={(page + 1) * saved.data.size >= saved.data.total || pending}
                            onClick={() => setPage(page + 1)}
                          >
                            {t('action.next')}
                          </Button>
                        </div>
                      )}
                    </>
                  )
                )}
              </>
            )}
            {step !== 'saved' && (
              <TravelerSourceList
                tripId={tripId}
                visible={step === 'sources'}
                onChoose={(trip) => {
                  setSource(trip);
                  setExcluded([]);
                  changeStep('review');
                }}
              />
            )}
            {step === 'review' &&
              (preview.isLoading ? (
                <Skeleton className="h-24 w-full" aria-label={t('traveler.loading')} />
              ) : preview.isError ? (
                <StateFeedback
                  variant="error"
                  title={t('traveler.groupLoadError')}
                  onAction={() => void preview.refetch()}
                />
              ) : (
                <>
                  <fieldset className="space-y-1">
                    <legend className="sr-only">{t('traveler.previousGroup')}</legend>
                    {preview.data?.map((person) => {
                      const added = knownKeys.has(person.personKey);
                      return (
                        <label
                          key={person.personKey}
                          className="flex min-h-11 items-center gap-3 rounded-lg border border-border-subtle px-3 py-2"
                        >
                          <input
                            type="checkbox"
                            className="size-4 shrink-0 accent-accent-solid focus-visible:ring-2 focus-visible:ring-accent-text"
                            disabled={added || pending}
                            checked={!added && !excluded.includes(person.personKey)}
                            onChange={(event) => {
                              const checked = event.target.checked;
                              setExcluded((ids) =>
                                checked
                                  ? ids.filter((id) => id !== person.personKey)
                                  : [...ids, person.personKey],
                              );
                            }}
                          />
                          <span className="min-w-0 wrap-anywhere text-sm">
                            <span className="block font-medium">{person.details.name}</span>
                            {added && (
                              <span className="block text-xs text-text-secondary">
                                {t('traveler.alreadyOnTrip')}
                              </span>
                            )}
                            <span className="block text-xs text-text-secondary">
                              {travelerPreferencesText(person.details)}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </fieldset>
                  {preview.data?.length === 0 && (
                    <p className="text-sm text-text-secondary">{t('traveler.noPreviousGroup')}</p>
                  )}
                  {selected.length > capacity && (
                    <p role="status" className="text-sm text-text-secondary">
                      {t('traveler.canAdd', { count: capacity })}
                    </p>
                  )}
                </>
              ))}
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-border-subtle pt-4">
            {step === 'saved' && batchSaved && (
              <Button
                type="button"
                isLoading={pending}
                disabled={!savedSelection.length || savedSelection.length > capacity}
                onClick={() => void pick(savedSelection)}
              >
                {savedSelection.length
                  ? t('traveler.addSelected', { count: savedSelection.length })
                  : t('action.add')}
              </Button>
            )}
            {step === 'review' && !preview.isError && (
              <Button
                type="button"
                isLoading={pending}
                disabled={!selected.length || selected.length > capacity}
                onClick={() => void pick(selected)}
              >
                {t('traveler.addSelected', { count: selected.length })}
              </Button>
            )}
            {step !== 'saved' && (
              <Button
                type="button"
                variant="secondary"
                disabled={pending}
                onClick={() => changeStep(step === 'review' ? 'sources' : 'saved')}
              >
                {t('action.back')}
              </Button>
            )}
            <Dialog.Close asChild>
              <Button type="button" disabled={pending} variant="ghost">
                {t('action.cancel')}
              </Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
